import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureContext } from "../../test-support/corpus.js";
import { DEFAULT_PAGE_EXTENSIONS, resolved, unresolved } from "../types.js";
import { readFlagList, readNextConfig } from "./config.js";
import { buildLedger, type Ledger } from "./ledger.js";
import type { Bundler } from "./project.js";
import { discoverProject, type ProjectContext } from "./project.js";
import { buildRouteTree, type RouteTree } from "./routes.js";
import { scanSources } from "./sources.js";

function ledgerOf(files: Record<string, string>): Ledger {
  const root = mkdtempSync(join(tmpdir(), "next-coverage-ledger-"));
  for (const [relativePath, contents] of Object.entries(files)) {
    const full = join(root, relativePath);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, contents);
  }
  const appDirectory = join(root, "app");
  mkdirSync(appDirectory, { recursive: true });
  const tree: RouteTree = buildRouteTree({
    appDirectory,
    pageExtensions: DEFAULT_PAGE_EXTENSIONS,
    isFlagEnabled: () => true,
  });
  // No manifest and no config: the package cross-check has nothing to say about these, which
  // keeps these cases about cache tags alone.
  const project: ProjectContext = {
    root,
    appDirectory: { path: appDirectory },
    installedNext: undefined,
    version: resolved("16.3.0"),
    config: undefined,
    declaredPackages: unresolved("no manifest in this synthetic project"),
    bundlers: resolved(new Set<Bundler>(["turbopack"])),
    typeScriptMajor: unresolved("no installed typescript in this fixture"),
    pageExtensions: resolved(DEFAULT_PAGE_EXTENSIONS),
  };
  return buildLedger(scanSources(root), tree, project);
}

const values = (declarations: Ledger["orphanTags"]) => declarations.map((d) => d.value);

const PRODUCE = "import { cacheTag } from 'next/cache'\nexport const a = () => cacheTag('x')\n";
const CONSUME =
  "import { revalidateTag } from 'next/cache'\nexport const b = () => revalidateTag('x')\n";

describe("tag matching", () => {
  it("should report a tag nothing invalidates", () => {
    expect(values(ledgerOf({ "app/a.ts": PRODUCE }).orphanTags)).toEqual(["x"]);
  });

  it("should report an invalidation of a tag nothing produces", () => {
    expect(values(ledgerOf({ "app/b.ts": CONSUME }).phantomTags)).toEqual(["x"]);
  });

  it("should report nothing when both sides exist in different files", () => {
    const ledger = ledgerOf({ "app/a.ts": PRODUCE, "app/b.ts": CONSUME });
    expect(ledger.orphanTags).toEqual([]);
    expect(ledger.phantomTags).toEqual([]);
  });

  it("should read every tag a single call produces", () => {
    const ledger = ledgerOf({
      "app/a.ts":
        "import { cacheTag } from 'next/cache'\nexport const a = () => cacheTag('x', 'y')\n",
      "app/b.ts":
        "import { revalidateTag } from 'next/cache'\nexport const b = () => revalidateTag('y', 'max')\n",
    });
    expect(values(ledger.orphanTags)).toEqual(["x"]);
    // The second argument of an invalidation is a profile, and stays unread as a tag.
    expect(ledger.phantomTags).toEqual([]);
  });

  it("should count the computed tag written beside a literal one", () => {
    const ledger = ledgerOf({
      "app/a.ts":
        "import { cacheTag } from 'next/cache'\nexport const a = (id) => cacheTag('x', id)\n",
    });
    expect(values(ledger.orphanTags)).toEqual(["x"]);
    expect(ledger.unresolved).toBe(1);
  });

  /**
   * brianlovin/briOS invalidates every tag through `for (const tag of config.tags) revalidateTag(tag)`,
   * and the eleven tags it produces were reported as invalidated by nobody.
   */
  it("should not report a tag as invalidated by nobody where an invalidation is passed a variable", () => {
    const ledger = ledgerOf({
      "app/a.ts": PRODUCE,
      "app/b.ts":
        "import { revalidateTag } from 'next/cache'\nexport const b = (tags) => { for (const tag of tags) revalidateTag(tag) }\n",
    });
    expect(ledger.orphanTags).toEqual([]);
    expect(ledger.withheldTags).toBe(1);
  });

  it("should not report an invalidation as naming nothing where a tag is produced from a variable", () => {
    const ledger = ledgerOf({
      "app/a.ts": "import { cacheTag } from 'next/cache'\nexport const a = (id) => cacheTag(id)\n",
      "app/b.ts": CONSUME,
    });
    expect(ledger.phantomTags).toEqual([]);
    expect(ledger.withheldTags).toBe(1);
  });

  it("should still report the other side where only one side holds a variable", () => {
    // A variable among the producers says nothing about whether a literal one is invalidated.
    const ledger = ledgerOf({
      "app/a.ts":
        "import { cacheTag } from 'next/cache'\nexport const a = (id) => cacheTag('x', id)\n",
    });
    expect(values(ledger.orphanTags)).toEqual(["x"]);
    expect(ledger.withheldTags).toBe(0);
  });

  /**
   * CaliCastle/cali.so invalidates through `revalidateTag(PUBLIC_PHOTO_SELECTION_CACHE_TAG)`, a
   * constant another of its files exports, and that one unread call withheld its real orphan.
   */
  it("should read an invalidation that passes a constant another file exports", () => {
    const ledger = ledgerOf({
      "app/a.ts":
        "import { cacheTag } from 'next/cache'\nexport const a = () => { cacheTag('x'); cacheTag('y') }\n",
      "app/tags.ts": "export const TAG = 'y'\n",
      "app/b.ts":
        "import { revalidateTag } from 'next/cache'\nimport { TAG } from './tags'\nexport const b = () => revalidateTag(TAG)\n",
    });
    expect(values(ledger.orphanTags)).toEqual(["x"]);
    expect(ledger.withheldTags).toBe(0);
    expect(ledger.unresolved).toBe(0);
  });

  it("should read a tag produced from a constant another file exports", () => {
    const ledger = ledgerOf({
      "app/tags.ts": "export const TAG = 'x'\n",
      "app/a.ts":
        "import { cacheTag } from 'next/cache'\nimport { TAG } from './tags'\nexport const a = () => cacheTag(TAG)\n",
      "app/b.ts": CONSUME,
    });
    expect(ledger.orphanTags).toEqual([]);
    expect(ledger.phantomTags).toEqual([]);
  });

  it("should keep an imported name unread where the module does not settle it", () => {
    const ledger = ledgerOf({
      "app/a.ts": PRODUCE,
      "app/tags.ts": "export let TAG = 'x'\n",
      "app/b.ts":
        "import { revalidateTag } from 'next/cache'\nimport { TAG } from './tags'\nexport const b = () => revalidateTag(TAG)\n",
    });
    expect(ledger.orphanTags).toEqual([]);
    expect(ledger.withheldTags).toBe(1);
  });

  it("should accept updateTag as an invalidation", () => {
    const ledger = ledgerOf({
      "app/a.ts": PRODUCE,
      "app/b.ts": "import { updateTag } from 'next/cache'\nexport const b = () => updateTag('x')\n",
    });
    expect(ledger.orphanTags).toEqual([]);
  });

  it("should treat a tagged fetch as producing the tag", () => {
    const ledger = ledgerOf({
      "app/a.ts": "export const a = () => fetch('/x', { next: { tags: ['x'] } })\n",
      "app/b.ts": CONSUME,
    });
    expect(ledger.phantomTags).toEqual([]);
    expect(ledger.orphanTags).toEqual([]);
  });

  /** vomatt/vomatt-web: a client of its own around `fetch`, and options kept in a constant. */
  it.each([
    ["a wrapper", "export const a = () => publicFetch('/x', { next: { tags: ['x'] } })\n"],
    ["a constant", "const OPTIONS = { next: { revalidate: 30, tags: ['x'] } } as RequestInit\n"],
  ])("should read the tags of fetch options handed to %s", (_, source) => {
    const ledger = ledgerOf({ "app/a.ts": source, "app/b.ts": CONSUME });
    expect(ledger.phantomTags).toEqual([]);
    expect(ledger.orphanTags).toEqual([]);
  });

  it("should not take the options a test expects for a tag the project produces", () => {
    const ledger = ledgerOf({
      "app/a.test.ts": "expect(f).toHaveBeenCalledWith('/x', { next: { tags: ['x'] } })\n",
      "app/b.ts": CONSUME,
    });
    expect(values(ledger.phantomTags)).toEqual(["x"]);
  });

  it.each([
    "{ next: { revalidate: 1, tags } }",
    "{ next: { ...init.next } }",
    "{ next: { tags: own } }",
    "{ next: init.next }",
    "{ next }",
  ])("should withhold the tags no fetch carries where one is written %s", (options) => {
    const ledger = ledgerOf({
      "app/a.ts": `export const a = (init, tags, next, own) => fetch('/x', ${options})\n`,
      "app/b.ts": CONSUME,
    });
    expect(ledger.phantomTags).toEqual([]);
    expect(ledger.withheldTags).toBe(1);
  });

  it("should take no tag from a property that only shares the name", () => {
    const ledger = ledgerOf({
      "app/a.ts":
        "export const a = { next: { page: 2 }, tags: ['x'] }\nexport const b = { next: 3 }\n",
      "app/b.ts": CONSUME,
    });
    expect(values(ledger.phantomTags)).toEqual(["x"]);
    expect(ledger.withheldTags).toBe(0);
  });

  it("should treat the deprecated cache helper's tags as producing them", () => {
    const ledger = ledgerOf({
      "app/a.ts":
        "import { unstable_cache } from 'next/cache'\nexport const a = unstable_cache(f, ['k'], { tags: ['x'] })\n",
      "app/b.ts": CONSUME,
    });
    expect(ledger.phantomTags).toEqual([]);
    expect(ledger.orphanTags).toEqual([]);
  });

  it("should report a tag the deprecated helper produces and nothing invalidates", () => {
    const ledger = ledgerOf({
      "app/a.ts":
        "import { unstable_cache } from 'next/cache'\nexport const a = unstable_cache(f, ['k'], { tags: ['x'] })\n",
    });
    expect(values(ledger.orphanTags)).toEqual(["x"]);
  });

  it("should count nothing for a helper call that carries no options", () => {
    const ledger = ledgerOf({
      "app/a.ts":
        "import { unstable_cache } from 'next/cache'\nexport const a = unstable_cache(f, ['k'])\n",
    });
    expect(ledger.unresolved).toBe(0);
    expect(ledger.orphanTags).toEqual([]);
  });

  it("should follow an aliased import", () => {
    const ledger = ledgerOf({
      "app/a.ts": "import { cacheTag as tag } from 'next/cache'\nexport const a = () => tag('x')\n",
      "app/b.ts": CONSUME,
    });
    expect(ledger.orphanTags).toEqual([]);
  });

  /**
   * `next/cache` re-exports cacheTag from `next/dist/server/use-cache/cache-tag`, and real
   * projects import the inner path — aurorascharff/next16-commerce tags four components that
   * way. Reading only the documented spelling reported the tag as invalidated by nobody, which
   * states something false about the project rather than reading less of it.
   */
  it("should count a tag produced through the path next/cache re-exports from", () => {
    const ledger = ledgerOf({
      "app/hero.tsx":
        "import { cacheTag } from 'next/dist/server/use-cache/cache-tag'\nexport const h = () => cacheTag('featured')\n",
      "app/a.ts":
        "import { revalidateTag } from 'next/cache'\nexport const a = () => revalidateTag('featured')\n",
    });
    expect(values(ledger.phantomTags)).not.toContain("featured");
    expect(values(ledger.orphanTags)).not.toContain("featured");
  });

  it("should ignore a project's own function of the same name", () => {
    const ledger = ledgerOf({
      "app/a.ts": PRODUCE,
      "app/b.ts":
        "import { revalidateTag } from './mine'\nexport const b = () => revalidateTag('x')\n",
    });
    expect(values(ledger.orphanTags)).toEqual(["x"]);
  });

  it("should name the file each declaration came from", () => {
    const ledger = ledgerOf({ "app/a.ts": PRODUCE });
    expect(ledger.orphanTags[0]?.files[0]).toContain("a.ts");
  });
});

describe("the cache module held whole", () => {
  it("should read a call made off a namespace", () => {
    const ledger = ledgerOf({
      "app/a.ts":
        "import * as cache from 'next/cache'\nexport const a = () => cache.cacheTag('x')\n",
      "app/b.ts":
        "import * as cache from 'next/cache'\nexport const b = () => cache.revalidateTag('x', 'max')\n",
    });
    expect(ledger.orphanTags).toEqual([]);
    expect(ledger.phantomTags).toEqual([]);
  });

  it("should read the names taken off an awaited import", () => {
    const ledger = ledgerOf({
      "app/a.ts": PRODUCE,
      "app/b.ts":
        "export async function b() {\n" +
        "  const { revalidateTag: drop } = await import('next/cache')\n" +
        "  drop('x', 'max')\n" +
        "}\n",
    });
    expect(ledger.orphanTags).toEqual([]);
  });

  it("should read a call off the name an awaited import was given", () => {
    const ledger = ledgerOf({
      "app/a.ts": PRODUCE,
      "app/b.ts":
        "export async function b() {\n" +
        "  const cache = await import('next/cache')\n" +
        "  cache.revalidateTag('x', 'max')\n" +
        "}\n",
    });
    expect(ledger.orphanTags).toEqual([]);
  });

  it("should read a call made on the awaited import itself", () => {
    const ledger = ledgerOf({
      "app/a.ts": PRODUCE,
      "app/b.ts":
        "export async function b() {\n  ;(await import('next/cache')).revalidateTag('x', 'max')\n}\n",
    });
    expect(ledger.orphanTags).toEqual([]);
  });

  it("should not read a call off a namespace of another module", () => {
    const ledger = ledgerOf({
      "app/a.ts": PRODUCE,
      "app/b.ts":
        "import * as mine from './mine'\nexport const b = () => mine.revalidateTag('x')\n",
      "app/mine.ts": "export const revalidateTag = (tag: string) => tag\n",
    });
    expect(values(ledger.orphanTags)).toEqual(["x"]);
  });

  it.each([
    ["handed on", "import * as cache from 'next/cache'\nexport const b = () => run(cache)\n"],
    [
      "indexed by a computed name",
      "import * as cache from 'next/cache'\nexport const b = (n) => cache[n]('x')\n",
    ],
    [
      "taken apart after the import",
      "import * as cache from 'next/cache'\nconst { revalidateTag } = cache\nrevalidateTag('x')\n",
    ],
    [
      "a promise handed to then",
      "export const b = () => import('next/cache').then((cache) => cache.revalidateTag('x'))\n",
    ],
    [
      "taken with a rest element",
      "export async function b() {\n  const { ...all } = await import('next/cache')\n  all.revalidateTag('x')\n}\n",
    ],
  ])("should still report the tag where the module is %s", (_, contents) => {
    // The scan names the file, and the finding is not withheld for it.
    const ledger = ledgerOf({ "app/a.ts": PRODUCE, "app/b.ts": contents });
    expect(values(ledger.orphanTags)).toEqual(["x"]);
  });
});

describe("unresolved values", () => {
  it("should exclude a computed tag from both sides and count it", () => {
    const ledger = ledgerOf({
      "app/a.ts": "import { cacheTag } from 'next/cache'\nexport const a = (t) => cacheTag(t)\n",
    });
    expect(ledger.orphanTags).toEqual([]);
    expect(ledger.unresolved).toBe(1);
  });

  it("should never let a computed value make a real tag look unmatched", () => {
    const ledger = ledgerOf({
      "app/a.ts": PRODUCE,
      "app/b.ts":
        "import { revalidateTag } from 'next/cache'\nexport const b = (t) => revalidateTag(t)\n",
    });
    // The computed invalidation may name the literal tag, so it is withheld rather than orphaned.
    // It was reported orphaned, which is the computed value making a real tag look unmatched.
    expect(ledger.orphanTags).toEqual([]);
    expect(ledger.withheldTags).toBe(1);
    expect(ledger.unresolved).toBe(1);
  });
});

describe("options handed to unstable_cache whole", () => {
  const consumes =
    "import { revalidateTag } from 'next/cache'\nexport const b = () => revalidateTag('courses', 'max')\n";

  it.each([
    ["an argument passed on", "unstable_cache(fn, keys, options)"],
    ["a spread", "unstable_cache(fn, keys, { ...options, revalidate: 60 })"],
    ["a tags binding", "unstable_cache(fn, keys, { tags })"],
  ])("should withhold an invalidation beside %s", (_, call) => {
    const ledger = ledgerOf({
      "lib/a.ts": `import { unstable_cache } from 'next/cache'\nexport const withCache = (fn, keys, options, tags) => ${call}\n`,
      "lib/b.ts": consumes,
    });
    expect(ledger.phantomTags).toEqual([]);
    expect(ledger.withheldTags).toBe(1);
  });

  it("should still report one beside options that name no tags", () => {
    const ledger = ledgerOf({
      "lib/a.ts":
        "import { unstable_cache } from 'next/cache'\nexport const a = (fn) => unstable_cache(fn, [], { revalidate: 60 })\n",
      "lib/b.ts": consumes,
    });
    expect(values(ledger.phantomTags)).toEqual(["courses"]);
  });
});

describe("path matching", () => {
  const page = "export default function P() { return null }\n";

  it("should accept a concrete path a dynamic route would serve", () => {
    const ledger = ledgerOf({
      "app/[lang]/dashboard/page.tsx": page,
      "app/a.ts":
        "import { revalidatePath } from 'next/cache'\nexport const a = () => revalidatePath('/en/dashboard')\n",
    });
    expect(ledger.unmatchedPaths).toEqual([]);
  });

  it("should report a concrete path no route serves", () => {
    const ledger = ledgerOf({
      "app/[lang]/dashboard/page.tsx": page,
      "app/a.ts":
        "import { revalidatePath } from 'next/cache'\nexport const a = () => revalidatePath('/dashboard')\n",
    });
    expect(values(ledger.unmatchedPaths)).toEqual(["/dashboard"]);
  });

  it("should accept a route pattern that exists and passes its type", () => {
    const ledger = ledgerOf({
      "app/[lang]/dashboard/page.tsx": page,
      "app/a.ts":
        "import { revalidatePath } from 'next/cache'\nexport const a = () => revalidatePath('/[lang]/dashboard', 'page')\n",
    });
    expect(ledger.unmatchedPaths).toEqual([]);
  });

  it("should report a route pattern that does not exist", () => {
    const ledger = ledgerOf({
      "app/[lang]/dashboard/page.tsx": page,
      "app/a.ts":
        "import { revalidatePath } from 'next/cache'\nexport const a = () => revalidatePath('/[lang]/missing')\n",
    });
    expect(values(ledger.unmatchedPaths)).toEqual(["/[lang]/missing"]);
  });

  it("should accept a path a catch-all would serve", () => {
    const ledger = ledgerOf({
      "app/docs/[...slug]/page.tsx": page,
      "app/a.ts":
        "import { revalidatePath } from 'next/cache'\nexport const a = () => revalidatePath('/docs/a/b/c')\n",
    });
    expect(ledger.unmatchedPaths).toEqual([]);
  });
});

describe("packages a config list names but the manifest does not declare", () => {
  function projectWith(manifest: string | undefined, config: string) {
    const root = mkdtempSync(join(tmpdir(), "next-coverage-pkg-"));
    mkdirSync(join(root, "app"), { recursive: true });
    if (manifest !== undefined) writeFileSync(join(root, "package.json"), manifest);
    writeFileSync(join(root, "next.config.ts"), config);
    const discovery = discoverProject(root);
    if (discovery.kind !== "ok") throw new Error("expected discovery to succeed");
    const tree = buildRouteTree({
      appDirectory: join(root, "app"),
      pageExtensions: DEFAULT_PAGE_EXTENSIONS,
      isFlagEnabled: () => true,
    });
    return buildLedger(scanSources(root), tree, discovery.project);
  }

  const MANIFEST = '{"name":"x","dependencies":{"next":"16.3.0","pg":"1.0.0"}}';
  const ENTRY = "config/next-config-js/serverExternalPackages";

  it("should report a package the project does not depend on", () => {
    const ledger = projectWith(MANIFEST, "export default { serverExternalPackages: ['nope'] };");
    expect(values(ledger.undeclaredPackages.get(ENTRY) ?? [])).toEqual(["nope"]);
  });

  it("should say nothing about a package the manifest declares", () => {
    // Declared and imported nowhere is not a finding: a transitive dependency can be listed on
    // purpose, because these options are about the bundler, not the import graph.
    const ledger = projectWith(MANIFEST, "export default { serverExternalPackages: ['pg'] };");
    expect(ledger.undeclaredPackages.get(ENTRY)).toBeUndefined();
  });

  it("should find them under the experimental spelling too", () => {
    const ledger = projectWith(
      MANIFEST,
      "export default { experimental: { optimizePackageImports: ['nope'] } };",
    );
    const found = ledger.undeclaredPackages.get("config/next-config-js/optimizePackageImports");
    expect(values(found ?? [])).toEqual(["nope"]);
  });

  it("should report nothing when the manifest could not be read", () => {
    // Built directly rather than through discovery: without a manifest there is no project to
    // discover, so this branch only exists for a manifest that is present and unreadable.
    const root = mkdtempSync(join(tmpdir(), "next-coverage-nomanifest-"));
    mkdirSync(join(root, "app"), { recursive: true });
    writeFileSync(join(root, "next.config.ts"), "export default { transpilePackages: ['nope'] };");
    const tree = buildRouteTree({
      appDirectory: join(root, "app"),
      pageExtensions: DEFAULT_PAGE_EXTENSIONS,
      isFlagEnabled: () => true,
    });
    const project: ProjectContext = {
      root,
      appDirectory: { path: join(root, "app") },
      installedNext: undefined,
      version: resolved("16.3.0"),
      config: readNextConfig(root),
      declaredPackages: unresolved("the project manifest could not be read"),
      bundlers: resolved(new Set<Bundler>(["turbopack"])),
      typeScriptMajor: unresolved("no installed typescript in this fixture"),
      pageExtensions: resolved(DEFAULT_PAGE_EXTENSIONS),
    };
    // The list is readable and names an undeclared package; only the unresolved manifest keeps
    // it quiet, which is the point: an unreadable manifest cannot show anything to be missing.
    expect(readFlagList(project.config, "transpilePackages").status).toBe("resolved");
    expect(buildLedger(scanSources(root), tree, project).undeclaredPackages.size).toBe(0);
  });

  it("should count what it could not read rather than judging it", () => {
    const ledger = projectWith(
      MANIFEST,
      "export default { serverExternalPackages: ['nope', COMPUTED] };",
    );
    expect(values(ledger.undeclaredPackages.get(ENTRY) ?? [])).toEqual(["nope"]);
    expect(ledger.unresolved).toBeGreaterThan(0);
  });
});

describe("the vendored fixture that tags through the deprecated helper", () => {
  it("should report the tag its options name and nothing invalidates", () => {
    const context = fixtureContext("incomplete-app");
    const ledger = buildLedger(context.sources, context.tree, context.project);
    // Read only through the options argument: without that reading the tag exists in the project
    // and the ledger sees nothing at all.
    expect(values(ledger.orphanTags)).toContain("heredado-sin-invalidar");
  });
});
