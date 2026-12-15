# Design

## Context

`src/collect/output.ts` reads `prerender-manifest.json` (version 4, `renderingMode` per entry),
`app-path-routes-manifest.json` and `diagnostics/route-bundle-stats.json`. Four builds were made
with npm in a scratch directory: 16.4.6 and 16.5.1, each with and without `cacheComponents`. The
CLI read all four with the join complete, no disagreement and every figure readable. Without
`cacheComponents` the entries carry no `renderingMode`, a case the reader already handles.

## Decisions

- Record the `cacheComponents` builds. They hold both modes, a dynamic route prerendered
  through its pattern and a handler left out, which are the shapes the readers decide from. The
  plain builds add only absent modes.
- Commit the manifests whole. Each is under 13 KB, and an untrimmed copy is what the build wrote.
- The app recorded is a minimal one, not a pinned project: the earlier samples came from real
  projects, but building a pinned project runs its code, which the fixtures never do, and the
  shapes do not depend on the app.
- Move the supported minors to one module. Two lists would drift.

## Risks

- A later patch of 16.4 or 16.5 may change a manifest. The samples are dated by version, and the
  next minor gets its own.
