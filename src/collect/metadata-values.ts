import { readFileSync } from "node:fs";
import ts from "typescript";
import type { MetadataObject, SocialState } from "./metadata-objects.js";
import { NAVIGATION_SIGNALS, type SourceIndex } from "./sources.js";

/**
 * The metadata of a file that builds it with a function or takes it from another module.
 *
 * Of 400 projects read, 162 call an imported function for it, in twice as many files as write the
 * object in place. What such a call returns follows from the helper and from what this page passes
 * to it: `images: image ? [image] : undefined` is an image on one page and none on the next.
 *
 * So the code is followed rather than matched, over the little of the language these helpers use.
 * Every value it cannot tell is `unknown`, a condition on one takes both branches, and the answer
 * is every object the file can settle on. The caller claims nothing where those disagree.
 */
type Value =
  | { readonly is: "undefined" | "null" | "falsy" | "truthy" | "empty-array" | "unknown" }
  | {
      readonly is: "object";
      readonly props: ReadonlyMap<string, readonly Value[]>;
      /** Whether it may hold other keys, or other values for none of `props`. */
      readonly open: boolean;
      readonly file: string;
    }
  | {
      readonly is: "function";
      readonly node: ts.FunctionLikeDeclaration;
      readonly scope: Scope;
    };

type Values = readonly Value[];

type Scope = {
  readonly names: Map<string, Values>;
  /** Names this scope writes to after declaring them, whose first value says nothing. */
  readonly rewritten: ReadonlySet<string>;
  readonly parent?: Scope;
  readonly module: Module;
};

type Module = {
  readonly file: string;
  readonly source: ts.SourceFile;
  readonly scope: Scope;
  /** Top-level declarations and imports, read when a name is first asked for. */
  readonly pending: Map<string, () => Values>;
  readonly exported: Map<string, () => Values>;
  readonly stars: readonly string[];
};

const UNKNOWN: Values = [{ is: "unknown" }];
const UNDEFINED: Values = [{ is: "undefined" }];
const TRUTHY: Values = [{ is: "truthy" }];
const FALSY: Values = [{ is: "falsy" }];

/** Past these the answer is unknown: a helper this branched is not one anybody can read. */
const MOST_VALUES = 24;
const MOST_STEPS = 4000;
const DEEPEST = 12;

function unwrapped(node: ts.Expression): ts.Expression {
  let inner = node;
  while (
    ts.isParenthesizedExpression(inner) ||
    ts.isAsExpression(inner) ||
    ts.isSatisfiesExpression(inner) ||
    ts.isNonNullExpression(inner) ||
    ts.isAwaitExpression(inner)
  ) {
    inner = inner.expression;
  }
  return inner;
}

function rootName(node: ts.Expression): string | undefined {
  let inner = unwrapped(node);
  while (ts.isPropertyAccessExpression(inner) || ts.isElementAccessExpression(inner)) {
    inner = unwrapped(inner.expression);
  }
  return ts.isIdentifier(inner) ? inner.text : undefined;
}

function keyOf(name: ts.PropertyName | ts.BindingName | undefined): string | undefined {
  if (name === undefined) return undefined;
  return ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)
    ? name.text
    : undefined;
}

function isAssignment(node: ts.Node): node is ts.BinaryExpression {
  return (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
    node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
  );
}

/**
 * Names a body changes after declaring them: assigned to, or handed to a call made for its effect,
 * such as `images.push(…)` or `Object.assign(metadata, …)`.
 */
function rewrittenIn(body: ts.Node, throughCalls: boolean): Set<string> {
  const names = new Set<string>();
  const note = (node: ts.Expression): void => {
    const name = rootName(node);
    if (name !== undefined) names.add(name);
  };
  const noteAll = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) names.add(node.text);
    ts.forEachChild(node, noteAll);
  };
  const visit = (node: ts.Node): void => {
    if (isAssignment(node)) {
      const left = unwrapped(node.left);
      if (ts.isObjectLiteralExpression(left) || ts.isArrayLiteralExpression(left)) noteAll(left);
      else note(left);
    } else if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) {
      if (
        node.operator === ts.SyntaxKind.PlusPlusToken ||
        node.operator === ts.SyntaxKind.MinusMinusToken
      ) {
        note(node.operand);
      }
    } else if (ts.isDeleteExpression(node)) {
      note(node.expression);
    } else if (ts.isExpressionStatement(node) && throughCalls) {
      const call = unwrapped(node.expression);
      if (ts.isCallExpression(call) && rootName(call.expression) !== "console") {
        if (!ts.isIdentifier(call.expression)) note(call.expression);
        for (const argument of call.arguments) note(argument);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(body);
  return names;
}

function truthinessOf(value: Value): boolean | undefined {
  switch (value.is) {
    case "undefined":
    case "null":
    case "falsy":
      return false;
    case "unknown":
      return undefined;
    default:
      return true;
  }
}

const isNullish = (value: Value): boolean | undefined =>
  value.is === "unknown" ? undefined : value.is === "undefined" || value.is === "null";

function capped(values: Values): Values {
  const kinds = new Set<string>();
  const distinct = values.filter((value) => {
    if (value.is === "object" || value.is === "function") return true;
    if (kinds.has(value.is)) return false;
    kinds.add(value.is);
    return true;
  });
  return distinct.length > MOST_VALUES ? UNKNOWN : distinct;
}

class TooLong extends Error {}

export type MetadataReader = (file: string) => readonly MetadataObject[] | undefined;

export function createMetadataReader(sources: SourceIndex): MetadataReader {
  const modules = new Map<string, Module | undefined>();
  let steps = 0;
  let depth = 0;

  function lookup(scope: Scope | undefined, name: string): Values {
    if (scope === undefined) return name === "undefined" ? UNDEFINED : UNKNOWN;
    const held = scope.names.get(name);
    if (held !== undefined) return scope.rewritten.has(name) ? UNKNOWN : held;
    if (scope.parent === undefined) {
      const pending = scope.module.pending.get(name);
      if (pending !== undefined) {
        // Held as unknown while it is read, so a name defined through itself ends.
        scope.names.set(name, UNKNOWN);
        scope.names.set(name, pending());
        return lookup(scope, name);
      }
    }
    return lookup(scope.parent, name);
  }

  function exportOf(file: string, name: string, seen: ReadonlySet<string> = new Set()): Values {
    const module = moduleAt(file);
    if (module === undefined || seen.has(file)) return UNKNOWN;
    const own = module.exported.get(name);
    if (own !== undefined) return own();
    const [only, ...others] = module.stars;
    if (only === undefined || name === "default") return UNKNOWN;
    const visited = new Set([...seen, file]);
    for (const star of [only, ...others]) {
      const path = internalPath(file, star);
      const found = path === undefined ? UNKNOWN : exportOf(path, name, visited);
      if (found !== UNKNOWN) return found;
    }
    return UNKNOWN;
  }

  function internalPath(file: string, specifier: string): string | undefined {
    const reference = sources.byPath
      .get(file)
      ?.moduleReferences.find((each) => each.specifier === specifier && !each.typeOnly);
    return reference?.resolution.kind === "internal" ? reference.resolution.path : undefined;
  }

  function importedFrom(file: string, specifier: string, name: string): Values {
    const path = internalPath(file, specifier);
    return path === undefined ? UNKNOWN : exportOf(path, name);
  }

  function moduleAt(file: string): Module | undefined {
    if (modules.has(file)) return modules.get(file);
    modules.set(file, undefined);
    if (!sources.byPath.has(file)) return undefined;
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      return undefined;
    }
    const kind = /\.[cm]?ts$/.test(file) ? ts.ScriptKind.TS : ts.ScriptKind.TSX;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, kind);
    const rewritten = rewrittenIn(source, false);
    for (const statement of source.statements) {
      if (!ts.isExpressionStatement(statement)) continue;
      for (const name of rewrittenIn(statement, true)) rewritten.add(name);
    }
    const pending = new Map<string, () => Values>();
    const exported = new Map<string, () => Values>();
    const stars: string[] = [];
    const scope = { names: new Map(), rewritten } as unknown as Scope;
    const module: Module = { file, source, scope, pending, exported, stars };
    (scope as { module: Module }).module = module;
    const has = (node: ts.HasModifiers, modifier: ts.SyntaxKind) =>
      (ts.getModifiers(node) ?? []).some((each) => each.kind === modifier);
    const local = (name: string) => () => lookup(scope, name);

    for (const statement of source.statements) {
      if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
        const from = statement.moduleSpecifier.text;
        const clause = statement.importClause;
        if (clause?.name !== undefined) {
          pending.set(clause.name.text, () => importedFrom(file, from, "default"));
        }
        const named = clause?.namedBindings;
        if (named !== undefined && ts.isNamedImports(named)) {
          for (const element of named.elements) {
            const taken = (element.propertyName ?? element.name).text;
            pending.set(element.name.text, () => importedFrom(file, from, taken));
          }
        }
      } else if (ts.isFunctionDeclaration(statement) && statement.body !== undefined) {
        const values: Values = [{ is: "function", node: statement, scope }];
        if (statement.name !== undefined) pending.set(statement.name.text, () => values);
        if (has(statement, ts.SyntaxKind.ExportKeyword)) {
          const name = has(statement, ts.SyntaxKind.DefaultKeyword)
            ? "default"
            : statement.name?.text;
          if (name !== undefined) {
            exported.set(
              name,
              statement.name === undefined ? () => values : local(statement.name.text),
            );
          }
        }
      } else if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations) {
          const { name, initializer } = declaration;
          // A destructured one is left unknown: what it names is not in `pending`.
          if (!ts.isIdentifier(name)) continue;
          pending.set(name.text, () =>
            initializer === undefined ? UNKNOWN : valuesOf(initializer, scope),
          );
          if (has(statement, ts.SyntaxKind.ExportKeyword))
            exported.set(name.text, local(name.text));
        }
      } else if (ts.isExportAssignment(statement)) {
        exported.set("default", () => valuesOf(statement.expression, scope));
      } else if (ts.isExportDeclaration(statement) && !statement.isTypeOnly) {
        const from =
          statement.moduleSpecifier !== undefined && ts.isStringLiteral(statement.moduleSpecifier)
            ? statement.moduleSpecifier.text
            : undefined;
        if (statement.exportClause === undefined) {
          if (from !== undefined) stars.push(from);
        } else if (ts.isNamedExports(statement.exportClause)) {
          for (const element of statement.exportClause.elements) {
            const taken = (element.propertyName ?? element.name).text;
            exported.set(
              element.name.text,
              from === undefined ? local(taken) : () => importedFrom(file, from, taken),
            );
          }
        }
      }
    }
    modules.set(file, module);
    return module;
  }

  function memberOf(value: Value, name: string): Values {
    if (value.is !== "object") return UNKNOWN;
    return value.props.get(name) ?? (value.open ? UNKNOWN : UNDEFINED);
  }

  function objectOf(node: ts.ObjectLiteralExpression, scope: Scope): Values {
    type Draft = { readonly props: Map<string, Values>; open: boolean };
    let drafts: Draft[] = [{ props: new Map(), open: false }];
    const opened = (): Draft => ({ props: new Map(), open: true });
    for (const property of node.properties) {
      if (ts.isSpreadAssignment(property)) {
        const spread = valuesOf(property.expression, scope);
        drafts = drafts.flatMap((draft) =>
          spread.map((value): Draft => {
            if (truthinessOf(value) === false) return draft;
            if (value.is !== "object" || value.open) {
              // It may replace anything written above it, and what it is known to hold still stands.
              const after = opened();
              if (value.is === "object") for (const [k, v] of value.props) after.props.set(k, v);
              return after;
            }
            return { props: new Map([...draft.props, ...value.props]), open: draft.open };
          }),
        );
        if (drafts.length > MOST_VALUES) drafts = [opened()];
        continue;
      }
      const name = keyOf(property.name);
      if (name === undefined) {
        drafts = [opened()];
        continue;
      }
      const held = ts.isPropertyAssignment(property)
        ? valuesOf(property.initializer, scope)
        : ts.isShorthandPropertyAssignment(property)
          ? lookup(scope, name)
          : UNKNOWN;
      drafts = drafts.map((draft) => ({
        props: new Map([...draft.props, [name, held]]),
        open: draft.open,
      }));
    }
    const { file } = scope.module;
    return drafts.map(({ props, open }) => ({ is: "object", props, open, file }));
  }

  function bind(name: ts.BindingName, values: Values, scope: Scope): void {
    if (ts.isIdentifier(name)) {
      scope.names.set(name.text, values);
      return;
    }
    const taken = new Set<string>();
    for (const element of name.elements) {
      if (ts.isOmittedExpression(element)) continue;
      if (element.dotDotDotToken !== undefined) {
        const rest = values.map((value): Value => {
          if (ts.isArrayBindingPattern(name) || value.is !== "object") return { is: "unknown" };
          const props = new Map([...value.props].filter(([key]) => !taken.has(key)));
          return { ...value, props };
        });
        bind(element.name, rest, scope);
        continue;
      }
      const key = keyOf(element.propertyName ?? element.name);
      if (key !== undefined) taken.add(key);
      const held =
        key === undefined || ts.isArrayBindingPattern(name)
          ? UNKNOWN
          : values.flatMap((value) => memberOf(value, key));
      bind(element.name, withDefault(held, element.initializer, scope), scope);
    }
  }

  function withDefault(held: Values, initializer: ts.Expression | undefined, scope: Scope): Values {
    if (initializer === undefined) return capped(held);
    return capped(
      held.flatMap((value) => {
        if (value.is === "undefined") return valuesOf(initializer, scope);
        return value.is === "unknown" ? [value, ...valuesOf(initializer, scope)] : [value];
      }),
    );
  }

  function call(callee: Value, args: readonly Values[]): Values {
    if (callee.is !== "function" || callee.node.body === undefined) return UNKNOWN;
    const { node } = callee;
    if (node.asteriskToken !== undefined || depth >= DEEPEST) return UNKNOWN;
    depth += 1;
    try {
      const scope: Scope = {
        names: new Map(),
        rewritten: rewrittenIn(node, true),
        parent: callee.scope,
        module: callee.scope.module,
      };
      node.parameters.forEach((parameter, index) => {
        const given = parameter.dotDotDotToken !== undefined ? UNKNOWN : (args[index] ?? UNDEFINED);
        bind(parameter.name, withDefault(given, parameter.initializer, scope), scope);
      });
      const { body } = callee.node;
      if (body === undefined) return UNKNOWN;
      if (!ts.isBlock(body)) return valuesOf(body as ts.Expression, scope);
      const returned: Value[] = [];
      if (run(body.statements, scope, returned)) returned.push({ is: "undefined" });
      return capped(returned);
    } finally {
      depth -= 1;
    }
  }

  /** Follows statements, adding what they return. Whether control can reach past them. */
  function run(statements: readonly ts.Statement[], scope: Scope, returned: Value[]): boolean {
    for (const statement of statements) {
      if (ts.isFunctionDeclaration(statement) && statement.name !== undefined) {
        scope.names.set(statement.name.text, [{ is: "function", node: statement, scope }]);
      }
    }
    for (const statement of statements) {
      if (!step(statement, scope, returned)) return false;
    }
    return true;
  }

  function step(statement: ts.Statement, scope: Scope, returned: Value[]): boolean {
    steps += 1;
    if (steps > MOST_STEPS) throw new TooLong();
    const inner = (): Scope => ({ ...scope, names: new Map(), parent: scope });
    if (ts.isReturnStatement(statement)) {
      returned.push(
        ...(statement.expression === undefined ? UNDEFINED : valuesOf(statement.expression, scope)),
      );
      return false;
    }
    if (ts.isThrowStatement(statement)) return false;
    if (ts.isVariableStatement(statement)) {
      for (const { name, initializer } of statement.declarationList.declarations) {
        bind(name, initializer === undefined ? UNDEFINED : valuesOf(initializer, scope), scope);
      }
      return true;
    }
    if (ts.isBlock(statement)) return run(statement.statements, inner(), returned);
    if (ts.isIfStatement(statement)) {
      const held = new Set(valuesOf(statement.expression, scope).map(truthinessOf));
      const either = held.has(undefined);
      let past = false;
      if (either || held.has(true)) past = step(statement.thenStatement, inner(), returned);
      if (either || held.has(false)) {
        const { elseStatement } = statement;
        past = elseStatement === undefined || step(elseStatement, inner(), returned) || past;
      }
      return past;
    }
    if (ts.isTryStatement(statement)) {
      let past = run(statement.tryBlock.statements, inner(), returned);
      if (statement.catchClause !== undefined) {
        const scoped = inner();
        const caught = statement.catchClause.variableDeclaration;
        if (caught !== undefined) bind(caught.name, UNKNOWN, scoped);
        past = run(statement.catchClause.block.statements, scoped, returned) || past;
      }
      return past;
    }
    if (ts.isExpressionStatement(statement)) return !endsTheRender(statement.expression, scope);
    if (returnsInside(statement)) returned.push({ is: "unknown" });
    return true;
  }

  /** Whether a loop or a switch, which are not followed, may return. */
  function returnsInside(node: ts.Node): boolean {
    if (ts.isFunctionLike(node)) return false;
    return ts.isReturnStatement(node) || (ts.forEachChild(node, returnsInside) ?? false);
  }

  function endsTheRender(expression: ts.Expression, scope: Scope): boolean {
    const inner = unwrapped(expression);
    if (!ts.isCallExpression(inner) || !ts.isIdentifier(inner.expression)) return false;
    const { text } = inner.expression;
    const imports = sources.byPath.get(scope.module.file)?.imports.get("next/navigation") ?? [];
    return imports.some(
      (binding) => binding.local === text && NAVIGATION_SIGNALS.includes(binding.imported),
    );
  }

  function valuesOf(expression: ts.Expression, scope: Scope): Values {
    steps += 1;
    if (steps > MOST_STEPS) throw new TooLong();
    return capped(read(unwrapped(expression), scope));
  }

  function read(node: ts.Expression, scope: Scope): Values {
    if (ts.isObjectLiteralExpression(node)) return objectOf(node, scope);
    if (ts.isIdentifier(node)) return lookup(scope, node.text);
    if (node.kind === ts.SyntaxKind.NullKeyword) return [{ is: "null" }];
    if (node.kind === ts.SyntaxKind.TrueKeyword) return TRUTHY;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return FALSY;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      return node.text === "" ? FALSY : TRUTHY;
    }
    if (ts.isNumericLiteral(node)) return Number(node.text) === 0 ? FALSY : TRUTHY;
    if (ts.isTemplateExpression(node)) {
      const written =
        node.head.text !== "" || node.templateSpans.some((span) => span.literal.text !== "");
      return written ? TRUTHY : UNKNOWN;
    }
    if (ts.isNewExpression(node)) return TRUTHY;
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
      return [{ is: "function", node, scope }];
    }
    if (ts.isArrayLiteralExpression(node)) {
      if (node.elements.length === 0) return [{ is: "empty-array" }];
      return node.elements.every(ts.isSpreadElement) ? UNKNOWN : TRUTHY;
    }
    if (ts.isConditionalExpression(node)) {
      const held = new Set(valuesOf(node.condition, scope).map(truthinessOf));
      const either = held.has(undefined);
      return [
        ...(either || held.has(true) ? valuesOf(node.whenTrue, scope) : []),
        ...(either || held.has(false) ? valuesOf(node.whenFalse, scope) : []),
      ];
    }
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
      return valuesOf(node.operand, scope).flatMap((value) => {
        const held = truthinessOf(value);
        return held === undefined ? UNKNOWN : held ? FALSY : TRUTHY;
      });
    }
    if (ts.isBinaryExpression(node)) return binary(node, scope);
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const name = ts.isPropertyAccessExpression(node)
        ? keyOf(node.name as ts.Identifier)
        : ts.isStringLiteral(node.argumentExpression)
          ? node.argumentExpression.text
          : undefined;
      const optional = node.questionDotToken !== undefined;
      return valuesOf(node.expression, scope).flatMap((value) =>
        optional && isNullish(value) === true
          ? UNDEFINED
          : name === undefined
            ? UNKNOWN
            : memberOf(value, name),
      );
    }
    if (ts.isCallExpression(node)) {
      if (endsTheRender(node, scope)) return [];
      const args = node.arguments.some(ts.isSpreadElement)
        ? undefined
        : node.arguments.map((argument) => valuesOf(argument, scope));
      const callees = valuesOf(node.expression, scope);
      return args === undefined ? UNKNOWN : callees.flatMap((callee) => call(callee, args));
    }
    return UNKNOWN;
  }

  function binary(node: ts.BinaryExpression, scope: Scope): Values {
    const { kind } = node.operatorToken;
    const keepsLeft = (value: Value): boolean | undefined => {
      const truthy = truthinessOf(value);
      if (kind === ts.SyntaxKind.BarBarToken) return truthy;
      if (kind === ts.SyntaxKind.AmpersandAmpersandToken) {
        return truthy === undefined ? undefined : !truthy;
      }
      const nullish = isNullish(value);
      return nullish === undefined ? undefined : !nullish;
    };
    if (
      kind !== ts.SyntaxKind.BarBarToken &&
      kind !== ts.SyntaxKind.AmpersandAmpersandToken &&
      kind !== ts.SyntaxKind.QuestionQuestionToken
    ) {
      return UNKNOWN;
    }
    return valuesOf(node.left, scope).flatMap((value) => {
      const kept = keepsLeft(value);
      if (kept === true) return [value];
      const right = valuesOf(node.right, scope);
      if (kept === false) return right;
      // An unknown left of `&&` comes through only as something falsy, which spreads nothing.
      return [
        kind === ts.SyntaxKind.AmpersandAmpersandToken ? (FALSY[0] as Value) : value,
        ...right,
      ];
    });
  }

  function socialStatesOf(
    metadata: Value,
    container: keyof MetadataObject,
  ): readonly SocialState[] {
    if (metadata.is === "undefined" || metadata.is === "null") return ["absent"];
    if (metadata.is !== "object") return ["unread"];
    const held = metadata.props.get(container);
    if (held === undefined) return [metadata.open ? "unread" : "absent"];
    return held.flatMap((value): readonly SocialState[] => {
      // Next.js merges the keys an object holds, so one written as undefined clears like null.
      if (value.is === "undefined" || value.is === "null") return ["null"];
      if (value.is !== "object") return ["unread"];
      const images = value.props.get("images");
      if (images === undefined) return [value.open ? "unread" : "without-images"];
      return images.map((image) =>
        image.is === "undefined" || image.is === "null" || image.is === "empty-array"
          ? "emptied"
          : "with-images",
      );
    });
  }

  return (file) => {
    steps = 0;
    depth = 0;
    try {
      const module = moduleAt(file);
      if (module === undefined) return undefined;
      const named = ["metadata", "generateMetadata"].filter((name) => module.exported.has(name));
      // `export * from` may carry either, and a form not followed here names neither.
      if (named.length === 0 || module.stars.length > 0) return undefined;
      const exports = named.flatMap((name) => {
        const held = module.exported.get(name)?.() ?? [];
        return name === "metadata" ? held : held.flatMap((each) => call(each, [UNKNOWN, UNKNOWN]));
      });
      const settled = (container: keyof MetadataObject): SocialState[] => {
        const states = new Set(exports.flatMap((each) => socialStatesOf(each, container)));
        // An image on one path and none on another is a page this cannot speak for.
        if (states.has("unread") || (states.has("with-images") && states.size > 1)) {
          return ["unread"];
        }
        return [...states];
      };
      const twitter = settled("twitter");
      const [card = "unread", ...others] = twitter;
      const only = others.length === 0 ? card : "unread";
      return settled("openGraph").map((openGraph) => ({ openGraph, twitter: only }));
    } catch (error) {
      if (error instanceof TooLong || error instanceof RangeError) return undefined;
      throw error;
    }
  };
}
