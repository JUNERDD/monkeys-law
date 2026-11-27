import {
  MAX_COMMAND_BATCH_BYTES,
  MAX_COMMANDS_PER_TICK_PER_MOD,
  MAX_STORE_BYTES,
  MOD_HOOK_NAMES,
  STORE_CHECK_INTERVAL_TICKS,
} from '@monkeys-law/shared';
import { COMMAND_SNAPSHOT_SCRIPT } from './bootstrap/commandSnapshot.js';
import { DETERMINISTIC_HELPERS_SCRIPT } from './bootstrap/deterministicHelpers.js';
import { DISPATCH_BRIDGE_SCRIPT } from './bootstrap/dispatchBridge.js';
import { MOD_API_BRIDGE_SCRIPT } from './bootstrap/modApiBridge.js';
import { REALM_HARDENING_SCRIPT } from './bootstrap/realmHardening.js';
import { STORE_VALIDATOR_SCRIPT } from './bootstrap/storeValidator.js';

export interface GuestBootstrapOptions {
  readonly maxCommandsPerTick?: number;
  readonly maxBatchBytes?: number;
  readonly maxStoreBytes?: number;
  readonly storeCheckIntervalTicks?: number;
}

/**
 * Wraps untrusted Mod CommonJS code inside a strict function expression.
 * Evaluated in a SEPARATE `evalCode` call AFTER `buildGuestBootstrapScript`
 * has locked down the QuickJS realm, so untrusted code can NEVER break out
 * into the bootstrap's private closure scope.
 */
export function wrapModSource(code: string): string {
  return `(function (exports) {\n"use strict";\n${code}\n});\n`;
}

/**
 * Generates the hardened Guest startup script evaluated inside each Mod's
 * isolated QuickJSContext BEFORE any untrusted Mod `<CODE>` is evaluated.
 *
 * Security invariants enforced in strict order inside a private IIFE:
 * 1. Captures all needed built-in references & internal-slot brand checks in closure variables.
 * 2. Locks `.constructor` to `undefined` (non-writable, non-configurable) on
 *    all 5 function/object prototypes via `Object.defineProperty`.
 * 3. Deletes `globalThis.eval`, `globalThis.Function`, `globalThis.Proxy`,
 *    `globalThis.Reflect`, `globalThis.WeakRef`, and `globalThis.FinalizationRegistry`.
 * 4. Wraps & locks `Object.setPrototypeOf` and `Object.prototype.__proto__` to
 *    permanently taint any non-plain object whose prototype is spoofed, then
 *    freezes `Object.prototype`, `Array.prototype`, all 4 function prototypes,
 *    `Math`, and `JSON` (and locks `globalThis.JSON`).
 * 5. Exposes non-writable, non-configurable `globalThis.__dispatch` and
 *    `globalThis.__resetRound` using only closure-captured intrinsics.
 * 6. Returns a one-shot private registration function handle to the Host
 *    (never attached to `globalThis`) so only the Host registers the 8
 *    allowed synchronous CommonJS hooks.
 */
export function buildGuestBootstrapScript(
  modId: string,
  options: GuestBootstrapOptions = {},
): string {
  const maxCommands = options.maxCommandsPerTick ?? MAX_COMMANDS_PER_TICK_PER_MOD;
  const maxBatchBytes = options.maxBatchBytes ?? MAX_COMMAND_BATCH_BYTES;
  const maxStoreBytes = options.maxStoreBytes ?? MAX_STORE_BYTES;
  const storeCheckInterval = options.storeCheckIntervalTicks ?? STORE_CHECK_INTERVAL_TICKS;

  const modIdLiteral = JSON.stringify(modId);
  const allowedHooksLiteral = JSON.stringify(MOD_HOOK_NAMES);

  const configSection = `
  // -------------------------------------------------------------------------
  // 5. Closure-isolated state, PRNG (matches packages/shared/src/prng.ts)
  // -------------------------------------------------------------------------
  const MOD_ID = ${modIdLiteral};
  const ALLOWED_HOOKS = ${allowedHooksLiteral};
  const MAX_COMMANDS = ${maxCommands};
  const MAX_BATCH_BYTES = ${maxBatchBytes};
  const MAX_STORE_BYTES = ${maxStoreBytes};
  const STORE_CHECK_INTERVAL = ${storeCheckInterval};
  const MAX_TRAVERSE_DEPTH = 64;
  const ERR_BATCH_TOO_LARGE = '{"__err":"BATCH_TOO_LARGE"}';
  const ERR_STORE_TOO_LARGE = '{"__err":"STORE_TOO_LARGE"}';
`;

  return [
    '(function () {\n  "use strict";',
    REALM_HARDENING_SCRIPT,
    configSection,
    DETERMINISTIC_HELPERS_SCRIPT,
    STORE_VALIDATOR_SCRIPT,
    COMMAND_SNAPSHOT_SCRIPT,
    MOD_API_BRIDGE_SCRIPT,
    DISPATCH_BRIDGE_SCRIPT,
    '})();\n',
  ].join('\n');
}
