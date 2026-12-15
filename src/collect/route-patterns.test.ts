import { describe, expect, it } from "vitest";
import { covers, overlaps, routeSegments, sourceSegments } from "./route-patterns.js";

function cover(source: string, route: string, fold = true): boolean {
  const pattern = sourceSegments(source);
  const segments = routeSegments(route);
  if (pattern === undefined || segments === undefined) throw new Error("unread");
  return covers(pattern, segments, fold);
}

describe("sourceSegments", () => {
  it("should read literals and parameters with each modifier", () => {
    expect(sourceSegments("/blog/:slug/:rest*")).toEqual([
      { kind: "literal", text: "blog" },
      { kind: "one" },
      { kind: "any" },
    ]);
    expect(sourceSegments("/:a?/:b+")).toEqual([{ kind: "optional" }, { kind: "some" }]);
  });

  it.each(["/blog/:slug(\\d+)", "/post-:id", "/(.*)", "/{blog}/:x", "blog"])(
    "should not read %s",
    (source) => {
      expect(sourceSegments(source)).toBeUndefined();
    },
  );
});

describe("routeSegments", () => {
  it("should read each kind of dynamic segment", () => {
    expect(routeSegments("/blog/[slug]/[...p]/[[...q]]")).toEqual([
      { kind: "literal", text: "blog" },
      { kind: "one" },
      { kind: "some" },
      { kind: "any" },
    ]);
  });

  it("should not read a route reached only by interception", () => {
    expect(routeSegments("/feed/(.)photo/[id]")).toBeUndefined();
  });
});

describe("covers", () => {
  // Each case as next start 16.5.1 answered it: covered means every request the route takes was
  // rewritten.
  it.each([
    ["/blog/:slug", "/blog/[slug]"],
    ["/docs/:p+", "/docs/[...p]"],
    ["/todo/:p*", "/todo/[[...p]]"],
    ["/fichas/:id?", "/fichas/[id]"],
    ["/cuenta/:x*", "/cuenta"],
    ["/:path*", "/blog/[slug]"],
    ["/:path*", "/"],
    ["/BLOG/:slug", "/blog/[slug]"],
  ])("should find %s covering %s", (source, route) => {
    expect(cover(source, route)).toBe(true);
  });

  it.each([
    ["/docs/:p", "/docs/[...p]"],
    ["/docs/:p+", "/docs/[[...p]]"],
    ["/blog/x", "/blog/[slug]"],
    ["/blog/:slug", "/blog/[slug]/[id]"],
    ["/blog/:slug", "/blog"],
  ])("should not find %s covering %s", (source, route) => {
    expect(cover(source, route)).toBe(false);
  });

  it("should compare literals with case unless folding", () => {
    expect(cover("/BLOG/:slug", "/blog/[slug]", false)).toBe(false);
  });
});

describe("overlaps", () => {
  const both = (a: string, b: string): boolean => {
    const x = sourceSegments(a);
    const y = routeSegments(b);
    if (x === undefined || y === undefined) throw new Error("unread");
    return overlaps(x, y, true);
  };

  it.each([
    ["/blog/:s", "/blog/[slug]"],
    ["/blog/uno", "/blog/[slug]"],
    ["/:path*", "/docs/[...p]"],
    ["/docs/a/b", "/docs/[...p]"],
    ["/todo", "/todo/[[...p]]"],
  ])("should find %s landing in %s", (destination, route) => {
    expect(both(destination, route)).toBe(true);
  });

  it.each([
    ["/api/hora", "/blog/[slug]"],
    ["/docs", "/docs/[...p]"],
    ["/blog/a/b", "/blog/[slug]"],
  ])("should not find %s landing in %s", (destination, route) => {
    expect(both(destination, route)).toBe(false);
  });
});
