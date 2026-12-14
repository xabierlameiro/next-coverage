# Proposal

## Why

Next.js 16.5 ships its bundled documentation without the numeric ordering prefixes it carried
through 16.4: `dist/docs/01-app/03-api-reference/04-functions/` became
`dist/docs/app/api-reference/functions/`. The reader looks for the prefixed path only, so on 16.5.0
and 16.5.1, the current `latest`, no surface is derived and every run exits with status 4.

## What Changes

- The App Router API reference is located by the identity of its directories, `app` and
  `api-reference`, with any ordering prefix ignored, so the prefixed (16.2 to 16.4) and unprefixed
  (16.5) layouts are both read.
- When more than one directory answers to the same name, the surface is reported unavailable and
  the reason names the candidates, rather than one being picked.
- The reason given when no reference is found names what was looked for instead of a fixed
  prefixed path.
- Entry ids, domains, docs URLs and the rest of the derivation are unchanged. `docs.path` in the
  JSON output stays the path as shipped, so it carries no prefixes on 16.5.

## Capabilities

### New Capabilities

- `api-surface`: locating the App Router API reference inside the installed `next` package and
  deriving the surface entries from it.

### Modified Capabilities

None. No spec exists yet in this repository.

## Impact

- `src/collect/docs.ts`: how the reference root is found, and the unavailable reason.
- `src/collect/docs.test.ts`: derivation over synthetic trees in both layouts.
- No change to the CLI flags, the exit statuses or the JSON schema; `schemaVersion` stays 3.
- Out of scope: real 16.4/16.5 projects in `test-support/pinned-projects.json`, conditions for the
  pages 16.4 and 16.5 add, defaults re-measured against 16.4/16.5, and build manifests from those
  releases.
