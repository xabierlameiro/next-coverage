# Proposal

## Why

With `cacheComponents` on, `next build` stops on any route that exports `runtime`, `'nodejs'`
included. Builds of 16.2.6, 16.3.0, 16.4.6 and 16.5.1 all fail with *Route segment config
"runtime" is not compatible with `nextConfig.cacheComponents`*, and the same app builds without
the export. The tool says nothing about such an export, and under `--strict` it suggests the
opposite: the runtime entry's restatement, *no route in this project pins a runtime*, is reported
as would-apply on four pinned projects that enable the flag. Following it breaks their build.

## What Changes

- The removed-segment-config constraint also reports a segment exporting `runtime` while
  `cacheComponents` is on, with the same consequence: the build stops on it.
- `file-conventions/route-segment-config/runtime` is not applicable where `cacheComponents` is
  enabled, as `dynamicParams` already is, so its strict restatement is never reported there.
- The constraint's heading and consequence stop attributing the rule to the documentation alone:
  the option *removes or does not accept* these configs, and the build stops on them.
- Each flag dismissal carries its own note. `dynamicParams` keeps its wording; `runtime` states
  what the build does, since 16.2 and 16.3 document the conflict only for `'edge'`.

## Capabilities

### New Capabilities

- `build-constraints`: combinations in a project that a build refuses, reported as consequences.

### Modified Capabilities

- `api-catalog`: the runtime segment option is ruled out under Cache Components.

## Impact

- `src/collect/constraints.ts`, `src/catalog/routing.ts`, `src/report/classify.ts` and their tests.
- Strict snapshots of the pinned projects enabling the flag move `runtime` from would-apply to
  not-applicable; default snapshots move it from not-evaluated to not-applicable.
- No change to the CLI flags, the exit statuses or the JSON schema.
