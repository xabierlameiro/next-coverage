# Design

## Context

`src/collect/docs.ts` joins one fixed path, `dist/docs/01-app/03-api-reference`, to the installed
package and walks it. Below that root the reader already strips ordering prefixes from every
segment to build ids, so prefixes are treated as presentation everywhere except at the root. That
root is the only coupling to the layout: no other module reads a docs path, and the frontmatter
fields the reader uses (`title`, `version`, `related.links`) are identical between the 16.4.0 and
16.5.1 packages.

Measured on the published packages: after stripping prefixes, the 16.4.0 API reference tree and the
16.5.1 one hold the same pages, plus four that 16.5 adds (`file-conventions/proxy-go`,
`file-conventions/route-go`, `functions/image-optimizer-transform`,
`functions/use-server-inserted-html`).

## Goals / Non-Goals

**Goals:**

- One rule for the root and for the segments below it: identity is the name without its prefix.

**Non-Goals:**

- Reading anything 16.5 adds outside the API reference (`messages/`, `llms.txt`, `glossary.md`).
- Detecting the layout from the installed version.

## Decisions

**Resolve each root segment by its stripped name, not by a list of known paths.** Listing
`01-app/03-api-reference` and `app/api-reference` would fix 16.5 and break again on the next
renumbering, and it is the per-release list the tool exists not to keep. Resolving `app` and then
`api-reference` among the directory's children, compared after `stripOrderPrefix`, covers both
layouts and any renumbering with the function the reader already uses.

**Refuse on more than one match instead of preferring one.** A package holding `01-app` and `app`
side by side has no documented meaning. Picking the first would make the surface depend on which
directory was meant, and sorting to pick one would be a guess with a stable order. The tool already
refuses an unknown build manifest rather than guessing; the same applies here.

**Do not key on the installed version.** The version says nothing certain about the layout: a
canary or a backport can carry either. The directories are the fact.

**Keep `docRelativePath` as shipped.** It exists so a reader can open the page in the installed
package; rewriting it to a prefixed or unprefixed form would point at a file that does not exist.

## Risks / Trade-offs

- [A later release moves the reference out of `app/`] → The surface is unavailable and the reason
  says what was looked for, which is the behaviour today for a layout the tool does not know.
- [Real 16.5 projects are not in the pinned corpus yet] → Unit tests cover both layouts over
  synthetic trees, and the change is checked by hand against the published 16.4.0 and 16.5.1
  packages, comparing the derived ids.
