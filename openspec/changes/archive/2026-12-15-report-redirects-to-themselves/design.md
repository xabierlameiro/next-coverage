# Design

## Evidence

`next start` on 16.5.1, a page at `/cuenta`, one redirect per run:

| Rule                                  | Request       | Answer                  |
| ------------------------------------- | ------------- | ----------------------- |
| `/Cuenta` → `/cuenta`                 | `/cuenta`     | 307 to `/cuenta`        |
| `/cuenta` → `/cuenta`                 | `/cuenta`     | 307 to `/cuenta`        |
| `/Cuenta` → `/cuenta`, case-sensitive | `/cuenta`     | 200                     |
| `/Cuenta` → `/cuenta`, `has` query x  | `/cuenta`     | 200                     |
| `/Cuenta` → `/cuenta`, `has` query x  | `/cuenta?x=1` | 307 to `/cuenta?x=1`    |
| `/Cuenta` → `/cuenta?ref=1`           | `/cuenta`     | 307 to `/cuenta?ref=1`  |

Every build succeeded.

## Decisions

- A kind of its own rather than a variant of `intercepted-route`. That finding names a file never
  reached; this one names a rule that never stops, and holds whether or not anything is served at
  the path.
- Read through the same walk as the sources, returning a record per rule, so a spread, a branch or
  a helper call is skipped and counted the same way for both constraints.
- A conditional rule is not compared. Whether it loops depends on the request, and whether the
  condition survives the redirect depends on its type; neither is in the file.
- Only plain paths on both sides, the same narrowing the interception check makes. An absolute
  destination is another origin as far as the source can say, and is not a loop.
