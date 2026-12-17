import type { PredicateSet } from "./types.js";

/**
 * Would-apply conditions withheld to the strict preset because maintainers do not act on them.
 *
 * `corpus/value/` judged 130 default-preset suggestions on 24 real projects. These six entries held
 * 78 of them, and none was adopted: the project had already chosen otherwise (raw images that are
 * data URLs or user uploads, params that only exist at runtime, an app behind a login), or the
 * gain was generic enough to hold on any project. Each figure is the audits' own: cases judged,
 * then how many were adopted. `adoption.test.ts` holds the list against the ledgers.
 */
export const RARELY_ADOPTED: ReadonlyMap<string, string> = new Map([
  ["components/image", "0 adopted of 19"],
  ["config/next-config-js/typedRoutes", "0 adopted of 18"],
  ["functions/generate-static-params", "0 adopted of 16"],
  ["config/next-config-js/reactCompiler", "0 adopted of 12"],
  ["file-conventions/metadata/sitemap", "0 adopted of 7"],
  ["functions/fetch", "0 adopted of 6"],
]);

/** The set with its proven condition withheld to the strict preset when the list names it. */
export function withheldWhenRarelyAdopted(predicate: PredicateSet): PredicateSet {
  if (!RARELY_ADOPTED.has(predicate.id) || predicate.wouldApply === undefined) return predicate;
  // The preset withholds a whole set; one also carrying an observed condition needs a different
  // reading, and none of these does.
  if (predicate.wouldApplyStrict !== undefined) {
    throw new Error(`'${predicate.id}' carries an observed condition beside the proven one`);
  }
  return { ...predicate, wouldApplyPreset: "strict" } as PredicateSet;
}
