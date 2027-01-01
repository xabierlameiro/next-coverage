# Changelog

All notable changes to this project are recorded here. From 0.1.1 on, release-please writes each
entry from the Conventional Commits merged to `main`. The project follows
[Semantic Versioning](https://semver.org/) with the `0.x` rule: a minor release may change the CLI or
the JSON contract. `schemaVersion` in the JSON output moves whenever its shape does, and the entry
says so.

## [0.8.1](https://github.com/xabierlameiro/next-coverage/compare/v0.8.0...v0.8.1) (2027-01-01)


### Bug Fixes

* report a lost social image only where builds lose it ([#116](https://github.com/xabierlameiro/next-coverage/issues/116)) ([9f016ab](https://github.com/xabierlameiro/next-coverage/commit/9f016abf6da80f2c5d47c5599bb74a75c43df170))
* stop warning where a Turbopack build is right ([#118](https://github.com/xabierlameiro/next-coverage/issues/118)) ([5236f69](https://github.com/xabierlameiro/next-coverage/commit/5236f6922e4acc32171e989b01957896ac6ed414))

## [0.8.0](https://github.com/xabierlameiro/next-coverage/compare/v0.7.0...v0.8.0) (2027-01-01)


### ⚠ BREAKING CHANGES

* the default text output is now what `--findings` printed. Use `--inventory` for the previous one. The JSON, SARIF and annotations do not change.

### Features

* lead the report with the findings ([#113](https://github.com/xabierlameiro/next-coverage/issues/113)) ([f5c0205](https://github.com/xabierlameiro/next-coverage/commit/f5c0205f16db929420571479994499ff29914a87))


### Bug Fixes

* correct the false findings of the measurement ([#115](https://github.com/xabierlameiro/next-coverage/issues/115)) ([567d19d](https://github.com/xabierlameiro/next-coverage/commit/567d19d608b38db70b1a528de0f133e4a7f13e52))
* report leftover packages as one note ([#111](https://github.com/xabierlameiro/next-coverage/issues/111)) ([2d42d04](https://github.com/xabierlameiro/next-coverage/commit/2d42d049ad699e65ca10c0de595977086dd3a254))

## [0.7.0](https://github.com/xabierlameiro/next-coverage/compare/v0.6.2...v0.7.0) (2027-01-01)


### Features

* report pages that drop the inherited social image ([#107](https://github.com/xabierlameiro/next-coverage/issues/107)) ([8369d61](https://github.com/xabierlameiro/next-coverage/commit/8369d619f2f325919f5d01d2dd7061479814daa4))
* report route props read without await ([#110](https://github.com/xabierlameiro/next-coverage/issues/110)) ([253a5c8](https://github.com/xabierlameiro/next-coverage/commit/253a5c8672db74a8a1e786014be0f50efeab2fff))


### Bug Fixes

* match revalidatePath the way Next.js does ([#109](https://github.com/xabierlameiro/next-coverage/issues/109)) ([11cc29b](https://github.com/xabierlameiro/next-coverage/commit/11cc29b1ed697e034d823eca7982fbb957d494b3))

## [0.6.2](https://github.com/xabierlameiro/next-coverage/compare/v0.6.1...v0.6.2) (2026-12-28)


### Bug Fixes

* count routes, rewrites and basePath as serving a manifest icon ([#105](https://github.com/xabierlameiro/next-coverage/issues/105)) ([467f6ba](https://github.com/xabierlameiro/next-coverage/commit/467f6bab523e0f121270cc075e25254059bbf854))

## [0.6.1](https://github.com/xabierlameiro/next-coverage/compare/v0.6.0...v0.6.1) (2026-12-23)


### Bug Fixes

* put GitHub annotations on line 1 ([#101](https://github.com/xabierlameiro/next-coverage/issues/101)) ([20dd60e](https://github.com/xabierlameiro/next-coverage/commit/20dd60e171d86b8d1b9d3d804adc943d96d0d7d2))

## [0.6.0](https://github.com/xabierlameiro/next-coverage/compare/v0.5.0...v0.6.0) (2026-12-22)


### Features

* write findings as SARIF and GitHub annotations ([#97](https://github.com/xabierlameiro/next-coverage/issues/97)) ([65b4bce](https://github.com/xabierlameiro/next-coverage/commit/65b4bce144d963f6305b2fda6118ead8ac4817f4))


### Bug Fixes

* resolve manifest icons by the URL Next.js serves ([#100](https://github.com/xabierlameiro/next-coverage/issues/100)) ([e9a42c2](https://github.com/xabierlameiro/next-coverage/commit/e9a42c2ed07121a5765811b21d94044c60251cac))

## [0.5.0](https://github.com/xabierlameiro/next-coverage/compare/v0.4.0...v0.5.0) (2026-12-22)


### Features

* suppress dismissed findings per entry or per file ([#91](https://github.com/xabierlameiro/next-coverage/issues/91)) ([6460a12](https://github.com/xabierlameiro/next-coverage/commit/6460a1262c224d6ac8a19e926ccfec3c0fef9b1e))


### Bug Fixes

* **catalog:** read cache functions imported from the inner path ([#95](https://github.com/xabierlameiro/next-coverage/issues/95)) ([6e757b5](https://github.com/xabierlameiro/next-coverage/commit/6e757b59ba7fd30cd3ecfaf6c19a35e1aecb4385))
* point the npm homepage to the project page ([#96](https://github.com/xabierlameiro/next-coverage/issues/96)) ([542215f](https://github.com/xabierlameiro/next-coverage/commit/542215f7575cb449b1f0aaf531435c8497a67238))

## [0.4.0](https://github.com/xabierlameiro/next-coverage/compare/v0.3.0...v0.4.0) (2026-12-17)


### Features

* **catalog:** withhold suggestions nobody adopted to --strict ([#86](https://github.com/xabierlameiro/next-coverage/issues/86)) ([d4f02b9](https://github.com/xabierlameiro/next-coverage/commit/d4f02b91c1940788a0d2591778115dab5c6a0ce0))


### Bug Fixes

* **catalog:** skip anchors to route handlers in the link condition ([#84](https://github.com/xabierlameiro/next-coverage/issues/84)) ([60b9c3d](https://github.com/xabierlameiro/next-coverage/commit/60b9c3d5ab7d3d3d89943fc53f571b6315586739))
* **catalog:** skip plain fetches behind a cache scope ([#85](https://github.com/xabierlameiro/next-coverage/issues/85)) ([055bddc](https://github.com/xabierlameiro/next-coverage/commit/055bddc9d719c181cf4ab9e68819b48d4625f141))
* cite useParams only where a component or hook reads the params ([#78](https://github.com/xabierlameiro/next-coverage/issues/78)) ([110ad40](https://github.com/xabierlameiro/next-coverage/commit/110ad40bb0566ece854dca4fce2f67312cd9191d))
* count generateStaticParams from the segment's layout ([#80](https://github.com/xabierlameiro/next-coverage/issues/80)) ([9c45234](https://github.com/xabierlameiro/next-coverage/commit/9c45234627275f2805e85c034032c0a3f3eaa502))
* count only route-group segments that serve a URL ([#72](https://github.com/xabierlameiro/next-coverage/issues/72)) ([d7ea05a](https://github.com/xabierlameiro/next-coverage/commit/d7ea05a28320184ae4befebcf0d9d2ce70d88c80))
* discover a workspace member that leaves next to the root ([#68](https://github.com/xabierlameiro/next-coverage/issues/68)) ([4138824](https://github.com/xabierlameiro/next-coverage/commit/4138824d11843693647cc943b679b0ff9d0de4c9))
* do not follow imports the compiler erases into the client closure ([#67](https://github.com/xabierlameiro/next-coverage/issues/67)) ([9ab0b4d](https://github.com/xabierlameiro/next-coverage/commit/9ab0b4d05e3b72e6d7b9b12ff65613358ffb52ac))
* do not suggest useLightningcss over a PostCSS configuration ([#76](https://github.com/xabierlameiro/next-coverage/issues/76)) ([40a5309](https://github.com/xabierlameiro/next-coverage/commit/40a53093e08a102bf95abe82192ffdd31a25f34c))
* drop four suggestions whose condition the framework does not honour ([#69](https://github.com/xabierlameiro/next-coverage/issues/69)) ([83115ef](https://github.com/xabierlameiro/next-coverage/commit/83115efef8d70e90180c67b8df728b6448c21369))
* follow the imported export to the no-store fetch in serverComponentsHmrCache ([#82](https://github.com/xabierlameiro/next-coverage/issues/82)) ([6b36a1a](https://github.com/xabierlameiro/next-coverage/commit/6b36a1ab4716009e70aaeb46fc03c88871f80cde))
* ground the instant, cookies and headers restatements ([#70](https://github.com/xabierlameiro/next-coverage/issues/70)) ([3d425da](https://github.com/xabierlameiro/next-coverage/commit/3d425daa89111cd594a1ca07bc643b6b78350f50))
* read cache tags passed as constants imported from another file ([#66](https://github.com/xabierlameiro/next-coverage/issues/66)) ([21b5f7c](https://github.com/xabierlameiro/next-coverage/commit/21b5f7c6f9145829727f380d33fe1f99d7bfb5c1))
* read proxy, middleware and instrumentation where Next.js reads them ([#63](https://github.com/xabierlameiro/next-coverage/issues/63)) ([fa7e63c](https://github.com/xabierlameiro/next-coverage/commit/fa7e63c69d4827e7c1f73ea875206854257d2440))
* read the barrel a subpath import names for optimizePackageImports ([#73](https://github.com/xabierlameiro/next-coverage/issues/73)) ([051ca98](https://github.com/xabierlameiro/next-coverage/commit/051ca9861aef5092000bfb36b5f1bfe1958432f8))
* refuse turbopackChunking and turbopackMemoryEviction again ([#77](https://github.com/xabierlameiro/next-coverage/issues/77)) ([4755ab0](https://github.com/xabierlameiro/next-coverage/commit/4755ab01c3eace017b25626b4923f75824eb55e9))
* skip pages that only redirect or 404 in loading and generateStaticParams ([#81](https://github.com/xabierlameiro/next-coverage/issues/81)) ([1bb1242](https://github.com/xabierlameiro/next-coverage/commit/1bb1242e18886ac73b63167d9f8bcb808490c24d))
* suggest notFound and the client hooks only where they can run ([#71](https://github.com/xabierlameiro/next-coverage/issues/71)) ([052b19c](https://github.com/xabierlameiro/next-coverage/commit/052b19c27a666f7c69dd3082d7d48d5e3e6dbef5))
* suggest unstable_rethrow only where the called export throws ([#75](https://github.com/xabierlameiro/next-coverage/issues/75)) ([0902ba1](https://github.com/xabierlameiro/next-coverage/commit/0902ba19df8e7e27d60f63bfb802af9e199fb555))
* thread route parameters only from segments that declare them ([#74](https://github.com/xabierlameiro/next-coverage/issues/74)) ([72c07dc](https://github.com/xabierlameiro/next-coverage/commit/72c07dc724181969475d88a71a9aeb015caf7df3))
* withhold unmatched cache tags when the other side is unreadable ([#65](https://github.com/xabierlameiro/next-coverage/issues/65)) ([04fb1fa](https://github.com/xabierlameiro/next-coverage/commit/04fb1fa9441b38ce302eb55576685fa436d22db7))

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
