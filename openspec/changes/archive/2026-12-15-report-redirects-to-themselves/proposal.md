# Proposal

## Why

The 16.5 redirects page warns that a redirect from `/About` to `/about` also matches `/about`, so
the destination redirects to itself. On `next start` 16.5.1 a rule from `/Cuenta` to `/cuenta`
answers `/cuenta` with a redirect to `/cuenta`, and so does a rule from `/cuenta` to `/cuenta`; the
build accepts both. Nothing in the tool reports either, and the only symptom is a browser giving
up on too many redirects.

## What Changes

- A new constraint, `redirect-loop`, on `config/next-config-js/redirects`: a rule whose plain
  `source` equals the path of its `destination` redirects every request it matches back to a path
  it matches again.
  - Exact equality is reported whatever `experimental.caseSensitiveRoutes` says.
  - Equality ignoring case is reported unless that flag resolves to `true`; where it cannot be
    read, the rule is named as not compared.
  - The destination is compared without its query or fragment, which `source` does not match on.
  - A rule carrying `has` or `missing` loops only for requests meeting its condition, so it is
    named as not compared rather than reported.
- The rule reader returns each rule's `destination` and whether it is conditional, beside its
  `source`.
- The finding is added to the JSON report as a new kind. Adding a kind does not raise the schema
  version.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `build-constraints`: a redirect to itself is reported.

## Impact

- `src/collect/config.ts`, `src/collect/constraints.ts`, `src/index.ts`, `src/report/classify.ts`,
  `src/report/render.ts`, `src/report/serialise.ts` and their tests; the constraint figures in
  `README.md`.
- An entry carrying findings of two kinds explains both: `redirects` can now hold an interception
  and a loop, and the note was the first kind's alone.
- One more constraint checked wherever `redirects` is readable, so the `constraints checked`
  figure in pinned snapshots rises by one for each project that writes or omits it readably.
- Out of scope: patterns with parameters (`/blog/:slug` to `/blog/:slug`), and rewrites.
