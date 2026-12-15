## ADDED Requirements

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
