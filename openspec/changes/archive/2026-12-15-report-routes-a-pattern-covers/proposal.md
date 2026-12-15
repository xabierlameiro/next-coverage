## Why

The interception check compares only literal sources, so a parameterised rule that takes every request of a route goes unreported. `/blog/:slug` in `afterFiles` leaves `app/blog/[slug]/page.tsx` unreachable; `/:path*` as a list does the same to every dynamic route. A literal source on a dynamic route is not reported: overriding one slug is the usual intent.

## What Changes

- A parameterised `source` is compared against the route tree, where each segment is a literal or `:name` with an optional `?`, `*` or `+`. Other forms are not compared, as before.
- A route is reported when the rule covers every request it answers and the rule runs before it. Redirects and `beforeFiles` run before every route, `afterFiles` and a returned list before dynamic routes; `fallback` is not compared.
- Not reported: a rule with `has` or `missing`, a rule with `basePath: false`, and a route some rewrite destination may land in.
- Named as not compared: a route the project's proxy or middleware could reach, a destination that is not a literal, an unread rewrite, a condition that may come from a spread, and a case-only cover while `caseSensitiveRoutes` is unread.
- An unread `afterFiles` rule makes the check partial when the project has a dynamic route.
- Same finding kind (`intercepted-route`); JSON schema unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `build-constraints`: parameterised rules are compared against whole routes.

## Impact

New `src/collect/route-patterns.ts`; `readRoutingRules` in `config.ts`; `buildRouteInterceptions` takes the project root for the proxy check. Tests and README. No pinned snapshot changes.
