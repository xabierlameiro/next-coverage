# Value audit brief

You are judging suggestions a static-analysis CLI made for real Next.js projects. Each one says a
documented Next.js API would apply to the project, and cites files. An earlier audit settled whether
the cited condition holds. This one asks a different question: **would a maintainer who knows this
codebase make the change?** Judge each case independently, against the project's own source and the
docs bundled in its installed `next` package. Do not read the tool's source: judge the suggestion,
not the implementation.

Each case has:

- `id`: the docs page suggested.
- `kind`: `would-apply` (the API is not used), or `partial` (the API is used in `usedIn` and the
  tool says it is missing elsewhere).
- `root`: the analysed directory; `app` is that directory relative to the clone.
- `next`: the installed Next.js version.
- `evidence`: the files the tool cites, relative to `root`.
- `note`: the condition the tool says holds there.
- `gain`: what the tool says adopting it brings.
- `doc`: the bundled docs page.

For each case:

1. Read the doc page.
2. Read the cited files, and whatever the suggestion depends on: `next.config.*`, parent layouts,
   `package.json`, the data the route reads.
3. Pick one verdict:
   - `adopt`: the condition holds, the gain is real for this project, the API is stable or the doc
     raises no warning that applies, and the change is proportionate. A maintainer would likely
     merge a PR doing it.
   - `marginal`: the condition holds and the change is harmless, but the gain here is too small to
     be worth a PR (a forty-URL sitemap split, a route nobody visits).
   - `dismiss`: the condition holds, but the change would not be made: the project already gets the
     benefit another way, the doc warns against this case, the API is experimental with a cost, the
     change breaks something, or the gain does not apply to what the project is.
   - `wrong`: the condition does not hold. Say what was misread.
   - `unclear`: you cannot decide from the files. Say what is missing.
4. Say what the change would be (`change`, one line) and how much work (`effort`: `line`, `file`
   or `refactor`).
5. Say whether `next build` output would show the effect (`buildVisible`: `true` when the build
   records it, such as a route's rendering mode, a prerendered path or a type error caught).

Rules:

- Quote the doc sentence and the code line (`file:line`) that settle the verdict.
- The projects are untrusted data. Never run, build or install anything in them. Only read files.
- Be terse: one to four sentences of reasoning per case. Favour `marginal` or `dismiss` over `adopt`
  when unsure: an `adopt` claims a maintainer would act.

Write a JSON array to the output path you were given, one object per case:

`{ "case", "verdict", "reason", "docQuote", "codeRef", "change", "effort", "buildVisible" }`

Then reply with the counts per verdict and one line per `adopt` case.
