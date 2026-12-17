import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RARELY_ADOPTED } from "./adoption.js";
import { ALL_PREDICATES } from "./build.js";

type Row = { readonly id: string; readonly verdict: string };

const VALUE = join(import.meta.dirname, "..", "..", "corpus", "value");
const rows: readonly Row[] = ["ledger.json", "ledger-b.json"].flatMap(
  (name) => JSON.parse(readFileSync(join(VALUE, name), "utf8")) as Row[],
);

describe("suggestions withheld for want of adoption", () => {
  it.each([...RARELY_ADOPTED])("should match the ledgers for %s", (id, figure) => {
    const judged = rows.filter((row) => row.id === id);
    const adopted = judged.filter((row) => row.verdict === "adopt").length;
    expect(judged.length).toBeGreaterThanOrEqual(6);
    expect(`${adopted} adopted of ${judged.length}`).toBe(figure);
  });

  it("should withhold each listed condition to the strict preset", () => {
    for (const id of RARELY_ADOPTED.keys()) {
      const set = ALL_PREDICATES.find((candidate) => candidate.id === id);
      expect(set?.wouldApply, id).toBeDefined();
      expect(set?.wouldApplyPreset, id).toBe("strict");
    }
  });
});
