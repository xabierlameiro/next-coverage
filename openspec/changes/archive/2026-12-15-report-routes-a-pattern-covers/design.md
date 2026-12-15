## Measurement

`next start` 16.5.1. A row says whether the listed requests were rewritten to the destination handler.

| Rule | Requests | Result |
| --- | --- | --- |
| list `/blog/x` and others, literal | `/blog/x`, `/docs/a/b`, `/todo`, `/fijo/a` | rewritten |
| `fallback`, same rules | same | the route answered |
| `afterFiles` `/blog/:slug` | `/blog/uno`, `/blog/x` | rewritten |
| `afterFiles` `/docs/:p+`, `/todo/:p*`, `/fichas/:id?` | `/docs/a/b`, `/todo`, `/todo/a`, `/fichas`, `/fichas/1` | rewritten |
| `beforeFiles` `/cuenta/:x*` | `/cuenta`, `/cuenta/y` | rewritten |
| list `/:path*` | `/blog/uno`, `/docs/a`, `/todo` / `/`, `/cuenta`, `/api/estado` | rewritten / the page answered |
| list `/docs/:p` | `/docs/a` / `/docs/a/b` | rewritten / the route answered |
| list `/BLOG/:slug` | `/blog/uno` | rewritten |
| redirect `/blog/:slug` and rewrite `/entrada/:s` → `/blog/:s` | `/blog/uno` / `/entrada/uno` | 307 / the post rendered |

## Decisions

- **Whole routes, not literals.** A literal on a dynamic route overrides one instance and is usually deliberate, so only a cover of every request is reported.
- **Coverage by enumeration.** A route's requests are enumerated with each parameter a fresh value and each catch-all run up to one past the pattern's length; past that a run of fresh values matches exactly when a shorter one does. Patterns are a few segments, so this stays small and needs no automaton.
- **Reach through destinations.** A rewrite destination overlapping the route keeps it reachable, whatever its phase or condition. A proxy or middleware may rewrite anywhere, so its presence turns each cover into a named, uncompared one.
- **Same kind.** The finding says what `intercepted-route` already says, a rule routes requests away from a file, so the kind, note and JSON shape are reused.
