## Why

`file-conventions/default` suggested a default for every slot without one, saying the slot 404s on a hard navigation. Measured on 16.4.6 and 16.5.1, a slot that renders what its siblings render builds and serves fine without a default, and a slot missing a URL a sibling renders fails `next build`. The implicit `children` slot was never checked.

## What Changes

- The tree issue `slot-without-default` is raised per layout, for each slot, `children` included, that has no page or default for a URL a sibling slot renders, and names those URLs.
- The `default` suggestion says the build fails from 16.4.

## Impact

- `src/collect/routes.ts`, `src/catalog/routing.ts`, the `incomplete-app` fixture.
