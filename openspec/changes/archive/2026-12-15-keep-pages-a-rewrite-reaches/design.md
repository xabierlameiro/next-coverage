## Measurement

`next start` 16.5.1, page at `/cuenta`:

| Rules | `/cuenta` | `/otra` | `/fb` / `/bf` |
| --- | --- | --- | --- |
| redirect `/cuenta`; `afterFiles` `/otra` → `/cuenta`; `fallback` `/fb` → `/cuenta` | 307 | page | page |
| `beforeFiles` `/cuenta` → handler, `/bf` → `/cuenta`; `afterFiles` `/otra` → `/cuenta` | handler | page | page |

## Decisions

- **One notion of reach for both checks.** `reachIntoRoutes` already collects every rewrite destination and the proxy; the literal check asks it the same question the whole-route check does, per path taken.
- **Unread rewrites block the claim.** An unread rewrite may have the path as its destination, so the path is named as not compared rather than reported. A redirect finding beside fully read rewrites still counts its own unread rules.
