import type { UnawaitedFile, UnawaitedPropFinding } from "./constraints.js";
import type { ConventionName } from "./conventions.js";
import type { RouteNode, RouteTree } from "./routes.js";
import type { SourceIndex } from "./sources.js";
import type { RequestProp, UnawaitedRead } from "./unawaited-props.js";

const OPENGRAPH_ENTRY = "file-conventions/metadata/opengraph-image";
const ICONS_ENTRY = "file-conventions/metadata/app-icons";

/** What a file of each convention is handed, and the page documenting it. */
type Receives = {
  readonly entry: string;
  readonly exports: readonly string[] | "methods";
  readonly props: readonly RequestProp[];
};

const WITH_METADATA = ["default", "generateMetadata", "generateViewport"];
const image = (entry: string): Receives => ({ entry, exports: ["default"], props: ["params"] });

/** Only a page is handed `searchParams`. Elsewhere it is missing, and reading off it throws. */
const RECEIVES: Readonly<Partial<Record<ConventionName, Receives>>> = {
  page: {
    entry: "file-conventions/page",
    exports: WITH_METADATA,
    props: ["params", "searchParams"],
  },
  layout: { entry: "file-conventions/layout", exports: WITH_METADATA, props: ["params"] },
  default: { entry: "file-conventions/default", exports: ["default"], props: ["params"] },
  route: { entry: "file-conventions/route", exports: "methods", props: ["params"] },
  "opengraph-image": image(OPENGRAPH_ENTRY),
  "twitter-image": image(OPENGRAPH_ENTRY),
  icon: image(ICONS_ENTRY),
  "apple-icon": image(ICONS_ENTRY),
};

function isHandedTo(receives: Receives, read: UnawaitedRead): boolean {
  if (!receives.props.includes(read.prop)) return false;
  return receives.exports === "methods"
    ? !WITH_METADATA.includes(read.exported)
    : receives.exports.includes(read.exported);
}

/**
 * Route props read as if they were plain objects.
 *
 * Next.js passes `params` and `searchParams` as promises, and a promise has no member of theirs:
 * each read is `undefined`, the response is a 200 and only `next dev` logs it. Built and served on 16.2.0
 * and 16.5.3 for pages, layouts, client pages, route handlers and `generateMetadata`, and on 16.5.3
 * for the image files and `generateViewport`.
 */
export function buildRequestProps(
  tree: RouteTree,
  sources: SourceIndex,
  entries: ReadonlySet<string>,
): { readonly findings: readonly UnawaitedPropFinding[]; readonly checked: number } {
  const byEntry = new Map<string, UnawaitedFile[]>();
  const walk = (node: RouteNode): void => {
    for (const { name, file, skippedForFlag } of node.conventions) {
      const receives = RECEIVES[name];
      if (receives === undefined || skippedForFlag !== undefined) continue;
      if (!entries.has(receives.entry)) continue;
      const reads = (sources.byPath.get(file)?.unawaitedReads ?? [])
        .filter((read) => isHandedTo(receives, read))
        .map(({ prop, member, line }) => ({ prop, member, line }))
        // One function exported under two methods, or two reads on a line, is one thing to fix.
        .filter(
          (read, index, all) =>
            all.findIndex(
              ({ prop, member, line }) =>
                prop === read.prop && member === read.member && line === read.line,
            ) === index,
        )
        .sort((a, b) => a.line - b.line);
      if (reads.length === 0) continue;
      const files = byEntry.get(receives.entry) ?? [];
      files.push({ file, reads });
      byEntry.set(receives.entry, files);
    }
    for (const child of node.children) walk(child);
  };
  walk(tree.root);
  return {
    findings: [...byEntry].map(([entry, files]) => ({
      kind: "unawaited-prop",
      entry,
      files: files.sort((a, b) => (a.file < b.file ? -1 : 1)),
    })),
    checked: entries.has("file-conventions/page") ? 1 : 0,
  };
}
