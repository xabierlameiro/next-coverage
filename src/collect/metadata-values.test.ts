import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { createMetadataReader } from "./metadata-values.js";
import { scanSources } from "./sources.js";

const PAGE = "app/page.tsx";

/** What the page settles on: its `openGraph` states, or `undefined` where it was not followed. */
function read(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "next-coverage-values-"));
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  }
  return createMetadataReader(scanSources(root))(join(root, PAGE));
}

const statesOf = (files: Record<string, string>) => read(files)?.map((each) => each.openGraph);

/** A page calling `build`, a helper of another module, with the arguments given. */
const calling = (helper: string, args = "{ title: 't' }") =>
  statesOf({
    [PAGE]: `import { build } from '../lib/seo'\nexport const metadata = build(${args})`,
    "lib/seo.ts": helper,
  });

describe("metadata a helper builds", () => {
  it.each([
    ["no image", "{ title: p.title }", "without-images"],
    ["one of its own", "{ title: p.title, images: ['/a.png'] }", "with-images"],
    ["the one it was not passed", "{ images: p.image ? [p.image] : undefined }", "emptied"],
    ["the one it was not passed, or a default", "{ images: [p.image ?? '/d.png'] }", "with-images"],
    [
      "a spread taken only with an image",
      "{ ...(p.image && { images: [p.image] }) }",
      "without-images",
    ],
    [
      "a spread taken only without one",
      "{ ...(!p.image && { images: ['/d.png'] }) }",
      "with-images",
    ],
    ["a spread of what it was passed", "{ ...p }", "without-images"],
    ["a spread of something it cannot tell", "{ ...load() }", "unread"],
    ["a key it cannot tell", "{ [load()]: 1 }", "unread"],
  ])("should read an openGraph with %s", (_, openGraph, state) => {
    expect(calling(`export const build = (p) => ({ openGraph: ${openGraph} })`)).toEqual([state]);
  });

  it.each([
    ["{ image: '/a.png' }", "with-images"],
    ["{ image: '' }", "without-images"],
    ["{}", "without-images"],
    ["{ image: process.env.IMAGE }", "unread"],
    ["{ ...load() }", "unread"],
    ["", "without-images"],
  ])("should answer for what this page passes: %s", (args, state) => {
    const helper =
      "export function build({ image } = {}) { return { openGraph: { ...(image ? { images: [image] } : {}) } } }";
    expect(calling(helper, args)).toEqual([state]);
  });

  it.each([
    [
      "a default parameter",
      "export function build({ image = '/d.png' }) { return { openGraph: { images: image && [image] } } }",
      "with-images",
    ],
    [
      "a constant of its module",
      "const OG = { type: 'website' }\nexport const build = () => ({ openGraph: OG })",
      "without-images",
    ],
    [
      "another helper",
      "const og = (title) => ({ title })\nexport const build = (p) => ({ openGraph: og(p.title) })",
      "without-images",
    ],
    [
      "a condition it can tell",
      "export function build(p) { if (p.title) return { openGraph: {} }\n return { openGraph: { images: ['/a'] } } }",
      "without-images",
    ],
    [
      "a local written once",
      "export function build(p) { const og = { title: p.title }\n return { openGraph: og } }",
      "without-images",
    ],
    [
      "an early return that says nothing",
      "export function build(p) { if (load()) return {}\n return { openGraph: {} } }",
      "absent,without-images",
    ],
    [
      "a throw",
      "export function build(p) { if (!p.title) throw new Error()\n return { openGraph: {} } }",
      "without-images",
    ],
  ])("should follow %s", (_, helper, states) => {
    expect(calling(helper)?.join()).toBe(states);
  });

  // Each of these may hold an image the code does not show, so the page is left alone.
  it.each([
    [
      "an image on one path only",
      "export function build(p) { if (load()) return { openGraph: {} }\n return { openGraph: { images: ['/a'] } } }",
    ],
    [
      "an object changed after it is declared",
      "export function build(p) { const og = { title: 't' }\n og.images = ['/a']\n return { openGraph: og } }",
    ],
    [
      "an object handed to a call",
      "export function build(p) { const og = { title: 't' }\n Object.assign(og, load())\n return { openGraph: og } }",
    ],
    [
      "a variable assigned again",
      "export function build(p) { let og = {}\n if (p.title) og = { images: ['/a'] }\n return { openGraph: og } }",
    ],
    [
      "a module object changed elsewhere",
      "const og = { title: 't' }\nog.images = ['/a']\nexport const build = () => ({ openGraph: og })",
    ],
    [
      "a loop that returns",
      "export function build(p) { for (const x of p.list) return { openGraph: { images: [x] } }\n return { openGraph: {} } }",
    ],
    ["itself", "export const build = (p) => build(p)"],
    ["a package", "export { build } from 'some-package'"],
  ])("should not answer for %s", (_, helper) => {
    expect(calling(helper)).toEqual(["unread"]);
  });

  it("should reach a helper through a barrel, an alias and a default export", () => {
    const helper = "export default function (p) { return { openGraph: { title: p.title } } }";
    const files = {
      "lib/seo/build.ts": helper,
      "lib/seo/named.ts": "import make from './build'\nexport { make as build }",
      "lib/seo/index.ts": "export * from './named'",
    };
    const page =
      "import { build as b } from '../lib/seo'\nexport const generateMetadata = async () => b({})";
    expect(statesOf({ ...files, [PAGE]: page })).toEqual(["without-images"]);
  });

  it("should read a member of an object another module exports", () => {
    const files = {
      "lib/seo.ts": "export const pages = { pricing: { openGraph: { title: 'p' } } }",
      [PAGE]: "import { pages } from '../lib/seo'\nexport const metadata = pages.pricing",
    };
    expect(statesOf(files)).toEqual(["without-images"]);
  });

  it("should read metadata another module exports", () => {
    const files = {
      "lib/seo.ts":
        "export const metadata = { openGraph: { title: 'p' }, twitter: { images: ['/t'] } }",
      [PAGE]: "export { metadata } from '../lib/seo'",
    };
    expect(read(files)).toEqual([{ openGraph: "without-images", twitter: "with-images" }]);
  });

  it("should take nothing from a path that ends the render", () => {
    const page =
      "import { notFound } from 'next/navigation'\nimport { build } from '../lib/seo'\nexport async function generateMetadata({ params }) { const post = await get(params)\n if (!post) notFound()\n return build(post) }";
    const helper = "export const build = (post) => ({ openGraph: { title: post.title } })";
    expect(statesOf({ [PAGE]: page, "lib/seo.ts": helper })).toEqual(["without-images"]);
  });

  it("should leave a file alone where a star export may carry its metadata", () => {
    expect(statesOf({ [PAGE]: "export * from '../lib/seo'", "lib/seo.ts": "" })).toBeUndefined();
  });
});
