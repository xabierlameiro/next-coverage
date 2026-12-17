#!/usr/bin/env node
// Extracts the value-audit cases from the tool's default-preset `--json` output.
//
//   node corpus/value/cases.mjs <projects.json> <out-dir> [suggestions|config] > cases.json
//
// `suggestions` (the default) takes every *would apply* entry and every `alsoWouldApply`.
// `config` takes what an entry carries about the project as it stands: a contradicted constraint,
// a declaration nothing matches, and a client module importing server-only code — one case per
// item, since each names its own file.
//
// projects.json maps each slug to { repo, commit, app }, where app is the analysed directory
// relative to the clone ("." for the root). <out-dir> holds <slug>.json for each slug.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const [projectsPath, outDir, which = "suggestions"] = process.argv.slice(2);
if (!projectsPath || !outDir || !["suggestions", "config"].includes(which)) {
  process.stderr.write("usage: cases.mjs <projects.json> <out-dir> [suggestions|config]\n");
  process.exit(1);
}

function configFindings(entry) {
  const found = [];
  for (const item of entry.constraints?.items ?? []) {
    found.push({ kind: `constraint:${item.kind}`, note: entry.constraints.note, item });
  }
  for (const item of entry.unmatched?.declarations ?? []) {
    found.push({ kind: "unmatched", note: entry.unmatched.note, item });
  }
  for (const item of entry.leaks?.items ?? []) {
    found.push({ kind: "leak", note: entry.leaks.note, item });
  }
  return found;
}

const projects = JSON.parse(readFileSync(projectsPath, "utf8"));
const cases = [];
for (const [slug, project] of Object.entries(projects).sort(([a], [b]) => (a < b ? -1 : 1))) {
  const result = JSON.parse(readFileSync(join(outDir, `${slug}.json`), "utf8"));
  if (result.preset !== "default") {
    throw new Error(`${slug}: expected the default preset, got ${result.preset}`);
  }
  for (const entry of result.entries) {
    if (which === "config") {
      configFindings(entry).forEach((finding, index) => {
        cases.push({
          case: `${slug}#${entry.id}#${index}`,
          project: slug,
          ...project,
          next: result.nextVersion,
          id: entry.id,
          ...finding,
          docs: entry.docs.path,
        });
      });
      continue;
    }
    const suggestion =
      entry.bucket === "would-apply"
        ? { kind: "would-apply", note: entry.note, gain: entry.gain, evidence: entry.evidence }
        : entry.alsoWouldApply
          ? { kind: "partial", ...entry.alsoWouldApply, usedIn: entry.evidence }
          : null;
    if (!suggestion) continue;
    cases.push({
      case: `${slug}#${entry.id}`,
      project: slug,
      ...project,
      next: result.nextVersion,
      id: entry.id,
      ...suggestion,
      docs: entry.docs.path,
    });
  }
}
process.stdout.write(`${JSON.stringify(cases, null, 2)}\n`);
