# Proposal

## Why

Every pinned real project resolves Next.js 16.2 or 16.3, while `latest` is 16.5.1 and the 16.4
line ends at 16.4.6. Nothing in the suite reads the documentation, defaults or source shapes of a
release a user installs today, so a regression on 16.4 or 16.5 would pass CI. Pinning projects on
those releases also shows that the surface they document is not fully catalogued: four pages have
no predicate set, which the suite refuses on any pinned project.

## What Changes

- Three public projects are pinned in `test-support/pinned-projects.json`. Each is MIT licensed
  and installs from its lockfile with no script run:
  - `next-starter` (Skolaczk/next-starter): 16.4.6, npm lockfile, reads `next/root-params`.
  - `akhilaariyachandra` (akhila-ariyachandra/akhilaariyachandra.com): 16.5.0, exports
    `ensureStatic` and calls `useServerInsertedHTML`.
  - `jarv-is` (jakejarvis/jarv.is): 16.5.1, imports `navigation` from `next/cache`.
- Their default and strict snapshots are committed under `test-support/snapshots/`.
- The four pages these releases add get a predicate set each. Use is detected, and each abstains
  from suggesting, with a reason read against 16.5.1:
  - `functions/use-server-inserted-html`, documented from 16.4.6: an import from
    `next/navigation`.
  - `functions/image-optimizer-transform`: any import of
    `next/experimental/image-optimizer-transform`.
  - `file-conventions/route-go`: a `route.go` file in a segment of the app directory, gated on
    `experimental.goRoutes`.
  - `file-conventions/proxy-go`: a `proxy.go` file at the project root or in `src`, gated on
    `experimental.goRoutes`.

## Capabilities

### New Capabilities

- `api-catalog`: which documented pages carry a predicate set, and what each detects or argues.
- `pinned-projects`: the real projects the suite reads, and which releases they must represent.

### Modified Capabilities

None.

## Impact

- `test-support/pinned-projects.json` and `test-support/snapshots/`: three projects, six snapshots.
- `src/catalog/function-modules.ts`, `src/catalog/functions.ts` and `src/catalog/routing.ts`: four
  predicate sets.
- CI materializes three more projects, which adds clone and install time.
- No change to the CLI, the exit statuses or the JSON schema.
- Depends on `support-unprefixed-docs-layout`: without it the 16.5 projects derive no surface.
- Out of scope: a would-apply condition for `useServerInsertedHTML` (a declared `styled-components`
  with no registry), which would reopen its abstention; the documented rule that `proxy.go` and
  `proxy.ts` cannot coexist; and re-measuring the verdicts read against 16.3.0.
