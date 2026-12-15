# Proposal

## Why

The intercepted-route constraint compares a redirect or rewrite `source` with the served paths
exactly. Next.js matches `source` case-insensitively: a redirect from `/Cuenta` answers a request
for `/cuenta`, which a page serves, and the page is never reached. The tool reports nothing for it.
The 16.5 pages for redirects, rewrites and headers state the rule; the matcher has applied it since
16.2 at least, unless `experimental.caseSensitiveRoutes` is `true`.

## What Changes

- A plain `source` intercepts a served path that equals it ignoring case, unless
  `experimental.caseSensitiveRoutes` resolves to `true`, where only an exact match does.
- Where that flag cannot be read, exact matches are still reported, and a rule that differs from a
  served path only in case is named as not compared.
- The `build-constraints` purpose is widened to the consequences it already reports, not only the
  ones a build refuses.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `build-constraints`: intercepted routes are matched the way the framework matches them.

## Impact

- `src/collect/constraints.ts` and its tests; `openspec/specs/build-constraints/spec.md`.
- No pinned project writes a rule differing from a served path only in case, so no snapshot moves.
- Out of scope:
  - A redirect whose source and destination differ only in case, which the 16.5 page says
    redirects to itself.
  - `afterFiles` and `fallback` rewrites, which apply after the filesystem and so do not take a
    request from a page that serves it, are compared like `beforeFiles` today.
