import {
  MOD_CODE_MAX_LEN,
  MOD_CODE_MAX_LINES,
  MOD_CODE_MIN_LEN,
  MOD_HOOK_NAMES,
  type ModHookName,
} from '@monkeys-law/shared';
import { parse } from 'acorn';
import { countCodeLines } from './schema.js';
import {
  collectImmutableStringBindings,
  isAlwaysTruthyCondition,
  isAstNode,
  tryFoldToString,
  type AnyAstNode,
} from './staticGate/constFold.js';

// ---------------------------------------------------------------------------
// Static AST Security Gate (Acorn ES2022 Script Mode)
// ---------------------------------------------------------------------------

const ALLOWED_HOOK_SET = new Set<string>(MOD_HOOK_NAMES);

const FORBIDDEN_IDENTIFIERS = new Set<string>([
  'require',
  'eval',
  'Function',
  'Proxy',
  'Reflect',
  'WebAssembly',
  'SharedArrayBuffer',
  'Atomics',
  '__proto__',
  'process',
  'globalThis',
  'fetch',
  'importScripts',
]);

const FORBIDDEN_COMPUTED_KEYS = new Set<string>([
  'constructor',
  '__proto__',
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
]);

const ESM_SYNTAX_HINT_RE = /\b(?:import|export)\b/;

export type StaticGateResult =
  | { readonly ok: true; readonly hooks: readonly ModHookName[] }
  | { readonly ok: false; readonly errors: readonly string[] };

function isLikelyFunctionRhs(node: AnyAstNode | undefined): boolean {
  if (!node) {
    return false;
  }
  return (
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression' ||
    node.type === 'Identifier' ||
    node.type === 'MemberExpression' ||
    node.type === 'CallExpression'
  );
}

/**
 * Statically validates untrusted Mod CommonJS source using Acorn (`ecmaVersion: 2022`, `sourceType: 'script'`).
 */
export function runStaticGate(code: string): StaticGateResult {
  const errors: string[] = [];

  if (typeof code !== 'string') {
    return { ok: false, errors: ['Mod code must be a string'] };
  }

  const normalized = code.replace(/\r\n?/g, '\n');

  if (normalized.trim().length < MOD_CODE_MIN_LEN) {
    errors.push(`Mod code is too short (minimum ${MOD_CODE_MIN_LEN} characters)`);
  }
  if (normalized.length > MOD_CODE_MAX_LEN) {
    errors.push(`Mod code exceeds maximum length (${MOD_CODE_MAX_LEN} characters)`);
  }
  const lineCount = countCodeLines(normalized);
  if (lineCount > MOD_CODE_MAX_LINES) {
    errors.push(`Mod code exceeds maximum line count (${lineCount} > ${MOD_CODE_MAX_LINES})`);
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  let ast: AnyAstNode;
  try {
    ast = parse(normalized, {
      ecmaVersion: 2022,
      sourceType: 'script',
      allowHashBang: false,
      allowReturnOutsideFunction: false,
      locations: true,
    }) as unknown as AnyAstNode;
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (ESM_SYNTAX_HINT_RE.test(normalized) && /import|export|unexpected token/i.test(rawMsg)) {
      return {
        ok: false,
        errors: [
          `ESM import/export syntax is forbidden; use pure CommonJS exports.<hookName> = function(...) (${rawMsg})`,
        ],
      };
    }
    return {
      ok: false,
      errors: [`JavaScript syntax error: ${rawMsg}`],
    };
  }

  const constStrings = collectImmutableStringBindings(ast);
  const discoveredHooks = new Set<ModHookName>();
  const errorSet = new Set<string>();

  const addError = (msg: string): void => {
    if (!errorSet.has(msg)) {
      errorSet.add(msg);
      errors.push(msg);
    }
  };

  const checkComputedPropertyExpression = (
    propNode: AnyAstNode | undefined,
    contextLabel: string,
  ): void => {
    if (!propNode) {
      return;
    }
    const folded = tryFoldToString(propNode, constStrings);
    if (folded !== null && FORBIDDEN_COMPUTED_KEYS.has(folded)) {
      addError(`Forbidden computed property access "${folded}" in ${contextLabel}`);
      return;
    }
    // Check both branches of a ternary computed key so `obj[cond ? 'constructor' : 'x']` cannot bypass
    if (propNode.type === 'ConditionalExpression') {
      checkComputedPropertyExpression(propNode['consequent'] as AnyAstNode, contextLabel);
      checkComputedPropertyExpression(propNode['alternate'] as AnyAstNode, contextLabel);
    }
  };

  const visit = (node: AnyAstNode): void => {
    switch (node.type) {
      case 'ImportDeclaration':
      case 'ExportNamedDeclaration':
      case 'ExportDefaultDeclaration':
      case 'ExportAllDeclaration':
      case 'ImportExpression':
      case 'MetaProperty': {
        addError('ESM import/export syntax is forbidden; use CommonJS exports.<hookName> = ...');
        break;
      }

      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression': {
        if (node['async'] === true) {
          addError('async functions are forbidden; all Mod hooks must be strictly synchronous');
        }
        break;
      }

      case 'AwaitExpression': {
        addError('await expressions are forbidden; all Mod hooks must be strictly synchronous');
        break;
      }

      case 'ForOfStatement': {
        if (node['await'] === true) {
          addError('for-await loops are forbidden; all Mod hooks must be strictly synchronous');
        }
        break;
      }

      case 'WithStatement': {
        addError('with statements are forbidden in strict Mod code');
        break;
      }

      case 'WhileStatement': {
        if (isAlwaysTruthyCondition(node['test'] as AnyAstNode, constStrings)) {
          addError('Unconditional infinite loop syntax (while (true) / while (1)) is forbidden');
        }
        break;
      }

      case 'DoWhileStatement': {
        if (isAlwaysTruthyCondition(node['test'] as AnyAstNode, constStrings)) {
          addError('Unconditional infinite loop syntax (do ... while (true)) is forbidden');
        }
        break;
      }

      case 'ForStatement': {
        if (isAlwaysTruthyCondition(node['test'] as AnyAstNode | null, constStrings)) {
          addError('Unconditional infinite loop syntax (for (;;) / for (;true;)) is forbidden');
        }
        break;
      }

      case 'Identifier': {
        const name = node['name'];
        if (typeof name === 'string' && FORBIDDEN_IDENTIFIERS.has(name)) {
          addError(`Forbidden identifier "${name}" is not allowed in Mod code`);
        }
        break;
      }

      case 'MemberExpression': {
        const computed = node['computed'] === true;
        const prop = node['property'] as AnyAstNode | undefined;
        const obj = node['object'] as AnyAstNode | undefined;

        if (!computed && prop?.type === 'Identifier') {
          const propName = prop['name'];
          if (propName === 'constructor' || propName === '__proto__') {
            addError(`Forbidden member access ".${propName}" is not allowed in Mod code`);
          }
          if (obj?.type === 'Identifier' && obj['name'] === 'module' && propName === 'exports') {
            addError('Use CommonJS exports.<hookName> = ... (module.exports is not available)');
          }
        } else if (computed) {
          checkComputedPropertyExpression(prop, 'member access');
        }
        break;
      }

      case 'Property': {
        const computed = node['computed'] === true;
        const keyNode = node['key'] as AnyAstNode | undefined;
        if (!computed) {
          if (keyNode?.type === 'Identifier') {
            const keyName = keyNode['name'];
            if (keyName === '__proto__' || keyName === 'constructor') {
              addError(`Forbidden property key "${keyName}" is not allowed in Mod code`);
            }
          } else if (keyNode?.type === 'Literal' && typeof keyNode['value'] === 'string') {
            if (FORBIDDEN_COMPUTED_KEYS.has(keyNode['value'])) {
              addError(`Forbidden property key "${keyNode['value']}" is not allowed in Mod code`);
            }
          }
        } else {
          checkComputedPropertyExpression(keyNode, 'object property');
        }
        break;
      }

      case 'AssignmentExpression': {
        const left = node['left'] as AnyAstNode | undefined;
        const right = node['right'] as AnyAstNode | undefined;
        if (
          left?.type === 'MemberExpression' &&
          (left['object'] as AnyAstNode | undefined)?.type === 'Identifier' &&
          (left['object'] as AnyAstNode)['name'] === 'exports'
        ) {
          const prop = left['property'] as AnyAstNode | undefined;
          const hookName =
            left['computed'] === false && prop?.type === 'Identifier'
              ? (prop['name'] as string)
              : tryFoldToString(prop, constStrings);

          if (hookName === 'onCleanup') {
            addError(
              'Hook "onCleanup" is forbidden; the host runtime automatically cleans up all Mod resources',
            );
          } else if (hookName !== null && ALLOWED_HOOK_SET.has(hookName)) {
            if (!isLikelyFunctionRhs(right)) {
              addError(`Hook "exports.${hookName}" must be assigned a synchronous function`);
            } else {
              discoveredHooks.add(hookName as ModHookName);
            }
          } else if (hookName !== null) {
            addError(
              `Unknown hook export "exports.${hookName}"; allowed hooks are: ${MOD_HOOK_NAMES.join(', ')}`,
            );
          } else {
            addError(
              'Dynamic computed exports[...] assignment is not allowed; use exports.<hookName>',
            );
          }
        }
        break;
      }

      default:
        break;
    }

    for (const key of Object.keys(node)) {
      if (key === 'start' || key === 'end' || key === 'loc' || key === 'range') {
        continue;
      }
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (isAstNode(item)) {
            visit(item);
          }
        }
      } else if (isAstNode(child)) {
        visit(child);
      }
    }
  };

  visit(ast);

  if (discoveredHooks.size === 0) {
    addError(
      `Mod must export at least one valid hook via exports.<hookName> = ... (${MOD_HOOK_NAMES.join(', ')})`,
    );
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, hooks: Array.from(discoveredHooks) };
}
