import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { eachFixture, FIXTURES, pinnedFixture } from "../../test-support/fixtures.js";
import { deriveSurface, documentsInstruction, readRemovedOptions } from "./docs.js";
import { type InstalledNext, resolveInstalledNext } from "./project.js";

describe("degraded path", () => {
  it("should report unavailable when there is no installed package", () => {
    const derivation = deriveSurface(undefined);
    expect(derivation.status).toBe("unavailable");
  });
});

describe("an instruction read from the documentation that shipped", () => {
  it("should answer false rather than throw when the page is not there", () => {
    // A package that shipped no docs must not fail an analysis; it must make no claim.
    expect(documentsInstruction(join("/", "no", "such", "page.md"), "anything")).toBe(false);
  });
});

/**
 * Writes a package whose bundled documentation holds the given pages, each path relative to
 * `dist/docs`, so a layout can be derived without installing a release.
 */
function packageWith(pages: Readonly<Record<string, string>>): InstalledNext {
  const realPath = mkdtempSync(join(tmpdir(), "next-coverage-docs-"));
  for (const [path, body] of Object.entries(pages)) {
    const full = join(realPath, "dist", "docs", ...path.split("/"));
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, body);
  }
  return { realPath, linkPath: realPath, version: "16.5.1" };
}

const page = (title: string) =>
  `---\ntitle: ${title}\nrelated:\n  links:\n    - app/api-reference/functions/revalidateTag\n---\n\nBody.\n`;

/** The same three pages under the root a layout ships them in, domains spelled as it spells them. */
function layout(app: string, reference: string, functions: string, config: string) {
  const root = `${app}/${reference}`;
  return packageWith({
    [`${root}/index.md`]: page("API Reference"),
    [`${root}/${functions}/cacheTag.md`]: page("cacheTag"),
    [`${root}/${config}/next-config-js/basePath.md`]: page("basePath"),
    [`${root}/edge.md`]: page("Edge Runtime"),
  });
}

function available(installed: InstalledNext) {
  const derivation = deriveSurface(installed);
  if (derivation.status !== "available") throw new Error(derivation.reason);
  return derivation;
}

const comparable = (installed: InstalledNext) =>
  available(installed).entries.map(({ id, domain, title, docUrl, relatedLinks, adoptable }) => ({
    id,
    domain,
    title,
    docUrl,
    relatedLinks,
    adoptable,
  }));

describe("the API reference located by directory identity", () => {
  const prefixed = layout("01-app", "03-api-reference", "04-functions", "05-config");
  const unprefixed = layout("app", "api-reference", "functions", "config");

  it("should derive the prefixed layout shipped through 16.4", () => {
    const entry = available(prefixed).entries.find((e) => e.id === "functions/cacheTag");
    expect(entry?.domain).toBe("functions");
    expect(entry?.docRelativePath).toBe("04-functions/cacheTag.md");
  });

  it("should derive the unprefixed layout shipped from 16.5", () => {
    const entry = available(unprefixed).entries.find((e) => e.id === "functions/cacheTag");
    expect(entry?.domain).toBe("functions");
    expect(entry?.docRelativePath).toBe("functions/cacheTag.md");
  });

  it("should derive the same surface from both layouts", () => {
    expect(comparable(unprefixed)).toEqual(comparable(prefixed));
    expect(comparable(unprefixed).map((e) => e.id)).toEqual([
      "config/next-config-js/basePath",
      "functions/cacheTag",
      "edge",
    ]);
  });

  it("should still find a renumbered reference", () => {
    const renumbered = layout("02-app", "05-api-reference", "04-functions", "05-config");
    expect(comparable(renumbered)).toEqual(comparable(prefixed));
  });
});

describe("a reference that cannot be located", () => {
  it("should refuse two directories answering to app, naming both", () => {
    const both = packageWith({
      "01-app/03-api-reference/04-functions/cacheTag.md": page("cacheTag"),
      "app/api-reference/functions/cacheTag.md": page("cacheTag"),
    });
    const derivation = deriveSurface(both);
    expect(derivation.status).toBe("unavailable");
    if (derivation.status !== "unavailable") return;
    expect(derivation.reason).toContain("01-app, app");
  });

  it("should refuse two directories answering to api-reference, naming both", () => {
    const both = packageWith({
      "app/03-api-reference/functions/cacheTag.md": page("cacheTag"),
      "app/api-reference/functions/cacheTag.md": page("cacheTag"),
    });
    const derivation = deriveSurface(both);
    expect(derivation.status === "unavailable" && derivation.reason).toContain(
      "app/03-api-reference, app/api-reference",
    );
  });

  it("should name what it looked for when the package ships no documentation", () => {
    const derivation = deriveSurface(packageWith({}));
    expect(derivation.status).toBe("unavailable");
    if (derivation.status !== "unavailable") return;
    expect(derivation.reason).toContain("app/api-reference");
    expect(derivation.reason).toContain("16.5.1");
  });

  it("should report unavailable when the reference holds no page", () => {
    const empty = packageWith({ "app/api-reference/functions/notes.txt": "not a page" });
    expect(deriveSurface(empty).status).toBe("unavailable");
  });

  it("should not take a file named like the reference for its directory", () => {
    const file = packageWith({ "app/api-reference.md": page("API Reference") });
    expect(deriveSurface(file).status).toBe("unavailable");
  });
});

describe("the options an upgrade guide lists as removed", () => {
  const ROW = (option: string, history: string, migration: string) =>
    `| \`${option}\` | ${history} | ${migration} |`;
  const GUIDE = [
    "| Flag | Version history | Migration |",
    "| ---- | --------------- | --------- |",
    ROW(
      "experimental.viewTransition",
      "Introduced in 15.2.0 and removed in 16.3.0.",
      "Remove the flag.",
    ),
    ROW("experimental.lockDistDir", "Introduced in 16.0.0 and removed in 16.5.0.", "Remove it."),
    ROW("experimental.kept", "Introduced in 16.0.0.", "Nothing."),
    "",
  ].join("\n");

  it("should read each row naming a release that removed the option", () => {
    const installed = packageWith({ "01-app/02-guides/upgrading/version-16.md": GUIDE });
    expect(readRemovedOptions(installed)).toEqual([
      { option: "experimental.viewTransition", removedIn: "16.3.0", migration: "Remove the flag." },
      { option: "experimental.lockDistDir", removedIn: "16.5.0", migration: "Remove it." },
    ]);
  });

  it("should answer none where no guide shipped", () => {
    expect(readRemovedOptions(packageWith({ "app/guides/other.md": GUIDE }))).toEqual([]);
    expect(readRemovedOptions(undefined)).toEqual([]);
  });
});

describe("the removed options the pinned releases document", () => {
  const options = (name: string) =>
    readRemovedOptions(resolveInstalledNext(pinnedFixture(name).path)).map((row) => [
      row.option,
      row.removedIn,
    ]);

  eachFixture(FIXTURES.filter((fixture) => fixture.next === "16.4.6"))(
    "should read two on $fixture.name",
    ({ fixture }) => {
      expect(options(fixture.name)).toEqual([
        ["experimental.viewTransition", "16.3.0"],
        ["experimental.appNewScrollHandler", "16.4.0"],
      ]);
    },
  );

  eachFixture(FIXTURES.filter((fixture) => fixture.next === "16.5.1"))(
    "should read three on $fixture.name",
    ({ fixture }) => {
      expect(options(fixture.name)).toEqual([
        ["experimental.viewTransition", "16.3.0"],
        ["experimental.appNewScrollHandler", "16.4.0"],
        ["experimental.lockDistDir", "16.5.0"],
      ]);
    },
  );
});

describe("a page whose title marks its API deprecated", () => {
  const titled = (title: string, body: string) =>
    `---\ntitle: ${title}\ndescription: x\n---\n\n${body}\n`;
  const deprecationOf = (pages: Record<string, string>, id: string) =>
    available(packageWith(pages)).entries.find((entry) => entry.id === id)?.deprecation;
  const ROOT = "app/api-reference/file-conventions/route-segment-config";

  it("should carry the page's callout, with link targets dropped", () => {
    const page = titled(
      "preferredRegion (deprecated)",
      "> **Deprecated:** Remove the `preferredRegion` export. See the [message](../m.md) for details.",
    );
    expect(
      deprecationOf(
        { [`${ROOT}/preferredRegion.md`]: page },
        "file-conventions/route-segment-config/preferredRegion",
      ),
    ).toBe("Remove the `preferredRegion` export. See the message for details.");
  });

  it("should say the title marks it where the page has no callout", () => {
    expect(
      deprecationOf(
        { [`${ROOT}/old.md`]: titled("old (deprecated)", "Body.") },
        "file-conventions/route-segment-config/old",
      ),
    ).toBe("its documentation marks it deprecated");
  });

  it("should leave a callout about one part of a page alone", () => {
    const page = titled("generateMetadata", "> **Deprecated:** The `viewport` option is.");
    expect(
      deprecationOf(
        { "app/api-reference/functions/generate-metadata.md": page },
        "functions/generate-metadata",
      ),
    ).toBeUndefined();
  });
});
