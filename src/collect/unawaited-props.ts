import ts from "typescript";

export type RequestProp = "params" | "searchParams";

/** A member read off a route prop that is still a promise. */
export type UnawaitedRead = {
  /** The export it is read in, `default` for the default one. */
  readonly exported: string;
  readonly prop: RequestProp;
  readonly member: string;
  readonly line: number;
};

const HTTP_METHODS: ReadonlySet<string> = new Set([
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "DELETE",
  "PATCH",
  "OPTIONS",
]);

/** Where each export receives the object holding the props. No other export is handed them. */
function propsIndexOf(exported: string): number | undefined {
  if (HTTP_METHODS.has(exported)) return 1;
  return ["default", "generateMetadata", "generateViewport"].includes(exported) ? 0 : undefined;
}

/** What a name stands for: the object Next.js passes, or one of the promises in it. */
type Held = "props" | RequestProp;
type Scope = ReadonlyMap<string, Held>;
type FunctionNode = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction;

/** Members a promise does have. */
const OWN_MEMBERS: ReadonlySet<string> = new Set([
  ...Object.getOwnPropertyNames(Promise.prototype),
  ...Object.getOwnPropertyNames(Object.prototype),
]);

function unwrapped(node: ts.Expression): ts.Expression {
  let inner = node;
  while (
    ts.isParenthesizedExpression(inner) ||
    ts.isAsExpression(inner) ||
    ts.isTypeAssertionExpression(inner) ||
    ts.isSatisfiesExpression(inner) ||
    ts.isNonNullExpression(inner)
  ) {
    inner = inner.expression;
  }
  return inner;
}

function functionIn(node: ts.Expression | undefined): FunctionNode | undefined {
  const value = node === undefined ? undefined : unwrapped(node);
  if (value === undefined) return undefined;
  return ts.isArrowFunction(value) || ts.isFunctionExpression(value) ? value : undefined;
}

/**
 * The functions a file exports, by the name they are exported under. An export whose value is a
 * call is left out: the wrapper may unwrap the promise before the function sees it.
 */
function exportedFunctions(source: ts.SourceFile): ReadonlyMap<string, FunctionNode> {
  const locals = new Map<string, FunctionNode>();
  const exported = new Map<string, FunctionNode>();
  const aliases: [exported: string, local: string][] = [];
  const replaced = new Set<string>();
  for (const statement of source.statements) {
    const has = (kind: ts.SyntaxKind): boolean =>
      ts.canHaveModifiers(statement) &&
      (ts.getModifiers(statement) ?? []).some((modifier) => modifier.kind === kind);
    const isExported = has(ts.SyntaxKind.ExportKeyword);
    if (ts.isFunctionDeclaration(statement) && statement.body !== undefined) {
      const name = statement.name?.text;
      if (name !== undefined) locals.set(name, statement);
      const under = has(ts.SyntaxKind.DefaultKeyword) ? "default" : name;
      if (isExported && under !== undefined) exported.set(under, statement);
    } else if (ts.isVariableStatement(statement)) {
      for (const { name, initializer } of statement.declarationList.declarations) {
        if (initializer === undefined || !ts.isIdentifier(name)) continue;
        const target = unwrapped(initializer);
        if (isExported && ts.isIdentifier(target)) aliases.push([name.text, target.text]);
        const value = functionIn(initializer);
        if (value === undefined) continue;
        locals.set(name.text, value);
        if (isExported) exported.set(name.text, value);
      }
    } else if (ts.isExpressionStatement(statement) && isAssignment(statement.expression)) {
      // `GET = withAuth(GET)` exports what the wrapper returns.
      if (ts.isIdentifier(statement.expression.left)) {
        replaced.add(statement.expression.left.text);
      }
    } else if (ts.isExportAssignment(statement)) {
      const value = functionIn(statement.expression);
      const target = unwrapped(statement.expression);
      if (value !== undefined) exported.set("default", value);
      else if (ts.isIdentifier(target)) aliases.push(["default", target.text]);
    } else if (
      ts.isExportDeclaration(statement) &&
      statement.moduleSpecifier === undefined &&
      statement.exportClause !== undefined &&
      ts.isNamedExports(statement.exportClause)
    ) {
      for (const { name, propertyName } of statement.exportClause.elements) {
        aliases.push([name.text, (propertyName ?? name).text]);
      }
    }
  }
  for (const [name, local] of aliases) {
    const value = locals.get(local);
    if (value !== undefined && !replaced.has(local)) exported.set(name, value);
  }
  for (const name of replaced) exported.delete(name);
  return exported;
}

function keyText(name: ts.PropertyName | ts.BindingName | undefined): string | undefined {
  if (name === undefined) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
  return undefined;
}

function requestProp(name: string | undefined): RequestProp | undefined {
  return name === "params" || name === "searchParams" ? name : undefined;
}

function namesIn(name: ts.BindingName, into: Set<string>): void {
  if (ts.isIdentifier(name)) {
    into.add(name.text);
    return;
  }
  for (const element of name.elements) {
    if (ts.isBindingElement(element)) namesIn(element.name, into);
  }
}

/** The names a block, a loop or a module declares for itself. */
function namesDeclaredBy(node: ts.Node): ReadonlySet<string> {
  const names = new Set<string>();
  const take = (child: ts.Node | undefined): void => {
    if (child === undefined) return;
    if (ts.isVariableStatement(child)) take(child.declarationList);
    else if (ts.isVariableDeclarationList(child)) {
      for (const declaration of child.declarations) namesIn(declaration.name, names);
    } else if (
      ts.isFunctionDeclaration(child) ||
      ts.isClassDeclaration(child) ||
      ts.isEnumDeclaration(child)
    ) {
      if (child.name !== undefined) names.add(child.name.text);
    }
  };
  if (ts.isBlock(node)) node.statements.forEach(take);
  else if (ts.isCaseBlock(node)) {
    for (const clause of node.clauses) clause.statements.forEach(take);
  } else if (ts.isForStatement(node) || ts.isForInStatement(node) || ts.isForOfStatement(node)) {
    take(node.initializer);
  } else if (ts.isCatchClause(node) && node.variableDeclaration !== undefined) {
    namesIn(node.variableDeclaration.name, names);
  }
  return names;
}

function without(scope: Scope, names: ReadonlySet<string>): Map<string, Held> {
  return new Map([...scope].filter(([name]) => !names.has(name)));
}

function isAssignment(node: ts.Node): node is ts.BinaryExpression {
  return (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
    node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
  );
}

function calleeName({ expression }: ts.CallExpression): string {
  return ts.isIdentifier(expression) ? expression.text : "";
}

/**
 * Names the function gives another value to, writes a member of, or asks whether they are a
 * promise. What they hold at a given line is then a matter of flow, which this does not follow.
 */
function unsettledNames(fn: FunctionNode): ReadonlySet<string> {
  const names = new Set<string>();
  const written = (target: ts.Node): void => {
    if (ts.isIdentifier(target)) names.add(target.text);
    // `cache[params.id] = x` writes the cache and reads the prop.
    else if (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)) {
      written(target.expression);
    } else ts.forEachChild(target, written);
  };
  const visit = (node: ts.Node, parent: ts.Node): void => {
    if (isAssignment(node)) written(node.left);
    else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword
    ) {
      written(node.left);
    } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.InKeyword) {
      written(node.right);
    } else if (ts.isCallExpression(node) && /promise|thenable/i.test(calleeName(node))) {
      // `isPromise(params) ? await params : params`. `Promise.all([params])` names a list.
      node.arguments.forEach((argument) => {
        if (ts.isIdentifier(argument)) names.add(argument.text);
      });
    } else if (ts.isPropertyAccessExpression(node) && node.name.text === "then") {
      if (!ts.isCallExpression(parent) || parent.expression !== node) written(node.expression);
    } else if (
      ts.isVariableDeclarationList(node) &&
      (node.flags & ts.NodeFlags.BlockScoped) === 0
    ) {
      // `var` shares the function's scope, so one in a block is the same binding as the parameter.
      const declared = new Set<string>();
      for (const declaration of node.declarations) namesIn(declaration.name, declared);
      for (const name of declared) names.add(name);
    }
    ts.forEachChild(node, (child) => visit(child, node));
  };
  if (fn.body !== undefined) visit(fn.body, fn);
  return names;
}

function readsIn(
  fn: FunctionNode,
  index: number,
  report: (prop: RequestProp, member: string, at: ts.Node) => void,
): void {
  const parameter = fn.parameters[index];
  if (parameter === undefined || fn.body === undefined) return;
  const unsettled = unsettledNames(fn);

  /** What an expression stands for, where it is the props or one of their promises. */
  const heldBy = (expression: ts.Expression, scope: Scope): Held | undefined => {
    const node = unwrapped(expression);
    if (ts.isIdentifier(node)) return scope.get(node.text);
    // The object itself is no promise, so awaiting it gives it back with its promises inside.
    if (ts.isAwaitExpression(node)) {
      return heldBy(node.expression, scope) === "props" ? "props" : undefined;
    }
    // `searchParams || {}`: a promise is never the falsy side.
    if (
      ts.isBinaryExpression(node) &&
      (node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
    ) {
      return heldBy(node.left, scope);
    }
    const member = memberOf(node);
    if (member === undefined || heldBy(member.object, scope) !== "props") return undefined;
    return requestProp(member.name);
  };

  /** Gives each name of a pattern what it takes out of a held value, and reports what is lost. */
  const bind = (name: ts.BindingName, held: Held, scope: Map<string, Held>): void => {
    if (ts.isIdentifier(name)) {
      if (!unsettled.has(name.text)) scope.set(name.text, held);
      return;
    }
    if (!ts.isObjectBindingPattern(name)) return;
    for (const element of name.elements) {
      if (element.dotDotDotToken !== undefined) {
        if (held === "props") bind(element.name, held, scope);
        continue;
      }
      const key = keyText(element.propertyName ?? element.name);
      if (held === "props") {
        const prop = requestProp(key);
        if (prop !== undefined) bind(element.name, prop, scope);
      } else if (key !== undefined && !OWN_MEMBERS.has(key)) {
        report(held, key, element);
      }
    }
  };

  const visit = (node: ts.Node, scope: Map<string, Held>): void => {
    if (ts.isTypeNode(node)) return;
    if (ts.isFunctionLike(node)) {
      const names = new Set<string>();
      if (ts.isFunctionExpression(node) && node.name !== undefined) names.add(node.name.text);
      for (const inner of node.parameters) namesIn(inner.name, names);
      const own = without(scope, names);
      ts.forEachChild(node, (child) => visit(child, own));
      return;
    }
    if (ts.isVariableDeclaration(node) && node.initializer !== undefined) {
      visit(node.initializer, scope);
      const held = heldBy(node.initializer, scope);
      if (held !== undefined) bind(node.name, held, scope);
      return;
    }
    const member = memberOf(node);
    if (member !== undefined && !OWN_MEMBERS.has(member.name)) {
      const held = heldBy(member.object, scope);
      if (held === "params" || held === "searchParams") report(held, member.name, node);
    }
    const declared = namesDeclaredBy(node);
    const opensScope = ts.isBlock(node) || ts.isCaseBlock(node) || declared.size > 0;
    const inner = opensScope ? without(scope, declared) : scope;
    ts.forEachChild(node, (child) => visit(child, inner));
  };

  const scope = new Map<string, Held>();
  bind(parameter.name, "props", scope);
  visit(fn.body, scope);
}

/** The object and the member of `a.b`, `a?.b` or `a["b"]`. */
function memberOf(
  node: ts.Node,
): { readonly object: ts.Expression; readonly name: string } | undefined {
  if (ts.isPropertyAccessExpression(node)) return { object: node.expression, name: node.name.text };
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return { object: node.expression, name: node.argumentExpression.text };
  }
  return undefined;
}

/**
 * Members of `params` and `searchParams` read while either is still a promise, in the exports
 * Next.js hands them to. Which of those exports a file really has is the convention's to say.
 *
 * Only what is read in the export itself: a promise passed on to another function is not followed.
 */
export function unawaitedReadsOf(source: ts.SourceFile): readonly UnawaitedRead[] {
  if (!/params/i.test(source.text)) return [];
  const found: UnawaitedRead[] = [];
  for (const [exported, fn] of exportedFunctions(source)) {
    const index = propsIndexOf(exported);
    if (index === undefined) continue;
    readsIn(fn, index, (prop, member, at) => {
      const line = source.getLineAndCharacterOfPosition(at.getStart(source)).line + 1;
      found.push({ exported, prop, member, line });
    });
  }
  return found;
}
