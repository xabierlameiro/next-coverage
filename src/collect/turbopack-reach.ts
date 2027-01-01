import { readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { bringsOnlyTypes, type ModuleGraph } from "./graph.js";
import type { ModuleReference, SourceFileRecord, SourceIndex } from "./sources.js";

/**
 * How much of a module the build takes in. `whole` follows every import it writes, and `own` leaves
 * out the re-exports nobody asked for, which needs a package declaring it free of side effects.
 * `read` is a barrel opened to look for a name and then left out: what it imports is not followed,
 * and importing a server module itself is still an error.
 */
type Kept = "whole" | "own" | "read";

type Step = {
  readonly path: string;
  readonly kept: Kept;
  /** The barrels passed through on the way. */
  readonly through: readonly string[];
};

/**
 * The modules a Turbopack client bundle holds, each with the import chain that puts it there.
 *
 * Where a package declares `sideEffects`, Turbopack takes a name straight from the module that
 * defines it and leaves the rest of the barrel out. Built and run in development on 16.2.0 and
 * 16.5.3, a client file importing one name from a barrel beside a module reading `next/headers`:
 * it compiles where the barrel exports the name itself or re-exports it by name. It fails where the
 * barrel's own code imports that module, and through `import()`. An `export *` is opened to look for
 * a name not written in the barrel, so it fails where that module reads `next/headers` itself and
 * compiles where it only imports one that does. webpack fails on all of them, declared or not.
 *
 * `undefined` where no module on the client side is declared free of side effects, since the
 * graph's own closure is the answer then. Anything not read counts as kept.
 */
export function turbopackClientReach(
  index: SourceIndex,
  graph: ModuleGraph,
): ReadonlyMap<string, readonly string[]> | undefined {
  const isPure = createPurityReader();
  if (![...graph.clientClosure].some(isPure)) return undefined;

  const defines = createDefinitionReader(index);
  const chains = new Map<string, readonly string[]>();
  const seen = new Set<string>();
  const queue: { readonly path: string; readonly kept: Kept }[] = [];
  const add = (step: Step, from: readonly string[]): void => {
    const key = `${step.kept}:${step.path}`;
    if (seen.has(key) || seen.has(`whole:${step.path}`)) return;
    seen.add(key);
    if (!chains.has(step.path)) chains.set(step.path, [...from, ...step.through, step.path]);
    queue.push(step);
  };
  for (const path of graph.clientDeclared) add({ path, kept: "whole", through: [] }, []);

  /** A module looked into for a name it does not define, and every `export *` behind it. */
  const opened = (
    path: string,
    through: readonly string[],
    asked: Set<string>,
  ): readonly Step[] => {
    const file = index.byPath.get(path);
    if (file === undefined || graph.serverDeclared.has(path) || asked.has(path)) return [];
    asked.add(path);
    if (!isPure(path)) return [{ path, kept: "whole", through }];
    const inside = [...through, path];
    return [
      { path, kept: "read", through },
      ...starTargets(file).flatMap((star) => opened(star, inside, asked)),
    ];
  };

  /** What a file brings in by asking `path` for `names`, or for all of it where they are unknown. */
  const stepsTo = (
    path: string,
    names: readonly string[] | undefined,
    through: readonly string[],
    asked: Set<string>,
  ): readonly Step[] => {
    const file = index.byPath.get(path);
    // A server module is reached by reference, not by bundling.
    if (file === undefined || graph.serverDeclared.has(path)) return [];
    if (names === undefined || !isPure(path)) return [{ path, kept: "whole", through }];

    // Barrels may go round in a circle, or meet again further down.
    const question = `${path}:${names.join()}`;
    if (asked.has(question)) return [];
    asked.add(question);

    const steps: Step[] = [];
    const inside = [...through, path];
    const elsewhere: string[] = [];
    for (const name of names) {
      if (file.exportedTypeNames.includes(name)) continue;
      const source = file.reexports.get(name);
      if (source?.typeOnly === true) continue;
      const target =
        source === undefined
          ? undefined
          : internalTarget(file.moduleReferences.find((it) => it.specifier === source.specifier));
      if (source === undefined || target === undefined) elsewhere.push(name);
      else {
        const wanted = source.name === "*" ? undefined : [source.name];
        steps.push(...stepsTo(target, wanted, inside, asked));
      }
    }
    const stars = starTargets(file);
    const inStars = elsewhere.filter((name) => !file.exportedNames.includes(name));
    // A name no `export *` is seen to define may be in the barrel in a form the scan leaves out.
    const unplaced = inStars.filter((name) => !stars.some((star) => defines(star, name)));
    const isOwn = elsewhere.length > inStars.length || unplaced.length > 0;
    steps.push({ path, kept: isOwn ? "own" : "read", through });
    if (inStars.length === 0) return steps;
    for (const star of stars) {
      const wanted = inStars.filter((name) => unplaced.includes(name) || defines(star, name));
      steps.push(
        ...(wanted.length > 0 ? stepsTo(star, wanted, inside, asked) : opened(star, inside, asked)),
      );
    }
    return steps;
  };

  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    const file = current && index.byPath.get(current.path);
    if (current === undefined || file === undefined || current.kept === "read") continue;
    const chain = chains.get(current.path) ?? [];
    for (const reference of file.moduleReferences) {
      if (reference.typeOnly || reference.erased) continue;
      if (current.kept === "own" && reference.kind === "reexport") continue;
      const target = internalTarget(reference);
      if (target === undefined || bringsTypes(index, file, reference, target)) continue;
      for (const step of stepsTo(target, reference.names, [], new Set())) add(step, chain);
    }
  }
  return chains;
}

/** The project files an `export *` of this one leads to. */
function starTargets(file: SourceFileRecord): readonly string[] {
  return file.moduleReferences
    .filter(({ kind, names, typeOnly }) => kind === "reexport" && names === undefined && !typeOnly)
    .map(internalTarget)
    .filter((target) => target !== undefined);
}

/** Whether a module is seen to export a name, in its own text or through an `export *`. */
function createDefinitionReader(index: SourceIndex): (path: string, name: string) => boolean {
  const known = new Map<string, boolean>();
  const defines = (path: string, name: string): boolean => {
    const question = `${path}:${name}`;
    const answer = known.get(question);
    if (answer !== undefined) return answer;
    // Settled before looking further, so barrels that go round in a circle end here.
    known.set(question, false);
    const file = index.byPath.get(path);
    const found =
      file !== undefined &&
      (file.exportedNames.includes(name) ||
        file.exportedTypeNames.includes(name) ||
        starTargets(file).some((star) => defines(star, name)));
    known.set(question, found);
    return found;
  };
  return defines;
}

function internalTarget(reference: ModuleReference | undefined): string | undefined {
  return reference?.resolution.kind === "internal" ? reference.resolution.path : undefined;
}

function bringsTypes(
  index: SourceIndex,
  file: SourceFileRecord,
  reference: ModuleReference,
  target: string,
): boolean {
  const scanned = index.byPath.get(target);
  return scanned !== undefined && bringsOnlyTypes(file, reference.specifier, scanned);
}

/** Whether the nearest manifest declares a module free of side effects. */
function createPurityReader(): (path: string) => boolean {
  const byDirectory = new Map<string, (path: string) => boolean>();
  const never = (): boolean => false;
  const readerFor = (directory: string): ((path: string) => boolean) => {
    const known = byDirectory.get(directory);
    if (known !== undefined) return known;
    const own = manifestAt(directory);
    const parent = dirname(directory);
    const reader =
      own === undefined
        ? parent === directory
          ? never
          : readerFor(parent)
        : purityFrom(directory, own.sideEffects);
    byDirectory.set(directory, reader);
    return reader;
  };
  return (path) => readerFor(dirname(path))(path);
}

function manifestAt(directory: string): { readonly sideEffects?: unknown } | undefined {
  let text: string;
  try {
    text = readFileSync(join(directory, "package.json"), "utf8");
  } catch {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function purityFrom(directory: string, declared: unknown): (path: string) => boolean {
  if (declared === false) return () => true;
  if (!Array.isArray(declared)) return () => false;
  const patterns = declared.map(patternOf);
  // A pattern in a form not read here could match anything, so it withholds the whole reading.
  if (patterns.some((pattern) => pattern === undefined)) return () => false;
  return (path) => {
    const inside = relative(directory, path).split(sep).join("/");
    return !patterns.some((pattern) => pattern?.test(inside));
  };
}

/** A `sideEffects` glob of literals, `*` and `**`. One without a slash matches at any depth. */
function patternOf(glob: unknown): RegExp | undefined {
  if (typeof glob !== "string" || /[[\]{}()?!+@]/.test(glob)) return undefined;
  const path = glob.replace(/^\.?\//, "");
  const anchored = glob.includes("/") ? path : `**/${path}`;
  const body = anchored
    .split(/(\*\*\/|\*\*|\*)/)
    .map((part) => {
      if (part === "**/") return "(?:.*/)?";
      if (part === "**") return ".*";
      if (part === "*") return "[^/]*";
      return part.replace(/[.\\^$|]/g, "\\$&");
    })
    .join("");
  return new RegExp(`^${body}$`);
}
