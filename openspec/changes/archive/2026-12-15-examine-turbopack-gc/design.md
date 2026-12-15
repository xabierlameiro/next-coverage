## Review of changed defaults

`export const defaultConfig` in `dist/esm/server/config-shared.js`, compared between 16.3.0, 16.4.6 and 16.5.1, plus the option pages:

| Key | Change | Page in 16.5.1 docs | Action |
| --- | --- | --- | --- |
| `turbopackGc` | `false` → `true` in 16.5.0 (Turbopack side, not in `defaultConfig`) | own page | examined here |
| `turbopackSharedRuntime` | new, `true` in production | a row in the Turbopack flags table | no entry |
| `strictRouteMatching`, `explicitParallelRouteChildren` | new in 16.4, `true` | none | no entry; see below |
| `durableUseCacheEntries`, `collapseAdapterRoutes`, `reactBrowserBailout`, `imgOptMozjpeg`, `imgOptSafeMode` | new or changed | none, or only on a function page | no entry |
| `lockDistDir`, `appNewScrollHandler` | removed in 16.5 and 16.4 | upgrade guide | separate follow-up: removed flags |

The restatement check reads `defaultConfig` from the installed release, so it tracks every scalar change above by itself. `turbopackGc` is set on the Rust side, so `turbopackGc: true` on 16.5 is not reported as restating a default. A page-text reader for one option was not added.

## Found on the way

A named parallel slot without `default` that a child route leaves unmatched fails `next build` on 16.2.6, 16.4.6 and 16.5.1, with webpack and Turbopack alike. 16.4 changes the message and adds `deprecated.looseRouteMatching` as an opt-out. The `default` entry still says such a slot 404s on a hard navigation. Left for its own change.
