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

## typedRoutes, checked by the compiler

`typedRoutes` is the suggestion made on the most projects (11 of 12), and no reader judged it
`adopt`. To test that against something other than a reading, it was set on four of them and the
project type-checked before and after: `next typegen`, then `tsc --noEmit`. `typed-routes.json`
holds every new error.

| project | new errors | files | broken links |
| --- | ---: | ---: | ---: |
| AienTech/dossier | 58 | 33 | 0 |
| brianlovin/briOS | 12 | 9 | 0 |
| hackerai-tech/hackerai | 21 | 15 | 0 |
| spliit-app/spliit | 1 | 1 | 0 |

None of the 92 errors names a route that does not exist. Every one is an `href` typed `string`, a
template the route types cannot narrow or a `router.push` of a computed path: a cast or a prop type
to change, with nothing found. The literal links these projects write already point at real routes,
and the ones that could break are the ones typed `string`, which the option does not check until
they are cast. The readers' verdict holds.

dossier and spliit already fail `tsc` without the option (683 and 116 errors: generated clients a
clone does not carry), so a link in a file that fails earlier may go unchecked there. briOS and
hackerai type-check clean before.

## Configuration findings

The same readers judged what the tool says about configuration already written: options that
restate a default (`constraints`, `restates-default`), files placed where Next.js does not load
them (`off-level-file`), tags or paths no code matches (`unmatched`) and client code reaching server
modules (`leaks`). `cases.mjs <projects> <out-dir> config` extracts them, `brief-config.md` is the
rubric and `ledger-config.json` the result. Sample *a* is the twelve projects above; sample *b*,
in `projects-b.json`, is twelve younger ones drawn at random from `corpus/projects.txt`.

| kind | adopt | marginal | dismiss | wrong |
| --- | ---: | ---: | ---: | ---: |
| `off-level-file` | 3 | 0 | 0 | 0 |
| `unmatched` | 1 | 7 | 2 | 0 |
| `restates-default` | 0 | 9 | 4 | 0 |
| `leak` | 0 | 1 | 0 | 0 |
| **total (a 15, b 12)** | 4 | 17 | 6 | 0 |

The four `adopt` are bugs the project does not know it has:

| case | what happens |
| --- | --- |
| jqlang/playground `middleware.ts` | at the root while the app is in `src/app`: the `/jq` redirect never runs |
| brianlovin/briOS `instrumentation.ts` | at the root while the app is in `src/app`: Sentry's `register` and `onRequestError` never run |
| karthiknitt/ai-saas-starter-kit `proxy.ts` | at the root while the app is in `src/app`: the auth redirect, the Arcjet check and the security headers never run |
| sadmann7/tablecn `cacheTag("estimated-hours-range")` | `updateTask` changes `estimatedHours` and refreshes every other tag but this one, so the range stays stale until `cacheLife("hours")` expires |

No finding was wrong. `restates-default` is right every time and worth a line at most: deleting an
option that changes nothing, and four of the thirteen are pinned on purpose with a comment saying
why. The other `unmatched` are leftovers: packages listed but not installed, `revalidatePath` on
paths no route serves, tags left to `cacheLife` on purpose. The two dismissed name packages that
are installed only as dependencies of a declared one.

## The younger sample

The default preset's suggestions on sample *b* (`ledger-b.json`): 54 cases, 4.5 a project against
6.3 on sample *a*.

| sample | cases | adopt | marginal | dismiss | wrong |
| --- | ---: | ---: | ---: | ---: | ---: |
| a | 76 | 1 | 24 | 47 | 4 |
| b | 54 | 3 | 24 | 25 | 2 |

The three `adopt`: raw internal anchors in two projects that use `Link` everywhere else, and a
`loading` file for an app whose pages await slow upstream APIs. Younger projects adopt more, but
still one suggestion in eighteen. The dismissals repeat the reasons above.

The two wrong cases:

| case | what the tool missed |
| --- | --- |
| YashM20/devfolio `components/link` | `/vcard` is a route handler serving a download, not a page |
| DreambaseAI/skillsdocs `use-cache` | the cited `fetch` calls run inside `use cache` functions and are left uncached on purpose |

## Limits

- Sample *a* is mature and well maintained. Sample *b* is younger but small: twelve projects.
- The readers were told to prefer `marginal` or `dismiss` when unsure.
- One reading per case. Re-read cases agreed with the reader.
