## 1. Constraint

- [x] 1.1 Match plain sources against served paths ignoring case, gated on `experimental.caseSensitiveRoutes`
- [x] 1.2 Name the rules left uncompared where the flag cannot be read

## 2. Spec

- [x] 2.1 Widen the `build-constraints` purpose

## 3. Tests and verification

- [x] 3.1 Test a case-only match, the flag on, and the flag unreadable
- [x] 3.2 `openspec validate --strict`, lint, typecheck and the full suite in CI mode
