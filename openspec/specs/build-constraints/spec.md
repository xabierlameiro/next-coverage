# build-constraints Specification

## Purpose

Reports combinations in a project that a build refuses, stated as their consequence rather than as
a fault, so a project learns what breaks before it runs the build.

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
