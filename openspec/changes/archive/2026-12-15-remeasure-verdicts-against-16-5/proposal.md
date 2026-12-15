# Proposal

## Why

Sixty verdicts name 16.3.0 as the release their page was read against. On a 16.4 or 16.5 install
the report discloses each as measured against an older release, which is true and leaves the
reader unable to tell whether any of them still holds. Every page they rest on has been re-read
in 16.5.1, and none of the verdicts changed.

## What Changes

- Every verdict whose page was re-read in 16.5.1 names 16.5.1: the authored abstentions,
  examinations and delegations, the segment options, the three examined config pages, and the
  group reasons for derived config pages and segment options.
- `functions/navigation` and `functions/prefetch` move from 16.4.6 to 16.5.1.
- `config/next-config-js/viewTransition` names 16.2.7. Its page was removed in 16.3.0, so it was
  never read against 16.3.0; the 16.2.7 page states what the verdict rests on.
- The `turbopackFileSystemCache` outcome states its defaults against 16.5.1.
- Corpus counts inside examined outcomes are left as written: they record the survey that
  produced them, which is not the pinned set and cannot be re-run.
- Abstentions that were reopened keep their date. A reopened entry reports a condition, and
  the date of the sentence it carries is not disclosed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `api-catalog`: dated verdicts on the latest stable release disclose none as older.

## Impact

- `src/catalog/config.ts`, `routing.ts`, `directives.ts`, `functions.ts`: dates only, plus one
  outcome sentence.
- Tests pinning a date move with it.
- Reports on 16.5 projects stop counting older verdicts. Reports on 16.2 to 16.4 projects count
  them as read against a newer release.
- Out of scope, found while re-reading and left for their own changes:
  - The `runtime` page now states that Cache Components does not support the export, which is
    the shape `dynamicParams` already dismisses under the flag.
  - Redirects, rewrites and headers match `source` case-insensitively, which a literal-path
    constraint has to respect.
  - The 16.x upgrade guide lists flags removed in 16.3 to 16.5 (`viewTransition`,
    `appNewScrollHandler`, `lockDistDir`).
  - `preferredRegion` now tells readers to remove the export.
