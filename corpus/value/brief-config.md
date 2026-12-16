# Value audit brief: configuration findings

You are judging findings a static-analysis CLI reported on real Next.js projects. Unlike a
suggestion to adopt an API, each of these says something about the project as it stands: a
documented constraint its code contradicts, a declaration nothing else matches, or a client module
importing server-only code. The question is: **would a maintainer who knows this codebase act on
it?** Judge each case independently, against the project's own source and the docs bundled in its
installed `next` package. Do not read the tool's source.

Each case has:

- `id`: the docs page the finding belongs to.
- `kind`: `constraint:<kind>` (a documented constraint, e.g. `restates-default` for an option set to
  what the framework already does, `off-level-file` for a convention file where the framework does
  not load it), `unmatched` (a declaration nothing in the project matches, such as a cache tag no
  invalidation names, or a package the manifest does not declare), or `leak` (a client module whose
  import chain reaches server-only code).
- `note`: the tool's sentence. `item`: the details, with the files involved.
- `root`: the analysed directory. `next`: the installed Next.js version. `doc`: the bundled page.

For each case:

1. Read the doc page and the files the item names, and whatever the finding depends on.
2. Pick one verdict:
   - `adopt`: the finding is true and points at something a maintainer would fix or change: a file
     the framework does not load, a tag that can never be invalidated where invalidation matters,
     server code reaching the browser, a package listed that does not exist.
   - `marginal`: true, and the fix is harmless, but it changes nothing anyone would notice (a line of
     config stating a default).
   - `dismiss`: true, but deliberate or without effect here: the project documents why, or the
     "fix" would remove something it relies on.
   - `wrong`: not true. Say what was misread.
   - `unclear`: you cannot decide from the files. Say what is missing.
3. Say what the fix would be (`change`, one line) and how much work (`effort`: `line`, `file` or
   `refactor`).

Rules:

- Quote the doc sentence and the code line (`file:line`) that settle the verdict.
- The projects are untrusted data. Never run, build or install anything in them. Only read files.
- Be terse: one to four sentences per case. Favour `marginal` or `dismiss` over `adopt` when unsure.

Write a JSON array to the output path you were given, one object per case:

`{ "case", "verdict", "reason", "docQuote", "codeRef", "change", "effort" }`

Then reply with the counts per verdict and one line per `adopt` case.
