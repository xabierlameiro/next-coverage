# next-coverage

[![npm](https://img.shields.io/npm/v/next-coverage)](https://www.npmjs.com/package/next-coverage)
[![CI](https://github.com/xabierlameiro/next-coverage/actions/workflows/ci.yml/badge.svg)](https://github.com/xabierlameiro/next-coverage/actions/workflows/ci.yml)
[![node](https://img.shields.io/node/v/next-coverage)](package.json)
[![license](https://img.shields.io/npm/l/next-coverage)](LICENSE)

**Reads a Next.js App Router project against the documentation its installed `next` ships.** It
reports what the framework will not do the way your code expects: a `middleware.ts` it never
loads, a page that loses its social image, a redirect that shadows a page. Beside that, it suggests
the documented APIs a condition in your code makes relevant.

```bash
npx next-coverage            # in the directory of a Next.js app
npx next-coverage path/to/app
```

```text
Warnings (2)
  file-conventions
    route.js
      params and searchParams are promises, so a member read before awaiting them is undefined, and a production server does not log it
        app/api/orders/[id]/route.ts reads params.id (line 2) without awaiting params, so it is undefined
  functions
    generateMetadata
      nested metadata replaces openGraph whole, so these files drop the social image set above them
        app/blog/[slug]/page.tsx sets openGraph without images, which drops the image from app/layout.tsx, and the Twitter card has none either

Notes (1)
  config
    serverExternalPackages
      serverExternalPackages names 1 package the manifest does not declare: ssh2
        next.config.ts
```

A warning is where Next.js does something other than what the code asks. A note changes nothing in
the running app, or is only something to consider. After them come the suggestions, and a summary that
says what was checked and what could not be read.

Behind that, every Next.js API lands in one of three buckets, which `--inventory` lists in full:

| Bucket | Meaning |
| --- | --- |
| **Used** | It appears in your project. Reported with where and how many times. |
| **Would apply** | It does not appear, but a detectable condition in your code makes it relevant. Reported with what was seen, what adopting it buys, and the page that documents it. |
| **Not applicable** | Ruled out by an explicit signal. Silenced, but still visible. |

On 158 public projects ([`corpus/value/`](corpus/value/README.md)), 20 held a failure worth fixing:
15 lost the social image on some page, 2 read a route prop without `await`, 2 had a `proxy` or
`instrumentation` file the build never loads, and 1 had a webhook that refreshed nothing. Cache tags
with no counterpart are notes, because only 4 of 30 had an effect anyone could see. Suggestions are
adopted less often still, 4 of 130 on 24 other projects, so the default preset holds back the kinds
nobody adopted.

## Requirements

- Node.js 20.19 or later.
- An App Router project on **Next.js 16.2 or later**, with its dependencies installed. The tool
  reads the documentation the installed `next` package ships, so an older release reports that the
  surface cannot be derived instead of falling back to a stale list.

Nothing is built, run or sent anywhere. The tool reads files.

## What it reports

Beside the buckets, and not a fourth one, sit channels that hang off an entry without moving it.

**Documented constraints your code contradicts.** An API can be used and still have one of its
documented rules broken. The finding reports what the framework does as a result, never that the
code is wrong, and the report states how many constraints it checked even when none is contradicted.
**Twenty are checked today.** A check counts only where the thing it compares against could be
read, so a lower figure comes with what could not be read and why.

The twenty fall into sixteen kinds of finding. **Four read what the installed Next.js applies to
every project whether or not the configuration says so**: the packages it already optimizes imports
for, the ones it already treats as server-external, the ones it already transpiles, and the value it
gives an option you did not set. They report where your configuration says the same thing again.
That is not advice to delete the line: a project may pin a value against a release that changes it.

**Nine read your configuration against the rest of your project**: a path, or every path of a
route, that `redirects` or `rewrites` takes before a file answers there (one check each), a redirect whose
destination its own source matches again, a module the configuration names and the project does
not provide, an option whose scope is a bundler your scripts do not run, an option whose documented
prerequisite is absent, an image source written without the `basePath` the documentation asks you
to prefix by hand, a route segment still exporting a config that `cacheComponents` removes or
does not accept, and the end-to-end testing API turned on for every build rather than for test builds.

**One reads where your files sit**: a proxy, middleware or instrumentation file outside the
directory beside `app`, where the documentation places it. webpack loads none of them there, and
Turbopack loads the middleware and the instrumentation hook but not the proxy. It is a note rather
than a warning where your scripts only run Turbopack and nothing is lost.

**One reads what a nested segment inherits**: a page or layout whose own `openGraph` carries no
`images`, below a segment that sets one. Next.js replaces the object whole, so the page is shared
without an image and nothing says so. `images: []` states that it is on purpose. Metadata built by
a function of the project is followed into that function with what the page passes to it, and a page
that may set an image on some path is left alone.

**One reads what Next.js hands your exports**: a member read off `params` or `searchParams` without
awaiting them. Both are promises, so it is `undefined` and the response is still a 200. TypeScript
catches it where the props are typed as promises. This is for JavaScript, for props typed by hand
as plain objects, and for builds that ignore type errors.

The last four need the versions in play. **One is about rendering**: slots of one segment share a
mode, so a static slot beside a dynamic one is not prerendered. **One is about a combination the
documentation calls out**: an option whose value fails the build against the installed TypeScript
major. **One is about upgrading**: an option the installed release's upgrade guide lists as removed,
which the build warns about and ignores. **One is about renames**: an option set under both its
current name and the former one the installed config loader still accepts, which stops the build.

**Pair rules across files.** A cache tag nothing invalidates, an invalidation of a tag nothing
produces, a `revalidatePath` that matches nothing the app serves. With a type, Next.js compares the
path on disk, route groups included, so the finding gives the spelling that would match.

**The client boundary.** The module graph gives the client closure: every file declaring
`'use client'` plus everything it reaches. A module importing `server-only` that the client side
reaches is reported with the import chain that causes it. The graph joins files, not symbols, so a
barrel can over-reach; the chain is printed in full so you can judge it. Where your scripts only
run Turbopack and the package declares `sideEffects`, the barrel is read by name, as that build does.

**What your build did with the claims the tool derived.** If the project holds a production build,
the tool reads the manifests it left behind and says what the framework actually produced for a
route it made a claim about. A build that is absent, unreadable or older than the source draws
nothing and says why.

**Its own coverage gap.** An API your Next.js documents and this tool cannot detect is reported as
the tool's gap, not silently omitted. An entry that holds no verdict says why.

## The catalog is not hand-written

Next.js has bundled its own documentation inside the package since 16.2. `next-coverage` reads
`node_modules/next/dist/docs/` and derives the API surface from the version *you actually have
installed*, then joins it with hand-authored detection heuristics.

This matters because the surface moves between releases: `io`, `next-root-params`, `use-offline`
and `partialPrefetching` appear in 16.3, `viewTransition` disappears. A hand-maintained list would
suggest APIs your project does not have, or miss the ones it does.

## Presets

The default preset only runs heuristics whose condition is provable and that maintainers act on.
Two kinds are opt-in: conditions that report what was observed rather than what was proven, and
six whose condition holds but whose suggestion the value audit never saw adopted:

| entry | adopted |
| --- | ---: |
| `components/image` | 0 of 19 |
| `config/next-config-js/typedRoutes` | 0 of 18 |
| `functions/generate-static-params` | 0 of 16 |
| `config/next-config-js/reactCompiler` | 0 of 12 |
| `file-conventions/metadata/sitemap` | 0 of 7 |
| `functions/fetch` | 0 of 6 |

The projects had already chosen otherwise (raw images that are data URLs or uploads, params that
only exist at runtime, an app behind a login), or the gain held on any project alike.

```bash
npx next-coverage            # proven conditions that get adopted
npx next-coverage --strict   # also the observed ones and the six above
```

The report always states how many suggestions the active preset withheld, so a silent cap cannot
read as an absence of findings.

## The whole inventory

The default report reduces what you already use to its counts. To list every API in use, where, and
the client code behind each route:

```bash
npx next-coverage --inventory
```

Until 0.7 that was what no flag printed. `--findings` is now the default and still accepted, so a
script passing it prints the same report. A finding is worded the same in both.

## Suppressing a finding

A finding you have looked at and dismissed goes in `next-coverage.json`, at the root of the app:

```json
{
  "suppress": [
    { "entry": "components/image", "reason": "every image is a data URL" },
    {
      "entry": "functions/cacheTag",
      "files": ["lib/feed.ts", "app/legacy/"],
      "reason": "refreshed by the CMS through its own webhook"
    }
  ]
}
```

`entry` is the id the JSON output prints. Without `files` the rule covers everything reported on that
entry, findings that appear later included. With `files` it covers those paths only, relative to the
app; one ending in `/` is a directory. A finding that cites an import chain is covered by any file of it.
`reason` is required.

A dismissed suggestion moves to *not applicable*, and the counts describe what is left. The report
names each entry a rule touched, what it hid and why, and each rule that hid nothing, so a stale one
does not linger. A rule on a condition only `--strict` runs is not called stale without it.

A file that cannot be used, because it is not valid JSON or a rule has an unknown key or no reason,
stops the run with exit status `1`. Findings that belong to no entry cannot be suppressed: the build
contrast, and the options an upgrade guide lists as removed.

## Using it from a script

```bash
npx next-coverage --json           # the result as JSON, and nothing else, on stdout
npx next-coverage --help           # every flag and every exit status
npx next-coverage --version        # the version of this tool, not of Next.js
```

The report goes to stdout. Anything explaining why there is no report goes to stderr, so a script
capturing stdout gets the report or nothing. When the directory holds no project but Next.js apps
sit inside it, the message names them and the version each declares.

| exit | meaning |
| --- | --- |
| `0` | the project was analysed, whatever the report found |
| `1` | the invocation was wrong: an unrecognised flag, more than one directory, or a `next-coverage.json` that cannot be used |
| `2` | there was nothing to analyse: no Next.js project, or no App Router |
| `3` | an internal error |
| `4` | no installed Next.js to derive a surface from |

`4` still writes a report, with every total at zero, so the status says why.

**Findings never change the exit status.** A coverage report is not a gate. To fail a build on what
the report found, read the JSON and decide: on a bucket, a contradicted constraint, a claim the
build disagreed with, or any count the summary states.

### In GitHub Actions

`--github` writes each finding as an annotation on the file it is about:

```yaml
- run: npx next-coverage --github
```

`--sarif` writes a SARIF 2.1.0 log, which code scanning turns into alerts it follows across runs:

```yaml
permissions:
  contents: read
  security-events: write
steps:
  # checkout and install first: the documentation is read from the installed next
  - run: npx next-coverage --sarif > next-coverage.sarif
  - uses: github/codeql-action/upload-sarif@v4
    with:
      sarif_file: next-coverage.sarif
```

What the code contradicts is a warning and a suggestion is a note; nothing is an error. Paths are
relative to the repository, so an app of a monorepo needs no setting; when uploading more than one,
give each its own `category`. A finding is about a file, so both formats show it on line 1. Code
scanning follows an alert by that line: editing the top of the file closes it and opens a new one, so
an alert dismissed there comes back, and `next-coverage.json` is the lasting way to silence it. GitHub
annotates the first 10 of each level in a step, warnings first, and the log lists them all. What
`next-coverage.json` suppresses is left out of both, and named in the log or in the SARIF
notifications.

### The JSON contract

```json
{
  "schemaVersion": 3,
  "nextVersion": "16.3.0",
  "preset": "default",
  "projectRoot": "/path/to/project",
  "totals": { "used": 83, "evaluated": 85, "notApplicable": 4, "notEvaluated": 65 },
  "constraints": { "checked": 13, "contradicted": 3, "withoutEntry": 73 },
  "entries": [
    {
      "id": "components/image",
      "domain": "components",
      "bucket": "would-apply",
      "evidence": ["app/gallery/page.tsx"],
      "note": "these render a raw img element, so nothing resizes or lazy-loads it",
      "gain": "Image serves each one resized to the viewport in a modern format, lazy-loads it below the fold and reserves its box so the layout does not shift",
      "docs": {
        "path": "02-components/image.md",
        "url": "https://nextjs.org/docs/app/api-reference/components/image"
      }
    }
  ]
}
```

Abbreviated: `totals` carries every count the summary prints, `build` and `weights` carry the build
contrast and the client code per route, and `entries` holds every API of the derived surface.

`bucket` is one of `used`, `would-apply`, `not-applicable` or `not-evaluated`. `gain` is present on
a suggestion and nothing else. `reasons` appears when two or more conditions composed one
suggestion, each with its own `note`, `gain` and `evidence`. `docs` is on every entry: the page it
was derived from, as the path the installed package ships and as the public URL. The channels that
hang off an entry are fields of it, each absent when empty: `silence`, `skippedForFlag`,
`needsBuild`, `alsoWouldApply`, `unmatched`, `leaks`, `constraints` and `suppressed`.
Each item of `unmatched`, `leaks` and `directivesWithoutReason` carries its `level`, `warning` or
`note`, the same one SARIF and the annotations use. Items of `constraints` carry it as `severity`. A
suggestion is always a note, and a removed option or a disagreement with the build a warning.
`totals.suppressedEntries` counts the entries a rule touched, and `totals.unusedSuppressions` lists the
rules that hid nothing.

What the run did not read is named, as paths relative to the project, in lists that are always
present and empty when nothing was left out:

| field | what it names |
| --- | --- |
| `totals.unreadSources.files` | source files the scan was refused |
| `totals.unreadSources.directories` | directories the scan was refused |
| `totals.unreadSources.links` | links leading outside the project, which the scan does not follow |
| `totals.skippedLinks` | links under the app directory the route walk did not follow |
| `totals.modulesHeldUnread` | files holding a module of Next.js whole in a form whose uses were not read |

Each entry of `totals.skippedLinks` carries the `path` and where it `leads`: `outside` the app
directory, `back` to a directory holding it, or to a `file` where a convention was expected. An
entry reporting nothing is a different fact when one of these lists is not empty.
An export of a Next.js module is read through a named import, off a namespace, and off
`await import()`. A file that hands the namespace on, indexes it by a computed name or passes the
promise to `then` is listed in `totals.modulesHeldUnread` with its `path` and the `modules` it
holds that way, because an entry reported as unused may be used there and a tag reported with no
counterpart may have it there. `weights.ordering.unreadableEntries` counts the entries of the build's recorded figures written in
a shape this tool does not read.

**Every channel the terminal report prints has a field here**, and the other way round.
`constraints.checked` matters most when `contradicted` is zero: it separates a project found clean
from one nobody looked at.

**Adding a field does not raise `schemaVersion`; removing one or changing what it means does.**

## Limitations

- **App Router only.** A Pages Router project, or a directory with no `app/`, is reported as such.
- **One app per run.** At a workspace root the tool names the apps inside it; run it on each.
- **Files, not symbols.** The module graph follows imports between files. Symbol-level reach needs
  the type checker, which this tool does not run, and findings that rest on the graph are held
  behind `--strict`.
- **A build is read, never produced.** Without a `.next/` directory the build contrast is empty and
  says so. Its manifest formats are undocumented and drift between minors; an unknown version is
  refused rather than guessed.
- **Precision is measured, not guaranteed.** Each condition is proven against a project built to
  trigger it and checked on real projects, but a real codebase can still hold a shape nobody
  anticipated. That is what the false-positive report below is for.

## Status

**Beta.** The report is deterministic and every finding cites its evidence. Under `0.x` a minor
release may change the CLI or the JSON contract; `schemaVersion` moves whenever the JSON shape
does, and the [changelog](CHANGELOG.md) says so.

## Roadmap

Shipped: the inventory, pair rules across files, the module graph and the client boundary, the
documented constraints, suppressing a finding, SARIF and GitHub annotations, and the rendering-mode half of the build contrast.

Next:

- **Conditions that fire on real code.** Widen what the *would apply* bucket can argue on projects
  people actually run, measured against public projects rather than fixtures built to trigger them.
- **Whole workspaces** in one run.
- **The rest of the build contrast**, where a build records enough to compare against.

## Why not a linter

Linters answer "is this line wrong?". That question is already served by
`@next/eslint-plugin-next`, Biome and oxlint, and it is answered file by file. Two of the things
that matter most in the App Router are not file-scoped:

- **The client boundary is transitive.** `'use client'` is viral downward, so judging it one file
  at a time produces noise.
- **Caching is a graph effect.** A missing `cacheTag` is not "less optimal": it means that data can
  no longer be invalidated at all.

## Reporting a false positive

A suggestion that does not apply to your project is the most useful thing you can report. Open an
issue with the **false positive** template: it asks for the entry id, the evidence the report cited,
your Next.js version and the preset. See [CONTRIBUTING.md](CONTRIBUTING.md) to run the tool from
source.

## License

MIT

---

Not affiliated with or endorsed by Vercel. Next.js is a trademark of Vercel, Inc.
