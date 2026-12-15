## ADDED Requirements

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
