import type { Node as AcornNode } from 'acorn';

// ---------------------------------------------------------------------------
// AST Constant Folding & Immutable Binding Collection for Static Gate
// ---------------------------------------------------------------------------

export type AnyAstNode = AcornNode & Record<string, unknown>;

export function isAstNode(value: unknown): value is AnyAstNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { type?: unknown }).type === 'string'
  );
}

type ConstPrimitive = string | number | boolean;

/**
 * Best-effort constant folder for static string expressions used in computed
 * property keys (e.g., `'con' + 'structor'`, `` `con${'structor'}` ``,
 * `['con', 'structor'].join('')`, `'con'.concat('structor')`,
 * `String.fromCharCode(...)`, or simple `const k = 'constructor'`).
 *
 * Returns `null` for genuine dynamic indexing like `world.players[i]` or `store[playerId]`.
 */
export function tryFoldToPrimitive(
  node: AnyAstNode | null | undefined,
  constStrings: ReadonlyMap<string, string>,
  depth = 0,
): ConstPrimitive | null {
  if (!node || depth > 24) {
    return null;
  }

  switch (node.type) {
    case 'Literal': {
      const val = node['value'];
      if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
        return val;
      }
      return null;
    }

    case 'Identifier': {
      const name = node['name'];
      if (typeof name === 'string' && constStrings.has(name)) {
        return constStrings.get(name) ?? null;
      }
      return null;
    }

    case 'TemplateLiteral': {
      const quasis = node['quasis'];
      const expressions = node['expressions'];
      if (!Array.isArray(quasis) || !Array.isArray(expressions)) {
        return null;
      }
      let out = '';
      for (let i = 0; i < quasis.length; i++) {
        const q = quasis[i] as AnyAstNode | undefined;
        const valObj = q?.['value'] as { cooked?: unknown; raw?: unknown } | undefined;
        const part = typeof valObj?.cooked === 'string' ? valObj.cooked : valObj?.raw;
        if (typeof part !== 'string') {
          return null;
        }
        out += part;
        if (i < expressions.length) {
          const expr = expressions[i] as AnyAstNode | undefined;
          const folded = tryFoldToPrimitive(expr, constStrings, depth + 1);
          if (folded === null) {
            return null;
          }
          out += String(folded);
        }
      }
      return out;
    }

    case 'BinaryExpression': {
      const op = node['operator'];
      const left = tryFoldToPrimitive(node['left'] as AnyAstNode, constStrings, depth + 1);
      const right = tryFoldToPrimitive(node['right'] as AnyAstNode, constStrings, depth + 1);
      if (left === null || right === null) {
        return null;
      }
      if (op === '+') {
        if (typeof left === 'string' || typeof right === 'string') {
          return String(left) + String(right);
        }
        if (typeof left === 'number' && typeof right === 'number') {
          return left + right;
        }
      }
      if (op === '-' && typeof left === 'number' && typeof right === 'number') {
        return left - right;
      }
      if (op === '===' || op === '==') {
        return left === right;
      }
      if (op === '!==' || op === '!=') {
        return left !== right;
      }
      return null;
    }

    case 'UnaryExpression': {
      const op = node['operator'];
      const arg = tryFoldToPrimitive(node['argument'] as AnyAstNode, constStrings, depth + 1);
      if (arg === null) {
        return null;
      }
      if (op === '!') {
        return !arg;
      }
      if (op === '+' && typeof arg === 'number') {
        return +arg;
      }
      if (op === '-' && typeof arg === 'number') {
        return -arg;
      }
      return null;
    }

    case 'SequenceExpression': {
      const exprs = node['expressions'];
      if (!Array.isArray(exprs) || exprs.length === 0) {
        return null;
      }
      return tryFoldToPrimitive(exprs[exprs.length - 1] as AnyAstNode, constStrings, depth + 1);
    }

    case 'ConditionalExpression': {
      const test = tryFoldToPrimitive(node['test'] as AnyAstNode, constStrings, depth + 1);
      if (test !== null) {
        return tryFoldToPrimitive(
          (test ? node['consequent'] : node['alternate']) as AnyAstNode,
          constStrings,
          depth + 1,
        );
      }
      return null;
    }

    case 'CallExpression': {
      const callee = node['callee'] as AnyAstNode | undefined;
      const args = node['arguments'];
      if (!callee || callee.type !== 'MemberExpression' || !Array.isArray(args)) {
        return null;
      }
      const prop = callee['property'] as AnyAstNode | undefined;
      const propName =
        callee['computed'] === false && prop?.type === 'Identifier'
          ? (prop['name'] as string)
          : tryFoldToString(prop, constStrings, depth + 1);

      const obj = callee['object'] as AnyAstNode | undefined;

      // ['con', 'structor'].join('')
      if (propName === 'join' && obj?.type === 'ArrayExpression') {
        const elems = obj['elements'];
        if (!Array.isArray(elems)) {
          return null;
        }
        const sep =
          args.length === 0
            ? ','
            : tryFoldToPrimitive(args[0] as AnyAstNode, constStrings, depth + 1);
        if (sep === null) {
          return null;
        }
        const parts: string[] = [];
        for (const el of elems) {
          const folded = tryFoldToPrimitive(el as AnyAstNode, constStrings, depth + 1);
          if (folded === null) {
            return null;
          }
          parts.push(String(folded));
        }
        return parts.join(String(sep));
      }

      // 'con'.concat('structor')
      if (propName === 'concat') {
        const base = tryFoldToString(obj, constStrings, depth + 1);
        if (base === null) {
          return null;
        }
        let result = base;
        for (const arg of args) {
          const folded = tryFoldToPrimitive(arg as AnyAstNode, constStrings, depth + 1);
          if (folded === null) {
            return null;
          }
          result += String(folded);
        }
        return result;
      }

      // String.fromCharCode(99, 111, ...)
      if (
        (propName === 'fromCharCode' || propName === 'fromCodePoint') &&
        obj?.type === 'Identifier' &&
        obj['name'] === 'String' &&
        args.length > 0 &&
        args.length <= 64
      ) {
        const codes: number[] = [];
        for (const arg of args) {
          const folded = tryFoldToPrimitive(arg as AnyAstNode, constStrings, depth + 1);
          if (typeof folded !== 'number' || !Number.isInteger(folded) || folded < 0) {
            return null;
          }
          codes.push(folded);
        }
        return propName === 'fromCharCode'
          ? String.fromCharCode(...codes)
          : String.fromCodePoint(...codes);
      }

      return null;
    }

    default:
      return null;
  }
}

export function tryFoldToString(
  node: AnyAstNode | null | undefined,
  constStrings: ReadonlyMap<string, string>,
  depth = 0,
): string | null {
  const val = tryFoldToPrimitive(node, constStrings, depth);
  return typeof val === 'string' ? val : null;
}

/**
 * Checks whether a loop test expression is unconditionally truthy
 * (e.g., `true`, `1`, `'x'`, `!0`, `1 === 1`, `!!1`).
 */
export function isAlwaysTruthyCondition(
  node: AnyAstNode | null | undefined,
  constStrings: ReadonlyMap<string, string>,
): boolean {
  if (!node) {
    return true;
  }
  const folded = tryFoldToPrimitive(node, constStrings);
  if (folded !== null) {
    return Boolean(folded);
  }
  return false;
}

/**
 * Pre-scans simple never-reassigned string variable declarations (`const k = 'con' + 'structor'`)
 * so computed access like `fn[k]` is also caught without flagging dynamic variables like `i` or `playerId`.
 */
export function collectImmutableStringBindings(ast: AnyAstNode): Map<string, string> {
  const candidates = new Map<string, AnyAstNode>();
  const mutated = new Set<string>();

  const scan = (node: AnyAstNode): void => {
    if (node.type === 'VariableDeclarator') {
      const id = node['id'] as AnyAstNode | undefined;
      const init = node['init'] as AnyAstNode | undefined;
      if (id?.type === 'Identifier' && typeof id['name'] === 'string') {
        const name = id['name'];
        if (candidates.has(name)) {
          mutated.add(name);
        } else if (init) {
          candidates.set(name, init);
        }
      }
    } else if (node.type === 'AssignmentExpression') {
      const left = node['left'] as AnyAstNode | undefined;
      if (left?.type === 'Identifier' && typeof left['name'] === 'string') {
        mutated.add(left['name']);
      }
    } else if (node.type === 'UpdateExpression') {
      const arg = node['argument'] as AnyAstNode | undefined;
      if (arg?.type === 'Identifier' && typeof arg['name'] === 'string') {
        mutated.add(arg['name']);
      }
    }

    for (const key of Object.keys(node)) {
      if (key === 'start' || key === 'end' || key === 'loc' || key === 'range') {
        continue;
      }
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (isAstNode(item)) {
            scan(item);
          }
        }
      } else if (isAstNode(child)) {
        scan(child);
      }
    }
  };

  scan(ast);

  const resolved = new Map<string, string>();
  // Run 2 passes to allow `const a = 'con'; const b = a + 'structor';`
  for (let pass = 0; pass < 2; pass++) {
    for (const [name, init] of candidates) {
      if (mutated.has(name) || resolved.has(name)) {
        continue;
      }
      const folded = tryFoldToString(init, resolved);
      if (folded !== null) {
        resolved.set(name, folded);
      }
    }
  }

  return resolved;
}
