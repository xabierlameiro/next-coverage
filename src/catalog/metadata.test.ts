import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { fileIn, fixtureContext } from "../../test-support/corpus.js";
import { readNextConfig } from "../collect/config.js";
import { buildGraph } from "../collect/graph.js";
import { EMPTY_JOIN } from "../collect/output.js";
import type { Bundler, ProjectContext } from "../collect/project.js";
import { buildRouteTree } from "../collect/routes.js";
import { scanSources } from "../collect/sources.js";
import { DEFAULT_PAGE_EXTENSIONS, resolved, unresolved } from "../types.js";
import { METADATA_PREDICATES } from "./metadata.js";
import type { PredicateContext } from "./types.js";

const APP_ICONS = "file-conventions/metadata/app-icons";

function project(files: Record<string, string>): PredicateContext {
  const root = mkdtempSync(join(tmpdir(), "next-coverage-meta-"));
  for (const [relativePath, contents] of Object.entries(files)) {
    const full = join(root, relativePath);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, contents);
  }
  const appDirectory = { path: join(root, "app") };
  mkdirSync(appDirectory.path, { recursive: true });
  const context: ProjectContext = {
    root,
    appDirectory,
    installedNext: undefined,
    version: resolved("16.3.0"),
    config: readNextConfig(root),
    declaredPackages: resolved(new Set<string>()),
    bundlers: resolved(new Set<Bundler>(["turbopack"])),
    typeScriptMajor: unresolved("no installed typescript in this fixture"),
    pageExtensions: resolved(DEFAULT_PAGE_EXTENSIONS),
  };
  const sources = scanSources(root);
  return {
    project: context,
    tree: buildRouteTree({
      appDirectory: appDirectory.path,
      pageExtensions: DEFAULT_PAGE_EXTENSIONS,
      isFlagEnabled: () => true,
    }),
    sources,
    graph: buildGraph(sources),
    build: { status: "unresolved", reason: "no build in this test" },
    join: EMPTY_JOIN,
    isFlagEnabled: () => true,
  };
}

const manifestNaming = (...sources: readonly string[]): string =>
  [
    "export default function manifest() {",
    "  return { name: 'x', icons: [",
    sources.map((src) => `    { src: '${src}', sizes: '1x1' },`).join("\n"),
    "  ] };",
    "}",
  ].join("\n");

function verdictOn(context: PredicateContext) {
  const predicate = METADATA_PREDICATES.find((entry) => entry.id === APP_ICONS);
  return predicate?.wouldApply?.(context, undefined as never);
}

describe("a manifest naming an icon nothing provides", () => {
  it("should report a source no file provides", () => {
    const verdict = verdictOn(project({ "app/manifest.ts": manifestNaming("/logo-512.png") }));
    expect(verdict?.matched).toBe(true);
    expect(verdict?.note).toContain("/logo-512.png");
  });

  it("should say nothing about a source served from public", () => {
    // The half a first attempt at this condition got wrong. A manifest's src is a URL, and
    // public/ serves one without any convention being involved.
    const verdict = verdictOn(
      project({
        "app/manifest.ts": manifestNaming("/logo-192.png"),
        "public/logo-192.png": "png",
      }),
    );
    expect(verdict?.matched).toBe(false);
  });

  it("should say nothing about a source the app directory provides", () => {
    const verdict = verdictOn(
      project({ "app/manifest.ts": manifestNaming("/favicon.ico"), "app/favicon.ico": "ico" }),
    );
    expect(verdict?.matched).toBe(false);
  });

  it("should name only the sources nothing provides", () => {
    const verdict = verdictOn(
      project({
        "app/manifest.ts": manifestNaming("/logo-192.png", "/logo-512.png"),
        "public/logo-192.png": "png",
      }),
    );
    expect(verdict?.matched).toBe(true);
    expect(verdict?.note).toContain("/logo-512.png");
    expect(verdict?.note).not.toContain("/logo-192.png");
  });

  /** Each URL and its answer were read off `next build && next start` on Next.js 16.5.3. */
  describe("against the URLs Next.js serves", () => {
    const code = "export default function Icon() { return null; }";
    const several = `export function generateImageMetadata() { return []; }\n${code}`;
    const files = {
      "app/apple-icon.tsx": code,
      "app/icon.tsx": code,
      "app/icon1.tsx": code,
      "app/icon2.tsx": several,
      "app/icon3.png": "png",
      "app/logo.png": "png",
      "app/blog/icon.tsx": code,
      "app/shop/[slug]/icon.tsx": code,
      "app/(marketing)/icon4.png": "png",
      "app/(marketing)/apple-icon.tsx": code,
      "public/p.png": "png",
    };
    const reported = (source: string): boolean | undefined =>
      verdictOn(project({ ...files, "app/manifest.ts": manifestNaming(source) }))?.matched;

    it.each([
      "/apple-icon",
      "/icon",
      "/icon1",
      "/icon2/s",
      "/icon3.png",
      "/icon3.png?v=2",
      "/p.png?v=2",
      "/blog/icon",
      "/shop/shoes/icon",
      "/icon4-yj9kwd.png",
      "/apple-icon-yj9kvg",
    ])("should say nothing about %s", (source) => {
      expect(reported(source)).toBe(false);
    });

    it.each([
      "/gone.png",
      "/logo.png",
      "/icon.tsx",
      "/icon2",
      "/icon3",
      "/icon4.png",
      "/other/icon",
    ])("should report %s", (source) => {
      expect(reported(source)).toBe(true);
    });
  });

  /** Each URL and its answer were read off `next build && next start` on Next.js 16.5.3. */
  describe("against what answers without being a file", () => {
    const get = "export function GET() { return new Response('x'); }";
    const files = {
      "app/icon.tsx": "export default function Icon() { return null; }",
      "app/api/icon/route.ts": get,
      "app/api/img/[name]/route.ts": get,
      "app/files/[...p]/route.ts": get,
      "app/[slug]/page.tsx": "export default function Page() { return null; }",
      "public/p.png": "png",
    };
    const rules = `
      async rewrites() {
        return [
          { source: "/rw/:f", destination: "/:f" },
          { source: "/rwx.png", destination: "/p.png" },
          { source: "/bare.png", destination: "https://example.com/p.png", basePath: false },
        ];
      },
      async redirects() {
        return [{ source: "/red.png", destination: "/p.png", permanent: false }];
      },`;
    const reported = (config: string, source: string): boolean | undefined =>
      verdictOn(
        project({
          ...files,
          "next.config.js": `module.exports = { ${config} };`,
          "app/manifest.ts": manifestNaming(source),
        }),
      )?.matched;

    it.each(["/icon", "/api/icon", "/api/img/a.png", "/files/a/b.png", "/rw/p.png", "/red.png"])(
      "should say nothing about %s without a basePath",
      (source) => {
        expect(reported(rules, source)).toBe(false);
      },
    );

    it.each([
      "/docs/icon",
      "/docs/p.png",
      "/docs/api/icon",
      "/docs/api/img/a.png",
      "/docs/files/a/b.png",
      "/docs/rw/p.png",
      "/docs/rwx.png",
      "/docs/red.png",
      "/bare.png",
    ])("should say nothing about %s under basePath /docs", (source) => {
      expect(reported(`basePath: "/docs", ${rules}`, source)).toBe(false);
    });

    it.each(["/docs/x/gone.png", "/docs/rw/a/b.png", "/docs/bare.png", "/docsp.png"])(
      "should report %s under basePath /docs",
      (source) => {
        expect(reported(`basePath: "/docs", ${rules}`, source)).toBe(true);
      },
    );

    it("should report a prefixed source where no basePath is set", () => {
      expect(reported("", "/docs/p.png")).toBe(true);
    });

    it("should accept any prefix where basePath cannot be read", () => {
      expect(reported("basePath: process.env.BASE", "/docs/p.png")).toBe(false);
      expect(reported("basePath: process.env.BASE", "/docs/x/gone.png")).toBe(true);
    });

    it("should say nothing where the rewrites cannot be read", () => {
      expect(reported("rewrites: makeRewrites()", "/x/gone.png")).toBe(false);
      expect(reported("async rewrites() { return [...(await load())]; }", "/x/gone.png")).toBe(
        false,
      );
    });

    it.each([
      ["/:path*", "/x/gone.png", false],
      ["/cdn/:path*", "/cdn/a/b.png", false],
      ["/cdn/:path*", "/x/gone.png", true],
      ["/:lang(en|es)/logo.png", "/en/logo.png", false],
      ["/:lang(en|es)/logo.png", "/en/gone.png", true],
      ["/img/(.*)", "/img/a/b.png", false],
    ])("should read the pattern %s against %s", (source, icon, missing) => {
      const rewrites = `async rewrites() { return [{ source: "${source}", destination: "/p.png" }]; }`;
      expect(reported(rewrites, icon)).toBe(missing);
    });

    it("should not take a redirect between hosts for something that serves the icon", () => {
      const redirects = `async redirects() {
        return [{
          source: "/:path*",
          has: [{ type: "host", value: "www.example.com" }],
          destination: "https://example.com/:path*",
          permanent: true,
        }];
      }`;
      expect(reported(redirects, "/x/gone.png")).toBe(true);
    });
  });

  it("should cite the manifest as evidence, and name the sources in the note", () => {
    // The file is where a reader looks; the source is what they go and find.
    const verdict = verdictOn(project({ "app/manifest.ts": manifestNaming("/logo-512.png") }));
    expect(verdict?.evidence.some((path) => path.endsWith("manifest.ts"))).toBe(true);
    expect(verdict?.evidence.some((path) => path.includes("logo-512"))).toBe(false);
  });

  it("should skip a source pointing at another host", () => {
    const verdict = verdictOn(
      project({ "app/manifest.ts": manifestNaming("https://cdn.example.com/logo.png") }),
    );
    expect(verdict?.matched).toBe(false);
  });

  it("should report nothing when the project declares no manifest", () => {
    expect(verdictOn(project({ "app/page.tsx": "export default () => null" }))?.matched).toBe(
      false,
    );
  });
});

const OPENGRAPH_IMAGE = "file-conventions/metadata/opengraph-image";

function socialVerdictOn(context: PredicateContext) {
  const predicate = METADATA_PREDICATES.find((entry) => entry.id === OPENGRAPH_IMAGE);
  return predicate?.wouldApply?.(context, undefined as never);
}

/**
 * The convention generates the image and the tag pointing at it from one file. A metadata object
 * naming a path under `public/` is the same two things kept apart, and the vendored project holds
 * both that and the segment where the convention already answers.
 */
describe("a metadata object naming a static social image", () => {
  const verdict = () => socialVerdictOn(fixtureContext("sparse-app"));

  it("should cite the page whose segment holds no convention", () => {
    expect(verdict()?.evidence).toEqual([fileIn("sparse-app", "app", "prensa", "page.tsx")]);
  });

  it("should say nothing about a segment that holds the convention", () => {
    expect(verdict()?.evidence).not.toContain(fileIn("sparse-app", "app", "difusion", "page.tsx"));
  });

  it("should say what generating it buys", () => {
    expect(verdict()?.gain).toContain("one file");
  });
});

describe("a social image read one value at a time", () => {
  const named = (metadata: string, files: Record<string, string> = {}) =>
    socialVerdictOn(
      project({
        "app/pagina/page.tsx": `export const metadata = ${metadata}\nexport default () => null\n`,
        "public/social.png": "png",
        ...files,
      }),
    );

  it("should read an image written as a bare string", () => {
    expect(named("{ openGraph: { images: '/social.png' } }")?.matched).toBe(true);
  });

  it("should read one written as an object carrying a url", () => {
    expect(named("{ openGraph: { images: [{ url: '/social.png' }] } }")?.matched).toBe(true);
  });

  it("should read the twitter container too", () => {
    expect(named("{ twitter: { images: ['/social.png'] } }")?.matched).toBe(true);
  });

  /**
   * A path nothing serves is a different problem, and the manifest entry already reports that one.
   * This condition is about a file that is there and a tag written out beside it by hand.
   */
  it("should say nothing about a path public does not serve", () => {
    expect(named("{ openGraph: { images: ['/ausente.png'] } }")?.matched).toBe(false);
  });

  it("should say nothing about an image assembled from a variable", () => {
    expect(named("{ openGraph: { images: [portada] } }")?.matched).toBe(false);
  });

  it("should say nothing about an absolute URL another host serves", () => {
    expect(
      named("{ openGraph: { images: ['https://cdn.ejemplo.com/social.png'] } }")?.matched,
    ).toBe(false);
  });
});

const ROBOTS = "file-conventions/metadata/robots";
const SITEMAP = "file-conventions/metadata/sitemap";

function bucketOn(id: string, context: PredicateContext) {
  const predicate = METADATA_PREDICATES.find((entry) => entry.id === id);
  const dismissed = predicate?.notApplicable?.(context, undefined as never);
  return {
    dismissed,
    suggested:
      dismissed?.matched === true
        ? undefined
        : predicate?.wouldApply?.(context, undefined as never),
  };
}

/** Two pages, which is what the sitemap condition asks for before it argues anything. */
const TWO_PAGES = {
  "app/page.tsx": "export default function Page() { return null }",
  "app/about/page.tsx": "export default function Page() { return null }",
};

describe("a robots file the project serves without the convention", () => {
  it("should suggest one where nothing answers on the URL", () => {
    const { suggested } = bucketOn(
      ROBOTS,
      project({ "app/sitemap.ts": "export default function s() { return [] }" }),
    );
    expect(suggested?.matched).toBe(true);
  });

  it("should dismiss the entry where public serves the file", () => {
    // The report told a project with a 1.2kB robots.txt announcing five sitemaps that it had none.
    const { dismissed, suggested } = bucketOn(
      ROBOTS,
      project({
        "app/sitemap.ts": "export default function s() { return [] }",
        "public/robots.txt": "User-agent: *\nSitemap: https://ejemplo.com/sitemap.xml\n",
      }),
    );
    expect(dismissed?.matched).toBe(true);
    expect(dismissed?.evidence.some((path) => path.endsWith("robots.txt"))).toBe(true);
    expect(suggested).toBeUndefined();
  });

  it("should dismiss the entry where a route handler answers on the URL", () => {
    // `app/robots.txt/route.ts` is a robots file whatever the tree calls it.
    const { dismissed } = bucketOn(
      ROBOTS,
      project({
        "app/sitemap.ts": "export default function s() { return [] }",
        "app/robots.txt/route.ts": "export function GET() { return new Response('User-agent: *') }",
      }),
    );
    expect(dismissed?.matched).toBe(true);
    expect(dismissed?.evidence.some((path) => path.endsWith("route.ts"))).toBe(true);
  });
});

describe("a sitemap the project serves without the convention", () => {
  it("should suggest one where nothing answers on the URL", () => {
    const { suggested } = bucketOn(SITEMAP, project(TWO_PAGES));
    expect(suggested?.matched).toBe(true);
  });

  it("should dismiss the entry where public serves the file", () => {
    const { dismissed, suggested } = bucketOn(
      SITEMAP,
      project({ ...TWO_PAGES, "public/sitemap.xml": "<urlset/>" }),
    );
    expect(dismissed?.matched).toBe(true);
    expect(suggested).toBeUndefined();
  });

  it("should dismiss the entry where a route handler answers on the URL", () => {
    const { dismissed } = bucketOn(
      SITEMAP,
      project({
        ...TWO_PAGES,
        "app/sitemap.xml/route.ts": "export function GET() { return new Response('<urlset/>') }",
      }),
    );
    expect(dismissed?.matched).toBe(true);
    expect(dismissed?.evidence.some((path) => path.endsWith("route.ts"))).toBe(true);
  });

  it("should say nothing about a handler answering on some other URL", () => {
    // A route handler is not a sitemap because it exists; it is one because of where it answers.
    const { dismissed, suggested } = bucketOn(
      SITEMAP,
      project({
        ...TWO_PAGES,
        "app/api/health/route.ts": "export function GET() { return new Response('ok') }",
      }),
    );
    expect(dismissed?.matched).toBe(false);
    expect(suggested?.matched).toBe(true);
  });
});
