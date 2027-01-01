import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ConstraintFinding } from "../collect/constraints.js";
import { EMPTY_CONTRAST } from "../collect/contrast.js";
import { repositoryRootOf } from "../collect/repository.js";
import { renderAnnotations } from "./annotations.js";
import type { ClassifiedEntry, CoverageResult } from "./classify.js";
import { listFindings } from "./findings.js";
import { serialiseSarif } from "./sarif.js";

/** An app two levels below the root of its repository, which is where GitHub reads paths from. */
function monorepo() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "next-coverage-findings-")));
  const projectRoot = join(root, "apps", "web");
  mkdirSync(join(root, ".git"));
  for (const file of [
    "app/[id]/page.tsx",
    "app/@side/x.css",
    "app/@side/default.tsx",
    "lib/a.ts",
  ]) {
    mkdirSync(join(projectRoot, file, ".."), { recursive: true });
    writeFileSync(join(projectRoot, file), "");
  }
  return { projectRoot, repositoryRoot: repositoryRootOf(projectRoot), root };
}

const RUN = monorepo();

function entry(over: Partial<ClassifiedEntry> & Pick<ClassifiedEntry, "id">): ClassifiedEntry {
  return {
    domain: "functions",
    title: over.id.split("/").at(-1) ?? over.id,
    bucket: "used",
    evidence: ["app/[id]/page.tsx"],
    docs: { path: "x.md", url: `https://nextjs.org/docs/${over.id}` },
    ...over,
  };
}

function resultOf(
  entries: readonly ClassifiedEntry[],
  over: Partial<CoverageResult> = {},
): CoverageResult {
  return {
    entries,
    removedOptions: [],
    contrast: EMPTY_CONTRAST,
    suppressedEntries: 0,
    unusedSuppressions: [],
    ...over,
  } as unknown as CoverageResult;
}

const SUGGESTION = entry({
  id: "functions/cacheLife",
  bucket: "would-apply",
  evidence: ["app/[id]/page.tsx", "lib/a.ts"],
  note: "seen",
  gain: "gained",
});
const ORPHANS = entry({
  id: "functions/cacheTag",
  unmatched: {
    note: "nothing invalidates it",
    declarations: [
      { value: "posts", files: ["lib/a.ts"] },
      { value: "users", files: ["lib/a.ts", "app/[id]/page.tsx"] },
    ],
  },
});

const constraint = (over: object) => over as unknown as ConstraintFinding;

describe("listing findings one by one", () => {
  it("should find the root of the repository above the app, and settle for the app outside one", () => {
    expect(RUN.repositoryRoot).toBe(RUN.root);
    const alone = mkdtempSync(join(tmpdir(), "next-coverage-alone-"));
    expect(repositoryRootOf(alone)).toBe(alone);
  });

  it("should name files from the repository, and put what is contradicted first", () => {
    const stale = entry({
      id: "functions/revalidatePath",
      unmatched: {
        note: "n",
        declarations: [
          { value: "/a", files: ["lib/a.ts"], level: "warning" },
          { value: "/b", files: ["lib/a.ts", "app/[id]/page.tsx"], level: "warning" },
        ],
      },
    });
    const found = listFindings(resultOf([SUGGESTION, stale]), RUN);
    expect(found.map(({ rule, level, files }) => ({ rule, level, files }))).toEqual([
      { rule: "functions/revalidatePath", level: "warning", files: ["apps/web/lib/a.ts"] },
      {
        rule: "functions/revalidatePath",
        level: "warning",
        files: ["apps/web/lib/a.ts", "apps/web/app/[id]/page.tsx"],
      },
      {
        rule: "functions/cacheLife",
        level: "note",
        files: ["apps/web/app/[id]/page.tsx", "apps/web/lib/a.ts"],
      },
    ]);
  });

  it("should put each condition of a suggestion on its own files", () => {
    const composed = entry({
      id: "functions/x",
      alsoWouldApply: {
        gain: "a; b",
        evidence: ["app/[id]/page.tsx", "lib/a.ts"],
        reasons: [
          { note: "one", gain: "a", evidence: ["app/[id]/page.tsx"] },
          { note: "two", gain: "b", evidence: ["lib/a.ts"] },
        ],
      },
    });
    expect(listFindings(resultOf([composed]), RUN)).toMatchObject([
      { kind: "alsoWouldApply", message: "one\na", files: ["apps/web/app/[id]/page.tsx"] },
      { kind: "alsoWouldApply", message: "two\nb", files: ["apps/web/lib/a.ts"] },
    ]);
  });

  it("should cite every file of a chain, a file for a directory, and never one outside", () => {
    const cited = (evidence: readonly string[]) =>
      listFindings(resultOf([{ ...SUGGESTION, evidence }]), RUN)[0]?.files;
    expect(cited(["app/[id]/page.tsx → lib/a.ts"])).toEqual([
      "apps/web/app/[id]/page.tsx",
      "apps/web/lib/a.ts",
    ]);
    expect(cited(["app/@side"])).toEqual(["apps/web/app/@side/default.tsx"]);
    expect(cited(["/elsewhere/a.ts"])).toEqual(["apps/web/package.json"]);
  });

  it("should put a removed segment config on the segment, and only note a restated default", () => {
    const configured = entry({
      id: "config/next-config-js/cacheComponents",
      constraints: {
        note: "n",
        items: [
          constraint({
            kind: "segment-config-removed",
            option: "cacheComponents",
            consequence: "the build stops",
            source: "next.config.ts",
            segments: [{ file: "app/[id]/page.tsx", exported: "dynamic" }],
          }),
          constraint({
            kind: "restates-default",
            option: "serverExternalPackages",
            packages: ["sharp"],
            whatNextDoes: "keeps external",
            source: "next.config.ts",
          }),
          constraint({
            kind: "missing-module",
            option: "instrumentationClientInject",
            modules: [{ value: "./gone", as: "path" }],
            unread: 1,
            source: "next.config.ts",
          }),
        ],
      },
    });
    const found = listFindings(resultOf([configured]), RUN);
    expect(found.map(({ level, files }) => [level, files[0]])).toEqual([
      ["warning", "apps/web/app/[id]/page.tsx"],
      ["warning", "apps/web/next.config.ts"],
      ["note", "apps/web/next.config.ts"],
    ]);
    expect(found[0]?.message).toContain("exports dynamic");
  });

  it("should warn on each file that drops the social image, and cite where the image comes from", () => {
    const segments = Array.from({ length: 8 }, (_, index) => ({
      file: `app/${index}/page.tsx`,
      image: "app/layout.tsx",
      twitterKeepsImage: index === 0,
    }));
    const used = entry({
      id: "functions/generate-metadata",
      constraints: {
        note: "n",
        items: [constraint({ kind: "metadata-image-lost", segments, unread: 2 })],
      },
    });
    const found = listFindings(resultOf([used]), RUN);
    expect(found).toHaveLength(8);
    expect(found[0]).toMatchObject({
      level: "warning",
      message:
        "This file sets openGraph without images, which drops the image from app/layout.tsx; the Twitter card keeps an image",
      files: ["apps/web/app/0/page.tsx", "apps/web/app/layout.tsx"],
    });
    expect(found[1]?.message).toContain("the Twitter card has none either");
  });

  it("should give each file reading an unawaited prop a warning naming each member once", () => {
    const read = (member: string, line: number, prop: "params" | "searchParams" = "params") => ({
      prop,
      member,
      line,
    });
    const files = [
      { file: "app/a/route.ts", reads: [read("id", 4), read("id", 9)] },
      {
        file: "app/b/route.ts",
        reads: [
          read("a", 1),
          read("q", 2, "searchParams"),
          ...["b", "c", "d"].map((m) => read(m, 3)),
        ],
      },
    ];
    const used = entry({
      id: "file-conventions/route",
      constraints: { note: "n", items: [constraint({ kind: "unawaited-prop", files })] },
    });
    const found = listFindings(resultOf([used]), RUN);
    expect(found.map(({ level, message }) => [level, message])).toEqual([
      ["warning", "This file reads params.id (line 4) without awaiting params, so it is undefined"],
      [
        "warning",
        "This file reads params.a (line 1), searchParams.q (line 2), params.b (line 3), params.c (line 3) and 1 more without awaiting params or searchParams, so they are undefined",
      ],
    ]);
    expect(found[0]?.files).toEqual(["apps/web/app/a/route.ts"]);
  });

  it("should give the packages an option names and nobody declares one note", () => {
    const declarations = Array.from({ length: 31 }, (_, index) => ({
      value: `@esbuild/p${index}`,
      files: ["next.config.ts"],
    }));
    const option = "serverExternalPackages";
    const leftover = entry({
      id: `config/next-config-js/${option}`,
      unmatched: { note: "n", option, declarations },
    });
    const stale = entry({
      id: "functions/revalidatePath",
      unmatched: {
        note: "n",
        declarations: [{ value: "/news", files: ["lib/a.ts"], level: "warning" }],
      },
    });
    const found = listFindings(resultOf([leftover, stale]), RUN);
    expect(found.map(({ level, rule }) => [level, rule])).toEqual([
      ["warning", "functions/revalidatePath"],
      ["note", `config/next-config-js/${option}`],
    ]);
    expect(found[1]?.message).toBe(
      "serverExternalPackages names 31 packages the manifest does not declare: @esbuild/p0, @esbuild/p1, @esbuild/p2, @esbuild/p3, @esbuild/p4, @esbuild/p5 and 25 more",
    );
    expect(found[1]?.files).toEqual(["apps/web/next.config.ts"]);
  });

  it("should list a tag with no counterpart as a note", () => {
    const found = listFindings(resultOf([ORPHANS]), RUN);
    expect(found.map(({ level }) => level)).toEqual(["note", "note"]);
  });

  it("should say which of two entry files each bundler loads", () => {
    const item = constraint({
      kind: "off-level-file",
      entry: "file-conventions/proxy",
      source: "proxy.ts",
      level: "src",
      readByTurbopack: true,
      beside: "src/proxy.ts",
    });
    const used = entry({
      id: "file-conventions/proxy",
      constraints: { note: "n", items: [item] },
    });
    expect(listFindings(resultOf([used]), RUN)[0]?.message).toContain(
      "where src/proxy.ts is: webpack loads that one and Turbopack loads this one",
    );
  });

  it("should take the level of a revalidated path from what it can leave stale", () => {
    const path = (level: "warning" | "note") => ({
      value: "/blog/[slug]",
      files: [`lib/${level}.ts`],
      type: "page",
      level,
      wouldMatch: [{ path: "/(home)/blog/[slug]", type: "page" }],
    });
    const used = entry({
      id: "functions/revalidatePath",
      unmatched: { note: "n", declarations: [path("warning"), path("note")] },
    });
    const found = listFindings(resultOf([used]), RUN);
    expect(found.map(({ level }) => level)).toEqual(["warning", "note"]);
    expect(found[0]?.message).toBe(
      "/blog/[slug] (page): n. '/(home)/blog/[slug]' with type 'page' would match",
    );
  });

  it("should list a leak, a directive, a removed option and a build that disagreed", () => {
    const client = entry({
      id: "directives/use-client",
      leaks: {
        note: "n",
        items: [
          {
            module: "lib/a.ts",
            specifier: "server-only",
            chain: ["app/[id]/page.tsx", "lib/a.ts"],
          },
        ],
      },
      directivesWithoutReason: { note: "d", items: [{ module: "lib/a.ts", exclusiveModules: 0 }] },
    });
    const removedOptions = [
      { option: "amp", removedIn: "16", migration: "drop it", source: "next.config.ts" },
    ];
    const contrast = {
      ...EMPTY_CONTRAST,
      findings: [
        {
          claim: "force-static" as const,
          route: "/x",
          source: "app/[id]/page.tsx",
          expected: "static",
          recorded: "dynamic",
        },
      ],
    };
    const found = listFindings(resultOf([client], { removedOptions, contrast }), RUN);
    expect(found.map(({ rule, kind, level }) => [rule, kind, level])).toEqual([
      ["directives/use-client", "leaks", "warning"],
      ["removed-option", "removedOptions", "warning"],
      ["build-contrast", "build", "warning"],
      ["directives/use-client", "directivesWithoutReason", "note"],
    ]);
    expect(found[0]?.files[0]).toBe("apps/web/lib/a.ts");
    // A rule nothing declares would leave the result pointing at another one.
    const [run] = serialiseSarif(resultOf([client], { removedOptions, contrast }), {
      ...RUN,
      toolVersion: "1.2.3",
    }).runs;
    for (const { ruleId, ruleIndex } of run?.results ?? []) {
      expect(run?.tool.driver.rules[ruleIndex]?.id).toBe(ruleId);
    }
  });
});

const SUPPRESSED = {
  suppressedEntries: 1,
  unusedSuppressions: [{ entry: "functions/gone", why: "unknown-entry" as const }],
};
const DISMISSED = entry({
  id: "components/image",
  bucket: "not-applicable",
  suppressed: [{ entry: "components/image", reason: "data URLs", hides: ["would-apply"] }],
});

describe("the SARIF log", () => {
  const sarif = (result: CoverageResult, over: object = {}) =>
    serialiseSarif(result, { ...RUN, toolVersion: "1.2.3", ...over }).runs[0];

  it("should write one result for the findings of a rule at one file", () => {
    const run = sarif(resultOf([ORPHANS, SUGGESTION]));
    expect(run?.results).toHaveLength(2);
    expect(run?.results[0]).toMatchObject({
      ruleId: "functions/cacheTag",
      level: "note",
      locations: [
        {
          physicalLocation: {
            artifactLocation: { uri: "apps/web/lib/a.ts", uriBaseId: "%SRCROOT%" },
            region: { startLine: 1 },
          },
        },
      ],
    });
    expect(run?.results[0]?.message.text).toContain("posts");
    expect(run?.results[0]?.message.text).toContain("users");
  });

  it("should write a path as a URI and declare the page of each rule", () => {
    const run = sarif(resultOf([SUGGESTION]));
    const at = run?.results[0]?.locations[0]?.physicalLocation.artifactLocation.uri;
    expect(at).toBe("apps/web/app/%5Bid%5D/page.tsx");
    expect(run?.tool.driver.rules[0]?.helpUri).toBe(SUGGESTION.docs.url);
  });

  it("should leave a dismissed finding out and say so", () => {
    const run = sarif(resultOf([DISMISSED], SUPPRESSED));
    expect(run?.results).toEqual([]);
    const said = run?.invocations[0]?.toolExecutionNotifications.map((each) => each.message.text);
    expect(said?.join("\n")).toContain("data URLs");
    expect(said?.join("\n")).toContain("functions/gone");
  });

  it("should not carry the machine's directories, nor claim a run without a surface", () => {
    expect(JSON.stringify(sarif(resultOf([SUGGESTION, ORPHANS])))).not.toContain(RUN.root);
    const run = sarif(resultOf([]), { surfaceUnavailable: "no next" });
    expect(run?.invocations[0]).toMatchObject({
      executionSuccessful: false,
      toolExecutionNotifications: [{ level: "error" }],
    });
  });
});

describe("the annotations", () => {
  it("should write a command per finding and plain lines after them", () => {
    const lines = renderAnnotations(resultOf([SUGGESTION, DISMISSED], SUPPRESSED), RUN).split("\n");
    expect(lines[0]).toBe(
      "::notice file=apps/web/app/[id]/page.tsx,line=1,title=functions/cacheLife::seen%0Agained%0Aand 1 more: apps/web/lib/a.ts",
    );
    expect(lines[1]).toBe("next-coverage: 0 to look at, 1 to consider");
    expect(lines.join("\n")).toContain("data URLs");
    expect(lines.filter((line) => line.startsWith("::"))).toHaveLength(1);
  });

  it("should escape what would end a command or a property", () => {
    const hostile = entry({
      id: "functions/cacheTag",
      unmatched: {
        note: "n",
        declarations: [{ value: "100%\n::error::x", files: ["lib/a,b:c.ts"] }],
      },
    });
    const [command, ...rest] = renderAnnotations(resultOf([hostile]), RUN).split("\n");
    expect(command).toContain("file=apps/web/lib/a%2Cb%3Ac.ts,");
    expect(command).toContain("100%25%0A::error::x");
    expect(rest.some((line) => line.startsWith("::"))).toBe(false);
  });

  it("should say when GitHub shows fewer than were found", () => {
    const declarations = Array.from({ length: 11 }, (_, index) => ({
      value: `tag-${index}`,
      files: ["lib/a.ts"],
    }));
    const many = entry({ id: "functions/cacheTag", unmatched: { note: "n", declarations } });
    expect(renderAnnotations(resultOf([many]), RUN)).toContain("first 10 of each");
  });

  it("should say as an error that there was no surface to read against", () => {
    const text = renderAnnotations(resultOf([]), { ...RUN, surfaceUnavailable: "no next" });
    expect(text).toBe("::error title=next-coverage::Surface could not be derived: no next\n");
  });
});
