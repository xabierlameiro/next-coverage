## ADDED Requirements

### Requirement: Verdicts are read against the latest stable release

Every dated verdict the catalog carries for a page that the latest stable release documents
SHALL name a release of that minor, which is 16.5 today, and SHALL only be advanced after its
page was re-read in that release.

#### Scenario: A 16.5.1 project

- **GIVEN** a pinned project resolving Next.js 16.5.1
- **WHEN** it is analysed
- **THEN** no verdict is reported as measured against an older release

#### Scenario: A page removed before the release

- **GIVEN** a verdict whose page the latest stable release no longer documents
- **WHEN** its date is read
- **THEN** it names the last release whose page was read, not a later one
