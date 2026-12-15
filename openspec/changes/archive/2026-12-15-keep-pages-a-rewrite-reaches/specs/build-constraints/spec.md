## ADDED Requirements

### Requirement: A path a rewrite still reaches is not reported as unreached

A literal redirect or `beforeFiles` rewrite matching a served path SHALL NOT be reported where some rewrite destination, in any phase, may land on that path. Where the project has a proxy or middleware, or a rewrite or its destination cannot be read, the path SHALL be named as not compared.

#### Scenario: A rewrite destination lands on the redirected page

- **GIVEN** a page at `app/vieja/page.tsx`
- **AND** a redirect from `/vieja` and an `afterFiles` rewrite from `/otra` to `/vieja`
- **WHEN** the constraints are checked
- **THEN** no finding is reported and nothing is named as unread

#### Scenario: A middleware in the project

- **GIVEN** a page at `app/vieja/page.tsx` and a `middleware.ts`
- **AND** a redirect from `/vieja`
- **WHEN** the constraints are checked
- **THEN** no finding is reported, and `/vieja` is named as not compared because a proxy can rewrite a request to it
