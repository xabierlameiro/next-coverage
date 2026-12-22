import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { covers, readSuppressions, SUPPRESSIONS_FILE } from "./suppressions.js";

function reading(content?: string) {
  const root = mkdtempSync(join(tmpdir(), "next-coverage-suppress-"));
  if (content !== undefined) writeFileSync(join(root, SUPPRESSIONS_FILE), content);
  return readSuppressions(root);
}

function problemOf(value: unknown): string {
  const read = reading(JSON.stringify(value));
  if (read.kind !== "invalid") throw new Error("expected the file to be refused");
  return read.problem;
}

const RULE = { entry: "components/image", reason: "data URLs" };

describe("reading the dismissals", () => {
  it("should hold no rule where the project has no file", () => {
    expect(reading()).toEqual({ kind: "read", rules: [] });
  });

  it("should read rules over an entry and over some of its files", () => {
    const scoped = { ...RULE, files: ["app/a.tsx", "app/legacy/"] };
    expect(reading(JSON.stringify({ suppress: [RULE, scoped] }))).toEqual({
      kind: "read",
      rules: [RULE, scoped],
    });
  });

  it("should read a file saved with a byte order mark", () => {
    expect(reading(`\uFEFF${JSON.stringify({ suppress: [RULE] })}`).kind).toBe("read");
  });

  it("should refuse a file that is not JSON, or not a file", () => {
    expect(reading("{ suppress: }")).toMatchObject({
      kind: "invalid",
      problem: "it is not valid JSON",
    });
    const root = mkdtempSync(join(tmpdir(), "next-coverage-suppress-"));
    mkdirSync(join(root, SUPPRESSIONS_FILE));
    expect(readSuppressions(root).kind).toBe("invalid");
  });

  it.each([
    [[], "does not hold an object"],
    [{ supress: [] }, "unknown key 'supress'"],
    [{ suppress: {} }, "'suppress' is not a list"],
    [{ suppress: [RULE, "components/image"] }, "suppress[1] is not an object"],
    [{ suppress: [{ reason: "x" }] }, "suppress[0] names no 'entry'"],
    [{ suppress: [{ entry: "components/image", reason: " " }] }, "gives no 'reason'"],
    [{ suppress: [{ ...RULE, file: "app/a.tsx" }] }, "unknown key 'file'"],
    [{ suppress: [{ ...RULE, files: [] }] }, "not a list of paths"],
    [{ suppress: [{ ...RULE, files: "app/a.tsx" }] }, "not a list of paths"],
    [{ suppress: [{ ...RULE, files: ["/srv/app/a.tsx"] }] }, "not relative to the project"],
  ])("should refuse %j and say why", (value, problem) => {
    expect(problemOf(value)).toContain(problem);
  });
});

describe("what a rule covers", () => {
  const over = (...files: string[]) => ({ ...RULE, files });

  it("should cover every file when it names none", () => {
    expect(covers(RULE, "app/a.tsx", "/p")).toBe(true);
  });

  it("should match a file however the two sides spell it", () => {
    expect(covers(over("./app/a.tsx"), "app/a.tsx", "/p")).toBe(true);
    expect(covers(over("app/a.tsx"), "/p/app/a.tsx", "/p")).toBe(true);
    expect(covers(over("app/a.tsx"), "app/b.tsx", "/p")).toBe(false);
  });

  it("should cover a directory only when the slash says it is one", () => {
    expect(covers(over("app/old/"), "app/old/x/page.tsx", "/p")).toBe(true);
    expect(covers(over("app/old/"), "app/older/page.tsx", "/p")).toBe(false);
    expect(covers(over("app/old"), "app/old/page.tsx", "/p")).toBe(false);
  });

  it("should cover an import chain by any file it cites", () => {
    const chain = "app/a/page.tsx → lib/b.ts → shared/c.ts";
    expect(covers(over("app/a/page.tsx"), chain, "/p")).toBe(true);
    expect(covers(over("shared/c.ts"), chain, "/p")).toBe(true);
    expect(covers(over("lib/"), chain, "/p")).toBe(true);
    expect(covers(over("lib/c.ts"), chain, "/p")).toBe(false);
  });

  it("should reach a linked workspace package", () => {
    expect(covers(over("../../packages/ui/"), "/r/packages/ui/a.tsx", "/r/apps/web")).toBe(true);
  });
});
