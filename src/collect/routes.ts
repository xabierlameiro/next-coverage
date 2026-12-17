import { readdirSync, realpathSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { type ConventionName, conventionOf, requiredFlagFor } from "./conventions.js";

/** How a directory contributes — or refuses to contribute — to the URL. */
export type DirectoryKind =
  | "static"
  | "dynamic"
  | "catch-all"
  | "optional-catch-all"
  /** `(marketing)` — organises files without adding a URL segment. */
  | "group"
  /** `@modal` — a parallel route slot, rendered as a layout prop. */
  | "slot"
  /** `(.)photo` — intercepts another route while keeping the current URL. */
  | "intercepting";

export type FoundConvention = {
  readonly name: ConventionName;
  readonly file: string;
  /** Set when the file differs from the reserved name only in casing. */
  readonly casingMismatch: boolean;
  /** Set when the convention needs a config flag that is off or unresolved. */
  readonly skippedForFlag?: string;
};

export type RouteNode = {
  readonly dirName: string;
  readonly kind: DirectoryKind;
  /** URL path of this node. Groups and slots inherit their parent's path. */
  readonly urlPath: string;
  readonly directory: string;
  readonly conventions: readonly FoundConvention[];
  /** Non-reserved files sitting next to the route. */
  readonly colocated: readonly string[];
  readonly children: readonly RouteNode[];
  /** Slot name without the `@`, present only when kind is `slot`. */
  readonly slotName?: string;
  /** Number of URL segments an intercepting route reaches up, `-1` for the root marker. */
  readonly interceptionDepth?: number;
};

export type TreeIssue =
  | { readonly kind: "route-page-conflict"; readonly urlPath: string; readonly directory: string }
  | {
      readonly kind: "route-group-collision";
      readonly urlPath: string;
      readonly directories: readonly string[];
    }
  | {
      readonly kind: "slot-without-default";
      /** `@modal`, or `children` for the slot a layout's own pages fill. */
      readonly slot: string;
      /** Where the default goes: the slot's directory, or the layout's for `children`. */
      readonly directory: string;
      /** URLs a sibling slot renders that this one has no page or default for. */
      readonly urls: readonly string[];
    }
  | { readonly kind: "casing-near-miss"; readonly file: string; readonly expected: string }
  | {
      readonly kind: "skipped-symlink";
      readonly directory: string;
      /**
       * Outside the app directory, back to a directory the walk was already inside, or to a file
       * where a convention was expected.
       */
      readonly leads: "outside" | "back" | "file";
    };

export type RouteTree = {
  readonly root: RouteNode;
  readonly nodes: readonly RouteNode[];
  readonly issues: readonly TreeIssue[];
  /** `children` is a slot every layout receives, with no directory of its own. */
  readonly implicitChildrenSlot: true;
};

const INTERCEPTION_MARKERS: readonly [string, number][] = [
  ["(...)", -1],
  ["(..)(..)", 2],
  ["(..)", 1],
  ["(.)", 0],
];

/**
 * The segment an intercepting directory names, with its marker stripped. Exported so a predicate
 * can work out what a route intercepts without re-stating the marker table, which is the one place
 * that knows `(..)(..)` is two levels and not a directory called `(..)`.
 */
export function interceptionSegment(dirName: string): string | undefined {
  const marker = INTERCEPTION_MARKERS.find(([prefix]) => dirName.startsWith(prefix));
  return marker === undefined ? undefined : dirName.slice(marker[0].length);
}

function classify(dirName: string): { kind: DirectoryKind; segment?: string; depth?: number } {
  for (const [marker, depth] of INTERCEPTION_MARKERS) {
    if (dirName.startsWith(marker)) {
      return { kind: "intercepting", segment: dirName.slice(marker.length), depth };
    }
  }
  if (dirName.startsWith("@")) return { kind: "slot" };
  if (dirName.startsWith("(") && dirName.endsWith(")")) return { kind: "group" };
  if (dirName.startsWith("[[...") && dirName.endsWith("]]")) {
    return { kind: "optional-catch-all", segment: dirName };
  }
  if (dirName.startsWith("[...") && dirName.endsWith("]")) {
    return { kind: "catch-all", segment: dirName };
  }
  if (dirName.startsWith("[") && dirName.endsWith("]")) {
    return { kind: "dynamic", segment: dirName };
  }
  return { kind: "static", segment: dirName };
}

function joinUrl(parent: string, segment: string | undefined): string {
  if (segment === undefined || segment === "") return parent;
  return parent === "/" ? `/${segment}` : `${parent}/${segment}`;
}

export type BuildOptions = {
  readonly appDirectory: string;
  readonly pageExtensions: readonly string[];
  /** Returns true only when the flag is known to be enabled. Unresolved must return false. */
  readonly isFlagEnabled: (flag: string) => boolean;
};

function safeReadDir(dir: string) {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

/**
 * `readdirSync` reports a symlink as a link, never as a directory, so links have to be
 * resolved explicitly. A link staying inside the app directory is a normal directory and
 * is traversed; one escaping it is recorded and skipped, never silently dropped.
 *
 * `real` is where the link leads, which the walk needs to tell a link leading back into the
 * directories it is already inside from one leading somewhere new.
 */
function resolveEntry(
  appDirectory: string,
  path: string,
): { readonly traverse: boolean; readonly escaped: boolean; readonly real?: string } {
  try {
    const real = realpathSync(path);
    if (relative(appDirectory, real).startsWith("..")) return { traverse: false, escaped: true };
    return { traverse: statSync(real).isDirectory(), escaped: false, real };
  } catch {
    return { traverse: false, escaped: false };
  }
}

function buildNode(
  directory: string,
  dirName: string,
  parentUrl: string,
  options: BuildOptions,
  nodes: RouteNode[],
  issues: TreeIssue[],
  /** Where each directory the walk is inside of really is, this one last. */
  inside: readonly string[],
): RouteNode {
  const { kind, segment, depth } = classify(dirName);
  const urlPath = kind === "group" || kind === "slot" ? parentUrl : joinUrl(parentUrl, segment);

  const conventions: FoundConvention[] = [];
  const colocated: string[] = [];
  const children: RouteNode[] = [];

  // Sorted so the tree never depends on filesystem enumeration order.
  const sorted = [...safeReadDir(directory)].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );

  for (const entry of sorted) {
    const full = join(directory, entry.name);

    if (entry.isDirectory() || entry.isSymbolicLink()) {
      // Private folders are excluded from routing, and their contents are not scanned.
      if (entry.name.startsWith("_")) continue;
      const link = entry.isSymbolicLink() ? resolveEntry(options.appDirectory, full) : undefined;
      if (link !== undefined) {
        if (link.escaped) {
          issues.push({ kind: "skipped-symlink", directory: full, leads: "outside" });
          continue;
        }
        if (!link.traverse) {
          // A convention that is a link to a file is a route the project serves, and the scan
          // reads that file only where it really is. Named, because the segment is then missing
          // from the tree. A link to anything else is a colocated file, and one leading nowhere
          // has nothing behind it.
          const convention = conventionOf(entry.name, options.pageExtensions);
          if (link.real !== undefined && convention && !convention.casingMismatch) {
            issues.push({ kind: "skipped-symlink", directory: full, leads: "file" });
          }
          continue;
        }
      }
      const real = link?.real ?? join(inside.at(-1) ?? directory, entry.name);
      // A link leading to a directory the walk is already inside has no end: `loop -> .` was
      // followed until the path outgrew what the filesystem accepts, which left some two hundred
      // routes nobody wrote and said nothing. Recorded like the link that escapes, and skipped.
      if (inside.includes(real)) {
        issues.push({ kind: "skipped-symlink", directory: full, leads: "back" });
        continue;
      }
      const child = buildNode(full, entry.name, urlPath, options, nodes, issues, [...inside, real]);
      children.push(child);
      continue;
    }

    if (!entry.isFile()) continue;
    const match = conventionOf(entry.name, options.pageExtensions);
    if (!match) {
      colocated.push(entry.name);
      continue;
    }
    if (match.casingMismatch) {
      issues.push({ kind: "casing-near-miss", file: full, expected: match.name });
      colocated.push(entry.name);
      continue;
    }
    const flag = requiredFlagFor(match.name);
    conventions.push(
      flag && !options.isFlagEnabled(flag)
        ? { name: match.name, file: full, casingMismatch: false, skippedForFlag: flag }
        : { name: match.name, file: full, casingMismatch: false },
    );
  }

  const active = conventions.filter((c) => c.skippedForFlag === undefined);
  if (active.some((c) => c.name === "route") && active.some((c) => c.name === "page")) {
    issues.push({ kind: "route-page-conflict", urlPath, directory });
  }
  const node: RouteNode = {
    dirName,
    kind,
    urlPath,
    directory,
    conventions,
    colocated,
    children,
    ...(kind === "slot" ? { slotName: dirName.slice(1) } : {}),
    ...(depth === undefined ? {} : { interceptionDepth: depth }),
  };
  nodes.push(node);
  return node;
}

/** Builds the segment tree, keeping directories and URL segments strictly separate. */
/**
 * Directories serving a page, keyed by the URL they serve it on.
 *
 * Walked from the root rather than compared between siblings: two groups colliding on `/about`
 * live under different parents, so a per-parent comparison never sees them. It caught that case
 * only by noticing the groups themselves shared `/`, which reported the wrong URL for the right
 * problem — and fired on every project organising with groups.
 *
 * Slots and intercepting routes are skipped. Both deliberately serve a URL another route already
 * serves; that is the feature, not a collision.
 */
function pagesByUrl(node: RouteNode, found: Map<string, string[]>): Map<string, string[]> {
  if (node.kind === "slot" || node.kind === "intercepting") return found;
  if (node.conventions.some((c) => c.name === "page" && c.skippedForFlag === undefined)) {
    found.set(node.urlPath, [...(found.get(node.urlPath) ?? []), node.directory]);
  }
  for (const child of node.children) pagesByUrl(child, found);
  return found;
}

/** A page or default a slot holds, by the segments under the slot that lead to it. */
type SlotEntry = {
  readonly by: "page" | "default";
  /** Dynamic segments by their shape alone, which is how two slots are matched. */
  readonly shape: readonly string[];
  readonly urlPath: string;
};

function segmentShape(node: RouteNode): string {
  switch (node.kind) {
    case "dynamic":
      return "[]";
    case "catch-all":
      return "[...]";
    case "optional-catch-all":
      return "[[...]]";
    default:
      return node.dirName;
  }
}

/**
 * Pages and defaults under one slot. A slot nested deeper belongs to a layout of its own, and an
 * intercepting route does not answer for the URL it intercepts: a slot holding only one still
 * fails the build for that URL. Route handlers are not rendered by a slot, so they ask nothing.
 */
function slotEntries(node: RouteNode, shape: readonly string[], found: SlotEntry[]): SlotEntry[] {
  for (const c of node.conventions) {
    if (c.skippedForFlag !== undefined) continue;
    if (c.name === "page" || c.name === "default") {
      found.push({ by: c.name, shape, urlPath: node.urlPath });
    }
  }
  for (const child of node.children) {
    if (child.kind === "slot" || child.kind === "intercepting") continue;
    slotEntries(child, child.kind === "group" ? shape : [...shape, segmentShape(child)], found);
  }
  return found;
}

/**
 * Whether a slot renders something on a URL of the given shape: a page of that shape, a catch-all
 * page above it, or a default at or above it. A dynamic segment matches only a dynamic one, so a
 * `[slug]` page does not answer for a sibling's `sub`.
 */
function rendersOn(entries: readonly SlotEntry[], shape: readonly string[]): boolean {
  return entries.some((entry) => {
    const last = entry.shape.at(-1);
    const prefix =
      entry.by === "default" || last === "[...]" || last === "[[...]]"
        ? entry.shape.slice(0, entry.by === "default" ? entry.shape.length : -1)
        : entry.shape;
    if (!prefix.every((segment, i) => shape[i] === segment)) return false;
    if (entry.by === "default" || last === "[[...]]") return shape.length >= prefix.length;
    if (last === "[...]") return shape.length > prefix.length;
    return shape.length === prefix.length;
  });
}

/**
 * Slots of one layout that have nothing to render on a URL a sibling renders, `children` among
 * them. Measured on 16.4.6 and 16.5.1, `next build` fails on each one ("Parallel route slots
 * cannot render the same URLs"); 16.2.6 builds and the URL 404s, or fails asking for a default.
 *
 * Only where the directory has a layout: without one, the build passes whatever the slots hold.
 * A catch-all page asks nothing of its siblings, and `children` holding no page at all is not
 * asked either; both measured. A named slot is asked even when it holds only an intercepting
 * route.
 */
function unmatchedSlots(node: RouteNode): TreeIssue[] {
  const slots = node.children.filter((child) => child.kind === "slot");
  const hasLayout = node.conventions.some(
    (c) => c.name === "layout" && c.skippedForFlag === undefined,
  );
  if (slots.length === 0 || !hasLayout) return [];

  const own = slotEntries(
    { ...node, children: node.children.filter((c) => c.kind !== "slot") },
    [],
    [],
  );
  const branches = [
    ...(own.length === 0 ? [] : [{ slot: "children", directory: node.directory, entries: own }]),
    ...slots.map((slot) => ({
      slot: slot.dirName,
      directory: slot.directory,
      entries: slotEntries(slot, [], []),
    })),
  ];

  const found: TreeIssue[] = [];
  for (const branch of branches) {
    const urls = new Set<string>();
    for (const other of branches) {
      if (other.slot === branch.slot) continue;
      for (const entry of other.entries) {
        if (entry.by !== "page") continue;
        const last = entry.shape.at(-1);
        if (last === "[...]" || last === "[[...]]") continue;
        if (!rendersOn(branch.entries, entry.shape)) urls.add(entry.urlPath);
      }
    }
    if (urls.size > 0) {
      found.push({
        kind: "slot-without-default",
        slot: branch.slot,
        directory: branch.directory,
        urls: [...urls].sort(),
      });
    }
  }
  return found;
}

export function buildRouteTree(options: BuildOptions): RouteTree {
  const nodes: RouteNode[] = [];
  const issues: TreeIssue[] = [];
  // The boundary is compared against real paths, so it must be one itself: on macOS
  // /var is a link to /private/var, which would make every inner link look escaped.
  let boundary = options.appDirectory;
  try {
    boundary = realpathSync(options.appDirectory);
  } catch {
    boundary = options.appDirectory;
  }
  const root = buildNode(
    options.appDirectory,
    "",
    "/",
    { ...options, appDirectory: boundary },
    nodes,
    issues,
    [boundary],
  );
  for (const [urlPath, directories] of pagesByUrl(root, new Map())) {
    if (directories.length > 1) {
      issues.push({ kind: "route-group-collision", urlPath, directories });
    }
  }
  for (const node of nodes) issues.push(...unmatchedSlots(node));

  return { root, nodes, issues, implicitChildrenSlot: true };
}

/**
 * Every URL a page or route handler actually answers on.
 *
 * Metadata files answer on URLs too, and `next dev` lists `/sitemap.xml`, `/robots.txt` and
 * `/icon` as entry points of their own. They stay out of here on purpose: the sitemap
 * heuristic in `catalog/metadata.ts` counts these URLs to decide whether there is anything
 * worth listing, and a sitemap does not list itself. Metadata conventions have their own
 * predicates, so counting them twice would only weaken both.
 */
export function routableUrls(tree: RouteTree): readonly string[] {
  const urls = new Set<string>();
  for (const node of tree.nodes) {
    const serves = node.conventions.some(
      (c) => c.skippedForFlag === undefined && (c.name === "page" || c.name === "route"),
    );
    if (serves) urls.add(node.urlPath);
  }
  return [...urls].sort();
}

/**
 * Every URL a page renders, which is the other question the tree answers about what it serves.
 *
 * `routableUrls` asks whether a URL is answered at all, and a route handler answers on its path
 * exactly as a page does — a `revalidatePath` naming one is a real invalidation. This asks what a
 * crawler could index, so a route handler contributes nothing: a sitemap does not list an API
 * endpoint. Counting them there reports a figure the suggestion is not about, which is what it did.
 *
 * Read off the same walk that finds route group collisions, rather than a second pass over the flat
 * node list. Slots and intercepting routes are skipped there because both deliberately serve a URL
 * another route already serves, and that is the reason to skip them here too. Under `routableUrls`
 * a slot happens to collapse into its parent because their URL paths coincide; a reading about
 * pages should not rest on the coincidence.
 */
export function pageUrls(tree: RouteTree): readonly string[] {
  return [...pagesByUrl(tree.root, new Map()).keys()].sort();
}

/**
 * Turns a route path into a matcher. A concrete path counts as served when some route
 * could produce it, so matching is deliberately generous: a path is only ever reported
 * when no route serves it under any interpretation.
 */
export function routeMatcher(route: string): RegExp {
  const body = route
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => {
      if (segment.startsWith("[[...")) return "(?:/[^/]+)*";
      if (segment.startsWith("[...")) return "(?:/[^/]+)+";
      if (segment.startsWith("[")) return "/[^/]+";
      return `/${segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`;
    })
    .join("");
  return new RegExp(`^${body === "" ? "/" : body}/?$`);
}

function staticSegments(route: string): number {
  return route.split("/").filter((segment) => segment.length > 0 && !segment.startsWith("["))
    .length;
}

function mostSpecific(path: string, routes: readonly string[]): number {
  let best = -1;
  for (const route of routes) {
    if (routeMatcher(route).test(path)) best = Math.max(best, staticSegments(route));
  }
  return best;
}

/**
 * Whether a concrete path lands on a route handler rather than a page.
 *
 * Static segments win over dynamic ones when Next.js resolves a URL, so `app/vcard/route.ts`
 * answers `/vcard` even beside `app/[slug]/page.tsx`. Counting static segments is that rule for the
 * shapes that can both match one path. A tie goes to the page: the answer is used to withdraw a
 * citation, and withdrawing on a guess would hide a real one.
 */
export function servedByRouteHandler(tree: RouteTree, path: string): boolean {
  const handlers: string[] = [];
  for (const node of tree.nodes) {
    if (node.conventions.some((c) => c.skippedForFlag === undefined && c.name === "route")) {
      handlers.push(node.urlPath);
    }
  }
  const handler = mostSpecific(path, handlers);
  if (handler < 0) return false;
  return handler > mostSpecific(path, pageUrls(tree));
}

/**
 * Dynamic pages that do not generate their params, split by whether a measurement has answered
 * for them.
 *
 * A segment's params can come from its layout as well as its page: the layout's
 * `generateStaticParams` runs for the segment and every page under it receives the result. Only the
 * files of the page's own segment count. A layout further up generates the params of its own
 * segment, not this one, so the page still renders on demand for every value it was not given.
 *
 * `withdrawn` is what a build already settled: a route it prerendered is one where "this renders
 * on demand instead of being prerendered" is contradicted by the project's own output. `kept` is
 * what a report may still say. With no build every route is kept, which is why a condition reading
 * this stays at the tier of its source reading.
 *
 * One definition, because two would drift: the condition reports `kept` and the contrast counts
 * `withdrawn`, and a rule that decided them separately would eventually disagree with itself.
 */
export type UnprerenderedDynamicPages = {
  readonly kept: readonly RouteNode[];
  readonly withdrawn: readonly RouteNode[];
};

export function dynamicPagesWithoutStaticParams(
  tree: RouteTree,
  hasStaticParams: (conventionFile: string) => boolean,
  isPrerendered: (segment: string) => boolean,
  onlySignals: (pageFile: string) => boolean,
): UnprerenderedDynamicPages {
  const kept: RouteNode[] = [];
  const withdrawn: RouteNode[] = [];
  for (const node of tree.nodes) {
    const isDynamic =
      node.kind === "dynamic" || node.kind === "catch-all" || node.kind === "optional-catch-all";
    if (!isDynamic) continue;
    const page = node.conventions.find(
      (convention) => convention.name === "page" && convention.skippedForFlag === undefined,
    );
    if (page === undefined) continue;
    // A page that only redirects or 404s has no output to prerender for any params.
    if (onlySignals(page.file)) continue;
    const generated = node.conventions.some(
      (convention) =>
        (convention.name === "page" || convention.name === "layout") &&
        convention.skippedForFlag === undefined &&
        hasStaticParams(convention.file),
    );
    if (generated) continue;
    if (isPrerendered(node.directory)) withdrawn.push(node);
    else kept.push(node);
  }
  return { kept, withdrawn };
}
