## ADDED Requirements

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
