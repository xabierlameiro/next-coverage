# Proposal

## Why

The Next.js styling guide (16.5.1, `app/guides/css-in-js.md`) sets up styled-components in the App
Router with a style registry that calls `useServerInsertedHTML`. Without it, styled-components
discards the rules a client component produces while it is server-rendered (6.7.0,
`dist/styled-components.js`: "On a real server without ServerStyleSheet, VirtualTag is used and
styles are discarded anyway"). The page arrives unstyled and restyles when it hydrates. The entry
for `useServerInsertedHTML` abstains today, so a project in that state is told nothing.

## What Changes

- `functions/use-server-inserted-html` gains a would-apply condition, behind `--strict`. It fires
  when files in the client closure import `styled-components`, and no file imports
  `useServerInsertedHTML` from `next/navigation`. It cites the client files that import the
  library.
- The abstention that entry carried is removed. It never reached a release, so it is replaced
  rather than reopened, and the reopening registers stay as they are.
- `incomplete-app` gains a case that fires the condition.
- Server components are not cited. From styled-components 6.4 they emit their rules inline,
  with no registry.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `api-catalog`: `useServerInsertedHTML` leaves the abstaining pages and gets a condition of its
  own.

## Impact

- `src/catalog/functions.ts`: the condition, its tier, and the removal of the abstention.
- `src/catalog/functions.test.ts` and `src/catalog/corpus.test.ts`: the cases.
- `test-support/incomplete-app/`: one dependency and one route segment.
- Snapshots: none change. The only pinned project importing `styled-components` has a registry.
- No change to the CLI, the exit statuses or the JSON schema.
- Out of scope: `styled-jsx`, which the same guide also routes through a registry. It is detected
  by `<style jsx>` elements rather than by an import, and it deserves its own case. Also out of
  scope: emotion, which the guide lists as not yet supported.
