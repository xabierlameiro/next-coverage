## ADDED Requirements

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
