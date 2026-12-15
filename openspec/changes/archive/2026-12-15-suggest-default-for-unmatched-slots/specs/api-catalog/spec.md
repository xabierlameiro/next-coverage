## ADDED Requirements

### Requirement: A default is suggested for a slot missing a sibling's URL

Under a directory with a layout, the `default` entry SHALL suggest a default for each slot, `children` included, that has no page or default for a URL a sibling slot renders, stating that `next build` fails from 16.4. A slot rendering what its siblings render SHALL NOT be suggested one.

#### Scenario: A slot missing a URL

- **GIVEN** `panel/layout`, `panel/page`, `panel/@extra/page` and `panel/sub/page`
- **WHEN** the catalog is evaluated
- **THEN** the entry would apply to `panel/@extra`, naming the build failure

#### Scenario: Slots rendering the same URLs

- **GIVEN** `panel/layout`, `panel/page` and `panel/@extra/page`
- **WHEN** the catalog is evaluated
- **THEN** the entry does not apply

#### Scenario: Children missing a URL

- **GIVEN** `panel/layout`, `panel/page`, `panel/@extra/page` and `panel/@extra/sub/page`
- **WHEN** the catalog is evaluated
- **THEN** the entry would apply to `panel`, for `children`
