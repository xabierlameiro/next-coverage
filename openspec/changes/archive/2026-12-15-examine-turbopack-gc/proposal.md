## Why

Reviewing the defaults that changed in 16.4 and 16.5 against the catalog. Of the changed defaults, only `turbopackGc` has a page of its own. Its page says it defaults to `true` from 16.5.0, and the catalog still answered it with the group's abstention: not examined one at a time.

## What Changes

- `turbopackGc` is examined against 16.5.1 and refused: the page's actionable sentence turns garbage collection off, so with the option unset the project is already in the state a would-apply would argue for.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `api-catalog`: `turbopackGc` carries an examined refusal.

## Impact

`EXAMINED_WITHOUT_A_CONDITION` in `src/catalog/config.ts`, a test. No pinned snapshot changes.
