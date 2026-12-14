# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: The four pages abstain with a dated reason`
- TO: `### Requirement: The Go conventions and the transform abstain with a dated reason`

## MODIFIED Requirements

### Requirement: The Go conventions and the transform abstain with a dated reason

The system SHALL NOT suggest `functions/image-optimizer-transform`, `file-conventions/route-go` or
`file-conventions/proxy-go`, and each SHALL carry an abstention whose reason names Next.js 16.5.1 as
the release it was read against.

#### Scenario: Reason on an unused entry

- **GIVEN** a project that uses none of the three
- **WHEN** the project is analysed
- **THEN** none is in the would-apply bucket, and each states its reason read against Next.js 16.5.1

## ADDED Requirements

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
