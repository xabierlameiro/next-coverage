# Design

## Context

`build.test.ts` refuses any pinned project whose analysis leaves an adoptable page without a
predicate set, and `functions.test.ts` refuses a function whose silence is `unwritten`. On 16.4.6 one
page is uncovered (`use-server-inserted-html`), and on 16.5.x four are. The three projects were
chosen from the corpus manifest among 78 that lock 16.4.x or 16.5.x: each was materialized and
analysed here with the docs-layout fix, and each reports 13 constraints checked.

## Goals / Non-Goals

**Goals:**

- Cover the four pages using the mechanisms the catalog already has, and no new one.

**Non-Goals:**

- Reading `.go` sources, or any non-JavaScript source, beyond whether the convention file exists.
- A version check in the tool tying a page to a release: the surface already does that.

## Decisions

**Projects by what they exercise, not by size.** `next-starter` brings an npm lockfile, which goes
through `pnpm import`, and a namespace import of `next/root-params`. `akhilaariyachandra` writes
`ensureStatic`, the segment option 16.4 introduced, and calls `useServerInsertedHTML`, so one of the
new entries is used on real code. `jarv-is` imports `navigation` from `next/cache`, renamed from its
`unstable_` form in 16.4, and resolves 16.5.1, the current `latest`. Projects that lock only with bun
(20 of the candidates) and projects whose lockfiles disagree were excluded.

**`kind: "module"` for the transform.** The page title is the module path, not an export, so the
symbol cannot be derived from it. Any import of the module is its use, as for `next/root-params`.

**`requiredFlag` for the Go conventions.** The pages state that both files need
`experimental.goRoutes`. The catalog already gates `forbidden` and `unauthorized` on their flag, and
an entry gated that way reports not evaluated, naming the flag, rather than unused.

**`route.go` found through the route tree.** The tree already decides which directories are
segments (private folders, symlinks, slots), so the predicate checks each node's directory for
`route.go` rather than walking the app directory a second time. `proxy.go` uses `matchRootFile`,
which looks at the root and `src`, as the page places it.

**Abstentions, not unwritten.** The suite forbids `unwritten` functions, and each of the four has a
reason that stands on what the page states:
- Go endpoints are a choice of language for a handler.
- The transform moves image optimisation out of the server process, which is a deployment choice.
- `useServerInsertedHTML` is reached through a registry the project writes or one a styling
  library ships. An import of a library's own Next.js integration names no framework module, so a
  project styling at runtime without calling it cannot be told apart from one already served.

  The narrower condition, a declared `styled-components` with no file calling the hook, is left to
  a later change that would reopen this abstention.

**Reasons dated 16.5.1.** `MEASURED_LATER` already records `navigation` and `prefetch` against
16.4.6. The new entries are read against the 16.5.1 pages, and their dates are recorded the same
way.

## Risks / Trade-offs

- [A pinned project moves its default branch or deletes the commit] → `materialize.mjs` fetches by
  commit, which keeps working for a commit still reachable on the remote; one that is lost fails
  `pnpm fixtures` by name.
- [CI time grows by three installs] → Accepted: the projects are the cost of reading the releases
  users install, and the CI duration before and after is compared on the pull request.
- [The `jarv-is` engines field asks for Node 24 while CI runs 20.19 and 22] → Install runs with
  `--ignore-scripts`, which pnpm only warns about, and the tool never runs the project.
