import { readdirSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import type { Reason } from "../catalog/types.js";
import type { ConstraintFinding } from "../collect/constraints.js";
import { IMPORT_CHAIN } from "../collect/suppressions.js";
import type { ClassifiedEntry, CoverageResult, SuppressedChannel } from "./classify.js";
import { type Level, levelOf } from "./levels.js";
import {
  constraintStatements,
  lostImageSentence,
  unawaitedSentence,
  undeclaredSentence,
  unmatchedSentence,
  unmatchedSubject,
} from "./statements.js";

/**
 * A finding on its own, for an output that lists findings rather than entries. One per thing a
 * reader would fix or dismiss, whatever number of files it cites.
 */
export type Finding = {
  /** The entry it is reported on, or one of `UNATTACHED_RULES` where it belongs to none. */
  readonly rule: string;
  /** The JSON field it comes from, or `would-apply`. */
  readonly kind: SuppressedChannel | "removedOptions" | "build";
  readonly level: Level;
  readonly title: string;
  readonly message: string;
  /** Relative to the repository, with forward slashes. The first is the one it is shown at. */
  readonly files: readonly [string, ...string[]];
};

export type FindingRule = { readonly id: string; readonly title: string; readonly url: string };

const README = "https://github.com/xabierlameiro/next-coverage#what-it-reports";

/** Rules for the findings no entry holds. */
export const UNATTACHED_RULES = {
  removedOption: { id: "removed-option", title: "Removed configuration option", url: README },
  build: { id: "build-contrast", title: "Build contrast", url: README },
} as const satisfies Readonly<Record<string, FindingRule>>;

export type RunRoots = { readonly projectRoot: string; readonly repositoryRoot: string };

/** A file standing for a directory, which nothing can annotate: the one that renders it first. */
function fileOf(path: string): string | undefined {
  const stats = statSync(path, { throwIfNoEntry: false });
  if (stats === undefined || !stats.isDirectory()) return path;
  const names = readdirSync(path, { withFileTypes: true })
    .filter((child) => child.isFile())
    .map((child) => child.name)
    .sort();
  const name = names.find((child) => /^(page|default|layout|route)\./.test(child)) ?? names[0];
  return name === undefined ? undefined : join(path, name);
}

/**
 * The files a finding cites, as the repository names them. An import chain contributes each of its
 * files, and a path outside the repository none. The manifest stands in when nothing is left,
 * because GitHub drops a result that has no location.
 */
function locate(cited: readonly string[], roots: RunRoots): readonly [string, ...string[]] {
  const toRepository = (path: string): string =>
    relative(roots.repositoryRoot, path).split(sep).join("/");
  const found = new Set<string>();
  for (const path of cited.flatMap((each) => each.split(IMPORT_CHAIN))) {
    const file = fileOf(resolve(roots.projectRoot, path));
    if (file === undefined) continue;
    const named = toRepository(file);
    if (named !== "" && !named.startsWith("../") && !isAbsolute(named)) found.add(named);
  }
  const [first, ...rest] = found;
  return first === undefined
    ? [toRepository(join(roots.projectRoot, "package.json"))]
    : [first, ...rest];
}

type Suggested = {
  readonly note?: string;
  readonly gain?: string;
  readonly evidence: readonly string[];
  readonly reasons?: readonly Reason[];
};

/** The file each statement of a constraint is about; the configuration, for most. */
function constraintFiles(finding: ConstraintFinding, index: number): readonly string[] {
  // Each file is a finding of its own, built where the others are.
  if (finding.kind === "metadata-image-lost" || finding.kind === "unawaited-prop") return [];
  if (finding.kind === "slot-mode") return finding.staticSlots.map((slot) => slot.directory);
  if (finding.kind === "unprefixed-asset") {
    return [finding.assets[index]?.file ?? finding.source, finding.source];
  }
  if (finding.kind === "intercepted-route") {
    const serves = finding.routes[index]?.serves;
    return serves === undefined ? [finding.source] : [finding.source, serves];
  }
  return [finding.source];
}

function constraintFindings(finding: ConstraintFinding): readonly {
  readonly message: string;
  readonly cited: readonly string[];
}[] {
  if (finding.kind === "metadata-image-lost") {
    return finding.segments.map((segment) => ({
      message: `This file ${lostImageSentence(segment)}`,
      cited: [segment.file, segment.image],
    }));
  }
  if (finding.kind === "unawaited-prop") {
    return finding.files.map((each) => ({
      message: `This file ${unawaitedSentence(each)}`,
      cited: [each.file],
    }));
  }
  // Fixed in the segment rather than in the configuration, so each one is a finding of its own.
  if (finding.kind === "segment-config-removed") {
    return finding.segments.map((segment) => ({
      message: `This file exports ${segment.exported}. ${finding.option} is on, and ${finding.consequence}`,
      cited: [segment.file, finding.source],
    }));
  }
  return constraintStatements(finding).flatMap((statement, index) =>
    statement.subject === undefined
      ? []
      : [
          {
            message: [`${statement.subject} ${statement.said}`, ...(statement.details ?? [])].join(
              "\n",
            ),
            cited: constraintFiles(finding, index),
          },
        ],
  );
}

/** How many findings hang off an entry, suggestions aside. The same ones `listFindings` lists. */
export function countAttached(entry: ClassifiedEntry): number {
  const { unmatched, leaks, directivesWithoutReason, constraints } = entry;
  const declared = unmatched?.declarations.length ?? 0;
  return (
    (unmatched?.option === undefined ? declared : Math.min(declared, 1)) +
    (leaks?.items.length ?? 0) +
    (directivesWithoutReason?.items.length ?? 0) +
    (constraints?.items.flatMap(constraintFindings).length ?? 0)
  );
}

function entryFindings(entry: ClassifiedEntry, roots: RunRoots): Finding[] {
  const found: Finding[] = [];
  const add = (
    finding: Pick<Finding, "kind" | "level" | "message">,
    cited: readonly string[],
  ): void => {
    const files = locate(cited, roots);
    found.push({ ...finding, rule: entry.id, title: entry.title, files });
  };

  const suggest = (kind: "would-apply" | "alsoWouldApply", suggested: Suggested): void => {
    // One finding per condition that fired, so each sentence sits on the files it is about.
    const reasons = suggested.reasons ?? [
      { note: suggested.note ?? "", gain: suggested.gain ?? "", evidence: suggested.evidence },
    ];
    for (const reason of reasons) {
      const cited = [...reason.evidence].sort();
      add(
        {
          kind,
          level: levelOf({ channel: "suggestion" }),
          message: [reason.note, reason.gain].filter((line) => line !== "").join("\n"),
        },
        cited,
      );
    }
  };

  for (const finding of entry.constraints?.items ?? []) {
    for (const { message, cited } of constraintFindings(finding)) {
      const level = levelOf({ channel: "constraints", finding });
      add({ kind: "constraints", level, message }, cited);
    }
  }
  for (const leak of entry.leaks?.items ?? []) {
    const chain = leak.chain.length > 1 ? [leak.chain.join(IMPORT_CHAIN)] : [];
    const message = [`${entry.leaks?.note}: imports ${leak.specifier}`, ...chain].join("\n");
    add({ kind: "leaks", level: levelOf({ channel: "leaks" }), message }, [
      leak.module,
      ...leak.chain,
    ]);
  }
  const { option, declarations = [] } = entry.unmatched ?? {};
  // One edit to one list, however many packages it names.
  const [first] = option === undefined ? [] : declarations;
  if (option !== undefined && first !== undefined) {
    add(
      {
        kind: "unmatched",
        level: levelOf({ channel: "unmatched", declaration: first, option }),
        message: undeclaredSentence(option, declarations),
      },
      declarations.flatMap(({ files }) => files),
    );
  }
  for (const declaration of option === undefined ? declarations : []) {
    const more = unmatchedSentence(declaration);
    const said = `${unmatchedSubject(declaration)}: ${entry.unmatched?.note}`;
    const message = more === undefined ? said : `${said}. ${more}`;
    const level = levelOf({ channel: "unmatched", declaration, option });
    add({ kind: "unmatched", level, message }, declaration.files);
  }
  for (const directive of entry.directivesWithoutReason?.items ?? []) {
    const message = entry.directivesWithoutReason?.note ?? "";
    const level = levelOf({ channel: "directivesWithoutReason" });
    add({ kind: "directivesWithoutReason", level, message }, [directive.module]);
  }
  if (entry.bucket === "would-apply") suggest("would-apply", entry);
  if (entry.alsoWouldApply !== undefined) suggest("alsoWouldApply", entry.alsoWouldApply);
  return found;
}

/**
 * Every finding the run left standing, warnings first: GitHub shows the first few annotations of a
 * step, and those are the ones worth the space. The order within a level is the report's own.
 */
export function listFindings(result: CoverageResult, roots: RunRoots): readonly Finding[] {
  const found: Finding[] = result.entries.flatMap((entry) => entryFindings(entry, roots));
  for (const removed of result.removedOptions) {
    found.push({
      rule: UNATTACHED_RULES.removedOption.id,
      kind: "removedOptions",
      level: levelOf({ channel: "removedOptions" }),
      title: UNATTACHED_RULES.removedOption.title,
      message: `${removed.option} is set, and Next.js ${removed.removedIn} removed it, so the build ignores it: ${removed.migration}`,
      files: locate([removed.source], roots),
    });
  }
  for (const contrast of result.contrast.findings) {
    found.push({
      rule: UNATTACHED_RULES.build.id,
      kind: "build",
      level: levelOf({ channel: "build" }),
      title: UNATTACHED_RULES.build.title,
      message: `${contrast.route}: expected ${contrast.expected}\nthe build recorded it ${contrast.recorded}`,
      files: locate([contrast.source], roots),
    });
  }
  return [
    ...found.filter((finding) => finding.level === "warning"),
    ...found.filter((finding) => finding.level === "note"),
  ];
}
