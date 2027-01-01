/**
 * Reserved App Router file names, split by whether a configuration flag has to be on
 * for Next.js to honour them. Gating lives here so route discovery and the catalog
 * cannot disagree about whether a file counts.
 */
import { dirname, relative, sep } from "node:path";
import { DEFAULT_PAGE_EXTENSIONS, type Resolved } from "../types.js";

export const ROUTE_CONVENTIONS = [
  "layout",
  "page",
  "loading",
  "error",
  "global-error",
  "not-found",
  "template",
  "default",
  "route",
] as const;

export const FLAG_GATED_CONVENTIONS = {
  forbidden: "experimental.authInterrupts",
  unauthorized: "experimental.authInterrupts",
  "global-not-found": "experimental.globalNotFound",
} as const;

/** Metadata files are matched by their own extensions as well as by `pageExtensions`. */
export const METADATA_CONVENTIONS = [
  "sitemap",
  "robots",
  "manifest",
  "icon",
  "apple-icon",
  "opengraph-image",
  "twitter-image",
] as const;

export type RouteConvention = (typeof ROUTE_CONVENTIONS)[number];
export type FlagGatedConvention = keyof typeof FLAG_GATED_CONVENTIONS;
export type MetadataConvention = (typeof METADATA_CONVENTIONS)[number];
export type ConventionName = RouteConvention | FlagGatedConvention | MetadataConvention;

const ALL_CONVENTIONS: readonly string[] = [
  ...ROUTE_CONVENTIONS,
  ...Object.keys(FLAG_GATED_CONVENTIONS),
  ...METADATA_CONVENTIONS,
];

/**
 * The extensions a metadata file may have when it is a file and not code, as Next.js lists them in
 * `lib/metadata/is-metadata-route`. Any extension used to count, so a `sitemap.txt` was a
 * convention here and nothing to the framework.
 */
const STATIC_METADATA_EXTENSIONS: Readonly<Record<MetadataConvention, readonly string[]>> = {
  sitemap: ["xml"],
  robots: ["txt"],
  manifest: ["webmanifest", "json"],
  icon: ["ico", "jpg", "jpeg", "png", "svg"],
  "apple-icon": ["jpg", "jpeg", "png"],
  "opengraph-image": ["jpg", "jpeg", "png", "gif"],
  "twitter-image": ["jpg", "jpeg", "png", "gif"],
};

/** Whether a metadata file is the asset itself, rather than code that generates it. */
export function isStaticMetadataFile(name: MetadataConvention, file: string): boolean {
  return STATIC_METADATA_EXTENSIONS[name].includes(file.slice(file.lastIndexOf(".") + 1));
}

/** The image conventions take one digit after the name, so a segment can hold `icon1` and `icon2`. */
const NUMBERED_CONVENTIONS: readonly string[] = [
  "icon",
  "apple-icon",
  "opengraph-image",
  "twitter-image",
];

export function isConventionName(name: string): name is ConventionName {
  return ALL_CONVENTIONS.includes(name);
}

function isMetadataConvention(name: ConventionName): name is MetadataConvention {
  return (METADATA_CONVENTIONS as readonly string[]).includes(name);
}

function conventionNamedBy(base: string): ConventionName | undefined {
  if (isConventionName(base)) return base;
  const unnumbered = base.replace(/\d$/, "");
  return NUMBERED_CONVENTIONS.includes(unnumbered) && isConventionName(unnumbered)
    ? unnumbered
    : undefined;
}

function extensionsOf(name: ConventionName, pageExtensions: readonly string[]): readonly string[] {
  return isMetadataConvention(name)
    ? [...STATIC_METADATA_EXTENSIONS[name], ...pageExtensions]
    : pageExtensions;
}

export function requiredFlagFor(name: ConventionName): string | undefined {
  return name in FLAG_GATED_CONVENTIONS
    ? FLAG_GATED_CONVENTIONS[name as FlagGatedConvention]
    : undefined;
}

/**
 * Matched case-sensitively on purpose: Next.js will not pick up `Page.tsx`, so
 * neither do we. A name that differs only in casing is reported as a near-miss
 * instead of being silently accepted or silently dropped.
 */
export function conventionOf(
  fileName: string,
  pageExtensions: readonly string[],
): { name: ConventionName; casingMismatch: boolean } | undefined {
  const lastDot = fileName.lastIndexOf(".");
  if (lastDot <= 0) return undefined;
  const base = fileName.slice(0, lastDot);
  const extension = fileName.slice(lastDot + 1);

  const exact = conventionNamedBy(base);
  if (exact !== undefined) {
    return extensionsOf(exact, pageExtensions).includes(extension)
      ? { name: exact, casingMismatch: false }
      : undefined;
  }

  const lowered = conventionNamedBy(base.toLowerCase());
  if (lowered !== undefined && extensionsOf(lowered, pageExtensions).includes(extension)) {
    return { name: lowered, casingMismatch: true };
  }
  return undefined;
}

/**
 * The page extensions as a plain list, falling back to the documented default where the project's
 * own value could not be read. The same fallback route tree construction applies, kept here rather
 * than shared so that this module answers the question without its callers each deciding.
 */
function extensionsOrDefault(pageExtensions: Resolved<readonly string[]>): readonly string[] {
  return pageExtensions.status === "resolved" ? pageExtensions.value : DEFAULT_PAGE_EXTENSIONS;
}

/**
 * The directory, as segments under the project root, where Next.js reads the files it loads on its
 * own: the parent of the app directory, so `src` when the app is `src/app`. `next build` takes it
 * as `join(pagesDir || appDir, '..')`, and `pages` and `app` must share a parent, so the app
 * directory alone decides it.
 */
export type ConventionLevel = readonly string[];

export function conventionLevel(root: string, appDirectory: string): ConventionLevel {
  const parent = relative(root, dirname(appDirectory));
  return parent === "" ? [] : parent.split(sep);
}

/** The other place a project puts these files: `src` beside a root app, the root beside `src/app`. */
function otherLevel(level: ConventionLevel): ConventionLevel {
  return level.length === 0 ? ["src"] : [];
}

/** The files Next.js loads from the convention level, outside the route tree. */
export type EntryFileKind = "proxy" | "middleware" | "instrumentation";

const ENTRY_FILE_KINDS: readonly EntryFileKind[] = ["proxy", "middleware", "instrumentation"];

/**
 * Whether Turbopack reads the file of this kind when it sits off the convention level. Measured on
 * 16.5.2, building and starting a project with the file at the root beside `src/app`, and in `src`
 * beside a root `app`: webpack reads none of the three there, and Turbopack runs the middleware and
 * the instrumentation hook but not the proxy. The pages place all three beside the app directory.
 */
const TURBOPACK_READS_OFF_LEVEL: Readonly<Record<EntryFileKind, boolean>> = {
  proxy: false,
  middleware: true,
  instrumentation: true,
};

function candidatesOf(
  kind: EntryFileKind,
  pageExtensions: Resolved<readonly string[]>,
  level: ConventionLevel,
): readonly (readonly string[])[] {
  return extensionsOrDefault(pageExtensions).map((extension) => [...level, `${kind}.${extension}`]);
}

/**
 * Where a proxy file may sit, as path segments so a consumer joins them against the project root:
 * the convention level, and only there, since neither bundler reads a proxy anywhere else.
 *
 * Derived from the extensions the project resolves rather than named in advance, because Next.js
 * builds the same candidates by iterating `pageExtensions`: a list written here would be a second
 * opinion about what a proxy is called. It was one — four names ending in `.ts` and `.js` — and a
 * project whose proxy was a `.tsx` file was reported as having none at all.
 *
 * Here for the reason this module exists: the catalog reports the convention as present or absent
 * from exactly these names, and a constraint that resolved a proxy differently could say a project
 * has none on the same run the report files the convention under Used. Every reader takes the
 * candidates from here, so that cannot happen through one of them being updated and not the others.
 */
export function proxyFiles(
  pageExtensions: Resolved<readonly string[]>,
  level: ConventionLevel,
): readonly (readonly string[])[] {
  return candidatesOf("proxy", pageExtensions, level);
}

/**
 * The files of one kind Next.js runs: those at the convention level, and, where the project builds
 * with Turbopack, those off it that Turbopack reads anyway.
 */
export function entryFilesOf(
  kind: EntryFileKind,
  pageExtensions: Resolved<readonly string[]>,
  level: ConventionLevel,
  turbopack: boolean,
): readonly (readonly string[])[] {
  return [
    ...candidatesOf(kind, pageExtensions, level),
    ...(turbopack && TURBOPACK_READS_OFF_LEVEL[kind]
      ? candidatesOf(kind, pageExtensions, otherLevel(level))
      : []),
  ];
}

/**
 * The files Next.js loads on its own, outside the route tree: the proxy, the name it replaced, and
 * the instrumentation hook. Derived like `proxyFiles` and for its reason.
 *
 * Read by selections asking whether the framework runs a file at all. A candidate the project does
 * not have costs nothing there, and one missing from this list would drop what it imports.
 */
export function rootEntryFiles(
  pageExtensions: Resolved<readonly string[]>,
  level: ConventionLevel,
  turbopack: boolean,
): readonly (readonly string[])[] {
  return ENTRY_FILE_KINDS.flatMap((kind) => entryFilesOf(kind, pageExtensions, level, turbopack));
}

/** A candidate off the convention level, with whether Turbopack reads it there. */
export type OffLevelCandidate = {
  readonly kind: EntryFileKind;
  readonly segments: readonly string[];
  readonly readByTurbopack: boolean;
};

export function offLevelEntryFiles(
  pageExtensions: Resolved<readonly string[]>,
  level: ConventionLevel,
): readonly OffLevelCandidate[] {
  return ENTRY_FILE_KINDS.flatMap((kind) =>
    candidatesOf(kind, pageExtensions, otherLevel(level)).map((segments) => ({
      kind,
      segments,
      readByTurbopack: TURBOPACK_READS_OFF_LEVEL[kind],
    })),
  );
}

/** What every reader of these files needs to know about a project to resolve them the same way. */
export type EntryPlacement = {
  readonly root: string;
  readonly pageExtensions: Resolved<readonly string[]>;
  readonly level: ConventionLevel;
  readonly turbopack: boolean;
};

export function placementOf(project: {
  readonly root: string;
  readonly appDirectory: { readonly path: string };
  readonly pageExtensions: Resolved<readonly string[]>;
  readonly bundlers: Resolved<ReadonlySet<string>>;
}): EntryPlacement {
  return {
    root: project.root,
    pageExtensions: project.pageExtensions,
    level: conventionLevel(project.root, project.appDirectory.path),
    turbopack: buildsWithTurbopack(project.bundlers),
  };
}

/** Whether Turbopack is the one bundler the project's scripts run, so webpack never reads it. */
export function onlyTurbopack(bundlers: Resolved<ReadonlySet<string>>): boolean {
  return (
    buildsWithTurbopack(bundlers) && bundlers.status === "resolved" && bundlers.value.size === 1
  );
}

/** Whether the project's scripts build with Turbopack, which is what reads some files off level. */
export function buildsWithTurbopack(bundlers: Resolved<ReadonlySet<string>>): boolean {
  return bundlers.status === "resolved" && bundlers.value.has("turbopack");
}
