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

### Requirement: The four pages abstain with a dated reason

The system SHALL NOT suggest any of the four entries, and each SHALL carry an abstention whose
reason names Next.js 16.5.1 as the release it was read against.

#### Scenario: Reason on an unused entry

- **GIVEN** a project that uses none of the four
- **WHEN** the project is analysed
- **THEN** none is in the would-apply bucket, and each states its reason read against Next.js 16.5.1
