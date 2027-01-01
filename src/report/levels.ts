import type { ConstraintFinding } from "../collect/constraints.js";
import type { Declaration } from "../collect/ledger.js";
import { type ClassifiedEntry, constraintNote } from "./classify.js";

/**
 * `warning` where the framework does something other than what the code asks, `note` for something
 * to consider. Never an error: a finding does not fail a run here, and must not fail one through
 * another tool.
 */
export type Level = "warning" | "note";

/** Something the run found, named by the channel it came through. */
export type Found =
  | { readonly channel: "constraints"; readonly finding: ConstraintFinding }
  | {
      readonly channel: "unmatched";
      readonly declaration: Declaration;
      /** The option naming it, where it is a package the manifest does not declare. */
      readonly option: string | undefined;
    }
  | {
      readonly channel:
        | "leaks"
        | "directivesWithoutReason"
        | "suggestion"
        | "removedOptions"
        | "build";
    };

/** The one place a level is decided. Every output reads it here. */
export function levelOf(found: Found): Level {
  switch (found.channel) {
    case "constraints":
      // Restating a default changes nothing the framework does, so there is nothing to warn of.
      return found.finding.kind === "restates-default" ? "note" : "warning";
    case "unmatched":
      // An option naming a package the project does not have leaves the build as it was.
      return found.option === undefined ? (found.declaration.level ?? "warning") : "note";
    case "directivesWithoutReason":
    case "suggestion":
      return "note";
    case "leaks":
    case "removedOptions":
    case "build":
      return "warning";
  }
}

type Constraints = NonNullable<ClassifiedEntry["constraints"]>;
type Unmatched = NonNullable<ClassifiedEntry["unmatched"]>;

/** The constraints of one level, under the note of the rules behind those alone. */
export function constraintsAt(
  constraints: Constraints | undefined,
  level: Level,
): Constraints | undefined {
  if (constraints === undefined) return undefined;
  const items = constraints.items.filter(
    (finding) => levelOf({ channel: "constraints", finding }) === level,
  );
  if (items.length === 0) return undefined;
  return items.length === constraints.items.length
    ? constraints
    : { note: constraintNote(items), items };
}

export function unmatchedAt(unmatched: Unmatched | undefined, level: Level): Unmatched | undefined {
  if (unmatched === undefined) return undefined;
  const { option } = unmatched;
  const declarations = unmatched.declarations.filter(
    (declaration) => levelOf({ channel: "unmatched", declaration, option }) === level,
  );
  return declarations.length === 0 ? undefined : { ...unmatched, declarations };
}

/** An entry reduced to what it holds of each level, and to what it suggests. */
export type ByLevel = {
  readonly warnings?: ClassifiedEntry;
  readonly notes?: ClassifiedEntry;
  readonly suggestions?: ClassifiedEntry;
};

/**
 * Splits an entry so that each part can be listed under its level. Where the API is used is left
 * out of all three, and a suggestion keeps the files that make it apply.
 */
export function byLevel(entry: ClassifiedEntry): ByLevel {
  const { alsoWouldApply, unmatched, leaks, directivesWithoutReason, constraints, ...own } = entry;
  const suggested = entry.bucket === "would-apply";
  const { note, gain, reasons, reopenedFrom, ...bare } = own;
  const base: ClassifiedEntry = { ...(suggested ? bare : own), evidence: [] };

  const at = (level: Level): Partial<ClassifiedEntry> => {
    const rules = constraintsAt(constraints, level);
    const values = unmatchedAt(unmatched, level);
    return {
      ...(rules === undefined ? {} : { constraints: rules }),
      ...(values === undefined ? {} : { unmatched: values }),
      ...(leaks !== undefined && levelOf({ channel: "leaks" }) === level ? { leaks } : {}),
      ...(directivesWithoutReason !== undefined &&
      directivesWithoutReason.items.length > 0 &&
      levelOf({ channel: "directivesWithoutReason" }) === level
        ? { directivesWithoutReason }
        : {}),
    };
  };
  const warnings = at("warning");
  const notes = at("note");
  return {
    ...(Object.keys(warnings).length === 0 ? {} : { warnings: { ...base, ...warnings } }),
    ...(Object.keys(notes).length === 0 ? {} : { notes: { ...base, ...notes } }),
    ...(suggested
      ? { suggestions: own }
      : alsoWouldApply === undefined
        ? {}
        : { suggestions: { ...base, alsoWouldApply } }),
  };
}
