# build-constraints Specification

## Purpose

Reports what a project's configuration and files make the framework do against them — a build it
refuses, a page it never reaches — stated as the consequence rather than as a fault, so a project
learns of it before it runs the build or serves the request.

## Requirements

### Requirement: A runtime export under Cache Components is reported

When `cacheComponents` resolves to `true`, every route convention file exporting `runtime` SHALL
be reported by the removed-segment-config constraint, whatever value it assigns.

#### Scenario: Node runtime pinned

- **GIVEN** a project with `cacheComponents: true`
- **AND** a page exporting `runtime = 'nodejs'`
- **WHEN** the constraints are checked
- **THEN** the finding names that page and `runtime`, with the build stopping as its consequence

#### Scenario: Flag off

- **GIVEN** a project with `cacheComponents: false`
- **AND** a page exporting `runtime = 'edge'`
- **WHEN** the constraints are checked
- **THEN** no finding is reported and the check counts as run

### Requirement: Rule sources are matched without regard to case

A plain redirect or rewrite `source` SHALL be reported as intercepting a served path that equals
it ignoring case, unless `experimental.caseSensitiveRoutes` resolves to `true`, where only an exact
match SHALL be reported. Where the flag cannot be read, only exact matches SHALL be reported, and
each rule left uncompared SHALL be named.

#### Scenario: A source differing only in case

- **GIVEN** a page at `app/cuenta/page.tsx`
- **AND** a redirect with `source: '/Cuenta'`
- **WHEN** the constraints are checked
- **THEN** the finding names `/Cuenta` and the page it takes requests from

#### Scenario: Case-sensitive routes enabled

- **GIVEN** the same page and redirect with `experimental.caseSensitiveRoutes: true`
- **WHEN** the constraints are checked
- **THEN** no finding is reported

#### Scenario: The flag cannot be read

- **GIVEN** the same page and redirect with `caseSensitiveRoutes` set from an expression
- **WHEN** the constraints are checked
- **THEN** no finding is reported, and the rule is named as not compared because the flag was not
  read
