import type {
  ModHookEventMap,
  ModHookName,
  ModLoadResult,
  ModRuntimePort,
  SandboxExecResult,
} from '@monkeys-law/shared';
import { getQuickJS, type QuickJSWASMModule } from 'quickjs-emscripten';
import { createSandboxErrorResult } from './envelopeParser.js';
import { dispatchModHook, resetModRound } from './runtime/hookDispatcher.js';
import { disposeLoadedModEntry, loadModIntoRuntime } from './runtime/modLifecycle.js';
import {
  resolveRuntimeConfig,
  type LoadedModEntry,
  type QuickJsModRuntimeOptions,
  type QuickJsModuleProvider,
  type ResolvedRuntimeConfig,
} from './runtime/types.js';

export { readBoundedGuestString } from './runtime/boundedString.js';
export {
  SAFE_WASM_MAX_STACK_BYTES,
  type BoundedStringReadResult,
  type QuickJsModRuntimeOptions,
  type QuickJsModuleProvider,
} from './runtime/types.js';

// ---------------------------------------------------------------------------
// Shared QuickJS WASM Module Singleton Cache
// ---------------------------------------------------------------------------

let sharedQuickJsPromise: Promise<QuickJSWASMModule> | null = null;

/**
 * Loads and caches the process-wide shared `QuickJSWASMModule`.
 * Each active Mod still gets its own isolated `QuickJSRuntime` + `QuickJSContext`.
 */
export function getSharedQuickJsModule(): Promise<QuickJSWASMModule> {
  if (sharedQuickJsPromise === null) {
    sharedQuickJsPromise = getQuickJS().catch((err: unknown) => {
      sharedQuickJsPromise = null;
      throw err;
    });
  }
  return sharedQuickJsPromise;
}

// ---------------------------------------------------------------------------
// QuickJsModRuntime (Implements ModRuntimePort)
// ---------------------------------------------------------------------------

export class QuickJsModRuntime implements ModRuntimePort {
  private readonly wasmModule: QuickJsModuleProvider;
  private readonly config: ResolvedRuntimeConfig;
  private readonly mods = new Map<string, LoadedModEntry>();

  constructor(wasmModule: QuickJsModuleProvider, options: QuickJsModRuntimeOptions = {}) {
    this.wasmModule = wasmModule;
    this.config = resolveRuntimeConfig(options);
  }

  get loadedModCount(): number {
    return this.mods.size;
  }

  hasHook(modId: string, hook: ModHookName): boolean {
    const entry = this.mods.get(modId);
    return entry !== undefined && entry.hooks.has(hook);
  }

  loadMod(modId: string, code: string): ModLoadResult {
    if (this.mods.has(modId)) {
      this.unloadMod(modId);
    }
    const outcome = loadModIntoRuntime(this.wasmModule, this.config, modId, code);
    if (outcome.ok) {
      this.mods.set(modId, outcome.entry);
    }
    return outcome.result;
  }

  resetRound(roundIndex: number, matchSeed: number, modId?: string): void {
    if (modId !== undefined) {
      const entry = this.mods.get(modId);
      if (entry !== undefined) {
        resetModRound(entry, this.config, roundIndex, matchSeed);
      }
      return;
    }

    for (const entry of this.mods.values()) {
      resetModRound(entry, this.config, roundIndex, matchSeed);
    }
  }

  dispatchHook<H extends ModHookName>(
    modId: string,
    hook: H,
    worldJson: string,
    event?: ModHookEventMap[H],
  ): SandboxExecResult {
    const entry = this.mods.get(modId);
    if (entry === undefined) {
      return createSandboxErrorResult('RUNTIME_ERROR', `Mod "${modId}" is not loaded.`, 0);
    }
    return dispatchModHook(this.wasmModule, entry, this.config, hook, worldJson, event);
  }

  unloadMod(modId: string): void {
    const entry = this.mods.get(modId);
    if (entry === undefined) {
      return;
    }
    this.mods.delete(modId);
    disposeLoadedModEntry(entry);
  }

  disposeAll(): void {
    const modIds = Array.from(this.mods.keys());
    for (const modId of modIds) {
      this.unloadMod(modId);
    }
  }
}

/**
 * Creates a `QuickJsModRuntime` backed by the process-wide shared
 * `QuickJSWASMModule` (1 isolated `QuickJSRuntime` + `QuickJSContext` per Mod).
 */
export async function createQuickJsModRuntime(
  options?: QuickJsModRuntimeOptions,
): Promise<QuickJsModRuntime> {
  const wasmModule = await getSharedQuickJsModule();
  return new QuickJsModRuntime(wasmModule, options);
}

/**
 * Alias for `createQuickJsModRuntime`, returning a Mod runtime pool backed by
 * the shared `QuickJSWASMModule`.
 */
export async function createQuickJsRuntimePool(
  options?: QuickJsModRuntimeOptions,
): Promise<QuickJsModRuntime> {
  return createQuickJsModRuntime(options);
}
