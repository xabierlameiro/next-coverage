import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_PAGE_EXTENSIONS, type Resolved, resolved, unresolved } from "../types.js";
import { buildMetadataInheritance, METADATA_ENTRY } from "./metadata-inheritance.js";
import type { Bundler } from "./project.js";
import { buildRouteTree } from "./routes.js";
import { scanSources } from "./sources.js";

const ENTRIES = new Set([METADATA_ENTRY]);

const TURBOPACK = resolved<ReadonlySet<Bundler>>(new Set<Bundler>(["turbopack"]));

function reportOf(
  files: Record<string, string>,
  entries: ReadonlySet<string> = ENTRIES,
  bundlers: Resolved<ReadonlySet<Bundler>> = TURBOPACK,
) {
  const root = mkdtempSync(join(tmpdir(), "next-coverage-inheritance-"));
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  }
  const tree = buildRouteTree({
    appDirectory: join(root, "app"),
    pageExtensions: DEFAULT_PAGE_EXTENSIONS,
    isFlagEnabled: () => true,
  });
  const report = buildMetadataInheritance(tree, scanSources(root), entries, bundlers);
  const segments = report.findings.flatMap((finding) =>
    finding.segments.map((segment) => ({
      ...segment,
      file: relative(root, segment.file),
      image: relative(root, segment.image),
    })),
  );
  return { ...report, segments };
}

const COMPONENT = "export default function X({ children }) { return children }";
const metadata = (object: string) => `export const metadata = ${object};\n${COMPONENT}`;
const generated = (body: string) =>
  `export async function generateMetadata(props, parent) { ${body} }\n${COMPONENT}`;

/** The layout the probe app was built with: an image for each container. */
const ROOT = metadata(
  "{ openGraph: { siteName: 'S', images: ['/p.png'] }, twitter: { images: ['/t.png'] } }",
);
const underRoot = (page: string, more: Record<string, string> = {}) =>
  reportOf({ "app/layout.jsx": ROOT, "app/blog/page.jsx": page, ...more });

describe("a segment that replaces openGraph", () => {
  // Each row was built and served on 16.2.0 and 16.5.3.
  it.each([
    ["only a title", metadata("{ openGraph: { title: 'b' } }"), true],
    ["the same from generateMetadata", generated("return { openGraph: { title: 'f' } }"), true],
    [
      "a card of its own too",
      metadata("{ openGraph: { title: 'c' }, twitter: { card: 's' } }"),
      false,
    ],
  ])("should lose the inherited image with %s", (_, page, twitterKeepsImage) => {
    expect(underRoot(page).segments).toEqual([
      { file: "app/blog/page.jsx", image: "app/layout.jsx", twitterKeepsImage },
    ]);
  });

  it.each([
    ["no openGraph", metadata("{ title: 'a' }")],
    ["no metadata", COMPONENT],
    ["only a twitter card", metadata("{ twitter: { card: 'summary' } }")],
    ["an image of its own", metadata("{ openGraph: { title: 'd', images: ['/own.png'] } }")],
    ["openGraph null", metadata("{ openGraph: null }")],
    ["an empty list of images", metadata("{ openGraph: { title: 'e', images: [] } }")],
    [
      "the parent's images passed on",
      generated(
        "const images = (await parent).openGraph?.images; return { openGraph: { title: 'g', images } }",
      ),
    ],
  ])("should report nothing with %s", (_, page) => {
    const report = underRoot(page);
    expect(report.segments).toEqual([]);
    expect(report.checked).toBe(1);
  });

  it("should read an object through satisfies, as and a quoted key", () => {
    const page = metadata("({ 'openGraph': { title: 'x' } as const }) satisfies Metadata");
    expect(underRoot(COMPONENT, { "app/x/page.tsx": page }).segments).toHaveLength(1);
  });

  it("should report a file once when one of several returns drops the image", () => {
    const page = generated(
      "if (!props.post) return {}; if (props.draft) return notFound(); return { openGraph: { title: 'x' } }",
    );
    expect(underRoot(page).segments).toHaveLength(1);
  });

  it.each(["{ images: ['/p.png'] }", "make()"])(
    "should leave a page alone where another return holds %s",
    (openGraph) => {
      const page = generated(
        `if (!props.post) return { openGraph: { title: 'x' } }; return { openGraph: ${openGraph} }`,
      );
      expect(underRoot(page).segments).toHaveLength(0);
    },
  );

  it("should not read what a nested function returns", () => {
    const page = generated(
      "const make = () => { return { openGraph: { title: 'x' } } }; return { title: 'y' }",
    );
    expect(underRoot(page).segments).toEqual([]);
  });

  it("should report nothing where no segment above sets an image", () => {
    const report = reportOf({
      "app/layout.jsx": metadata("{ openGraph: { siteName: 'S' } }"),
      "app/blog/page.jsx": metadata("{ openGraph: { title: 'b' } }"),
    });
    expect(report.segments).toEqual([]);
  });

  it("should examine nothing where the release documents no metadata", () => {
    expect(reportOf({ "app/layout.jsx": ROOT }, new Set())).toMatchObject({
      checked: 0,
      unread: [],
    });
  });
});

describe("where the image comes from", () => {
  it("should cite an image file of a segment above", () => {
    const { segments } = underRoot(COMPONENT, {
      "app/docs/opengraph-image.png": "",
      "app/docs/intro/page.jsx": metadata("{ openGraph: { title: 'j' } }"),
    });
    expect(segments).toMatchObject([
      { file: "app/docs/intro/page.jsx", image: "app/docs/opengraph-image.png" },
    ]);
  });

  it("should cite an image file of a route group above", () => {
    const { segments } = underRoot(COMPONENT, {
      "app/(g)/opengraph-image.tsx": COMPONENT,
      "app/(g)/grp/page.jsx": metadata("{ openGraph: { title: 'l' } }"),
    });
    expect(segments).toMatchObject([{ image: "app/(g)/opengraph-image.tsx" }]);
  });

  it("should report nothing where the image file sits beside the page", () => {
    const page = metadata("{ openGraph: { title: 'i' } }");
    expect(underRoot(page, { "app/blog/opengraph-image.png": "" }).segments).toEqual([]);
  });

  it("should say the card keeps an image that a twitter-image file sets", () => {
    const { segments } = reportOf({
      "app/layout.jsx": metadata("{ openGraph: { images: ['/p.png'] } }"),
      "app/w/twitter-image.png": "",
      "app/w/x/page.jsx": metadata("{ openGraph: { title: 'q' } }"),
      "app/y/page.jsx": metadata("{ openGraph: { title: 'q' } }"),
    });
    expect(segments.map((segment) => segment.twitterKeepsImage)).toEqual([true, false]);
  });

  /**
   * kvnpyy/streamly builds with `--webpack`, and its `/login` serves the root image under a layout
   * that replaces `openGraph`. Each row was built on 16.2.0 and 16.5.3.
   */
  const DROPS = metadata("{ openGraph: { title: 'n' } }");
  it.each([
    ["a layout directly below", ["app/one/layout.jsx"], "app/one/page.jsx", true],
    ["a route group directly below", ["app/(g)/layout.jsx"], "app/(g)/a/page.jsx", true],
    ["a layout two levels below", ["app/two/in/layout.jsx"], "app/two/in/page.jsx", false],
    ["a second layout", ["app/a/layout.jsx", "app/a/in/layout.jsx"], "app/a/in/page.jsx", false],
    ["the page itself", ["app/a/page.jsx"], "app/b/page.jsx", false],
  ])(
    "should follow webpack in what it hands from an image file to %s",
    (_, dropping, page, kept) => {
      const files = {
        "app/layout.jsx": COMPONENT,
        "app/opengraph-image.png": "",
        [page]: COMPONENT,
        ...Object.fromEntries(dropping.map((file) => [file, DROPS])),
      };
      const webpack = resolved<ReadonlySet<Bundler>>(new Set<Bundler>(["webpack"]));
      const both = resolved<ReadonlySet<Bundler>>(new Set<Bundler>(["webpack", "turbopack"]));
      expect(reportOf(files).segments).not.toHaveLength(0);
      const unknown = unresolved<ReadonlySet<Bundler>>("no script");
      for (const bundlers of [webpack, both, unknown]) {
        const { segments } = reportOf(files, ENTRIES, bundlers);
        expect(segments.map(({ file }) => file)).toEqual(kept ? [] : dropping.slice(-1));
      }
    },
  );

  it("should report the image a layout's object sets whichever bundler runs", () => {
    const files = {
      "app/layout.jsx": ROOT,
      "app/one/layout.jsx": DROPS,
      "app/one/page.jsx": COMPONENT,
    };
    expect(reportOf(files, ENTRIES, unresolved("no script")).segments).toHaveLength(1);
  });

  it("should report a page whose helper builds an openGraph without images", () => {
    const page = (args: string) =>
      `import { build } from '../../lib/seo'\nexport const metadata = build(${args})\n${COMPONENT}`;
    const { segments } = reportOf({
      "app/layout.jsx": ROOT,
      "app/a/page.jsx": page("{ title: 'a' }"),
      "app/b/page.jsx": page("{ title: 'b', image: '/b.png' }"),
      "lib/seo.js":
        "export const build = ({ title, image }) => ({ title, openGraph: { title, ...(image && { images: [image] }) } })",
    });
    expect(segments.map(({ file }) => file)).toEqual(["app/a/page.jsx"]);
  });

  it("should report a layout once, and none of the pages below it", () => {
    const { segments } = underRoot(COMPONENT, {
      "app/lay/layout.jsx": metadata("{ openGraph: { title: 'h' } }"),
      "app/lay/page.jsx": metadata("{ title: 'h' }"),
      "app/lay/a/page.jsx": metadata("{ openGraph: { title: 'a' } }"),
    });
    expect(segments.map((segment) => segment.file)).toEqual(["app/lay/layout.jsx"]);
  });

  it("should leave a layout alone where every page below sets an image of its own", () => {
    const own = metadata("{ openGraph: { images: ['/own.png'] } }");
    const layout = metadata("{ openGraph: { title: 'tabs' } }");
    const found = generated(
      "if (!props.post) return {}; return { openGraph: { images: ['/a.png'] } }",
    );
    const files = {
      "app/tabs/layout.jsx": layout,
      "app/tabs/a/page.jsx": own,
      "app/tabs/b/layout.jsx": own,
      "app/tabs/b/page.jsx": COMPONENT,
      "app/tabs/c/page.jsx": found,
      "app/tabs/d/opengraph-image.png": "",
      "app/tabs/d/page.jsx": COMPONENT,
    };
    expect(underRoot(COMPONENT, files)).toMatchObject({ segments: [], checked: 1 });
    expect(
      underRoot(COMPONENT, { ...files, "app/tabs/e/page.jsx": COMPONENT }).segments,
    ).toMatchObject([{ file: "app/tabs/layout.jsx" }]);
  });

  it("should not claim a layout loses the image where the page below was not read", () => {
    const report = underRoot(COMPONENT, {
      "app/tabs/layout.jsx": metadata("{ openGraph: { title: 'tabs' } }"),
      "app/tabs/page.jsx": metadata("make()"),
    });
    expect(report).toMatchObject({ segments: [], checked: 0, unread: [{ subject: "openGraph" }] });
  });

  it.each(["{ openGraph: { images: [] } }", "{ openGraph: { images: undefined } }"])(
    "should find nothing to lose under a layout holding %s",
    (object) => {
      const report = reportOf({
        "app/layout.jsx": metadata(object),
        "app/page.jsx": metadata("{ openGraph: { title: 'x' } }"),
      });
      expect(report).toMatchObject({ segments: [], checked: 1 });
    },
  );

  it("should not say what the card keeps under a layout where a page sets its own", () => {
    const { segments } = underRoot(COMPONENT, {
      "app/x/layout.jsx": metadata("{ openGraph: { title: 'x' } }"),
      "app/x/page.jsx": metadata("{ twitter: { card: 'summary' } }"),
    });
    expect(segments).toEqual([{ file: "app/x/layout.jsx", image: "app/layout.jsx" }]);
  });

  it("should not count an image file the metadata beside it overrides", () => {
    const { segments } = underRoot(
      metadata("{ openGraph: { title: 'x' }, twitter: { images: [] } }"),
      {
        "app/blog/twitter-image.png": "",
      },
    );
    expect(segments).toMatchObject([{ twitterKeepsImage: false }]);
  });

  it("should leave a page that only redirects alone, and the layout above it", () => {
    const redirects = `import { redirect } from 'next/navigation';
export const metadata = { openGraph: { title: 'x' } };
export default function X() { redirect('/') }`;
    const { segments } = underRoot(redirects, {
      "app/x/layout.jsx": metadata("{ openGraph: { title: 'x' } }"),
      "app/x/page.jsx": redirects,
    });
    expect(segments).toEqual([]);
  });

  it("should count a page it could not read under a layout it reports", () => {
    const report = underRoot(COMPONENT, {
      "app/x/layout.jsx": metadata("{ openGraph: { title: 'x' } }"),
      "app/x/a/page.jsx": COMPONENT,
      "app/x/b/page.jsx": metadata("make()"),
    });
    expect(report.findings[0]).toMatchObject({ segments: [{}], unread: 1 });
  });

  it("should compare a page against the layout beside it", () => {
    const { segments } = reportOf({
      "app/layout.jsx": ROOT,
      "app/page.jsx": metadata("{ openGraph: { title: 'home' } }"),
    });
    expect(segments).toMatchObject([{ file: "app/page.jsx", image: "app/layout.jsx" }]);
  });

  it("should leave slots and intercepting routes alone", () => {
    const page = metadata("{ openGraph: { title: 'x' } }");
    const { segments } = underRoot(COMPONENT, {
      "app/@modal/page.jsx": page,
      "app/(.)photo/page.jsx": page,
    });
    expect(segments).toEqual([]);
  });
});

describe("metadata that cannot be read", () => {
  it.each([
    ["a spread openGraph", metadata("{ openGraph: { ...shared, title: 'x' } }")],
    ["a spread after it", metadata("{ openGraph: { title: 'x' }, ...shared }")],
    ["a computed key", metadata("{ openGraph: { [key]: 'x' } }")],
    ["an openGraph named elsewhere", metadata("{ openGraph }")],
    [
      "a later assignment",
      `${metadata("{ openGraph: { title: 'x' } }")}\nmetadata.openGraph.images = ['/z.png'];`,
    ],
    ["a helper", metadata("buildMetadata({ title: 'x' })")],
    ["a generateMetadata made by a call", `export const generateMetadata = make();\n${COMPONENT}`],
    ["a re-export", `export { metadata } from './shared';\n${COMPONENT}`],
    ["a returned variable", generated("return result")],
  ])("should claim nothing about %s, and say it was not read", (_, page) => {
    const report = underRoot(page);
    expect(report.segments).toEqual([]);
    expect(report.checked).toBe(0);
    expect(report.unread[0]?.reason).toContain("1 file builds its metadata");
  });

  it("should read an openGraph written after a spread", () => {
    expect(underRoot(metadata("{ ...base, openGraph: { title: 'x' } }")).segments).toHaveLength(1);
  });

  it("should count what it left unread beside what it found", () => {
    const report = underRoot(metadata("{ openGraph: { title: 'x' } }"), {
      "app/other/page.jsx": metadata("make()"),
    });
    expect(report.findings[0]?.unread).toBe(1);
    expect(report.unread).toEqual([]);
  });

  it("should claim nothing below a layout it could not read", () => {
    const report = reportOf({
      "app/layout.jsx": ROOT,
      "app/x/layout.jsx": metadata("make()"),
      "app/x/a/page.jsx": metadata("{ openGraph: { title: 'a' } }"),
    });
    expect(report.segments).toEqual([]);
    expect(report.unread[0]?.reason).toContain("1 file builds its metadata");
  });

  it("should take an image file as set beside a layout it could not read", () => {
    const { segments } = reportOf({
      "app/layout.jsx": `export { metadata } from './shared';\n${COMPONENT}`,
      "app/opengraph-image.png": "",
      "app/a/page.jsx": metadata("{ openGraph: { title: 'a' } }"),
    });
    expect(segments).toMatchObject([{ image: "app/opengraph-image.png" }]);
  });

  it("should not say what the Twitter card keeps where that was not read", () => {
    const { segments } = underRoot(metadata("{ openGraph: { title: 'x' }, twitter: card }"));
    expect(segments).toEqual([{ file: "app/blog/page.jsx", image: "app/layout.jsx" }]);
  });
});
