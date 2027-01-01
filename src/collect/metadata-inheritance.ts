import type { Resolved } from "../types.js";
import type { LostImage, MetadataImageLostFinding, UnreadReading } from "./constraints.js";
import type { ConventionName } from "./conventions.js";
import type { MetadataObject } from "./metadata-objects.js";
import { createMetadataReader } from "./metadata-values.js";
import type { Bundler } from "./project.js";
import type { RouteNode, RouteTree } from "./routes.js";
import type { SourceIndex } from "./sources.js";

export const METADATA_ENTRY = "functions/generate-metadata";

/**
 * The image in force at a segment: the file that sets it, `none`, or the file deciding it where its
 * metadata could not be read.
 */
type InForce = { readonly file: string } | { readonly undecidedIn: string } | "none";

type Inherited = { readonly openGraph: InForce; readonly twitter: InForce };

const UNREAD: MetadataObject = { openGraph: "unread", twitter: "unread" };

function activeFile(node: RouteNode, name: ConventionName): string | undefined {
  return node.conventions.find(
    (convention) => convention.name === name && convention.skippedForFlag === undefined,
  )?.file;
}

/**
 * What one container holds at a file, over every object its metadata can settle on. `imageFile` is
 * the image file of its own segment, which Next.js applies unless the metadata writes `images`.
 */
function after(
  objects: readonly MetadataObject[],
  container: keyof MetadataObject,
  inherited: InForce,
  file: string,
  imageFile: string | undefined,
): InForce {
  const beside = imageFile === undefined ? undefined : { file: imageFile };
  const outcomes = objects.map((object): InForce => {
    switch (object[container]) {
      case "absent":
        return beside ?? inherited;
      case "with-images":
        return { file };
      case "unread":
        // Whatever the metadata says, an image is set: its own, or the file's where it names none.
        return beside ?? { undecidedIn: file };
      case "emptied":
        return "none";
      default:
        return beside ?? "none";
    }
  });
  const [first = beside ?? inherited, ...rest] = outcomes;
  const key = (outcome: InForce): string => JSON.stringify(outcome);
  return rest.every((other) => key(other) === key(first)) ? first : { undecidedIn: file };
}

/** What happens below a layout that dropped the image. */
type Below = {
  /** Whether a page is left without one. */
  lost: boolean;
  /** Whether a file sets a Twitter card of its own, so that the layout's is not the one served. */
  ownTwitter: boolean;
  readonly unread: Set<string>;
};

/**
 * Segments whose own `openGraph` drops the image an ancestor set.
 *
 * Next.js merges the metadata of a route shallowly, so a nested `openGraph` replaces the whole
 * object above it. Built and served on 16.2.0 and 16.5.3, both bundlers: a page adding only
 * `openGraph.title` loses `og:image`, whether the image came from the layout's object or from an
 * `opengraph-image` file in a segment above, and nothing is logged. An image file in the declaring
 * segment itself is still served.
 *
 * Webpack serves one more: it hands the image file of a directory to the segments directly below it
 * as well, so a layout there keeps the image Turbopack drops. Built on both versions, route groups
 * included. That layout is reported only where every build is known to run Turbopack.
 *
 * A layout is one of them only where a page below it is left without an image. One whose every page
 * declares its own loses nothing anybody is served.
 *
 * Slots and intercepting routes are left out: how their metadata merges was not probed.
 */
export function buildMetadataInheritance(
  tree: RouteTree,
  sources: SourceIndex,
  entries: ReadonlySet<string>,
  bundlers: Resolved<ReadonlySet<Bundler>>,
): {
  readonly findings: readonly MetadataImageLostFinding[];
  readonly checked: number;
  readonly unread: readonly UnreadReading[];
} {
  if (!entries.has(METADATA_ENTRY)) return { findings: [], checked: 0, unread: [] };

  const handsDown = bundlers.status !== "resolved" || bundlers.value.has("webpack");
  const segments: LostImage[] = [];
  const unreadFiles = new Set<string>();
  // A file the scan does not hold, such as an MDX page, may export metadata nobody read.
  const follow = createMetadataReader(sources);
  const followed = new Map<string, readonly MetadataObject[]>();
  const metadataOf = (file: string): readonly MetadataObject[] => {
    const written = sources.byPath.get(file)?.metadataObjects ?? [UNREAD];
    if (written.every((object) => object.openGraph !== "unread")) return written;
    const known = followed.get(file) ?? follow(file) ?? written;
    followed.set(file, known);
    return known.some((object) => object.openGraph === "unread") ? written : known;
  };

  const onlySignals = (file: string) => sources.byPath.get(file)?.defaultExportOnlySignals ?? false;

  const survey = (node: RouteNode, below: Below, isTop = true): void => {
    if (node.kind === "slot" || node.kind === "intercepting") return;
    if (activeFile(node, "opengraph-image") !== undefined) return;
    const staysLost = (file: string): boolean => {
      const objects = metadataOf(file);
      const states = objects.map((object) => object.openGraph);
      if (states.includes("unread")) below.unread.add(file);
      if (objects.some((object) => object.twitter !== "absent")) below.ownTwitter = true;
      // One return that inherits beside another that sets an image is the path of a missing record.
      return states.includes("without-images") || states.every((state) => state === "absent");
    };
    const layout = activeFile(node, "layout");
    const page = activeFile(node, "page");
    if (!isTop) {
      if (activeFile(node, "twitter-image") !== undefined) below.ownTwitter = true;
      if (layout !== undefined && !staysLost(layout)) return;
    }
    if (page !== undefined && !onlySignals(page) && staysLost(page)) below.lost = true;
    for (const child of node.children) survey(child, below, false);
  };

  const compare = (
    file: string,
    inherited: Inherited,
    node: RouteNode,
    role: "layout" | "page",
    imageFile: (name: ConventionName) => string | undefined,
  ): void => {
    const { openGraph } = inherited;
    if (openGraph === "none" || imageFile("opengraph-image") !== undefined) return;
    const objects = metadataOf(file);
    const dropping = objects.filter((object) => object.openGraph === "without-images");
    // A page that sets an image on one path and not on another has its fallback in the second: an
    // expired link, a missing record. Vulptik/pixb is one.
    const mayHoldOne = objects.some(
      ({ openGraph }) => openGraph === "unread" || openGraph === "with-images",
    );
    if (dropping.length === 0 || mayHoldOne) {
      if (objects.some((object) => object.openGraph === "unread")) unreadFiles.add(file);
      return;
    }
    const below: Below = { lost: false, ownTwitter: false, unread: new Set() };
    if (role === "layout") {
      survey(node, below);
      for (const unreadFile of below.unread) unreadFiles.add(unreadFile);
      if (!below.lost) return;
    }
    if ("undecidedIn" in openGraph) {
      unreadFiles.add(openGraph.undecidedIn);
      return;
    }
    // With no image of its own, the Twitter card falls back to the Open Graph one, which is gone.
    const twitter = below.ownTwitter
      ? undefined
      : after(dropping, "twitter", inherited.twitter, file, imageFile("twitter-image"));
    segments.push({
      file,
      image: openGraph.file,
      ...(twitter === undefined || (twitter !== "none" && "undecidedIn" in twitter)
        ? {}
        : { twitterKeepsImage: twitter !== "none" }),
    });
  };

  const walk = (node: RouteNode, above: Inherited, parent?: RouteNode): void => {
    if (node.kind === "slot" || node.kind === "intercepting") return;
    const layout = activeFile(node, "layout");
    const page = activeFile(node, "page");
    const own = (name: ConventionName) => activeFile(node, name);
    const ownOrHanded = (name: ConventionName) =>
      own(name) ?? (handsDown && parent !== undefined ? activeFile(parent, name) : undefined);
    if (layout !== undefined) compare(layout, above, node, "layout", ownOrHanded);
    const objects = layout === undefined ? [] : metadataOf(layout);
    const settled = (container: keyof MetadataObject, name: ConventionName): InForce =>
      after(objects, container, above[container], layout ?? "", ownOrHanded(name));
    const below: Inherited = {
      openGraph: settled("openGraph", "opengraph-image"),
      twitter: settled("twitter", "twitter-image"),
    };
    // A page that only redirects or answers 404 serves no card.
    if (page !== undefined && !onlySignals(page)) compare(page, below, node, "page", own);
    for (const child of node.children) walk(child, below, node);
  };
  walk(tree.root, { openGraph: "none", twitter: "none" });

  const unread = unreadFiles.size;
  if (segments.length > 0) {
    segments.sort((a, b) => (a.file < b.file ? -1 : 1));
    return {
      findings: [{ kind: "metadata-image-lost", entry: METADATA_ENTRY, segments, unread }],
      checked: 1,
      unread: [],
    };
  }
  if (unread === 0) return { findings: [], checked: 1, unread: [] };
  const files = unread === 1 ? "1 file builds its" : `${unread} files build their`;
  return {
    findings: [],
    checked: 0,
    unread: [
      {
        subject: "openGraph",
        reason: `${files} metadata in a form this does not read, so whether the inherited social image is lost there is not known`,
      },
    ],
  };
}
