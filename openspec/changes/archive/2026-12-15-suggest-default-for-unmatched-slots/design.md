## Measurements

`next build` and `next start` on 16.5.1 (Turbopack), layout at `app/panel` rendering children and every slot.

| Case | Build |
|---|---|
| `page` + `@extra/page` | ok |
| + `sub/page` | fails: `/panel/sub` missing in @extra |
| + `@extra/sub/default` | ok, the default renders |
| `@extra/sub/page` without `sub/page` | fails: missing in children |
| same, with `panel/default` | ok |
| `sub` under a route group | fails |
| `api/route.ts` only | ok |
| `@extra/[slug]/page` + `sub/page` | fails: `/panel/[slug]` missing in children |
| `@extra/[...p]/page` + `sub`, `a/b` pages | ok |
| `@modal/(.)photo/[id]` + `photo/[id]/page` | fails: missing in @modal |
| children with no page, slots differ | ok, unless another named slot misses a URL |
| no `panel/layout` | ok |
| `@extra/layout` + `@extra/@inner/page` + `@extra/sub/page` | fails: missing in @inner |

16.2.6 builds the children cases and the URL 404s; a named slot missing a URL fails asking for a default. 16.4.6 matches 16.5.1.

## Decisions

- Slots match on segment shape: a dynamic segment matches only a dynamic one. A default answers for its directory and below; a catch-all page for what is below it, and asks nothing of its siblings.
- `children` holding no page is not asked; a named slot is, even holding only an intercepting route.
- The issue keeps its name and gains `urls`; the directory is where the default goes.
