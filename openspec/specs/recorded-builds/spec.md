# recorded-builds Specification

## Purpose

Holds the build contrast to manifests a real build wrote, one per Next.js minor it supports, so a
change of shape in a release users install fails the suite instead of reaching them.

## Requirements

### Requirement: Each supported minor has a recorded build

The suite SHALL hold the prerender manifest, the app path routes manifest and the route bundle
stats recorded from a real build of each Next.js minor from 16.2 to the latest stable, which is
16.5 today.

#### Scenario: Minors held by the recorded builds

- **WHEN** the versions of the recorded builds are grouped by minor
- **THEN** 16.2, 16.3, 16.4 and 16.5 each have one

### Requirement: Every recorded build reads and joins

Each recorded build SHALL read as a complete build, with every per-route figure readable, and every
route its mapping names SHALL join to the build.

#### Scenario: A 16.5.1 build with cacheComponents

- **GIVEN** a project whose routes are those the 16.5.1 recording names
- **WHEN** its build is read and joined
- **THEN** no route is unjoined, and the per-route figures count one per recorded entry

#### Scenario: Handlers and pages of a 16.4 or 16.5 build

- **GIVEN** the 16.4.6 or the 16.5.1 recording
- **WHEN** it is joined
- **THEN** the handler reading no request data is prerendered static, the handler reading the
  time is not prerendered, and the dynamic segment with no params is prerendered partially static
  through its pattern
