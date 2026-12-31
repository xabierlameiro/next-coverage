import ts from "typescript";

/**
 * What a segment's metadata says about one social container, `openGraph` or `twitter`.
 *
 * `absent` inherits. `null` and `emptied`, an `images` holding nothing, both drop the image on
 * purpose, and differ beside an image file: Next.js serves the file under `null` and not where
 * `images` is written, whatever its value. `unread` is written in a form whose `images` cannot be told from the file, and
 * claims nothing.
 */
export type SocialState =
  "absent" | "null" | "emptied" | "without-images" | "with-images" | "unread";

/** One metadata object a file exports, or one `generateMetadata` can return. */
export type MetadataObject = {
  readonly openGraph: SocialState;
  readonly twitter: SocialState;
};

const ABSENT: MetadataObject = { openGraph: "absent", twitter: "absent" };
const UNREAD: MetadataObject = { openGraph: "unread", twitter: "unread" };
const METADATA_EXPORTS = new Set(["metadata", "generateMetadata"]);

function unwrapped(node: ts.Expression): ts.Expression {
  let inner = node;
  while (
    ts.isParenthesizedExpression(inner) ||
    ts.isAsExpression(inner) ||
    ts.isSatisfiesExpression(inner) ||
    ts.isNonNullExpression(inner)
  ) {
    inner = inner.expression;
  }
  return inner;
}

function isNothing(node: ts.Expression): boolean {
  return (
    node.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(node) && node.text === "undefined")
  );
}

function nameOf(property: ts.ObjectLiteralElementLike): string | undefined {
  const { name } = property;
  if (name === undefined) return undefined;
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : undefined;
}

function holdsNoImage(images: ts.ObjectLiteralElementLike): boolean {
  if (!ts.isPropertyAssignment(images)) return false;
  const value = unwrapped(images.initializer);
  return isNothing(value) || (ts.isArrayLiteralExpression(value) && value.elements.length === 0);
}

function socialStateOf(value: ts.Expression): SocialState {
  const inner = unwrapped(value);
  if (isNothing(inner)) return "null";
  if (!ts.isObjectLiteralExpression(inner)) return "unread";
  const names = inner.properties.map(nameOf);
  const images = inner.properties.find((property) => nameOf(property) === "images");
  if (images !== undefined) return holdsNoImage(images) ? "emptied" : "with-images";
  // A spread or a computed key has no name here, and either may carry the images.
  return names.includes(undefined) ? "unread" : "without-images";
}

function metadataObjectOf(object: ts.ObjectLiteralExpression): MetadataObject {
  const found: Record<"openGraph" | "twitter", SocialState> = { ...ABSENT };
  for (const property of object.properties) {
    const name = nameOf(property);
    if (name === undefined) {
      // A later spread or computed key may replace what was written above it.
      found.openGraph = "unread";
      found.twitter = "unread";
    } else if (name === "openGraph" || name === "twitter") {
      found[name] = ts.isPropertyAssignment(property)
        ? socialStateOf(property.initializer)
        : "unread";
    }
  }
  return found;
}

/** What a value standing for metadata can be. A call that ends the render contributes nothing. */
function objectsOf(value: ts.Expression, signals: readonly string[]): readonly MetadataObject[] {
  const inner = unwrapped(value);
  if (ts.isObjectLiteralExpression(inner)) return [metadataObjectOf(inner)];
  if (isNothing(inner)) return [ABSENT];
  if (ts.isConditionalExpression(inner)) {
    return [...objectsOf(inner.whenTrue, signals), ...objectsOf(inner.whenFalse, signals)];
  }
  if (
    ts.isCallExpression(inner) &&
    ts.isIdentifier(inner.expression) &&
    signals.includes(inner.expression.text)
  ) {
    return [];
  }
  return [UNREAD];
}

function returnedObjects(
  body: ts.ConciseBody | undefined,
  signals: readonly string[],
): readonly MetadataObject[] {
  if (body === undefined) return [];
  if (!ts.isBlock(body)) return objectsOf(body, signals);
  const found: MetadataObject[] = [];
  const visit = (node: ts.Node): void => {
    // What a nested function returns is not what this one does.
    if (ts.isFunctionLike(node)) return;
    if (ts.isReturnStatement(node)) {
      found.push(
        ...(node.expression === undefined ? [ABSENT] : objectsOf(node.expression, signals)),
      );
      return;
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(body, visit);
  return found;
}

function isExported(node: ts.HasModifiers): boolean {
  return (ts.getModifiers(node) ?? []).some(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
  );
}

function mentionsMetadata(node: ts.Node): boolean {
  if (ts.isIdentifier(node)) return node.text === "metadata";
  return ts.forEachChild(node, mentionsMetadata) ?? false;
}

/**
 * The metadata a file exports, as `metadata` or through `generateMetadata`: one object for each it
 * can settle on, and none where the file exports neither.
 *
 * `signals` names the functions that end a render instead of returning, such as `notFound`.
 */
export function metadataObjectsOf(
  source: ts.SourceFile,
  signals: readonly string[],
): readonly MetadataObject[] {
  const found: MetadataObject[] = [];
  for (const statement of source.statements) {
    // `metadata.openGraph.images = […]` after the declaration makes the literal half the answer.
    if (ts.isExpressionStatement(statement) && mentionsMetadata(statement)) return [UNREAD];
    if (ts.isFunctionDeclaration(statement)) {
      if (isExported(statement) && statement.name?.text === "generateMetadata") {
        found.push(...returnedObjects(statement.body, signals));
      }
    } else if (ts.isVariableStatement(statement) && isExported(statement)) {
      for (const { name, initializer } of statement.declarationList.declarations) {
        if (!ts.isIdentifier(name) || !METADATA_EXPORTS.has(name.text)) continue;
        const value = initializer === undefined ? undefined : unwrapped(initializer);
        if (value === undefined) found.push(UNREAD);
        else if (name.text === "metadata") found.push(...objectsOf(value, signals));
        else if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) {
          found.push(...returnedObjects(value.body, signals));
        } else found.push(UNREAD);
      }
    } else if (ts.isExportDeclaration(statement) && !statement.isTypeOnly) {
      const { exportClause } = statement;
      // `export * from` may carry either name, and so does a file it is written in.
      const carries =
        exportClause === undefined ||
        (ts.isNamedExports(exportClause) &&
          exportClause.elements.some(
            (element) => !element.isTypeOnly && METADATA_EXPORTS.has(element.name.text),
          ));
      if (carries) found.push(UNREAD);
    }
  }
  return found;
}
