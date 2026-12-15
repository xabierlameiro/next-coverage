# Design

## Method

The verdicts were listed from `ALL_PREDICATES` and from the two derived builders (config options
and segment options). For each, the page under `dist/docs` of 16.3.0 (or 16.4.6, for the two
entries first read there) was compared with 16.5.1 after replacing every link target, since 16.5
rewrites absolute links as relative ones. Twenty pages were identical; every changed page was
read in full against its verdict. None of the changes touches what a verdict rests on:

- Delegations: `refresh` and `updateTag` gain a section on the client cache, `unstable_cache` keeps
  `use cache` as the replacement "for most use cases", and the segments hook renames a parameter.
- Abstentions: the `use cache: remote` page now says entries persist across deploys with a durable
  handler, which keeps the choice in infrastructure; the rest are wording or new notes.
- Examinations: the new text (case-insensitive `source` matching, host matching in
  `allowedOrigins` and `allowedDevOrigins`, deployment id precedence) adds facts outside each
  condition and outcome.

- Group reasons: the derived config pages say they have not been examined one at a time, and the
  segment fallback says nothing in a route argues for an option. Neither states what a page says,
  so each was checked as a claim about this tool, which is as true on 16.5.1.

## Decisions

- Keep the dates as literals beside each verdict. A shared constant would let the next bump
  advance a verdict nobody re-read, which is what `MeasuredAgainst` forbids.
- Do not restate the corpus counts. They came from a survey that the history no longer holds;
  re-counting on the pinned set would replace one measurement with a different one under the same
  sentence.
- Leave the reopened abstentions' dates. They are not disclosed, and their pages were not part of
  this reading.
