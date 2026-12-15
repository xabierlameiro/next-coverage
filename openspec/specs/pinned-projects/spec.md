# pinned-projects Specification

## Purpose

Holds the tool to real projects pinned at a commit, across the Next.js releases it supports, so a
change that breaks on a release users install fails the suite instead of reaching them.

## Requirements

### Requirement: Each supported minor is represented

The pinned public projects SHALL include at least one whose lockfile resolves each Next.js minor
from 16.2 to the latest stable, which is 16.5 today.

#### Scenario: Minors held by the registry

- **WHEN** the resolved versions of the pinned public projects are grouped by minor
- **THEN** 16.2, 16.3, 16.4 and 16.5 each have at least one

### Requirement: A pinned project resolves the release it declares

Each pinned project SHALL record the Next.js version its lockfile resolves, and the materialized
project SHALL have that version installed.

#### Scenario: Installed version matches

- **GIVEN** a materialized pinned project
- **WHEN** its installed `next` version is read
- **THEN** it equals the version the registry records for it

### Requirement: A pinned project leaves no adoptable page uncovered

The analysis of every pinned project SHALL report zero documented adoptable pages without a
predicate set.

#### Scenario: A 16.5 project

- **GIVEN** a pinned project resolving Next.js 16.5.1
- **WHEN** it is analysed
- **THEN** no documented adoptable page is reported as one this tool cannot detect

### Requirement: Each public project has committed snapshots

Each pinned public project SHALL have a default and a strict snapshot committed, and the suite
SHALL fail when a report stops matching its snapshot.

#### Scenario: New pinned project

- **WHEN** a public project is pinned
- **THEN** its default and strict snapshots are committed in the same change
