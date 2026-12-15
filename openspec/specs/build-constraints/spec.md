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

### Requirement: A route a parameterised rule takes every request of is reported

A redirect or rewrite whose `source` is made of literals and named parameters SHALL be reported against each route every request of which it matches, when it runs before that route: a redirect or `beforeFiles` rewrite before any route, an `afterFiles` rewrite or a returned list before a dynamic route. A `fallback` rewrite, a rule with `has` or `missing`, and a rule with `basePath: false` SHALL NOT be reported.

#### Scenario: An afterFiles rewrite over a dynamic route

- **GIVEN** a page at `app/blog/[slug]/page.tsx`
- **AND** `rewrites` returning `{ afterFiles: [{ source: '/blog/:slug', destination: '/api/hora' }] }`
- **WHEN** the constraints are checked
- **THEN** the finding names `/blog/:slug` and the page

#### Scenario: A list rewrite over a static page

- **GIVEN** pages at `app/cuenta/page.tsx` and `app/blog/[slug]/page.tsx`
- **AND** `rewrites` returning `[{ source: '/:path*', destination: 'https://old.example/:path*' }]`
- **WHEN** the constraints are checked
- **THEN** the finding names only `app/blog/[slug]/page.tsx`

### Requirement: A covered route still reachable is not reported

A route a rewrite destination may land in SHALL NOT be reported as covered. Where the project has a proxy or middleware, or a rewrite or its destination cannot be read, the cover SHALL be named as not compared.

#### Scenario: A destination still reaching the route

- **GIVEN** a page at `app/blog/[slug]/page.tsx`
- **AND** a redirect from `/blog/:slug` and a rewrite from `/entrada/:s` to `/blog/:s`
- **WHEN** the constraints are checked
- **THEN** no finding is reported

#### Scenario: A proxy in the project

- **GIVEN** a page at `app/blog/[slug]/page.tsx` and a `proxy.ts`
- **AND** a rewrite from `/blog/:slug`
- **WHEN** the constraints are checked
- **THEN** no finding is reported, and the cover is named as not compared because a proxy can rewrite a request to it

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
