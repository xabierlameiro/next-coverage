# Value audit

Whether a maintainer would act on what the default preset suggests. Earlier passes asked whether a
suggestion's condition holds; this one asks whether the change is worth making.

## Method

1. Run the tool with `--json` on each project in `projects.json`, at the recorded commit.
2. `node corpus/value/cases.mjs corpus/value/projects.json <out-dir>` extracts every *would apply*
   entry and every used entry carrying `alsoWouldApply`.
3. Independent readers judge each case against `brief.md`: the project's files and the docs its
   installed `next` ships, never this tool's source.
4. A sample is re-read by hand (`reread: true` in the ledger).

`ledger.json` holds one row per case: the verdict, the reason, and the docs sentence and `file:line`
that settle it.

## Result

76 cases on twelve projects, Next.js 16.3 to 16.5.

| verdict | cases |
| --- | ---: |
| adopt | 1 |
| marginal | 24 |
| dismiss | 47 |
| wrong | 4 |

| entry | kind | adopt | marginal | dismiss | wrong |
| --- | --- | ---: | ---: | ---: | ---: |
| `config/next-config-js/typedRoutes` | would-apply | 0 | 8 | 3 | 0 |
| `config/next-config-js/reactCompiler` | would-apply | 0 | 6 | 2 | 0 |
| `components/image` | partial | 0 | 0 | 7 | 0 |
| `file-conventions/loading` | would-apply | 0 | 3 | 3 | 1 |
| `functions/generate-static-params` | would-apply | 0 | 0 | 7 | 0 |
| `components/link` | partial | 0 | 0 | 5 | 0 |
| `file-conventions/metadata/sitemap` | would-apply | 0 | 1 | 3 | 0 |
| `file-conventions/loading` | partial | 0 | 1 | 2 | 0 |
| `functions/fetch` | would-apply | 0 | 0 | 3 | 0 |
| `functions/generate-static-params` | partial | 0 | 0 | 1 | 2 |
| `components/image` | would-apply | 0 | 0 | 2 | 0 |
| `config/next-config-js/serverComponentsHmrCache` | would-apply | 0 | 0 | 1 | 1 |
| `directives/use-cache` | partial | 0 | 0 | 2 | 0 |
| `file-conventions/not-found` | would-apply | 1 | 0 | 1 | 0 |
| `functions/cacheTag` | partial | 0 | 1 | 1 | 0 |
| `functions/fetch` | partial | 0 | 0 | 2 | 0 |
| `file-conventions/error` | partial | 0 | 1 | 0 | 0 |
| `file-conventions/metadata/manifest` | would-apply | 0 | 1 | 0 | 0 |
| `file-conventions/metadata/opengraph-image` | partial | 0 | 1 | 0 | 0 |
| `file-conventions/proxy` | would-apply | 0 | 1 | 0 | 0 |
| `functions/generate-metadata` | partial | 0 | 0 | 1 | 0 |
| `functions/generate-metadata` | would-apply | 0 | 0 | 1 | 0 |

The one `adopt` is a missing `not-found` file in a localized app whose pages call `notFound()`.

## What the dismissals have in common

- **The project already chose.** Raw `<img>` and `<a>` are deliberate: data URLs, user uploads,
  external CDNs, API and feed routes, navigation across root layouts. 31 `<img>` in these projects
  carry `eslint-disable-next-line @next/next/no-img-element`, a dismissal the tool does not read.
- **The params only exist at runtime.** `generateStaticParams` is suggested on routes keyed by
  database ids, tokens and sessions, where nothing can be listed at build time.
- **The app is behind a login.** Sitemaps and per-entity metadata have nothing to index.
- **The gain is generic.** `typedRoutes` and `reactCompiler` hold on almost any TypeScript or React
  project, and the readers found nothing project-specific to argue for them.

## The four wrong cases

| case | what the tool missed |
| --- | --- |
| ethereum-org-website `generate-static-params` | the parent layout already exports it for every locale |
| easy-invoice-pdf `generate-static-params` | the catch-all page only calls `notFound()`; the locale layout exports it |
| hackerai `serverComponentsHmrCache` | the cited `fetch` is reached only from a route handler |
| cali.so `loading` | the page only redirects |

## Limits

- The projects are mature and well maintained; several already use advanced APIs. A younger
  codebase would likely adopt more.
- The readers were told to prefer `marginal` or `dismiss` when unsure.
- One reading per case. Re-read cases agreed with the reader.
