# Changelog

All notable changes to this project are recorded here. From 0.1.1 on, release-please writes each
entry from the Conventional Commits merged to `main`. The project follows
[Semantic Versioning](https://semver.org/) with the `0.x` rule: a minor release may change the CLI or
the JSON contract. `schemaVersion` in the JSON output moves whenever its shape does, and the entry
says so.

## [0.3.0](https://github.com/xabierlameiro/next-coverage/compare/v0.2.0...v0.3.0) (2026-12-16)


### Features

* detect navigation and prefetch from next/cache ([#31](https://github.com/xabierlameiro/next-coverage/issues/31)) ([1272319](https://github.com/xabierlameiro/next-coverage/commit/1272319654986cf0b8065633d9b7bc1c2a0c93de))
* report a redirect whose destination its own source matches ([#44](https://github.com/xabierlameiro/next-coverage/issues/44)) ([e621e5e](https://github.com/xabierlameiro/next-coverage/commit/e621e5eab648264fae17cf7ae03dd3f74e49b6bb))
* report a renamed option set under both names ([#60](https://github.com/xabierlameiro/next-coverage/issues/60)) ([116d089](https://github.com/xabierlameiro/next-coverage/commit/116d089727121b8c210c5967d224ce3785a7b9c9))
* report a route a parameterised rule takes every request of ([#47](https://github.com/xabierlameiro/next-coverage/issues/47)) ([aca1402](https://github.com/xabierlameiro/next-coverage/commit/aca1402e8e4d029cedbe5fa2cf2b7933e136b28c))
* report options the installed release removed ([#51](https://github.com/xabierlameiro/next-coverage/issues/51)) ([c1b4e14](https://github.com/xabierlameiro/next-coverage/commit/c1b4e140291036b58a267deb760cf2b8175dde76))
* report the testing API turned on for every build ([#62](https://github.com/xabierlameiro/next-coverage/issues/62)) ([da09293](https://github.com/xabierlameiro/next-coverage/commit/da09293cb4853d466f2353c381e57c0aa3423351))
* say when a used API is deprecated by its page ([#52](https://github.com/xabierlameiro/next-coverage/issues/52)) ([8369bda](https://github.com/xabierlameiro/next-coverage/commit/8369bda663b0870ace861cad67f55818ce1aaf57))
* suggest the testing API where instant() runs against next start ([#59](https://github.com/xabierlameiro/next-coverage/issues/59)) ([e53a001](https://github.com/xabierlameiro/next-coverage/commit/e53a001504a209cd8285cb8390852c8ed4a29ff0))
* support Next.js 16.5 and pin projects on 16.4 and 16.5 ([#38](https://github.com/xabierlameiro/next-coverage/issues/38)) ([dc9fc70](https://github.com/xabierlameiro/next-coverage/commit/dc9fc701cfba70821db1a7743a5200a06c87877c))


### Bug Fixes

* **catalog:** suggest a default only for a slot missing a sibling's URL ([#50](https://github.com/xabierlameiro/next-coverage/issues/50)) ([5a7dead](https://github.com/xabierlameiro/next-coverage/commit/5a7dead3a6bbcc388f9294a532fc74056ce48da0))
* compare a literal rule with basePath false against the whole URL ([#54](https://github.com/xabierlameiro/next-coverage/issues/54)) ([2cf32d7](https://github.com/xabierlameiro/next-coverage/commit/2cf32d7b1aeac3468964e232ec70e870fb2aeb10))
* compare only beforeFiles rewrites against served paths ([#46](https://github.com/xabierlameiro/next-coverage/issues/46)) ([60759f7](https://github.com/xabierlameiro/next-coverage/commit/60759f7925a92783407a32ba9ffd3945acc84b7b))
* date verdicts against Next.js 16.5.1 ([#41](https://github.com/xabierlameiro/next-coverage/issues/41)) ([72b2faf](https://github.com/xabierlameiro/next-coverage/commit/72b2faf97379e2b323020a3d60054ce0068a2a0b))
* examine the option pages added in 16.5.2 ([#57](https://github.com/xabierlameiro/next-coverage/issues/57)) ([b9f732b](https://github.com/xabierlameiro/next-coverage/commit/b9f732b716d04dba610ddb5c91f495b758a6be11))
* examine the option pages without a readable condition ([#58](https://github.com/xabierlameiro/next-coverage/issues/58)) ([9f2846b](https://github.com/xabierlameiro/next-coverage/commit/9f2846b3f9329508e74322e762289cc87020a50d))
* examine turbopackGc against its 16.5 default ([#49](https://github.com/xabierlameiro/next-coverage/issues/49)) ([88aa4b9](https://github.com/xabierlameiro/next-coverage/commit/88aa4b9b94544e07239b14912ac921066518e8d7))
* keep a page a rewrite destination still reaches out of the interceptions ([#48](https://github.com/xabierlameiro/next-coverage/issues/48)) ([4a74f44](https://github.com/xabierlameiro/next-coverage/commit/4a74f44c09aa485c2c603c9c5b1c21712c684e1e))
* leave a literal rule with has or missing out of the interceptions ([#53](https://github.com/xabierlameiro/next-coverage/issues/53)) ([733ec54](https://github.com/xabierlameiro/next-coverage/commit/733ec541218515759636fb8cfb7d581932546ad4))
* match a parameterised rule with basePath false against the whole URL ([#55](https://github.com/xabierlameiro/next-coverage/issues/55)) ([faf246f](https://github.com/xabierlameiro/next-coverage/commit/faf246fc6b3b002cf131be7db90d66314f86e3af))
* match redirect and rewrite sources without regard to case ([#43](https://github.com/xabierlameiro/next-coverage/issues/43)) ([8d0a94e](https://github.com/xabierlameiro/next-coverage/commit/8d0a94efcb759348442dbf7e49f4fc7d7c8da885))
* read framework exports off a namespace or import(), and name what a run did not read ([#12](https://github.com/xabierlameiro/next-coverage/issues/12)) ([083337e](https://github.com/xabierlameiro/next-coverage/commit/083337e71817408fb0350b900dcf763002e418df))
* read more Playwright servers and the testing API without cacheComponents ([#61](https://github.com/xabierlameiro/next-coverage/issues/61)) ([7182f0f](https://github.com/xabierlameiro/next-coverage/commit/7182f0ffe9b9b3ccd885e6d0a770b82eb1c152c5))
* read the host of a font stylesheet link instead of searching the URL for it ([#22](https://github.com/xabierlameiro/next-coverage/issues/22)) ([d8ac975](https://github.com/xabierlameiro/next-coverage/commit/d8ac97511788ccbd190ed655e2f61add3c8de8f5))
* read the turbopackGc default from the config loader ([#56](https://github.com/xabierlameiro/next-coverage/issues/56)) ([032c236](https://github.com/xabierlameiro/next-coverage/commit/032c2369753cc3f483f6a959ecd9644ae0a6fa3e))
* rule out the runtime segment config under cacheComponents ([#42](https://github.com/xabierlameiro/next-coverage/issues/42)) ([d3f15d7](https://github.com/xabierlameiro/next-coverage/commit/d3f15d7ac15c2e9fcf41f6d33580c557d81e89b7))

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
