# Proposal

## Why

The build contrast reads three manifests a production build writes. The suite holds samples
recorded from 16.2.6 and 16.3.0 only, so a shape change in 16.4 or 16.5 would pass CI. Builds of
16.4.6 and 16.5.1 were made and read: every manifest is version 4 with the same fields, and the
readers join every route. Nothing in the suite keeps that true.

## What Changes

- Manifests recorded from a build of a small app on 16.4.6 and on 16.5.1, both with
  `cacheComponents`, are committed under `test-support/manifests/<version>/`.
- `SNAPSHOT_VERSIONS` gains both versions, so every test looping over it reads them.
- The route-weight test counts the entries of each sample instead of assuming six.
- The join is checked on the new samples for a static handler, a dynamic handler, a page
  prerendered from `generateStaticParams` and a dynamic segment with no params.
- The supported minors move to `test-support/minors.ts`, shared by the pinned-project and the
  recorded-build tests.

## Capabilities

### New Capabilities

- `recorded-builds`: the build manifests the suite holds, and which releases they must represent.

### Modified Capabilities

None.

## Impact

- `test-support/manifests/`, `test-support/manifests.ts`, `test-support/minors.ts`.
- `src/collect/output.test.ts`, `src/pinned-projects.test.ts`.
- No change to the readers, the CLI, the exit statuses or the JSON schema.
- Out of scope: re-measuring the verdicts read against 16.3.0, and the defaults 16.4 and 16.5
  changed.
