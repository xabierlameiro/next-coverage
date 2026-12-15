/**
 * Segment patterns, for asking whether a routing rule takes every request a route answers.
 *
 * Narrow on purpose. A rule's `source` is read only where each segment is a literal or a named
 * parameter with an optional `?`, `*` or `+`; an inline regular expression, a group or a segment
 * mixing a literal with a parameter is not read, so the question is never answered by a matcher
 * that approximates the framework's. A route's segments are its directory names, with route groups
 * and slots already folded away.
 */

/** One segment of a pattern: a literal, or a parameter matching a bounded run of segments. */
export type Segment =
  | { readonly kind: "literal"; readonly text: string }
  | { readonly kind: "one" | "optional" | "any" | "some" };

const PARAMETER = /^:[A-Za-z_$][\w$]*([?*+])?$/;

/** The segments of a rule's `source`, or nothing where any of them is a form not read here. */
export function sourceSegments(source: string): readonly Segment[] | undefined {
  if (!source.startsWith("/")) return undefined;
  const segments: Segment[] = [];
  for (const part of source.split("/").filter((part) => part !== "")) {
    const parameter = PARAMETER.exec(part);
    if (parameter) {
      const modifier = parameter[1];
      segments.push({
        kind:
          modifier === "?"
            ? "optional"
            : modifier === "*"
              ? "any"
              : modifier === "+"
                ? "some"
                : "one",
      });
      continue;
    }
    if (/[:*?+(){}[\]]/.test(part)) return undefined;
    segments.push({ kind: "literal", text: part });
  }
  return segments;
}

/**
 * The segments of a route's URL path, or nothing for a route reached only by interception, whose
 * `(.)` marker no request carries.
 */
export function routeSegments(urlPath: string): readonly Segment[] | undefined {
  const segments: Segment[] = [];
  for (const part of urlPath.split("/").filter((part) => part !== "")) {
    if (part.startsWith("(")) return undefined;
    if (/^\[\[\.\.\..+\]\]$/.test(part)) segments.push({ kind: "any" });
    else if (/^\[\.\.\..+\]$/.test(part)) segments.push({ kind: "some" });
    else if (/^\[.+\]$/.test(part)) segments.push({ kind: "one" });
    else segments.push({ kind: "literal", text: part });
  }
  return segments;
}

/** Whether a route has a dynamic segment, which is what `afterFiles` runs before. */
export function isDynamic(segments: readonly Segment[]): boolean {
  return segments.some((segment) => segment.kind !== "literal");
}

/** A segment a request carries: a literal, or a value standing for any text a parameter takes. */
type Concrete = { readonly literal: string } | { readonly fresh: true };

function same(a: string, b: string, fold: boolean): boolean {
  return fold ? a.toLowerCase() === b.toLowerCase() : a === b;
}

/** A pattern with each `some` written as a required segment and then `any`, which it is. */
function expanded(pattern: readonly Segment[]): readonly Segment[] {
  return pattern.flatMap((segment): Segment[] =>
    segment.kind === "some" ? [{ kind: "one" }, { kind: "any" }] : [segment],
  );
}

/** Whether `pattern`, with no `some` left in it, matches a request made of `path`. */
function matches(
  pattern: readonly Segment[],
  path: readonly Concrete[],
  fold: boolean,
  i = 0,
  j = 0,
): boolean {
  const segment = pattern[i];
  if (segment === undefined) return j === path.length;
  const at = path[j];
  const takes =
    at !== undefined &&
    (segment.kind !== "literal" || ("literal" in at && same(segment.text, at.literal, fold)));
  switch (segment.kind) {
    case "literal":
    case "one":
      return takes && matches(pattern, path, fold, i + 1, j + 1);
    case "optional":
      return (
        matches(pattern, path, fold, i + 1, j) ||
        (takes && matches(pattern, path, fold, i + 1, j + 1))
      );
    case "any":
      return (
        matches(pattern, path, fold, i + 1, j) || (takes && matches(pattern, path, fold, i, j + 1))
      );
    case "some":
      return false;
  }
}

/**
 * The requests a route answers, as far as a pattern of `bound` segments can tell them apart: every
 * parameter a fresh value, and every run of a catch-all each length up to one past the bound. A
 * longer run of fresh values matches exactly when a run of that length does.
 */
function requestsOf(route: readonly Segment[], bound: number): Concrete[][] {
  let paths: Concrete[][] = [[]];
  for (const segment of route) {
    const lengths =
      segment.kind === "literal" || segment.kind === "one"
        ? [1]
        : Array.from(
            { length: bound + 2 - (segment.kind === "some" ? 1 : 0) },
            (_, n) => n + (segment.kind === "some" ? 1 : 0),
          );
    const values: Concrete[] =
      segment.kind === "literal" ? [{ literal: segment.text }] : [{ fresh: true }];
    paths = paths.flatMap((path) =>
      lengths.map((n) => [...path, ...Array.from({ length: n }, () => values[0] as Concrete)]),
    );
  }
  return paths;
}

/** Whether `pattern` matches every request `route` answers. */
export function covers(
  pattern: readonly Segment[],
  route: readonly Segment[],
  fold: boolean,
): boolean {
  const flat = expanded(pattern);
  return requestsOf(route, flat.length).every((path) => matches(flat, path, fold));
}

/**
 * Whether some request matches both patterns: a rewrite destination that may land in a route
 * keeps that route reachable. Parameters on either side match anything.
 */
export function overlaps(a: readonly Segment[], b: readonly Segment[], fold: boolean): boolean {
  const seen = new Set<string>();
  const visit = (i: number, j: number): boolean => {
    const key = `${i},${j}`;
    if (seen.has(key)) return false;
    seen.add(key);
    const x = a[i];
    const y = b[j];
    if (x === undefined && y === undefined) return true;
    // A segment either side may skip lets the other side move on alone.
    if (x !== undefined && (x.kind === "optional" || x.kind === "any") && visit(i + 1, j)) {
      return true;
    }
    if (y !== undefined && (y.kind === "optional" || y.kind === "any") && visit(i, j + 1)) {
      return true;
    }
    if (x === undefined || y === undefined) return false;
    if (x.kind === "literal" && y.kind === "literal" && !same(x.text, y.text, fold)) return false;
    // Both consume one request segment; a repeating segment may stay to consume another.
    const repeatsX = x.kind === "any" || x.kind === "some";
    const repeatsY = y.kind === "any" || y.kind === "some";
    return visit(i + 1, j + 1) || (repeatsX && visit(i, j + 1)) || (repeatsY && visit(i + 1, j));
  };
  return visit(0, 0);
}
