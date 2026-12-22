import { readFileSync } from "node:fs";
import { isAbsolute, join, resolve, sep } from "node:path";

/** Read from the root of the analysed project, so each app of a workspace holds its own. */
export const SUPPRESSIONS_FILE = "next-coverage.json";

/** A finding somebody looked at and dismissed. */
export type Suppression = {
  /** The id of the entry the finding is reported on, as the JSON output spells it. */
  readonly entry: string;
  /**
   * The files it is dismissed for, as written: a path relative to the project, or a directory when
   * it ends in a slash. Absent when the dismissal covers the whole entry.
   */
  readonly files?: readonly string[];
  /** Required: a dismissal nobody can explain later is one nobody can review. */
  readonly reason: string;
};

export type SuppressionReading =
  | { readonly kind: "read"; readonly rules: readonly Suppression[] }
  | { readonly kind: "invalid"; readonly file: string; readonly problem: string };

const RULE_KEYS: ReadonlySet<string> = new Set(["entry", "files", "reason"]);

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** The rule, or what is wrong with it. A key nobody reads is refused: a misspelled one hides more. */
function readRule(value: unknown): Suppression | string {
  if (!isRecord(value)) return "is not an object";
  const unknown = Object.keys(value).find((key) => !RULE_KEYS.has(key));
  if (unknown !== undefined) return `has an unknown key '${unknown}'`;
  const { entry, files, reason } = value;
  if (!isText(entry)) return "names no 'entry'";
  if (!isText(reason)) return "gives no 'reason'";
  if (files === undefined) return { entry, reason };
  if (!Array.isArray(files) || files.length === 0 || !files.every(isText)) {
    return "has a 'files' that is not a list of paths; leave it out to cover the whole entry";
  }
  const absolute = files.find((file) => isAbsolute(file));
  if (absolute !== undefined) return `names '${absolute}', which is not relative to the project`;
  return { entry, files, reason };
}

/**
 * The findings the project dismissed. A file that cannot be read as one stops the run instead of
 * being ignored: carrying on would report what somebody dismissed, or hide what nobody did, and
 * neither would say why.
 */
export function readSuppressions(root: string): SuppressionReading {
  const file = join(root, SUPPRESSIONS_FILE);
  const invalid = (problem: string): SuppressionReading => ({ kind: "invalid", file, problem });

  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { kind: "read", rules: [] };
    return invalid("it could not be opened");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return invalid("it is not valid JSON");
  }

  if (!isRecord(parsed)) return invalid("it does not hold an object");
  const unknown = Object.keys(parsed).find((key) => key !== "suppress");
  if (unknown !== undefined) return invalid(`it has an unknown key '${unknown}'`);
  const { suppress = [] } = parsed;
  if (!Array.isArray(suppress)) return invalid("'suppress' is not a list");

  const rules: Suppression[] = [];
  for (const [index, value] of suppress.entries()) {
    const rule = readRule(value);
    if (typeof rule === "string") return invalid(`suppress[${index}] ${rule}`);
    rules.push(rule);
  }
  return { kind: "read", rules };
}

/** What joins the files of an import chain cited as one line of evidence. */
const CHAIN = " → ";

/**
 * Whether a rule covers a file, or an import chain cited as one: any file of it is enough, because
 * which end the finding is about depends on the condition. Both sides are resolved against the root, because the report spells
 * a file of a linked workspace package absolutely and the rule reaches it through `../`.
 */
export function covers(rule: Suppression, file: string, root: string): boolean {
  if (rule.files === undefined) return true;
  const paths = file.split(CHAIN).map((path) => resolve(root, path));
  return rule.files.some((written) => {
    const target = resolve(root, written);
    const inside = written.endsWith("/");
    return paths.some((path) => path === target || (inside && path.startsWith(target + sep)));
  });
}
