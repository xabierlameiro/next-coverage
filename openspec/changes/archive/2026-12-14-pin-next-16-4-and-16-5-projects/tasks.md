# Tasks

## 1. Catalogue the pages 16.4.6 and 16.5 add

- [x] 1.1 Add `functions/use-server-inserted-html` (`next/navigation`) and
  `functions/image-optimizer-transform` (module `next/experimental/image-optimizer-transform`) to
  `FUNCTION_SHAPES`, with abstentions in `MEASURED_AND_DROPPED` dated 16.5.1 in `MEASURED_LATER`;
  verify with tests in `src/catalog/functions.test.ts` that each is detected on its import, ignored
  from another module, and abstains against 16.5.1
- [x] 1.2 Add `file-conventions/route-go` and `file-conventions/proxy-go` to `src/catalog/routing.ts`,
  gated on `experimental.goRoutes`, with abstentions dated 16.5.1; verify with tests in
  `src/catalog/routing.test.ts` for detection with the flag, not evaluated without it, and the
  reason

## 2. Pin the projects

- [x] 2.1 Add `next-starter`, `akhilaariyachandra` and `jarv-is` to
  `test-support/pinned-projects.json`; verify `pnpm fixtures` materializes all nine
- [x] 2.2 Add tests to `src/pinned-projects.test.ts`: the registry holds a project for each minor
  from 16.2 to 16.5, and each materialized project has the version it records installed; verify they
  pass
- [x] 2.3 Write the six snapshots with `pnpm vitest run src/pinned-projects.test.ts -u`, read each
  for the entries the projects were chosen for (`functions/navigation`, `ensureStatic`,
  `functions/use-server-inserted-html`, `next/root-params`), and commit them on their own

## 3. Integration

- [x] 3.1 Verify `pnpm typecheck`, `pnpm lint` and `pnpm test` pass with every fixture
  materialized and none skipped beyond the five that skip without them today
