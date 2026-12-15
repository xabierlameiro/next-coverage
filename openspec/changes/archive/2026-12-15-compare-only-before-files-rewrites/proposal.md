## Why

The interception check compares every rewrite against the paths a page or route handler serves, but only `beforeFiles` rewrites run before the filesystem. A returned list is applied as `afterFiles`, which runs after pages and route handlers; `fallback` runs after dynamic routes too. On `next start` 16.2.6 and 16.5.1 the page answered its own path under a list, `afterFiles` or `fallback` rule for it, and only `beforeFiles` rewrote it. So every interception reported for those rules was false.

## What Changes

- `rewrites` rules carry the phase they sit in; a returned list counts as `afterFiles`.
- The interception check compares only `beforeFiles` rewrites. Redirects are unchanged.
- An unread `afterFiles` or `fallback` rule no longer makes the check partial; an unread return whose phase cannot be told still does.
- README names `beforeFiles` in the interception sentence.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `build-constraints`: rewrites are compared only when applied before the filesystem.

## Impact

`src/collect/config.ts` (phase per rule, `readRewriteRules`), `src/collect/constraints.ts` (`sourcesBeforeFiles`), tests, README. No pinned snapshot changes. JSON schema unchanged.
