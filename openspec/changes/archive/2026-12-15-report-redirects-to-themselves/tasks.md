## 1. Reader

- [x] 1.1 Read each rule's source, destination and condition through the existing walk

## 2. Constraint

- [x] 2.1 Report a redirect whose source equals its destination path, gated on the case flag
- [x] 2.2 Name conditional rules and unreadable-flag pairs as not compared
- [x] 2.3 Wire the finding through the report, the renderer and the JSON

## 3. Tests and verification

- [x] 3.1 Test each scenario, the reader, the renderer and the JSON
- [x] 3.2 Update the pinned snapshots and read the diff
- [x] 3.3 `openspec validate --strict`, lint, typecheck and the full suite in CI mode
