# Design

## Evidence

The app recorded for the 16.4 and 16.5 manifests, built with `cacheComponents: true` and one page
gaining `export const runtime = '<value>'`:

| Next.js | `'nodejs'` | `'edge'` | without the export |
| ------- | ---------- | -------- | ------------------ |
| 16.2.6  | fails      | fails    | builds             |
| 16.3.0  | fails      | fails    | builds             |
| 16.4.6  | fails      | fails    | builds             |
| 16.5.1  | fails      | fails    | builds             |

The documentation caught up in 16.4: the `cacheComponents` and `runtime` pages say to remove any
`runtime` export. Up to 16.3 they only say routes on `'edge'` must migrate.

## Decisions

- Extend the existing constraint rather than add one. The finding is the same shape (a segment
  exporting a name the flag excludes, read on the export alone) and the same consequence.
- Keep the four names read from the Version History table apart from `runtime` in the source,
  so the comment saying where each came from stays true.
- Give each flag dismissal its own note. The `dynamicParams` note quotes its page; a `runtime`
  note quoting the page would be false on 16.2 and 16.3, so it states what the build does.
- Dismiss the entry rather than gate its restatement. The restatement is already behind
  `--strict`, and not-applicable is what the entry is on a project that cannot set the option.
