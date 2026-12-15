## 1. Reader

- [x] 1.1 Tag each returned list and unread return with its phase
- [x] 1.2 Return skipped phases from `readRules`; keep counts for redirects and sources
- [x] 1.3 Add `readRewriteRules`

## 2. Constraint

- [x] 2.1 Compare only `beforeFiles` rewrites in the interception check
- [x] 2.2 Count unread rules only where they could be `beforeFiles`

## 3. Tests and docs

- [x] 3.1 Cover list, `afterFiles`, `fallback`, a route handler and unread phases
- [x] 3.2 Move shape tests that relied on list rewrites to `beforeFiles` or redirects
- [x] 3.3 README sentence
