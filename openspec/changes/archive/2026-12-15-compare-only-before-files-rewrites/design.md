## Context

`readRules` walked every list a routing option returns and flattened them. The phase a list sat under was read to find it and then dropped, so the interception check could not tell a `beforeFiles` rule from an `afterFiles` one.

## Measurement

A project with a page at `/cuenta`, `/` and a route handler at `/api/estado`, each rewritten to `/api/hora`, built and served with `next start`:

| Form | `/` | `/cuenta` | `/api/estado` | `/blog/x` (dynamic) | `/nada` |
| --- | --- | --- | --- | --- | --- |
| list | page | page | handler | rewritten | rewritten |
| `beforeFiles` | rewritten | rewritten | rewritten | rewritten | rewritten |
| `afterFiles` | page | page | handler | rewritten | rewritten |
| `fallback` | page | page | handler | page | rewritten |

Same on 16.2.6 and 16.5.1. It matches the order the rewrites page gives.

## Decisions

- **Phase travels with each rule and each unread return.** `returnedArrays` tags each list with its key, or `list` for the returned value, and each unread return with its key, or `unknown` where the value itself is unread. `readRules` passes the phase to the per-rule reader and returns the phases of skipped rules, not a count.
- **Unknown counts as `beforeFiles`.** An unread return could be an object holding `beforeFiles`, so it keeps the check partial.
- **Dynamic routes stay out of scope.** `afterFiles` does reach a dynamic route, but the check compares plain sources against static paths only, as before.
