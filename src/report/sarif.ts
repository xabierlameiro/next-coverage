import type { CoverageResult } from "./classify.js";
import {
  type Finding,
  type FindingRule,
  listFindings,
  type RunRoots,
  UNATTACHED_RULES,
} from "./findings.js";
import { suppressionNotes } from "./render.js";

/** The base every path is relative to. Declared without its address, which is this machine's. */
const REPOSITORY = "%SRCROOT%";

type Message = { readonly text: string };

type SarifLocation = {
  readonly physicalLocation: {
    readonly artifactLocation: { readonly uri: string; readonly uriBaseId: string };
    readonly region?: { readonly startLine: number };
  };
};

export type SarifLog = {
  readonly $schema: string;
  readonly version: "2.1.0";
  readonly runs: readonly {
    readonly tool: {
      readonly driver: {
        readonly name: string;
        readonly version: string;
        readonly informationUri: string;
        readonly rules: readonly {
          readonly id: string;
          readonly shortDescription: Message;
          readonly fullDescription: Message;
          readonly helpUri: string;
          readonly help: Message;
        }[];
      };
    };
    readonly originalUriBaseIds: Readonly<Record<string, { readonly description: Message }>>;
    readonly invocations: readonly {
      readonly executionSuccessful: boolean;
      readonly toolExecutionNotifications: readonly {
        readonly level: "note" | "error";
        readonly message: Message;
      }[];
    }[];
    readonly results: readonly {
      readonly ruleId: string;
      readonly ruleIndex: number;
      readonly level: "warning" | "note";
      readonly message: Message;
      readonly locations: readonly SarifLocation[];
      readonly relatedLocations?: readonly SarifLocation[];
      readonly properties: { readonly kinds: readonly string[] };
    }[];
  }[];
};

/** A path as a URI reference: `app/[id]/page.tsx` holds characters one cannot carry raw. */
function toUri(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function artifact(path: string): SarifLocation["physicalLocation"] {
  return { artifactLocation: { uri: toUri(path), uriBaseId: REPOSITORY } };
}

/** GitHub refuses more related locations than this on one result. */
const MOST_RELATED = 100;

/** Findings of one rule shown at one file, in the order they came: warnings first. */
function byAlert(findings: readonly Finding[]): readonly (readonly [Finding, ...Finding[]])[] {
  const alerts = new Map<string, [Finding, ...Finding[]]>();
  for (const finding of findings) {
    const alert = JSON.stringify([finding.rule, finding.files[0]]);
    const together = alerts.get(alert);
    if (together === undefined) alerts.set(alert, [finding]);
    else together.push(finding);
  }
  return [...alerts.values()];
}

/**
 * The findings as a SARIF 2.1.0 log, in the subset GitHub code scanning reads.
 *
 * A finding is about a file and not about a line, and GitHub requires one, so each points at the
 * first. GitHub tells alerts apart by rule, file and a hash of the line, which leaves two findings of
 * one rule in one file indistinguishable, so those are written as one result. No hash is written
 * here: the upload computes it, and warns about every one it did not compute itself.
 *
 * A dismissed finding is left out rather than carried as suppressed, because GitHub does not read
 * that field and would raise it. The dismissals are stated as notifications of the run.
 */
export function serialiseSarif(
  result: CoverageResult,
  run: RunRoots & { readonly toolVersion: string; readonly surfaceUnavailable?: string },
): SarifLog {
  const findings = listFindings(result, run);
  const known = new Map<string, FindingRule>([
    ...result.entries.map(({ id, title, docs }) => [id, { id, title, url: docs.url }] as const),
    ...Object.values(UNATTACHED_RULES).map((rule) => [rule.id, rule] as const),
  ]);
  const ids = [...new Set(findings.map((finding) => finding.rule))].sort();
  const rules = ids.flatMap((id) => known.get(id) ?? []);

  const notifications =
    run.surfaceUnavailable === undefined
      ? suppressionNotes(result).map((note) => ({
          level: "note" as const,
          message: { text: note.trim() },
        }))
      : [
          {
            level: "error" as const,
            message: { text: `Surface could not be derived: ${run.surfaceUnavailable}` },
          },
        ];

  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "next-coverage",
            version: run.toolVersion,
            informationUri: "https://github.com/xabierlameiro/next-coverage",
            rules: rules.map((rule) => ({
              id: rule.id,
              shortDescription: { text: rule.title },
              fullDescription: { text: `What next-coverage reports on ${rule.id}` },
              helpUri: rule.url,
              help: { text: rule.url },
            })),
          },
        },
        originalUriBaseIds: {
          [REPOSITORY]: { description: { text: "The root of the repository" } },
        },
        invocations: [
          {
            executionSuccessful: run.surfaceUnavailable === undefined,
            toolExecutionNotifications: notifications,
          },
        ],
        results: byAlert(findings).map((together) => {
          const [{ rule, level, title, files }] = together;
          const [file] = files;
          const others = [...new Set(together.flatMap((finding) => finding.files))].slice(1);
          const messages = together.map((finding) => finding.message);
          return {
            ruleId: rule,
            ruleIndex: ids.indexOf(rule),
            level,
            message: { text: `${title}: ${messages.join("\n\n")}` },
            locations: [{ physicalLocation: { ...artifact(file), region: { startLine: 1 } } }],
            ...(others.length === 0
              ? {}
              : {
                  relatedLocations: others
                    .slice(0, MOST_RELATED)
                    .map((other) => ({ physicalLocation: artifact(other) })),
                }),
            properties: { kinds: [...new Set(together.map((finding) => finding.kind))] },
          };
        }),
      },
    ],
  };
}
