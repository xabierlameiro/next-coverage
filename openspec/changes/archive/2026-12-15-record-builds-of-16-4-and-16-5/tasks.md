## 1. Recordings

- [x] 1.1 Commit the three manifests of the 16.4.6 and 16.5.1 `cacheComponents` builds
- [x] 1.2 Add both versions to `SNAPSHOT_VERSIONS` and update its comment

## 2. Tests

- [x] 2.1 Move the supported minors to `test-support/minors.ts` and use them in the pinned-project test
- [x] 2.2 Check that the recorded builds cover every supported minor
- [x] 2.3 Count the route-weight entries of each sample instead of assuming six
- [x] 2.4 Check the join of the new samples for both handlers and the dynamic segment

## 3. Verification

- [x] 3.1 `openspec validate --strict`, lint, typecheck and the full suite in CI mode
