import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_PAGE_EXTENSIONS } from "../types.js";
import { buildRequestProps } from "./request-props.js";
import { buildRouteTree } from "./routes.js";
import { scanSources } from "./sources.js";

const CONVENTIONS = ["page", "layout", "default", "route"].map(
  (name) => `file-conventions/${name}`,
);
const IMAGES = ["opengraph-image", "app-icons"].map((name) => `file-conventions/metadata/${name}`);

function reportOf(
  files: Record<string, string>,
  entries: readonly string[] = [...CONVENTIONS, ...IMAGES],
) {
  const root = mkdtempSync(join(tmpdir(), "next-coverage-props-"));
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  }
  const tree = buildRouteTree({
    appDirectory: join(root, "app"),
    pageExtensions: DEFAULT_PAGE_EXTENSIONS,
    isFlagEnabled: () => true,
  });
  const report = buildRequestProps(tree, scanSources(root), new Set(entries));
  const found = report.findings.flatMap(({ entry, files: each }) =>
    each.map(({ file, reads }) => ({
      entry,
      file: relative(root, file),
      reads: reads.map(({ prop, member, line }) => `${prop}.${member}:${line}`),
    })),
  );
  return { checked: report.checked, found };
}

/** What is reported of one file, without the lines. */
function readsOf(contents: string, file = "app/[slug]/page.tsx"): string[] {
  return reportOf({ [file]: contents }).found.flatMap(({ reads }) =>
    reads.map((read) => read.slice(0, read.lastIndexOf(":"))),
  );
}

const page = (body: string, parameter = "{ params, searchParams }") =>
  `export default async function Page(${parameter}) { ${body} }`;

describe("a route prop read while it is a promise", () => {
  it.each([
    ["a member", page("return params.slug")],
    ["an optional member", page("return params?.slug")],
    ["a member by its quoted name", page("return params['slug']")],
    ["a member through a cast", page("return (params as any).slug")],
    ["destructured in the body", page("const { slug } = params; return slug")],
    ["destructured in the parameter", page("return slug", "{ params: { slug } }")],
    ["renamed in the parameter", page("return p.slug", "{ params: p }")],
    ["through the props", page("return props.params.slug", "props")],
    ["taken out of the props", page("const { params } = props; return params.slug", "props")],
    ["nested under the props", page("const { params: { slug } } = props; return slug", "props")],
    ["held under another name", page("const p = props.params; return p.slug", "props")],
    ["behind a fallback", page("const { slug } = params || {}; return slug")],
    ["behind a nullish fallback", page("return (params ?? {}).slug")],
    ["in a callback", page("return [1].map(() => params.slug)")],
    ["as a key of something else", page("cache[params.slug] = 1")],
    ["in an arrow", "export default ({ params }) => params.slug"],
    ["exported by name", "const Page = ({ params }) => params.slug; export default Page"],
    [
      "in a client page",
      "'use client'; export default function P({ params }) { return params.slug }",
    ],
    [
      "in generateMetadata",
      "export async function generateMetadata({ params }) { return { title: params.slug } }",
    ],
    ["in generateViewport", "export const generateViewport = ({ params }) => ({ c: params.slug })"],
  ])("should be reported: %s", (_, contents) => {
    expect(readsOf(contents)).toEqual(["params.slug"]);
  });

  it("should report only the member read without awaiting", () => {
    const contents = page(
      "const { state } = await searchParams;\n if (searchParams.secret !== 'x') return state",
    );
    expect(reportOf({ "app/page.tsx": contents }).found).toEqual([
      { entry: "file-conventions/page", file: "app/page.tsx", reads: ["searchParams.secret:2"] },
    ]);
  });

  it("should read a prop destructured from the props object", () => {
    expect(readsOf(page("const { q } = props.searchParams; return q", "props"))).toEqual([
      "searchParams.q",
    ]);
  });

  it.each([
    ["app/[slug]/layout.tsx", "file-conventions/layout"],
    ["app/@modal/default.tsx", "file-conventions/default"],
    ["app/[slug]/opengraph-image.tsx", "file-conventions/metadata/opengraph-image"],
    ["app/[slug]/twitter-image.tsx", "file-conventions/metadata/opengraph-image"],
    ["app/[slug]/icon.tsx", "file-conventions/metadata/app-icons"],
    ["app/[slug]/apple-icon.tsx", "file-conventions/metadata/app-icons"],
  ])("should put %s under %s", (file, entry) => {
    expect(reportOf({ [file]: page("return params.slug") }).found).toEqual([
      { entry, file, reads: ["params.slug:1"] },
    ]);
  });

  it.each([
    ["a function", "export async function GET(request, { params }) { return find(params.id) }"],
    ["a constant", "export const DELETE = async (request, { params }) => find(params.id)"],
    ["a context", "export async function PUT(request, context) { return find(context.params.id) }"],
    [
      "an awaited context",
      "export async function POST(r, context) { const { params } = await context; return params.id }",
    ],
    ["another constant", "const h = (request, { params }) => params.id; export const GET = h"],
    [
      "two methods sharing it",
      "function h(request, { params }) { return params.id }\nexport { h as GET, h as POST }",
    ],
    [
      "an export list",
      "async function GET(request, { params }) { return params.id }\nexport { GET }",
    ],
  ])("should read the second argument of a route handler written as %s", (_, contents) => {
    expect(readsOf(contents, "app/api/[id]/route.ts")).toEqual(["params.id"]);
  });
});

describe("what is not the promise Next.js passes", () => {
  it.each([
    ["awaited", page("const { slug } = await params; return slug")],
    ["awaited in place", page("return (await params).slug")],
    ["awaited through the props", page("return (await props.params).slug", "props")],
    [
      "awaited under the same name",
      page("const params = await props.params; return params.slug", "props"),
    ],
    ["unwrapped by use", page("const { slug } = use(params); return slug")],
    ["unwrapped by React.use", page("return React.use(params).slug")],
    [
      "resolved with then",
      page("return params.then(({ slug }) => slug).catch(fail).finally(done)"),
    ],
    ["resolved into the same name", page("return params.then((params) => params.slug)")],
    ["bound again by a callback", page("return list.map((params) => params.slug)")],
    ["bound again in a block", page("{ const params = useParams(); return params.slug }")],
    ["bound again in a loop", page("for (const params of all) use(params.slug)")],
    ["reassigned", page("params = await params; return params.slug")],
    ["tested with instanceof", page("if (!(params instanceof Promise)) return params.slug")],
    ["tested by its then", page("return typeof params.then === 'function' ? null : params.slug")],
    ["tested by a helper", page("return isPromise(params) ? null : params.slug")],
    ["awaited behind a fallback", page("const p = (await params) ?? {}; return p.slug")],
    ["resolved in a list", page("const [p] = await Promise.all([params]); return p.slug")],
    ["a function's own name", page("return function params() { return params.slug }")],
    ["a type", page("const x: typeof params.slug = 1; return x")],
    ["passed on", page("return <View params={params} />")],
    [
      "a helper's parameter of the same name",
      `export function getBanner(searchParams) { return searchParams.reason }
       ${page("return getBanner(await searchParams)")}`,
    ],
    [
      "generateStaticParams",
      "export function generateStaticParams({ params }) { return [params.category] }",
    ],
    ["a wrapped page", "export default withAuth(({ params }) => params.slug)"],
    ["another export", "export const helper = ({ params }) => params.slug"],
  ])("should report nothing: %s", (_, contents) => {
    expect(readsOf(contents)).toEqual([]);
  });

  it.each([
    ["app/api/route.ts", "export const GET = withAuth(async (req, { params }) => params.id)"],
    [
      "app/api/route.ts",
      "let GET = (req, { params }) => params.id; GET = withAuth(GET); export { GET }",
    ],
    ["app/api/route.ts", "export function GET({ params }) { return params.id }"],
    ["app/layout.tsx", page("return searchParams.q")],
    [
      "app/[slug]/opengraph-image.tsx",
      "export function generateImageMetadata({ params }) { return [{ id: params.slug }] }",
    ],
    ["app/view.tsx", page("return params.slug")],
  ])("should report nothing in %s: %s", (file, contents) => {
    expect(readsOf(contents, file)).toEqual([]);
  });

  it("should check nothing where the documentation has no such pages", () => {
    const files = { "app/page.tsx": page("return params.slug") };
    expect(reportOf(files, [])).toEqual({ checked: 0, found: [] });
  });
});
