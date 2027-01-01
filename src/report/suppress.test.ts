import { cpSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureAvailable, okAnalysis, pinnedFixture } from "../../test-support/fixtures.js";
import type { Catalog, Preset } from "../catalog/types.js";
import type { ConstraintFinding } from "../collect/constraints.js";
import type { Suppression } from "../collect/suppressions.js";
import { analyse } from "../index.js";
import type { ClassifiedEntry, CoverageResult } from "./classify.js";
import { renderFindings, renderReport } from "./render.js";
import { serialiseReport } from "./serialise.js";
import { applySuppressions } from "./suppress.js";

const ROOT = "/project";
const OPTIONS = { colour: false, version: "16.5.1", projectRoot: ROOT };
const NO_CATALOG = { entries: [] } as unknown as Catalog;

function entry(over: Partial<ClassifiedEntry> & Pick<ClassifiedEntry, "id">): ClassifiedEntry {
  return {
    domain: "functions",
    title: over.id,
    bucket: "used",
    evidence: ["app/page.tsx"],
    docs: { path: "x.md", url: "https://nextjs.org/docs/x" },
    ...over,
  };
}

/** The figures the rules move, over hand-written entries; the rest is not read here. */
function resultOf(entries: readonly ClassifiedEntry[], preset: Preset = "strict"): CoverageResult {
  const sum = (count: (each: ClassifiedEntry) => number) =>
    entries.reduce((total, each) => total + count(each), 0);
  return {
    entries,
    preset,
    evaluated: entries.length,
    notApplicable: 0,
    partiallyAdopted: sum((each) => (each.alsoWouldApply ? 1 : 0)),
    unmatchedDeclarations: sum((each) => each.unmatched?.declarations.length ?? 0),
    boundaryLeaks: sum((each) => each.leaks?.items.length ?? 0),
    clientDirectivesWithoutReason: sum((each) => each.directivesWithoutReason?.items.length ?? 0),
    constraintsContradicted: sum((each) => each.constraints?.items.length ?? 0),
    suppressedEntries: 0,
    unusedSuppressions: [],
  } as unknown as CoverageResult;
}

function apply(
  entries: readonly ClassifiedEntry[],
  rules: readonly Suppression[],
  preset: Preset = "strict",
) {
  return applySuppressions(resultOf(entries, preset), rules, {
    root: ROOT,
    catalog: NO_CATALOG,
    hasBuild: true,
  });
}

const SUGGESTION = entry({
  id: "file-conventions/loading",
  bucket: "would-apply",
  evidence: ["app/a/page.tsx", "app/b/page.tsx"],
  note: "seen in a; seen in b",
  gain: "gains a; gains b",
  reasons: [
    { note: "seen in a", gain: "gains a", evidence: ["app/a/page.tsx"] },
    { note: "seen in b", gain: "gains b", evidence: ["app/b/page.tsx"] },
  ],
});

describe("a dismissed suggestion", () => {
  it("should leave the bucket for not-applicable, with the reason and the file as evidence", () => {
    const result = apply([SUGGESTION], [{ entry: SUGGESTION.id, reason: "instant pages" }]);
    const [left] = result.entries;
    expect(left).toMatchObject({
      bucket: "not-applicable",
      evidence: ["next-coverage.json"],
      note: "dismissed in next-coverage.json: instant pages",
      suppressed: [{ reason: "instant pages", hides: ["would-apply"] }],
    });
    expect(left?.gain).toBeUndefined();
    expect(left?.reasons).toBeUndefined();
    expect(result).toMatchObject({ evaluated: 0, notApplicable: 1, suppressedEntries: 1 });
  });

  it("should stay over the files the rule does not name, with only their sentences", () => {
    const rule = { entry: SUGGESTION.id, files: ["app/a/"], reason: "r" };
    const result = apply([SUGGESTION], [rule]);
    expect(result.entries[0]).toMatchObject({
      bucket: "would-apply",
      evidence: ["app/b/page.tsx"],
      note: "seen in b",
      gain: "gains b",
    });
    expect(result.entries[0]?.reasons).toBeUndefined();
    expect(result).toMatchObject({ evaluated: 1, notApplicable: 0, suppressedEntries: 1 });
  });

  it("should be dismissed by rules that cover its files between them", () => {
    const result = apply(
      [SUGGESTION],
      [
        { entry: SUGGESTION.id, files: ["app/a/page.tsx"], reason: "one" },
        { entry: SUGGESTION.id, files: ["app/b/page.tsx"], reason: "two" },
      ],
    );
    expect(result.entries[0]?.bucket).toBe("not-applicable");
    expect(result.entries[0]?.note).toContain("one; two");
    expect(result.unusedSuppressions).toEqual([]);
  });
});

describe("findings on an API in use", () => {
  const constraint = (over: object) => over as unknown as ConstraintFinding;
  const removed = constraint({
    kind: "segment-config-removed",
    entry: "x",
    option: "cacheComponents",
    source: "next.config.ts",
    segments: [
      { file: "/project/app/a/page.tsx", exported: "revalidate" },
      { file: "/project/app/b/page.tsx", exported: "dynamic" },
    ],
  });
  const loop = constraint({
    kind: "redirect-loop",
    entry: "x",
    source: "next.config.ts",
    rules: [],
  });
  const BUSY = entry({
    id: "directives/use-client",
    alsoWouldApply: { gain: "g", evidence: ["app/a/page.tsx"] },
    unmatched: {
      note: "n",
      declarations: [
        { value: "posts", files: ["app/a/page.tsx"] },
        { value: "users", files: ["app/a/page.tsx", "app/b/page.tsx"] },
      ],
    },
    leaks: { note: "n", items: [{ module: "lib/db.ts", specifier: "server-only", chain: [] }] },
    directivesWithoutReason: {
      note: "n",
      items: [{ module: "app/a/page.tsx", exclusiveModules: 1 }],
    },
    constraints: { note: "both", items: [removed, loop] },
  });

  it("should dismiss a lost social image by the file that drops it, not by the one that sets it", () => {
    const lost = constraint({
      kind: "metadata-image-lost",
      segments: ["app/a/page.tsx", "app/b/page.tsx"].map((file) => ({
        file: `/project/${file}`,
        image: "/project/app/layout.tsx",
      })),
      unread: 0,
    });
    const used = entry({ id: "functions/x", constraints: { note: "n", items: [lost] } });
    const left = (file: string) =>
      apply([used], [{ entry: used.id, files: [file], reason: "r" }]).entries[0]?.constraints
        ?.items;
    expect(left("app/a/page.tsx")).toMatchObject([
      { segments: [{ file: "/project/app/b/page.tsx" }] },
    ]);
    expect(left("app/layout.tsx")).toEqual([lost]);
  });

  it("should dismiss the unawaited props of the named file only", () => {
    const reads = [{ prop: "params" as const, member: "id", line: 1 }];
    const files = ["app/a/route.ts", "app/b/route.ts"].map((file) => ({
      file: `/project/${file}`,
      reads,
    }));
    const used = entry({
      id: "file-conventions/route",
      constraints: { note: "n", items: [constraint({ kind: "unawaited-prop", files })] },
    });
    const result = apply([used], [{ entry: used.id, files: ["app/a/route.ts"], reason: "r" }]);
    expect(result.entries[0]?.constraints?.items).toMatchObject([
      { files: [{ file: "/project/app/b/route.ts" }] },
    ]);
  });

  it("should lose what sits in the named file and keep the rest", () => {
    const rule = { entry: BUSY.id, files: ["app/a/page.tsx"], reason: "r" };
    const result = apply([BUSY], [rule]);
    const [left] = result.entries;
    expect(left?.bucket).toBe("used");
    expect(left?.evidence).toEqual(BUSY.evidence);
    expect(left?.alsoWouldApply).toBeUndefined();
    expect(left?.unmatched?.declarations).toEqual([{ value: "users", files: ["app/b/page.tsx"] }]);
    expect(left?.leaks).toEqual(BUSY.leaks);
    expect(left?.directivesWithoutReason?.items).toEqual([]);
    expect(left?.constraints?.items).toMatchObject([
      { kind: "segment-config-removed", segments: [{ exported: "dynamic" }] },
      { kind: "redirect-loop" },
    ]);
    expect(left?.suppressed?.[0]?.hides).toEqual([
      "alsoWouldApply",
      "constraints",
      "directivesWithoutReason",
      "unmatched",
    ]);
    expect(result).toMatchObject({
      evaluated: 1,
      partiallyAdopted: 0,
      unmatchedDeclarations: 1,
      boundaryLeaks: 1,
      clientDirectivesWithoutReason: 0,
      constraintsContradicted: 2,
    });
  });

  it("should drop a whole constraint when the rule names the file it is about", () => {
    const rule = { entry: BUSY.id, files: ["next.config.ts"], reason: "r" };
    const result = apply([BUSY], [rule]);
    expect(result.entries[0]?.constraints).toBeUndefined();
    expect(result.constraintsContradicted).toBe(0);
  });

  it("should lose every channel to a rule over the entry, and stay in use", () => {
    const result = apply([BUSY], [{ entry: BUSY.id, reason: "r" }]);
    const [left] = result.entries;
    expect(left?.bucket).toBe("used");
    for (const channel of ["alsoWouldApply", "unmatched", "leaks", "constraints"] as const) {
      expect(left?.[channel]).toBeUndefined();
    }
    expect(left?.suppressed?.[0]?.hides).toContain("leaks");
  });
});

describe("a rule that hid nothing", () => {
  const quiet = entry({ id: "functions/fetch" });

  it("should be named, apart from one whose id nothing documents", () => {
    const rules = [
      { entry: "functions/fetch", files: ["app/x.tsx"], reason: "r" },
      { entry: "functions/fecth", reason: "r" },
    ];
    expect(apply([quiet], rules).unusedSuppressions).toEqual([
      { entry: "functions/fetch", files: ["app/x.tsx"], why: "hid-nothing" },
      { entry: "functions/fecth", why: "unknown-entry" },
    ]);
  });

  it("should not be called unused where the preset or a flag held the condition back", () => {
    const client = entry({ id: "directives/use-client" });
    const skipped = entry({ id: "functions/x", bucket: "not-evaluated", skippedForFlag: "f" });
    const rules = [
      { entry: client.id, reason: "r" },
      { entry: skipped.id, reason: "r" },
    ];
    expect(apply([client, skipped], rules, "default").unusedSuppressions).toEqual([]);
    expect(apply([client], rules.slice(0, 1), "strict").unusedSuppressions).toHaveLength(1);
  });
});

describe("a real project that dismisses findings", () => {
  const fixture = pinnedFixture("next-starter");
  const OPT_IN = "config/next-config-js/typedRoutes";

  /** The pinned project beside a file of its own, sharing the installed packages. */
  function copyWith(rules: readonly Suppression[]): string {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "next-coverage-dismiss-")));
    cpSync(fixture.path, root, {
      recursive: true,
      filter: (path) => !["node_modules", ".git"].includes(basename(path)),
    });
    symlinkSync(join(fixture.path, "node_modules"), join(root, "node_modules"));
    writeFileSync(join(root, "next-coverage.json"), JSON.stringify({ suppress: rules }));
    return root;
  }

  it.skipIf(!fixtureAvailable(fixture))("should state the dismissal in every rendering", () => {
    const before = okAnalysis(fixture, "strict").result;
    expect(before.entries.find((each) => each.id === OPT_IN)?.bucket).toBe("would-apply");

    const root = copyWith([{ entry: OPT_IN, reason: "paths come from a CMS" }]);
    const strict = analyse(root, { preset: "strict" });
    if (strict.kind !== "ok") throw new Error("expected the copy to analyse");
    const { result } = strict;
    expect(result.evaluated).toBe(before.evaluated - 1);
    expect(result.notApplicable).toBe(before.notApplicable + 1);
    for (const text of [renderReport(result, OPTIONS), renderFindings(result, OPTIONS)]) {
      expect(text).toContain(`${OPT_IN} (would-apply): paths come from a CMS`);
    }
    const report = serialiseReport(result, OPTIONS);
    expect(report.totals.suppressedEntries).toBe(1);
    expect(report.entries.find((each) => each.id === OPT_IN)?.suppressed).toEqual([
      { reason: "paths come from a CMS", hides: ["would-apply"] },
    ]);

    // The default preset never ran that condition, so it cannot say the rule is stale.
    const byDefault = analyse(root);
    if (byDefault.kind !== "ok") throw new Error("expected the copy to analyse");
    expect(byDefault.result.suppressedEntries).toBe(0);
    expect(byDefault.result.unusedSuppressions).toEqual([]);
  });
});
