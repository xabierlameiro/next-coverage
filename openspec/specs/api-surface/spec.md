# api-surface Specification

## Purpose

Locates the App Router API reference inside the documentation the installed `next` package ships,
whatever ordering prefixes its directories carry, and derives the API surface from it.

## Requirements

### Requirement: The reference is located by directory identity

The system SHALL find the App Router API reference under `dist/docs` of the installed package as
the directory named `app`, then within it the directory named `api-reference`, where a name is
compared after any leading ordering prefix (digits followed by a hyphen) is removed.

#### Scenario: Prefixed layout, as shipped through 16.4

- **GIVEN** an installed package holding `dist/docs/01-app/03-api-reference/04-functions/cacheTag.md`
- **WHEN** the surface is derived
- **THEN** it is available and holds an entry with id `functions/cacheTag` and domain `functions`

#### Scenario: Unprefixed layout, as shipped from 16.5

- **GIVEN** an installed package holding `dist/docs/app/api-reference/functions/cacheTag.md`
- **WHEN** the surface is derived
- **THEN** it is available and holds an entry with id `functions/cacheTag` and domain `functions`

#### Scenario: Both layouts derive the same surface

- **GIVEN** two installed packages holding the same pages, one prefixed and one unprefixed
- **WHEN** the surface of each is derived
- **THEN** both hold the same entries with the same ids, domains, titles and docs URLs

#### Scenario: A renumbered directory is still found

- **GIVEN** an installed package holding `dist/docs/02-app/05-api-reference/04-functions/cacheTag.md`
- **WHEN** the surface is derived
- **THEN** it is available and holds an entry with id `functions/cacheTag`

### Requirement: The shipped path is reported as shipped

The system SHALL report each entry's page path relative to the located reference exactly as the
package ships it, prefixes included where present.

#### Scenario: Path on each layout

- **WHEN** the surface is derived from the prefixed and from the unprefixed layout
- **THEN** the page path is `04-functions/cacheTag.md` on the first and `functions/cacheTag.md` on
  the second

### Requirement: An ambiguous layout is refused

The system SHALL report the surface unavailable when more than one directory answers to the same
name at the same level, and the reason SHALL name every candidate. It SHALL NOT pick one.

#### Scenario: Two directories answer to app

- **GIVEN** an installed package holding both `dist/docs/01-app/` and `dist/docs/app/`
- **WHEN** the surface is derived
- **THEN** it is unavailable and the reason names `01-app` and `app`

### Requirement: A missing reference says what was looked for

The system SHALL report the surface unavailable when no API reference page is found, with a reason
that names the directories it looked for, prefixes ignored, and the installed version.

#### Scenario: No bundled documentation

- **GIVEN** an installed package whose `dist/docs` does not exist
- **WHEN** the surface is derived
- **THEN** it is unavailable and the reason names `app/api-reference` and the installed version

#### Scenario: Reference directory holds no page

- **GIVEN** an installed package holding `dist/docs/app/api-reference/` with no Markdown file
- **WHEN** the surface is derived
- **THEN** it is unavailable
