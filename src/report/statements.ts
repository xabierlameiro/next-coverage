import type { ConstraintFinding, LostImage, UnawaitedFile } from "../collect/constraints.js";
import type { Declaration } from "../collect/ledger.js";
import { isPattern } from "../collect/path-revalidation.js";

/** One line about a contradicted constraint, worded once for every output that prints it. */
export type Statement = {
  /** What the line is about. Absent on a remark about the reading rather than about the project. */
  readonly subject?: string;
  readonly said: string;
  readonly details?: readonly string[];
};

function unread(count: number, one: string, many: string): readonly Statement[] {
  if (count === 0) return [];
  const counted = `${count} ${count === 1 ? one : many}`;
  return [{ said: `${counted} could not be read, so this is what was legible` }];
}

/**
 * What a declaration with no counterpart says beyond the note above it. Only a revalidated path has
 * more to say: which part of it Next.js does not match, and the spelling that would.
 */
export function unmatchedSentence(declaration: Declaration): string | undefined {
  const { value, type, wouldMatch } = declaration;
  const parts = [
    ...(type === undefined && isPattern(value) ? ["the type is missing"] : []),
    ...(!value.startsWith("/") && wouldMatch !== undefined ? ["the leading slash is missing"] : []),
    ...(wouldMatch === undefined ? [] : [`${wouldMatch.map(spelled).join(" or ")} would match`]),
  ];
  return parts.length === 0 ? undefined : parts.join("; ");
}

function spelled({ path, type }: { readonly path: string; readonly type?: string }): string {
  return type === undefined ? `'${path}' without a type` : `'${path}' with type '${type}'`;
}

/** The packages an option lists and the manifest does not declare, as one sentence. */
export function undeclaredSentence(option: string, packages: readonly Declaration[]): string {
  const names = packages.map(({ value }) => value);
  const shown = names.slice(0, 6).join(", ");
  const rest = names.length > 6 ? ` and ${names.length - 6} more` : "";
  const count = names.length === 1 ? "1 package" : `${names.length} packages`;
  return `${option} names ${count} the manifest does not declare: ${shown}${rest}`;
}

/** The declaration as the project wrote it. */
export function unmatchedSubject({ value, type }: Declaration): string {
  return type === undefined ? value : `${value} (${type})`;
}

/** What a file reads off a promise, each member once, worded to follow the file's name. */
export function unawaitedSentence({ reads }: UnawaitedFile): string {
  const firstLines = new Map<string, number>();
  for (const { prop, member, line } of reads) {
    const name = `${prop}.${member}`;
    if (!firstLines.has(name)) firstLines.set(name, line);
  }
  const members = [...firstLines].map(([name, line]) => `${name} (line ${line})`);
  const shown = members.slice(0, 4);
  const rest = members.length - shown.length;
  const props = [...new Set(reads.map(({ prop }) => prop))].sort().join(" or ");
  const outcome = members.length === 1 ? "it is undefined" : "they are undefined";
  return `reads ${shown.join(", ")}${rest > 0 ? ` and ${rest} more` : ""} without awaiting ${props}, so ${outcome}`;
}

/** What a file loses by replacing `openGraph`, worded to follow the file's name. */
export function lostImageSentence(segment: LostImage): string {
  const twitter =
    segment.twitterKeepsImage === undefined
      ? ""
      : segment.twitterKeepsImage
        ? "; the Twitter card keeps an image"
        : ", and the Twitter card has none either";
  return `sets openGraph without images, which drops the image from ${segment.image}${twitter}`;
}

/**
 * What each finding says: the setting or path, and what the framework does with it. Never that the
 * project is wrong, because it may be mid-migration or pinning a value on purpose, and which one it
 * is cannot be read from the source.
 */
export function constraintStatements(finding: ConstraintFinding): readonly Statement[] {
  switch (finding.kind) {
    case "unawaited-prop": {
      const shown = finding.files.slice(0, 6);
      const rest = finding.files.length - shown.length;
      return [
        ...shown.map((each) => ({ subject: each.file, said: unawaitedSentence(each) })),
        ...(rest > 0 ? [{ said: `and ${rest} more` }] : []),
      ];
    }
    case "metadata-image-lost": {
      const shown = finding.segments.slice(0, 6);
      const rest = finding.segments.length - shown.length;
      return [
        ...shown.map((segment) => ({ subject: segment.file, said: lostImageSentence(segment) })),
        ...(rest > 0 ? [{ said: `and ${rest} more` }] : []),
        ...unread(finding.unread, "file", "files"),
      ];
    }
    case "restates-default":
      return [
        {
          subject: finding.option,
          said: `names ${finding.packages.join(", ")}, which ${finding.whatNextDoes} by default`,
        },
      ];
    case "intercepted-route":
      return [
        ...finding.routes.map((route) => ({
          subject: route.pattern,
          said: `is routed away by ${finding.option}, so ${route.serves} is not reached`,
        })),
        ...unread(finding.unread, "rule", "rules"),
      ];
    case "redirect-loop":
      return finding.rules.map((rule) => ({
        subject: rule.source,
        said: `redirects to ${rule.destination}, which the same rule matches again, so the request redirects to itself`,
      }));
    case "unprefixed-asset":
      return finding.assets.map((asset) => ({
        subject: asset.value,
        said: `in ${asset.file} carries no ${finding.option}, so it is requested without ${finding.prefix}`,
      }));
    case "missing-module":
      return [
        ...finding.modules.map((module) => ({
          subject: module.value,
          said: `is imported by ${finding.option}, and is ${
            module.as === "path"
              ? "no file under the project root"
              : "not a declared or installed package"
          }`,
        })),
        ...unread(finding.unread, "entry", "entries"),
      ];
    case "bundler-scope":
      return finding.settings.map((setting) => ({
        subject:
          setting.value === undefined ? setting.option : `${setting.option}: '${setting.value}'`,
        said: `is documented for ${setting.scope}, and the scripts run ${finding.running.join(" and ")}`,
      }));
    case "off-level-file": {
      const level = finding.level === "" ? "the project root" : `${finding.level}/`;
      return [
        {
          subject: finding.source,
          said: finding.readByTurbopack
            ? finding.beside !== undefined
              ? `sits outside ${level}, where ${finding.beside} is: webpack loads that one and Turbopack loads this one`
              : `sits outside ${level}, where the page places it: webpack ignores it there and Turbopack loads it`
            : `sits outside ${level}, where the page places it, and neither bundler loads it there`,
        },
      ];
    }
    case "exposed-testing-api":
      return [
        {
          subject: finding.option,
          said: "is true for every build, so any request with the testing cookie can hold request-time content back",
        },
      ];
    case "renamed-pair":
      return [
        {
          subject: finding.option,
          said: `is set together with its former name ${finding.former}, which the config loader rejects`,
        },
      ];
    case "failing-combination":
      return [
        {
          subject: finding.option,
          said: `is off with ${finding.withPackage} ${finding.majorInstalled} installed, and ${finding.consequence}`,
        },
      ];
    case "segment-config-removed": {
      const shown = finding.segments.slice(0, 3);
      const rest = finding.segments.length - shown.length;
      return [
        {
          subject: finding.option,
          said: `is on, and ${finding.consequence}`,
          details: [
            ...shown.map((segment) => `${segment.file} exports ${segment.exported}`),
            ...(rest > 0 ? [`and ${rest} more`] : []),
          ],
        },
      ];
    }
    case "absent-prerequisite":
      return [{ subject: finding.option, said: `needs ${finding.needs}` }];
    case "slot-mode": {
      const slots = finding.staticSlots.map((slot) => `@${slot.slot}`).join(", ");
      const others = finding.otherDynamic > 0 ? ` and ${finding.otherDynamic} more` : "";
      return [
        {
          subject: finding.segment,
          said: `${slots} beside @${finding.cause}${others}`,
          // A chain of one means the slot's own file decided it, so there is nothing to follow.
          ...(finding.causeChain.length > 1 ? { details: [finding.causeChain.join(" → ")] } : {}),
        },
      ];
    }
  }
}
