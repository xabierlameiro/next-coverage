# Design

## Evidence

- `server/lib/router-utils/filesystem.js` builds every redirect, rewrite and header with
  `sensitive: experimental.caseSensitiveRoutes`, and `config-shared.js` defaults it to `false`,
  identically in 16.2.7, 16.3.0, 16.4.6 and 16.5.1.
- `next start` on 16.5.1 with a page at `/cuenta` and a redirect from `/Cuenta`: `/cuenta`,
  `/Cuenta` and `/CUENTA` all redirect. With `caseSensitiveRoutes: true`, `/cuenta` serves the page
  and only `/Cuenta` redirects. Without the rule, `/Cuenta` is a 404: served paths are matched
  exactly, so only the rule side folds case.

## Decisions

- Fold case on both sides of the comparison and keep each served path as written, so the finding
  names the file whose path differs from the rule.
- An unreadable flag degrades to the exact comparison, which holds in both modes, and says what it
  did not compare. Reporting the case-only pair there would assume the default.
- The flag is read even though its documentation page does not exist: the matcher reads it, and
  ignoring it would report an interception the project turned off.
