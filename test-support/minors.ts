/**
 * The minors the tool supports, from the first that ships its documentation to the latest stable.
 * A release users install with no pinned project or recorded build here is one a regression on
 * would pass CI. Extend it when a new minor goes stable, in the change that pins a project and
 * records a build on it.
 */
export const SUPPORTED_MINORS = ["16.2", "16.3", "16.4", "16.5"] as const;

export function minorOf(version: string): string {
  return version.split(".").slice(0, 2).join(".");
}
