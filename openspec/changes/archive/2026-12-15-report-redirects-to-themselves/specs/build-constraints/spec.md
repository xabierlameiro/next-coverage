## ADDED Requirements

### Requirement: A redirect to its own source is reported

A redirect whose plain `source` equals the path of its plain `destination` SHALL be reported as
redirecting to itself. Equality ignoring case SHALL be reported unless
`experimental.caseSensitiveRoutes` resolves to `true`. A rule carrying `has` or `missing`, and a
case-only pair where that flag cannot be read, SHALL be named as not compared instead.

#### Scenario: A source differing from its destination only in case

- **GIVEN** a redirect from `/Cuenta` to `/cuenta`
- **WHEN** the constraints are checked
- **THEN** the finding names the rule as redirecting to itself

#### Scenario: A destination with a query

- **GIVEN** a redirect from `/Cuenta` to `/cuenta?ref=1`
- **WHEN** the constraints are checked
- **THEN** the finding names the rule as redirecting to itself

#### Scenario: Case-sensitive routes enabled

- **GIVEN** a redirect from `/Cuenta` to `/cuenta` with `experimental.caseSensitiveRoutes: true`
- **WHEN** the constraints are checked
- **THEN** no finding is reported

#### Scenario: A conditional rule

- **GIVEN** a redirect from `/Cuenta` to `/cuenta` carrying `has`
- **WHEN** the constraints are checked
- **THEN** no finding is reported, and the rule is named as not compared
