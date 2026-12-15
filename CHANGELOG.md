# Changelog

All notable changes to this project are recorded here. From 0.1.1 on, release-please writes each
entry from the Conventional Commits merged to `main`. The project follows
[Semantic Versioning](https://semver.org/) with the `0.x` rule: a minor release may change the CLI or
the JSON contract. `schemaVersion` in the JSON output moves whenever its shape does, and the entry
says so.

## [0.3.0](https://github.com/xabierlameiro/next-coverage/compare/v0.2.0...v0.3.0) (2026-12-15)


### Features

* report a redirect whose destination its own source matches ([#44](https://github.com/xabierlameiro/next-coverage/issues/44)) ([d41b9ef](https://github.com/xabierlameiro/next-coverage/commit/d41b9ef7340f07b4fffc2876187bff1074e6481b))
* support Next.js 16.5 and pin projects on 16.4 and 16.5 ([#38](https://github.com/xabierlameiro/next-coverage/issues/38)) ([e10b6eb](https://github.com/xabierlameiro/next-coverage/commit/e10b6ebc7e7207b93e1bdb3e272f678edce8fddb))


### Bug Fixes

* date verdicts against Next.js 16.5.1 ([#41](https://github.com/xabierlameiro/next-coverage/issues/41)) ([ac20a50](https://github.com/xabierlameiro/next-coverage/commit/ac20a50d65658b2ffc2322a4ec6754309cf79f43))
* match redirect and rewrite sources without regard to case ([#43](https://github.com/xabierlameiro/next-coverage/issues/43)) ([c96d934](https://github.com/xabierlameiro/next-coverage/commit/c96d934767d705bce9244377071a87218fb83a09))
* rule out the runtime segment config under cacheComponents ([#42](https://github.com/xabierlameiro/next-coverage/issues/42)) ([a170e5f](https://github.com/xabierlameiro/next-coverage/commit/a170e5fa8677ffda0fa13912d71d1e3a4aa72c03))

## [0.2.0](https://github.com/xabierlameiro/next-coverage/compare/v0.1.2...v0.2.0) (2026-11-23)


### Features

* detect navigation and prefetch from next/cache ([#31](https://github.com/xabierlameiro/next-coverage/issues/31)) ([b1ee0c1](https://github.com/xabierlameiro/next-coverage/commit/b1ee0c17d19ff876b17c550726c9c76c389db0cb))

## [0.1.2](https://github.com/xabierlameiro/next-coverage/compare/v0.1.1...v0.1.2) (2026-10-25)


### Bug Fixes

* read the host of a font stylesheet link instead of searching the URL for it ([#22](https://github.com/xabierlameiro/next-coverage/issues/22)) ([2a66f9d](https://github.com/xabierlameiro/next-coverage/commit/2a66f9d0b33456ca2e5bf8d88515c822d291c5de))

## [0.1.1](https://github.com/xabierlameiro/next-coverage/compare/v0.1.0...v0.1.1) (2026-09-27)


### Bug Fixes

* read framework exports off a namespace or import(), and name what a run did not read ([#12](https://github.com/xabierlameiro/next-coverage/issues/12)) ([892d88d](https://github.com/xabierlameiro/next-coverage/commit/892d88de9aceb3c5385922f7aa719d66090e2335))

## 0.1.0 (2026-09-14)

First public release.

### Features

- The API surface derived from the documentation the installed Next.js ships (16.2 or later), and
  every API classified as used, would apply, not applicable or not evaluated.
- Documented constraints the project's code or configuration contradicts, with the count checked.
- Pair rules across files: cache tags and invalidations that do not meet, `revalidatePath` calls no
  route serves.
- The module graph: the client closure, `server-only` reached from the client with its import chain,
  and client code attributed per route.
- The build contrast: rendering-mode claims checked against the manifests of an existing production
  build.
- `--strict` for heuristics that report what was observed rather than proven, `--findings` for the
  findings without the inventory, and `--json` with `schemaVersion: 3`.
