# Tasks

## 1. The condition

- [x] 1.1 Write the condition in `src/catalog/functions.ts`, as a strict condition on
  `functions/use-server-inserted-html` filed in `GRAFO_CONDITIONS`, and remove the entry's
  abstention from `MEASURED_AND_DROPPED` and `MEASURED_LATER`; verify with tests in
  `src/catalog/functions.test.ts` for each scenario of the spec: client file, registry present,
  server-only importer, type-only import, and absence under the default preset
- [x] 1.2 Update the test that expected the abstention, so it covers only the image optimizer
  transform; verify `src/catalog/functions.test.ts` passes

## 2. The vendored case

- [x] 2.1 Add `styled-components` to `test-support/incomplete-app/package.json` and a segment
  `app/estilado/` whose page renders a `'use client'` component styled with it, documented in the
  fixture's README; register the case in `CASES` in `src/catalog/corpus.test.ts` with
  `strict: true`; verify the case fires and cites the client component
- [x] 2.2 Assert in `src/catalog/functions.test.ts` that the condition does not fire on the pinned
  project holding a real registry (`akhilaariyachandra`); verify it passes with the fixture
  materialized and skips without it

## 3. Integration

- [x] 3.1 Verify `pnpm typecheck`, `pnpm lint` and, with every fixture materialized and
  `NEXT_COVERAGE_REQUIRE_FIXTURES=1`, `pnpm test` pass, and that no snapshot changes

## Workflow follow-up

- Archive the change once its tasks are complete.
