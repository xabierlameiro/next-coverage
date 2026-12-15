# api-catalog Specification

## Purpose

Joins each page of the derived API surface with a predicate set that detects its use and either
argues for it or records why it does not, so no adoptable page is left out of the report unexamined.

## Requirements

### Requirement: useServerInsertedHTML is detected by its import

The system SHALL report `functions/use-server-inserted-html` as used where a file imports
`useServerInsertedHTML` from `next/navigation`, and SHALL NOT count a same-named symbol from another
module.

#### Scenario: Registry calling the hook

- **GIVEN** a client file importing `useServerInsertedHTML` from `next/navigation`
- **WHEN** the project is analysed
- **THEN** the entry is used, with that file as evidence

#### Scenario: Same name from another module

- **GIVEN** a file importing `useServerInsertedHTML` from a module other than `next/navigation`
- **WHEN** the project is analysed
- **THEN** the entry is not used

### Requirement: The image optimizer transform is detected by its module

The system SHALL report `functions/image-optimizer-transform` as used where a file imports
`next/experimental/image-optimizer-transform`, whatever it imports from it.

#### Scenario: Named import of the transform

- **GIVEN** a file importing `imageOptimizerTransform` from `next/experimental/image-optimizer-transform`
- **WHEN** the project is analysed
- **THEN** the entry is used, with that file as evidence

### Requirement: Go conventions are detected by their files behind their flag

The system SHALL report `file-conventions/route-go` as used where a segment of the app directory
holds `route.go`, and `file-conventions/proxy-go` where `proxy.go` sits at the project root or in
`src`, only when `experimental.goRoutes` is enabled. Without the flag both are not evaluated and
name the flag.

#### Scenario: Go route handler with the flag

- **GIVEN** `experimental.goRoutes: true` and `app/api/hello/route.go`
- **WHEN** the project is analysed
- **THEN** `file-conventions/route-go` is used, with that file as evidence

#### Scenario: Go proxy in src with the flag

- **GIVEN** `experimental.goRoutes: true` and `src/proxy.go`
- **WHEN** the project is analysed
- **THEN** `file-conventions/proxy-go` is used, with that file as evidence

#### Scenario: Go files without the flag

- **GIVEN** `app/api/hello/route.go` and no `experimental.goRoutes`
- **WHEN** the project is analysed
- **THEN** `file-conventions/route-go` is not evaluated and names `experimental.goRoutes`

### Requirement: The Go conventions and the transform abstain with a dated reason

The system SHALL NOT suggest `functions/image-optimizer-transform`, `file-conventions/route-go` or
`file-conventions/proxy-go`, and each SHALL carry an abstention whose reason names Next.js 16.5.1 as
the release it was read against.

#### Scenario: Reason on an unused entry

- **GIVEN** a project that uses none of the three
- **WHEN** the project is analysed
- **THEN** none is in the would-apply bucket, and each states its reason read against Next.js 16.5.1

### Requirement: Client styled-components without a registry suggest useServerInsertedHTML

Under the strict preset, the system SHALL suggest `functions/use-server-inserted-html` when
production files in the client closure import a value from `styled-components` and no file imports
`useServerInsertedHTML` from `next/navigation`. The evidence SHALL be those client files.

#### Scenario: Client component styled with no registry

- **GIVEN** a `'use client'` file importing `styled` from `styled-components`, and no file importing
  `useServerInsertedHTML`
- **WHEN** the project is analysed with `--strict`
- **THEN** the entry is in the would-apply bucket, citing that file

#### Scenario: A registry is present

- **GIVEN** the same client file, and a registry file importing `useServerInsertedHTML` from
  `next/navigation`
- **WHEN** the project is analysed with `--strict`
- **THEN** the entry is used, and the condition reports nothing beside it

#### Scenario: Only server components use the library

- **GIVEN** files importing `styled-components` that nothing in the client closure reaches
- **WHEN** the project is analysed with `--strict`
- **THEN** the entry is not in the would-apply bucket

#### Scenario: Type-only import

- **GIVEN** a client file whose only import from `styled-components` is `import type`
- **WHEN** the project is analysed with `--strict`
- **THEN** that file is not cited

#### Scenario: Default preset

- **GIVEN** a project the condition fires on under `--strict`
- **WHEN** it is analysed with the default preset
- **THEN** the entry is not in the would-apply bucket, and the suggestion counts among those the
  preset withheld

### Requirement: Verdicts are read against the latest stable release

Every dated verdict the catalog carries for a page that the latest stable release documents
SHALL name a release of that minor, which is 16.5 today, and SHALL only be advanced after its
page was re-read in that release.

#### Scenario: A 16.5.1 project

- **GIVEN** a pinned project resolving Next.js 16.5.1
- **WHEN** it is analysed
- **THEN** no verdict is reported as measured against an older release

#### Scenario: A page removed before the release

- **GIVEN** a verdict whose page the latest stable release no longer documents
- **WHEN** its date is read
- **THEN** it names the last release whose page was read, not a later one

### Requirement: The runtime segment option is ruled out under Cache Components

`file-conventions/route-segment-config/runtime` SHALL be not applicable where `cacheComponents`
is enabled, with a note stating that the build stops on the export, and SHALL still be used where
a route exports it.

#### Scenario: Flag on, no route exports it

- **GIVEN** a project enabling `cacheComponents` with no route exporting `runtime`
- **WHEN** it is analysed under the strict preset
- **THEN** the entry is not applicable, and no suggestion to pin a runtime is made

#### Scenario: Flag off

- **GIVEN** a project not enabling `cacheComponents`
- **WHEN** it is analysed under the strict preset
- **THEN** the restatement is evaluated as before

### Requirement: turbopackGc is examined against its 16.5 default

The `turbopackGc` entry SHALL carry an examined refusal measured against 16.5.1, stating that garbage collection is on by default from 16.5.0, and SHALL NOT carry a would-apply.

#### Scenario: A project leaving turbopackGc unset

- **GIVEN** a project whose configuration does not set `experimental.turbopackGc`
- **WHEN** the catalog is evaluated
- **THEN** the entry is not evaluated, with an examined reason naming the 16.5.0 default

#### Scenario: A project setting turbopackGc

- **GIVEN** a configuration with `experimental: { turbopackGc: false }`
- **WHEN** the catalog is evaluated
- **THEN** the entry is reported as used

### Requirement: A default is suggested for a slot missing a sibling's URL

Under a directory with a layout, the `default` entry SHALL suggest a default for each slot, `children` included, that has no page or default for a URL a sibling slot renders, stating that `next build` fails from 16.4. A slot rendering what its siblings render SHALL NOT be suggested one.

#### Scenario: A slot missing a URL

- **GIVEN** `panel/layout`, `panel/page`, `panel/@extra/page` and `panel/sub/page`
- **WHEN** the catalog is evaluated
- **THEN** the entry would apply to `panel/@extra`, naming the build failure

#### Scenario: Slots rendering the same URLs

- **GIVEN** `panel/layout`, `panel/page` and `panel/@extra/page`
- **WHEN** the catalog is evaluated
- **THEN** the entry does not apply

#### Scenario: Children missing a URL

- **GIVEN** `panel/layout`, `panel/page`, `panel/@extra/page` and `panel/@extra/sub/page`
- **WHEN** the catalog is evaluated
- **THEN** the entry would apply to `panel`, for `children`
