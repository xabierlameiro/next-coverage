import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_PAGE_EXTENSIONS, resolved, unresolved } from "../types.js";
import { buildLedger } from "./ledger.js";
import type { Bundler } from "./project.js";
import { buildRouteTree } from "./routes.js";
import { scanSources } from "./sources.js";

const PAGE = "export default function P() { return null }\n";
const IMPORT = "import { revalidatePath } from 'next/cache'\n";
const calling = (body: string) => `${IMPORT}export function save() { ${body} }\n`;

function ledgerOf(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "next-coverage-paths-"));
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  }
  const appDirectory = join(root, "app");
  const tree = buildRouteTree({
    appDirectory,
    pageExtensions: DEFAULT_PAGE_EXTENSIONS,
    isFlagEnabled: () => true,
  });
  const ledger = buildLedger(scanSources(root), tree, {
    root,
    appDirectory: { path: appDirectory },
    installedNext: undefined,
    version: resolved("16.5.3"),
    config: undefined,
    declaredPackages: unresolved("no manifest"),
    bundlers: resolved(new Set<Bundler>(["turbopack"])),
    typeScriptMajor: unresolved("no typescript"),
    pageExtensions: resolved(DEFAULT_PAGE_EXTENSIONS),
  });
  return {
    unresolved: ledger.unresolved,
    paths: ledger.unmatchedPaths.map((found) => ({
      ...found,
      files: found.files.map((file) => relative(root, file)),
    })),
  };
}

const unmatched = (routes: Record<string, string>, body: string) =>
  ledgerOf({ ...routes, "lib/actions.ts": calling(body) }).paths;

describe("what a revalidatePath call matches", () => {
  /** The app the calls were made against on 16.2.0 and 16.5.3. */
  const APP = {
    "app/(front)/[locale]/news/page.tsx": PAGE,
    "app/(front)/about/page.tsx": PAGE,
    "app/plainp/page.tsx": PAGE,
    "app/sitemap.ts": PAGE,
    "app/api/feed/route.ts": "export function GET() {}\n",
    "app/shop/@side/page.tsx": PAGE,
  };

  it.each([
    "'/en/news'",
    "'/en/news/'",
    "'/(front)/[locale]/news', 'page'",
    "'/(front)/[locale]/news/', 'page'",
    "'/(front)/[locale]', 'layout'",
    "'/(front)', 'layout'",
    "'/about'",
    "'/(front)/about', 'page'",
    "'/plainp', 'layout'",
    "'/plainp', ''",
    "'/', 'layout'",
    "'/sitemap.xml'",
    "'/api/feed'",
    "'/api', 'layout'",
    "'/shop/@side', 'page'",
  ])("should report nothing for revalidatePath(%s)", (args) => {
    expect(unmatched(APP, `revalidatePath(${args})`)).toEqual([]);
  });

  it.each([
    ["'/[locale]/news', 'page'", { path: "/(front)/[locale]/news", type: "page" }],
    ["'/[locale]/news'", { path: "/(front)/[locale]/news", type: "page" }],
    ["'/(front)/[locale]/news'", { path: "/(front)/[locale]/news", type: "page" }],
    ["'/[locale]', 'layout'", { path: "/(front)/[locale]", type: "layout" }],
    ["'/about', 'page'", { path: "/about" }],
    ["'/en/news', 'page'", { path: "/en/news" }],
    ["'/(front)/about'", { path: "/about" }],
    ["'en/news'", { path: "/en/news" }],
    ["'(front)/[locale]/news', 'page'", { path: "/(front)/[locale]/news", type: "page" }],
    ["'/en', 'layout'", undefined],
    ["'/news'", undefined],
    ["'*'", undefined],
    ["'/plainp', 'path'", { path: "/plainp" }],
  ])("should report revalidatePath(%s), and the spelling that matches", (args, spelling) => {
    const [found, ...rest] = unmatched(APP, `revalidatePath(${args})`);
    expect(rest).toEqual([]);
    expect(found?.files).toEqual(["lib/actions.ts"]);
    expect(found?.wouldMatch).toEqual(spelling === undefined ? undefined : [spelling]);
  });

  it("should not suggest a slash before a wildcard, which a dynamic segment would answer", () => {
    const [found] = unmatched({ "app/[lang]/page.tsx": PAGE }, "revalidatePath('*')");
    expect(found?.wouldMatch).toBeUndefined();
  });

  it("should name a layout by the directory that carries it, not by the groups inside", () => {
    const routes = { "app/(dash)/league/(tabs)/a/page.tsx": PAGE };
    expect(unmatched(routes, "revalidatePath('/league', 'layout')")[0]?.wouldMatch).toEqual([
      { path: "/(dash)/league", type: "layout" },
    ]);
  });

  it.each([
    ["app/page.tsx", "'/index'"],
    ["app/icon.png", "'/icon.png'"],
    ["app/icon1.tsx", "'/icon1'"],
    ["app/favicon.ico", "'/favicon.ico'"],
    ["app/shop/[id]/opengraph-image.tsx", "'/shop/1/opengraph-image'"],
    ["app/(g)/opengraph-image.png", "'/opengraph-image-yj9kvg.png'"],
    ["app/shop/sitemap.ts", "'/shop/sitemap/0.xml'"],
    ["app/blog/sitemap.ts", "'/blog', 'layout'"],
    ["app/café/page.tsx", "'/caf%C3%A9'"],
    ["app/café/page.tsx", "'/café', 'page'"],
  ])("should take %s as served at revalidatePath(%s)", (file, args) => {
    expect(unmatched({ [file]: PAGE }, `revalidatePath(${args})`)).toEqual([]);
  });

  it("should report an image path no file answers", () => {
    const calls = "revalidatePath('/icon2.png'); revalidatePath('/robots')";
    expect(unmatched({ "app/icon.png": "", "app/robots.ts": PAGE }, calls)).toHaveLength(2);
  });

  it("should count a type it cannot read and report nothing", () => {
    const { paths, unresolved: unread } = ledgerOf({
      ...APP,
      "lib/actions.ts": `${IMPORT}export const save = (type) => revalidatePath('/blog', type)\n`,
    });
    expect(paths).toEqual([]);
    expect(unread).toBe(1);
  });

  it("should gather the files making the same call", () => {
    const body = calling("revalidatePath('*')");
    const { paths } = ledgerOf({ ...APP, "lib/a.ts": body, "lib/b.ts": body });
    expect(paths).toMatchObject([{ value: "*", files: ["lib/a.ts", "lib/b.ts"] }]);
  });
});

describe("a broader call beside one that matches nothing", () => {
  const APP = { "app/(site)/docs/[slug]/page.tsx": PAGE, "app/(site)/faq/page.tsx": PAGE };
  const MISS = "revalidatePath('/docs/[slug]', 'page')";

  it.each([
    ["the whole app", `revalidatePath('/', 'layout'); revalidatePath('*'); ${MISS}`],
    ["a layout above the page", `revalidatePath('/(site)/docs', 'layout'); ${MISS}`],
    ["the page itself", `revalidatePath('/(site)/docs/[slug]', 'page'); ${MISS}`],
    ["the same URL without a type", "revalidatePath('/faq'); revalidatePath('/faq', 'page')"],
    ["one made around a callback", `revalidatePath('/', 'layout'); ids.forEach(() => { ${MISS} })`],
  ])("should silence it with %s", (_, body) => {
    expect(unmatched(APP, body)).toEqual([]);
  });

  it("should not be silenced by one page of the many it names", () => {
    expect(unmatched(APP, `revalidatePath('/docs/a'); ${MISS}`)).toHaveLength(1);
  });

  it("should not be silenced by a call in another function", () => {
    const other = `${calling(MISS)}export function all() { revalidatePath('/', 'layout') }\n`;
    expect(ledgerOf({ ...APP, "lib/actions.ts": other }).paths).toHaveLength(1);
  });
});

describe("how much a missed revalidation matters", () => {
  const MISS = "revalidatePath('/blog/[slug]', 'page')";
  const levelWith = (page: string, more: Record<string, string> = {}) =>
    unmatched({ "app/(home)/blog/[slug]/page.tsx": page, ...more }, MISS)[0]?.level;

  it("should warn from a route handler", () => {
    const { paths } = ledgerOf({ "app/api/hook/route.ts": calling("revalidatePath('*')") });
    expect(paths).toMatchObject([{ value: "*", level: "warning" }]);
  });

  it.each([
    ["a positive revalidate", `export const revalidate = 60 * 60\n${PAGE}`],
    ["generateStaticParams", `export function generateStaticParams() { return [] }\n${PAGE}`],
    ["a cache scope", "export default async function P() { 'use cache'; return null }\n"],
  ])("should warn where the page has %s", (_, page) => {
    expect(levelWith(page)).toBe("warning");
  });

  it.each([
    ["nothing", PAGE],
    ["revalidate set to zero", `export const revalidate = 0\n${PAGE}`],
    ["a private cache scope", "export default async function P() { 'use cache: private' }\n"],
    [
      "a read of the cookies",
      `import { cookies } from 'next/headers'\nexport const revalidate = 60\nexport default async function P() { await cookies() }\n`,
    ],
  ])("should only note it where the page has %s", (_, page) => {
    expect(levelWith(page)).toBe("note");
  });

  it("should only note it under a layout that renders per request", () => {
    const layout = `export const dynamic = 'force-dynamic'\n${PAGE}`;
    const page = `export const revalidate = 60\n${PAGE}`;
    expect(levelWith(page, { "app/(home)/layout.tsx": layout })).toBe("note");
  });
});
