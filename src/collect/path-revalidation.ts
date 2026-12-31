import { basename } from "node:path";
import type { ConventionName } from "./conventions.js";
import type { Declaration } from "./ledger.js";
import { type RouteNode, type RouteTree, routableUrls, routeMatcher } from "./routes.js";
import { callsResolvedTo, type SourceFileRecord, type SourceIndex } from "./sources.js";

/** A `revalidatePath` call whose arguments were both read. */
export type PathCall = {
  readonly file: string;
  readonly path: string;
  /** Absent where the call passes none. */
  readonly type?: string;
  /** The functions the call sits in, outermost first. */
  readonly within: readonly number[];
};

type Suggestion = { readonly path: string; readonly type?: string };

/** One page or route handler, with what Next.js tags its render with. */
type Route = {
  readonly file: string;
  readonly isPage: boolean;
  /** The path of its directory as it is written on disk, route groups and slots included. */
  readonly path: string;
  readonly url: string;
  readonly layouts: readonly string[];
  readonly tags: ReadonlySet<string>;
  /** Under a slot or an intercepting route, whose URL is not one a reader would mean. */
  readonly aside: boolean;
};

type Directory = { readonly path: string; readonly url: string; readonly isGroup: boolean };

function activeFile(node: RouteNode, name: ConventionName): string | undefined {
  return node.conventions.find(
    (convention) => convention.name === name && convention.skippedForFlag === undefined,
  )?.file;
}

function tagOf(path: string, type: string): string {
  return path === "/" ? `/${type}` : `${path}/${type}`;
}

function below(path: string, child: RouteNode): string {
  return path === "/" ? `/${child.dirName}` : `${path}/${child.dirName}`;
}

/**
 * Every page and route handler with the tags `server/lib/implicit-tags` gives it: its own path on
 * disk plus `/page` or `/route`, and each directory above it plus `/layout`, whether or not a layout
 * file sits there.
 */
function routesOf(tree: RouteTree): {
  readonly routes: readonly Route[];
  readonly directories: readonly Directory[];
} {
  const routes: Route[] = [];
  const directories: Directory[] = [];
  const walk = (
    node: RouteNode,
    path: string,
    above: { readonly layouts: readonly string[]; readonly tags: readonly string[] },
    isAside: boolean,
  ): void => {
    const layout = activeFile(node, "layout");
    const layouts = layout === undefined ? above.layouts : [...above.layouts, layout];
    const tags = [...above.tags, tagOf(path, "layout")];
    const aside = isAside || node.kind === "slot" || node.kind === "intercepting";
    if (!aside) directories.push({ path, url: node.urlPath, isGroup: node.kind === "group" });
    for (const name of ["page", "route"] as const) {
      const file = activeFile(node, name);
      if (file === undefined) continue;
      routes.push({
        file,
        isPage: name === "page",
        path,
        url: node.urlPath,
        layouts,
        tags: new Set([...tags, tagOf(path, name)]),
        aside,
      });
    }
    for (const child of node.children) {
      walk(child, below(path, child), { layouts, tags }, aside);
    }
  };
  walk(tree.root, "/", { layouts: [], tags: [] }, false);
  return { routes, directories };
}

/**
 * What each metadata convention answers on, after the name of its file. An image keeps its extension
 * where the file is the image, takes a hash under a route group, and an id where it generates several.
 */
const IMAGE_URL = "(?:-\\w+)?(?:\\.\\w+)?(?:/[^/]+)?";
const METADATA_URLS: Readonly<Partial<Record<ConventionName, string>>> = {
  sitemap: "(?:\\.xml|/[^/]+)",
  robots: "\\.txt",
  manifest: "\\.(?:webmanifest|json)",
  icon: IMAGE_URL,
  "apple-icon": IMAGE_URL,
  "opengraph-image": IMAGE_URL,
  "twitter-image": IMAGE_URL,
};

function metadataUrls(node: RouteNode): readonly RegExp[] {
  return node.conventions.flatMap(({ name, file }) => {
    const rest = METADATA_URLS[name];
    if (rest === undefined) return [];
    const segment = node.urlPath === "/" ? "" : routeMatcher(node.urlPath).source.slice(1, -3);
    const base = basename(file).split(".")[0];
    return [new RegExp(`^${segment}/${base}${rest}(?:/route)?/?$`)];
  });
}

/** The metadata files, which are routes of their own and carry the layouts above them. */
function metadataRoutes(tree: RouteTree): {
  readonly urls: readonly RegExp[];
  readonly tags: ReadonlySet<string>;
} {
  const urls: RegExp[] = [];
  const tags = new Set<string>();
  const walk = (node: RouteNode, path: string, above: readonly string[]): void => {
    const own = [...above, tagOf(path, "layout")];
    const found = metadataUrls(node);
    urls.push(...found);
    if (found.length > 0) for (const tag of own) tags.add(tag);
    for (const child of node.children) walk(child, below(path, child), own);
  };
  walk(tree.root, "/", []);
  return { urls, tags };
}

/** Next.js tags a path with its non-ASCII characters escaped, so either spelling is the same one. */
function decoded(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/** Whether a path holds a dynamic segment. Brackets are kept out of the name so it reads in one pass. */
export function isPattern(path: string): boolean {
  return /\[[^/[\]]+\]/.test(path);
}

function withoutTrailingSlash(path: string): string {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

/**
 * The files whose own source has the page rendered on every request, so that a missed revalidation
 * leaves nothing stale.
 */
function rendersPerRequest(sources: SourceIndex): (file: string) => boolean {
  const readers = new Set(
    ["cookies", "headers"].flatMap((name) =>
      callsResolvedTo(sources, "next/headers", name).map(({ file }) => file.path),
    ),
  );
  return (file) =>
    readers.has(file) ||
    sources.byPath.get(file)?.exportedLiterals.get("dynamic") === "force-dynamic";
}

function asksToBeCached(page: SourceFileRecord | undefined): boolean {
  return (
    page !== undefined &&
    (page.exportsPositiveRevalidate ||
      page.exportedNames.includes("generateStaticParams") ||
      page.cacheScopes.some(({ directive }) => /^use cache(?!: private)/.test(directive)))
  );
}

/**
 * The calls that match nothing the app serves, read the way Next.js looks them up.
 *
 * With a type, the path is compared with the app directory as it is on disk, so leaving a route
 * group out matches nothing; without one, with the URL that was rendered, so a pattern matches
 * nothing. Neither says so, save a warning at run time for a pattern without a type. Built and
 * called on 16.2.0 and 16.5.3.
 */
export function unmatchedPaths(
  calls: readonly PathCall[],
  tree: RouteTree,
  sources: SourceIndex,
): readonly Declaration[] {
  if (calls.length === 0) return [];
  const { routes, directories } = routesOf(tree);
  const metadata = metadataRoutes(tree);
  const tags = new Set([...routes.flatMap((route) => [...route.tags]), ...metadata.tags]);
  const served = [...routableUrls(tree).map(routeMatcher), ...metadata.urls, /^\/favicon\.ico$/];
  const keyOf = ({ path, type }: PathCall): string => {
    const plain = withoutTrailingSlash(path);
    return type === undefined ? plain : tagOf(plain, type);
  };
  const matches = (call: PathCall): boolean => {
    if (tags.has(decoded(keyOf(call)))) return true;
    if (call.type !== undefined || isPattern(call.path)) return false;
    // The home page is tagged as `/` and as `/index`, and expiring either expires both.
    const path = call.path === "/index" ? "/" : decoded(call.path);
    return served.some((url) => url.test(path));
  };

  /** The routes a call that matches nothing was meant for, and how to write each of them. */
  const meant = (
    call: PathCall,
  ): { readonly routes: readonly Route[]; readonly wouldMatch: readonly Suggestion[] } => {
    const path = withoutTrailingSlash(call.path);
    if (!path.startsWith("/")) {
      const slashed = { ...call, path: `/${path}` };
      // A dynamic segment would answer `/*` as it would any other text, and nobody means that.
      if (path.includes("*") || !matches(slashed)) return { routes: [], wouldMatch: [] };
      const { type } = call;
      return {
        routes: routes.filter(
          (route) =>
            route.tags.has(keyOf(slashed)) || (type === undefined && route.url === slashed.path),
        ),
        wouldMatch: [{ path: slashed.path, ...(type === undefined ? {} : { type }) }],
      };
    }
    if (call.type === "layout") {
      const found = directories.filter(
        (directory) =>
          !directory.isGroup &&
          directory.url === path &&
          routes.some((route) => route.tags.has(tagOf(directory.path, "layout"))),
      );
      return {
        routes: routes.filter((route) =>
          found.some((directory) => route.tags.has(tagOf(directory.path, "layout"))),
        ),
        wouldMatch: found.map((directory) => ({ path: directory.path, type: "layout" })),
      };
    }
    const pages = routes.filter((route) => route.isPage && !route.aside);
    if (isPattern(path)) {
      const found = pages.filter((page) => page.url === path || page.path === path);
      return {
        routes: found,
        wouldMatch: found.map((page) => ({ path: page.path, type: "page" })),
      };
    }
    // Written as a URL, with a type it should not carry or with a group in it.
    const onDisk = pages.filter((page) => page.path === path && !isPattern(page.url));
    if (onDisk.length > 0) {
      return { routes: onDisk, wouldMatch: onDisk.map((page) => ({ path: page.url })) };
    }
    const exact = pages.filter((page) => page.url === path);
    const found =
      exact.length > 0 ? exact : pages.filter((page) => routeMatcher(page.url).test(path));
    return { routes: found, wouldMatch: found.length > 0 ? [{ path }] : [] };
  };

  const matching = calls.filter(matches);
  const isDynamic = rendersPerRequest(sources);
  const handlers = new Set(routes.filter((route) => !route.isPage).map((route) => route.file));
  const found = new Map<string, Declaration & { readonly files: string[] }>();

  for (const call of calls) {
    if (matches(call)) continue;
    const { routes: meantFor, wouldMatch } = meant(call);
    const beside = matching.filter((other) => {
      const innermost = other.within.at(-1);
      return (
        other.file === call.file &&
        (innermost === undefined ? call.within.length === 0 : call.within.includes(innermost))
      );
    });
    const isCovered = (route: Route): boolean =>
      beside.some((other) => {
        if (route.tags.has(keyOf(other))) return true;
        const path = withoutTrailingSlash(other.path);
        return (
          other.type === undefined &&
          (path === route.url || path === withoutTrailingSlash(call.path))
        );
      });
    if (beside.some((other) => keyOf(other) === "/layout")) continue;
    if (meantFor.length > 0 && meantFor.every(isCovered)) continue;

    const leavesStale =
      handlers.has(call.file) ||
      meantFor.some(
        (route) =>
          asksToBeCached(sources.byPath.get(route.file)) &&
          ![route.file, ...route.layouts].some(isDynamic),
      );
    const level = leavesStale ? "warning" : "note";
    const key = JSON.stringify([call.path, call.type, level]);
    const known = found.get(key);
    if (known !== undefined) {
      if (!known.files.includes(call.file)) known.files.push(call.file);
      continue;
    }
    found.set(key, {
      value: call.path,
      files: [call.file],
      ...(call.type === undefined ? {} : { type: call.type }),
      level,
      ...(wouldMatch.length === 0 ? {} : { wouldMatch }),
    });
  }
  return [...found.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, declaration]) => ({ ...declaration, files: declaration.files.sort() }));
}
