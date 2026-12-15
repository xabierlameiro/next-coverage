## ADDED Requirements

### Requirement: Only rewrites applied before the filesystem are compared

A rewrite SHALL be compared against served paths only when it sits in `beforeFiles`. A rewrite in a returned list, in `afterFiles` or in `fallback` SHALL NOT be reported as intercepting a page or route handler, and an unread rule in `afterFiles` or `fallback` SHALL NOT be counted as unchecked. An unread return whose phase cannot be told SHALL be counted.

#### Scenario: A rewrite in a returned list

- **GIVEN** a page at `app/vieja/page.tsx`
- **AND** `rewrites` returning `[{ source: '/vieja', destination: '/nueva' }]`
- **WHEN** the constraints are checked
- **THEN** no finding is reported and the check counts as run

#### Scenario: A rewrite in beforeFiles

- **GIVEN** a route handler at `app/api/estado/route.ts`
- **AND** `rewrites` returning `{ beforeFiles: [{ source: '/api/estado', destination: '/x' }] }`
- **WHEN** the constraints are checked
- **THEN** the finding names `/api/estado` and the route handler

#### Scenario: An unread afterFiles beside a read beforeFiles

- **GIVEN** a page at `app/vieja/page.tsx`
- **AND** `rewrites` whose `beforeFiles` names `/vieja` and whose `afterFiles` is a method
- **WHEN** the constraints are checked
- **THEN** the finding names `/vieja` and counts no rule unread

## MODIFIED Requirements

### Requirement: Rule sources are matched without regard to case

A plain redirect or `beforeFiles` rewrite `source` SHALL be reported as intercepting a served path that equals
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
