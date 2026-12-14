# Tasks

## 1. Locate the reference by directory identity

- [x] 1.1 Resolve `app` under `dist/docs`, then `api-reference` under it, comparing names after
  `stripOrderPrefix`; verify with tests in `src/collect/docs.test.ts` that derive the same ids,
  domains, titles and URLs from a prefixed, an unprefixed and a renumbered synthetic tree, and that
  `docRelativePath` is the path as shipped on each
- [x] 1.2 Report unavailable when a level has more than one candidate, naming each, and when nothing
  is found, naming `app/api-reference` and the installed version; verify with tests for both
  directories present, no `dist/docs`, and an empty reference directory
- [x] 1.3 Check README wording about the bundled documentation and `docs.path` still holds for both
  layouts; verify `pnpm test` passes, including `src/readme.test.ts`

## 2. Integration

- [x] 2.1 Run the built CLI against the published 16.3.0, 16.4.0 and 16.5.1 packages; verify each
  derives a surface, and that the 16.5.1 ids equal the 16.4.0 ids plus the four pages 16.5 adds
- [x] 2.2 Verify `pnpm typecheck`, `pnpm lint` and `pnpm test` pass

## Workflow follow-up

- Archive the change once the pull request is merged, which creates `openspec/specs/api-surface/`.
