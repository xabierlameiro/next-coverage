import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { parse as parseYaml } from "yaml";
import type { InstalledNext } from "./project.js";

/** Where the package ships its documentation. */
const DOCS_ROOT = join("dist", "docs");

/**
 * The directories leading from the docs root to the App Router API reference, by identity: each
 * is matched with its ordering prefix stripped. Through 16.4 they ship as `01-app/03-api-reference`,
 * from 16.5 as `app/api-reference`; a release that renumbers them needs no edit here.
 */
const API_REFERENCE_SEGMENTS = ["app", "api-reference"] as const;

/** Domains the API reference is organised into, after numeric prefixes are stripped. */
export const DOMAINS = [
  "directives",
  "components",
  "file-conventions",
  "functions",
  "config",
  "cli",
  "adapters",
  /** Pages sitting at the reference root with no domain directory, such as edge and turbopack. */
  "reference",
] as const;

export type Domain = (typeof DOMAINS)[number];

/**
 * Domains that document how to extend or operate Next.js rather than something a project
 * adopts: writing a deployment adapter, the command line, and the runtime overview pages whose
 * adoptable settings live on their own pages. No predicate will ever answer for them, so
 * counting them as our coverage gap reports a debt that can never be paid.
 *
 * Classification is by domain rather than by page id on purpose. A list of ids would need an
 * edit every release, which is the hand-maintained list this tool exists not to have.
 */
const NON_ADOPTABLE_DOMAINS: ReadonlySet<string> = new Set(["adapters", "cli", "reference"]);

/**
 * An unknown domain counts as adoptable. A directory a later version adds then surfaces as this
 * tool's own gap instead of being excluded unseen, which is the direction the report already
 * errs in.
 */
export function isAdoptableDomain(domain: Domain | "unknown"): boolean {
  return !NON_ADOPTABLE_DOMAINS.has(domain);
}

export type SurfaceEntry = {
  /** Stable id: the doc path with numeric ordering prefixes stripped, e.g. `functions/cacheTag`. */
  readonly id: string;
  /** First-level directory, never the immediate parent, so nested pages keep their domain. */
  readonly domain: Domain | "unknown";
  readonly title: string;
  /** API dependency edges Vercel already declares. Recorded now, consumed by later changes. */
  readonly relatedLinks: readonly string[];
  readonly docPath: string;
  /**
   * The same page relative to the bundled API reference root, as shipped:
   * `04-functions/generate-metadata.md`. A reader holding the installed package can open it
   * without the site, and it is the fact the public address below is derived from.
   */
  readonly docRelativePath: string;
  /**
   * Where the public site documents the same page. Derived from the id under a fixed base,
   * never fetched and never verified: the site is a convenience, the bundled page is the truth.
   */
  readonly docUrl: string;
  /** True when frontmatter could not be parsed and the entry was derived from its path alone. */
  readonly frontmatterFailed: boolean;
  /**
   * Lifecycle status the page declares, as written: `legacy`, `experimental`, `canary` and
   * others. Absent when the page declares none, which means an ordinary API rather than an
   * unknown one. Only `legacy` is acted on; the rest are carried and ignored.
   */
  readonly status?: string;
  /**
   * What the page says about the API being deprecated, present only where its title marks it so:
   * `preferredRegion (deprecated)` from 16.4. The text is the page's own "Deprecated" callout, with
   * link targets dropped. Keyed on the title rather than the callout, because a callout can be
   * about one part of a page — `generate-metadata` carries one — and the title is about all of it.
   */
  readonly deprecation?: string;
  /**
   * Whether the page documents an API a project can adopt. False for pages about extending or
   * operating Next.js. Governs counting only: a non-adoptable entry is still derived, still
   * addressable, and still joins an authored predicate if one names it.
   */
  readonly adoptable: boolean;
};

export type SurfaceDerivation =
  | {
      readonly status: "available";
      readonly referenceRoot: string;
      readonly entries: readonly SurfaceEntry[];
    }
  | { readonly status: "unavailable"; readonly reason: string };

/** `04-functions` -> `functions`. Ordering prefixes are presentation, not identity. */
function stripOrderPrefix(segment: string): string {
  return segment.replace(/^\d+-/, "");
}

/**
 * The public site's App Router reference. The site has one, and a project cannot want another,
 * so it is a constant rather than configuration.
 */
export const DOCS_BASE = "https://nextjs.org/docs/app/api-reference/";

/**
 * The public address of a derived page. The id already carries the spec's rule — every ordering
 * prefix and the extension stripped — so the address is a formatting of it, not a lookup: a
 * table keyed by id would need maintaining per release, which is what deriving the surface
 * exists to avoid.
 */
export function docUrlOf(id: string): string {
  return `${DOCS_BASE}${id}`;
}

function safeReadDir(dir: string) {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

type ReferenceRoot =
  | { readonly kind: "found"; readonly path: string }
  | { readonly kind: "missing" }
  | { readonly kind: "ambiguous"; readonly candidates: readonly string[] };

/**
 * Follows the reference segments down from the docs root. More than one directory answering to a
 * segment is refused rather than resolved: no layout ships two, so picking one would be a guess.
 */
function locateReference(
  docsRoot: string,
  path: readonly string[] = API_REFERENCE_SEGMENTS,
): ReferenceRoot {
  let current = docsRoot;
  for (const segment of path) {
    const matches = safeReadDir(current)
      .filter((entry) => entry.isDirectory() && stripOrderPrefix(entry.name) === segment)
      .map((entry) => entry.name)
      // Code-unit order, so the reason reads the same on every machine.
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    if (matches.length === 0) return { kind: "missing" };
    if (matches.length > 1) {
      return {
        kind: "ambiguous",
        candidates: matches.map((name) =>
          relative(docsRoot, join(current, name)).split(sep).join("/"),
        ),
      };
    }
    current = join(current, matches[0] as string);
  }
  return { kind: "found", path: current };
}

function walkMarkdown(dir: string, found: string[]): void {
  for (const entry of safeReadDir(dir)) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkMarkdown(full, found);
      continue;
    }
    if (entry.isFile() && entry.name.endsWith(".md")) found.push(full);
  }
}

type Frontmatter = { title?: unknown; version?: unknown; related?: { links?: unknown } };

type ReadFrontmatter = {
  title?: string;
  status?: string;
  deprecation?: string;
  links: string[];
  failed: boolean;
};

function readFrontmatter(path: string): ReadFrontmatter {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return { links: [], failed: true };
  }
  if (!raw.startsWith("---")) return { links: [], failed: true };
  const end = raw.indexOf("\n---", 3);
  if (end === -1) return { links: [], failed: true };

  let parsed: Frontmatter;
  try {
    parsed = parseYaml(raw.slice(3, end)) as Frontmatter;
  } catch {
    return { links: [], failed: true };
  }
  if (!parsed || typeof parsed !== "object") return { links: [], failed: true };

  const title = typeof parsed.title === "string" ? parsed.title : undefined;
  const deprecation =
    title !== undefined && DEPRECATED_IN_TITLE.test(title) ? deprecationOf(raw) : undefined;
  // Kept as written. Mapping it onto a vocabulary of our own would lose a value a later
  // version introduces, and would invite reading `canary` as absent from the release.
  const status = typeof parsed.version === "string" ? parsed.version : undefined;
  const rawLinks = parsed.related?.links;
  const links = Array.isArray(rawLinks)
    ? rawLinks.filter((l): l is string => typeof l === "string")
    : [];
  return {
    links,
    failed: false,
    ...(title === undefined ? {} : { title }),
    ...(status === undefined ? {} : { status }),
    ...(deprecation === undefined ? {} : { deprecation }),
  };
}

const DEPRECATED_IN_TITLE = /\(deprecated\)/i;

/** The page's "Deprecated" callout as plain text, or what the title says where there is none. */
function deprecationOf(raw: string): string {
  const callout = /^> \*\*Deprecated:?\*\*:?\s*(.+)$/im.exec(raw)?.[1];
  if (callout === undefined) return "its documentation marks it deprecated";
  return callout.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").trim();
}

function toDomain(segment: string): Domain | "unknown" {
  return (DOMAINS as readonly string[]).includes(segment) ? (segment as Domain) : "unknown";
}

/**
 * Derives the API surface from the docs bundled with the installed Next.js.
 * The surface is version-specific by construction: nothing is carried over from
 * another release, so an API absent here can never be suggested.
 */
/**
 * Whether the documentation that shipped with the installed package still states something, on the
 * page an entry was derived from.
 *
 * A claim resting on an instruction the framework gives has to travel with the release that gives
 * it: a version that rewords or withdraws the sentence should take the finding with it rather than
 * leave this repository asserting it. An unreadable page answers no, because a claim nobody can
 * check is not one worth making.
 */
export function documentsInstruction(docPath: string, instruction: string): boolean {
  try {
    return readFileSync(docPath, "utf8").includes(instruction);
  } catch {
    return false;
  }
}

/** An option an upgrade guide says a release removed, with what the guide says to do instead. */
export type RemovedOption = {
  /** The configuration path, as the guide writes it: `experimental.lockDistDir`. */
  readonly option: string;
  /** The release the guide names as removing it. */
  readonly removedIn: string;
  /** The guide's migration cell, in its own words. */
  readonly migration: string;
};

const UPGRADING_SEGMENTS = ["app", "guides", "upgrading"] as const;

/**
 * Options the upgrade guides that shipped with the installed package list as removed.
 *
 * Read from the guides' tables rather than named here: a row is an option in backticks, a version
 * history cell saying "removed in X.Y.Z" and a migration cell, and a release that removes another
 * option adds a row. 16.4 lists `viewTransition` and `appNewScrollHandler`, 16.5 adds
 * `lockDistDir`. A guide that is missing or unreadable answers none, so nothing is claimed.
 */
export function readRemovedOptions(installed: InstalledNext | undefined): readonly RemovedOption[] {
  if (installed === undefined) return [];
  const located = locateReference(join(installed.realPath, DOCS_ROOT), UPGRADING_SEGMENTS);
  if (located.kind !== "found") return [];

  const found = new Map<string, RemovedOption>();
  const guides = safeReadDir(located.path)
    .filter((entry) => entry.isFile() && /^version-\d+\.md$/.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const guide of guides) {
    let text: string;
    try {
      text = readFileSync(join(located.path, guide), "utf8");
    } catch {
      continue;
    }
    for (const line of text.split("\n")) {
      if (!line.startsWith("|")) continue;
      const cells = line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim());
      const option = /^`([A-Za-z][\w.]*)`$/.exec(cells[0] ?? "")?.[1];
      const removedIn = cells
        .map((cell) => /\bremoved in (\d+\.\d+\.\d+)/i.exec(cell)?.[1])
        .find((version) => version !== undefined);
      const migration = cells.at(-1);
      if (option === undefined || removedIn === undefined || migration === undefined) continue;
      if (cells.length < 3) continue;
      found.set(option, { option, removedIn, migration });
    }
  }
  return [...found.values()];
}

export function deriveSurface(installed: InstalledNext | undefined): SurfaceDerivation {
  if (!installed) {
    return { status: "unavailable", reason: "no installed next package was found" };
  }

  const located = locateReference(join(installed.realPath, DOCS_ROOT));
  if (located.kind === "ambiguous") {
    return {
      status: "unavailable",
      reason:
        `bundled documentation of Next.js ${installed.version} holds more than one ` +
        `API reference candidate under ${DOCS_ROOT}: ${located.candidates.join(", ")}`,
    };
  }

  const referenceRoot = located.kind === "found" ? located.path : undefined;
  const files: string[] = [];
  if (referenceRoot !== undefined) walkMarkdown(referenceRoot, files);

  if (referenceRoot === undefined || files.length === 0) {
    return {
      status: "unavailable",
      reason:
        `bundled documentation not found at ${DOCS_ROOT}/${API_REFERENCE_SEGMENTS.join("/")}, ` +
        `ordering prefixes ignored; Next.js ${installed.version} predates it or the layout moved`,
    };
  }

  const entries: SurfaceEntry[] = [];
  for (const docPath of files) {
    const segments = relative(referenceRoot, docPath).split(sep);
    const fileName = segments[segments.length - 1];
    if (fileName === undefined || fileName === "index.md") continue;

    const normalised = segments.map(stripOrderPrefix);
    const last = normalised[normalised.length - 1];
    if (last === undefined) continue;
    normalised[normalised.length - 1] = last.replace(/\.md$/, "");

    const frontmatter = readFrontmatter(docPath);
    const id = normalised.join("/");
    // A page with no directory above it documents the reference itself, not a domain.
    const domain: Domain | "unknown" =
      normalised.length === 1 ? "reference" : toDomain(normalised[0] ?? "");

    entries.push({
      id,
      domain,
      title: frontmatter.title ?? (normalised[normalised.length - 1] as string),
      relatedLinks: frontmatter.links,
      docPath,
      docRelativePath: segments.join("/"),
      docUrl: docUrlOf(id),
      frontmatterFailed: frontmatter.failed,
      adoptable: isAdoptableDomain(domain),
      ...(frontmatter.status === undefined ? {} : { status: frontmatter.status }),
      ...(frontmatter.deprecation === undefined ? {} : { deprecation: frontmatter.deprecation }),
    });
  }

  // Sorted here so nothing downstream depends on filesystem enumeration order.
  // Compared by code unit, never with localeCompare: collation varies with the host's
  // ICU data and locale, which would make output non-deterministic across machines.
  entries.sort((a, b) => {
    if (a.domain !== b.domain) return a.domain < b.domain ? -1 : 1;
    if (a.id === b.id) return 0;
    return a.id < b.id ? -1 : 1;
  });

  return { status: "available", referenceRoot, entries };
}
