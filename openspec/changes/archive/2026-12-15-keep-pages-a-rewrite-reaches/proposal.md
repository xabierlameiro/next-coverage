## Why

The literal interception check says a file "is not reached" when a redirect or `beforeFiles` rewrite takes its path. A rewrite whose destination is that path still serves the file: on `next start` 16.5.1 the page rendered at `/otra` under a rewrite from `/otra` to a path a redirect had taken, in `beforeFiles`, `afterFiles` and `fallback` alike. A proxy can do the same. The whole-route check already accounts for both; the literal one did not.

## What Changes

- A literal interception is not reported where some rewrite destination may land on the path.
- It is named as not compared where the project has a proxy or middleware, or a rewrite or its destination cannot be read.
- Tests that counted unread rewrites beside a rewrite finding now expect the named comparison instead: an unread rewrite may have the path as its destination.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `build-constraints`: literal interceptions account for rewrite destinations and a proxy.

## Impact

`buildRouteInterceptions` in `src/collect/constraints.ts`, tests. No pinned snapshot changes. JSON schema unchanged.
