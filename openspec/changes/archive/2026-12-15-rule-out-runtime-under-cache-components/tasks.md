## 1. Constraint

- [x] 1.1 Report a `runtime` export under `cacheComponents` in the removed-segment-config constraint
- [x] 1.2 Test it for both values and for the flag off

## 2. Catalog

- [x] 2.1 Give each flag dismissal its own note and add `runtime` under `cacheComponents`
- [x] 2.2 Test the dismissal, its note, and that a route exporting it is still used

## 3. Verification

- [x] 3.1 Update the pinned snapshots and read the diff
- [x] 3.2 `openspec validate --strict`, lint, typecheck and the full suite in CI mode
