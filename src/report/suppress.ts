import type { Catalog, Preset, Reason } from "../catalog/types.js";
import type { ConstraintFinding } from "../collect/constraints.js";
import { covers, SUPPRESSIONS_FILE, type Suppression } from "../collect/suppressions.js";
import {
  type ClassifiedEntry,
  type CoverageResult,
  constraintNote,
  LEAK_ENTRY,
  type SuppressedChannel,
  type UnusedSuppression,
} from "./classify.js";

/** What stays of a list of files or findings once the rules have taken theirs. */
type Hide = (channel: SuppressedChannel, file: string) => boolean;

type Argument = {
  readonly note?: string;
  readonly gain?: string;
  readonly evidence: readonly string[];
  readonly reasons?: readonly Reason[];
};

/**
 * A suggestion over the files still in play, or nothing when none is. Conditions composed into one
 * are filtered one at a time, so the sentence of a condition left with no file goes with it.
 */
function remainingArgument<T extends Argument>(
  argument: T,
  channel: SuppressedChannel,
  hide: Hide,
): T | undefined {
  const evidence = argument.evidence.filter((file) => !hide(channel, file));
  if (evidence.length === 0) return undefined;
  if (evidence.length === argument.evidence.length) return argument;
  if (argument.reasons === undefined) return { ...argument, evidence };

  const kept = new Set(evidence);
  const reasons = argument.reasons
    .map((reason) => ({ ...reason, evidence: reason.evidence.filter((file) => kept.has(file)) }))
    .filter((reason) => reason.evidence.length > 0);
  const { reasons: _composed, ...rest } = argument;
  // The cast restores the shape the spread took apart: the same argument with fewer reasons.
  return {
    ...rest,
    evidence,
    note: reasons.map((reason) => reason.note).join("; "),
    gain: reasons.map((reason) => reason.gain).join("; "),
    ...(reasons.length > 1 ? { reasons } : {}),
  } as unknown as T;
}

/**
 * A constraint over what is still in play. A rule naming the file the finding is about takes it
 * whole; the kinds that list several files each lose the ones named and keep the rest.
 */
function remainingConstraint(
  finding: ConstraintFinding,
  hidden: (file: string) => boolean,
): ConstraintFinding | undefined {
  // The file setting the image is not what the finding is about, so naming it dismisses nothing.
  if (finding.kind === "metadata-image-lost") {
    const segments = finding.segments.filter((segment) => !hidden(segment.file));
    return segments.length === 0 ? undefined : { ...finding, segments };
  }
  if (finding.kind === "unawaited-prop") {
    const files = finding.files.filter((each) => !hidden(each.file));
    return files.length === 0 ? undefined : { ...finding, files };
  }
  if (hidden(finding.kind === "slot-mode" ? finding.segment : finding.source)) return undefined;
  switch (finding.kind) {
    case "intercepted-route": {
      const routes = finding.routes.filter((route) => !hidden(route.serves));
      return routes.length === 0 ? undefined : { ...finding, routes };
    }
    case "unprefixed-asset": {
      const assets = finding.assets.filter((asset) => !hidden(asset.file));
      return assets.length === 0 ? undefined : { ...finding, assets };
    }
    case "segment-config-removed": {
      const segments = finding.segments.filter((segment) => !hidden(segment.file));
      return segments.length === 0 ? undefined : { ...finding, segments };
    }
    default:
      return finding;
  }
}

/**
 * One entry without what the rules dismissed. A suggestion with no file left moves the entry to
 * not-applicable, which is the bucket for an API ruled out by an explicit signal: this is one, and
 * the file holding it is the evidence. Nothing else changes bucket.
 */
function suppressEntry(
  entry: ClassifiedEntry,
  rules: readonly Suppression[],
  root: string,
): { readonly entry: ClassifiedEntry; readonly fired: ReadonlySet<Suppression> } {
  const hidden = new Map<Suppression, Set<SuppressedChannel>>();
  // Every rule covering a file is credited, so an overlap does not read as one of them being stale.
  const hide: Hide = (channel, file) => {
    const covering = rules.filter((rule) => covers(rule, file, root));
    for (const rule of covering) {
      const channels = hidden.get(rule) ?? new Set();
      hidden.set(rule, channels.add(channel));
    }
    return covering.length > 0;
  };

  const { alsoWouldApply, unmatched, leaks, directivesWithoutReason, constraints, ...rest } = entry;

  const also = alsoWouldApply && remainingArgument(alsoWouldApply, "alsoWouldApply", hide);
  const declarations = (unmatched?.declarations ?? [])
    .map((declaration) => ({
      ...declaration,
      files: declaration.files.filter((file) => !hide("unmatched", file)),
    }))
    .filter((declaration) => declaration.files.length > 0);
  const leaking = (leaks?.items ?? []).filter((leak) => !hide("leaks", leak.module));
  const contradicted = (constraints?.items ?? []).flatMap((finding) => {
    const left = remainingConstraint(finding, (file) => hide("constraints", file));
    return left === undefined ? [] : [left];
  });

  const channels = {
    ...(also === undefined ? {} : { alsoWouldApply: also }),
    ...(unmatched === undefined || declarations.length === 0
      ? {}
      : { unmatched: { ...unmatched, declarations } }),
    ...(leaks === undefined || leaking.length === 0 ? {} : { leaks: { ...leaks, items: leaking } }),
    // Kept when empty: the list says the examination ran, whoever dismissed what it found.
    ...(directivesWithoutReason === undefined
      ? {}
      : {
          directivesWithoutReason: {
            ...directivesWithoutReason,
            items: directivesWithoutReason.items.filter(
              (found) => !hide("directivesWithoutReason", found.module),
            ),
          },
        }),
    ...(contradicted.length === 0
      ? {}
      : { constraints: { note: constraintNote(contradicted), items: contradicted } }),
  };

  const suggested =
    entry.bucket === "would-apply" ? remainingArgument(rest, "would-apply", hide) : rest;
  if (hidden.size === 0) return { entry, fired: new Set() };

  const suppressed = [...hidden].map(([rule, hides]) => ({ ...rule, hides: [...hides].sort() }));
  if (suggested !== undefined) {
    return { entry: { ...suggested, ...channels, suppressed }, fired: new Set(hidden.keys()) };
  }

  const { note: _note, gain: _gain, reasons: _reasons, ...dismissed } = rest;
  const why = suppressed.filter((rule) => rule.hides.includes("would-apply"));
  return {
    entry: {
      ...dismissed,
      ...channels,
      bucket: "not-applicable",
      evidence: [SUPPRESSIONS_FILE],
      note: `dismissed in ${SUPPRESSIONS_FILE}: ${[...new Set(why.map((rule) => rule.reason))].join("; ")}`,
      suppressed,
    },
    fired: new Set(hidden.keys()),
  };
}

/**
 * Entries this run did not examine in full, because the preset or the missing build held a
 * condition back. A rule on one that hid nothing may be hiding it under `--strict`, so it is not
 * called unused here.
 */
function partlyExamined(
  catalog: Catalog,
  preset: Preset,
  hasBuild: boolean,
): (entry: ClassifiedEntry) => boolean {
  const held = new Set<string>(preset === "strict" ? [] : [LEAK_ENTRY]);
  for (const { predicates } of catalog.entries) {
    const { id, wouldApply, wouldApplyStrict, wouldApplyPreset, conditionCost } = predicates;
    const optIn =
      wouldApplyStrict !== undefined || (wouldApply !== undefined && wouldApplyPreset === "strict");
    if ((optIn && preset !== "strict") || (conditionCost === "BUILD" && !hasBuild)) held.add(id);
  }
  return (entry) =>
    held.has(entry.id) || entry.skippedForFlag !== undefined || entry.needsBuild !== undefined;
}

/**
 * The result without the findings the project dismissed, and with the dismissals stated: which
 * entries lost something, to which rule, and which rules did nothing. The figures describe what is
 * left, so a script deciding on one decides on what nobody has looked at yet.
 */
export function applySuppressions(
  result: CoverageResult,
  rules: readonly Suppression[],
  run: { readonly root: string; readonly catalog: Catalog; readonly hasBuild: boolean },
): CoverageResult {
  // With no surface there are no entries, and every rule would be called unknown.
  if (rules.length === 0 || result.entries.length === 0) return result;

  const fired = new Set<Suppression>();
  const entries = result.entries.map((entry) => {
    const own = rules.filter((rule) => rule.entry === entry.id);
    if (own.length === 0) return entry;
    const outcome = suppressEntry(entry, own, run.root);
    for (const rule of outcome.fired) fired.add(rule);
    return outcome.entry;
  });

  const byId = new Map(result.entries.map((entry) => [entry.id, entry]));
  const heldBack = partlyExamined(run.catalog, result.preset, run.hasBuild);
  const unusedSuppressions = rules.flatMap((rule): UnusedSuppression[] => {
    if (fired.has(rule)) return [];
    const named = {
      entry: rule.entry,
      ...(rule.files === undefined ? {} : { files: rule.files }),
    };
    const entry = byId.get(rule.entry);
    if (entry === undefined) return [{ ...named, why: "unknown-entry" }];
    return heldBack(entry) ? [] : [{ ...named, why: "hid-nothing" }];
  });

  /** How many findings a channel lost, taken off a figure that was counted before the rules. */
  const lost = (count: (entry: ClassifiedEntry) => number): number =>
    result.entries.reduce((total, entry) => total + count(entry), 0) -
    entries.reduce((total, entry) => total + count(entry), 0);
  const dismissed = lost((entry) => (entry.bucket === "would-apply" ? 1 : 0));

  return {
    ...result,
    entries,
    evaluated: result.evaluated - dismissed,
    notApplicable: result.notApplicable + dismissed,
    partiallyAdopted: entries.filter((entry) => entry.alsoWouldApply !== undefined).length,
    unmatchedDeclarations:
      result.unmatchedDeclarations - lost((entry) => entry.unmatched?.declarations.length ?? 0),
    boundaryLeaks: result.boundaryLeaks - lost((entry) => entry.leaks?.items.length ?? 0),
    ...(result.clientDirectivesWithoutReason === undefined
      ? {}
      : {
          clientDirectivesWithoutReason:
            result.clientDirectivesWithoutReason -
            lost((entry) => entry.directivesWithoutReason?.items.length ?? 0),
        }),
    constraintsContradicted:
      result.constraintsContradicted - lost((entry) => entry.constraints?.items.length ?? 0),
    suppressedEntries: entries.filter((entry) => entry.suppressed !== undefined).length,
    unusedSuppressions,
  };
}
