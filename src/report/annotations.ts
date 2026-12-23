import type { CoverageResult } from "./classify.js";
import { spellingControls } from "./control-characters.js";
import { type Finding, listFindings, type RunRoots } from "./findings.js";
import { suppressionNotes } from "./render.js";

/** How many annotations of one level GitHub shows for a step. The rest stay in its log. */
const SHOWN_PER_LEVEL = 10;

/** The runner's own escapes. Without them a line feed ends the command and the rest is log. */
function escapeMessage(text: string): string {
  return text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

function escapeProperty(text: string): string {
  return escapeMessage(text).replaceAll(":", "%3A").replaceAll(",", "%2C");
}

const COMMANDS = { warning: "warning", note: "notice" } as const;

/**
 * The findings as workflow commands, which GitHub Actions turns into annotations on the files. A
 * finding has no line, so the first one is named: without it GitHub records line 0.
 */
export function renderAnnotations(
  result: CoverageResult,
  run: RunRoots & { readonly surfaceUnavailable?: string },
): string {
  if (run.surfaceUnavailable !== undefined) {
    const reason = `Surface could not be derived: ${run.surfaceUnavailable}`;
    return `::error title=next-coverage::${escapeMessage(reason)}\n`;
  }

  const findings = listFindings(result, run);
  const lines = findings.map(({ level, files, rule, message }) => {
    const [file, ...others] = files;
    const more = others.length === 0 ? "" : `\nand ${others.length} more: ${others.join(", ")}`;
    const title = escapeProperty(spellingControls(rule));
    // The path is escaped and not respelled: it has to name the file GitHub looks for.
    return `::${COMMANDS[level]} file=${escapeProperty(file)},line=1,title=${title}::${escapeMessage(message + more)}`;
  });

  const count = (level: Finding["level"]): number =>
    findings.filter((finding) => finding.level === level).length;
  const warnings = count("warning");
  const notes = count("note");
  // Plain lines, so they reach the log and annotate nothing.
  lines.push(`next-coverage: ${warnings} to look at, ${notes} to consider`);
  if (warnings > SHOWN_PER_LEVEL || notes > SHOWN_PER_LEVEL) {
    lines.push(
      `GitHub annotates the first ${SHOWN_PER_LEVEL} of each; all of them are listed above`,
    );
  }
  lines.push(...suppressionNotes(spellingControls(result)));
  return `${lines.join("\n")}\n`;
}
