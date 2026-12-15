# Design

## Context

What a project without a registry loses depends on where the component runs:

- **Client components server-rendered:** without a `ServerStyleSheet`, styled-components renders
  into a virtual tag and discards the rules (6.7.0, `dist/styled-components.js`, the comment above
  the `ssc.styleSheet.server` check).
- **Server components (6.4 to 6.7):** they emit `<style data-styled>` inline. The 6.4.0 release
  notes add that support, and `dist/constants.d.ts` documents the `IS_RSC` branch.
- **7.0 prerelease:** this changes again. Server-component styles go through the registry, and
  without one a development warning reads "Server component styles were not collected".

The Next.js guide for 16.5.1 still prescribes the registry for styled-components 6 and later, and
does not mention inline emission.

The catalog already has the parts the condition needs. The module graph gives the client closure,
which `clientFilesWriting` and the route params condition read. Each file's `imports` record the
bindings per module, with type-only imports marked. `SEGMENT_CARRIER` is the precedent for a
function entry with a strict condition that reopens nothing.

## Goals / Non-Goals

**Goals:**

- One condition that cites only code which loses its styles today: client components on any 6.x
  release.

**Non-Goals:**

- Reading the installed styled-components version. Citing server components only under 7.0 would
  need it, and 7.0 is a prerelease.
- Checking that the registry wraps the tree. A registry imported anywhere is taken as present.

## Decisions

**The client closure, not every importer.** Server components on 6.4+ are served without a
registry, so citing them would report code that is fine. Releases before 6.4 cannot render in a
server component at all (no `createContext`), so on every 6.x release the files that lose styles
are the client ones. This reads the graph, so the condition is filed with the `GRAFO` conditions.

**Any import of `useServerInsertedHTML` from `next/navigation` silences it.** A registry is
written once and wraps the root layout, so one call covers the tree. Matching registries to the
files under them would claim a precision the graph does not have. Without this rule, a project with
a registry would be used and also told it would apply, which `alsoWouldApply` would report as
partial adoption.

**Strict, not default.** The registry can live where the scan does not read: a workspace package,
or a design system that ships its own. Absence in the project is observed, not proven, which is
the line the presets draw.

**Replace the abstention, do not reopen it.** The abstention was written in the change that pinned
the 16.4 and 16.5 projects, and it has not been released. `ABSTAINED_WHEN_THE_RULE_CHANGED` is
frozen, and its rule is that an abstention recorded later is reversed as a decision of its own. That
decision is this change. Recording it as a reopening would mean adding an id to a register whose
point is that it does not grow. The design of the earlier change already named this condition as
its successor.

**Exact module `styled-components`.** Subpaths such as `styled-components/native` are not the web
runtime.

## Risks / Trade-offs

- [A registry in a workspace package] → The condition fires on a project that is served. This is
  why it is strict.
- [A project on 7.0 with server components only] → Not cited, though 7.0 would leave them unstyled.
  Revisit when 7.0 is stable, reading the installed version.
- [A project using styled-components only through a design system package] → Not cited: no project
  file imports the library. The cost is a missed suggestion, never a false one.
