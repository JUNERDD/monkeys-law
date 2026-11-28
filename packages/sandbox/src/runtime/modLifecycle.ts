import {
  MOD_HOOK_NAMES,
  type ModHookName,
  type ModLoadResult,
  type SandboxErrorCode,
} from '@monkeys-law/shared';
import type { QuickJSContext, QuickJSHandle } from 'quickjs-emscripten';
import { truncateSandboxMessage } from '../envelopeParser.js';
import { buildGuestBootstrapScript, wrapModSource } from '../guestBootstrap.js';
import { readBoundedGuestString } from './boundedString.js';
import { classifyHostCaughtError, extractSandboxError } from './errorExtractor.js';
import { getRuntimeMemoryUsedBytes } from './memoryGuard.js';
import type {
  InterruptState,
  LoadedModEntry,
  QuickJsModuleProvider,
  ResolvedRuntimeConfig,
} from './types.js';

const MOD_HOOK_NAME_SET: ReadonlySet<string> = new Set<string>(MOD_HOOK_NAMES);

type HookListParseResult =
  | { readonly ok: true; readonly hooks: ModHookName[]; readonly hookSet: Set<ModHookName> }
  | { readonly ok: false; readonly message: string };

function parseRegisteredHookList(
  context: QuickJSContext,
  value: QuickJSHandle,
): HookListParseResult {
  const hookListRead = readBoundedGuestString(context, value, 1024, 'reject');
  if (!hookListRead.ok) {
    return { ok: false, message: 'Failed to read registered hook list.' };
  }

  let parsedHooks: unknown;
  try {
    parsedHooks = JSON.parse(hookListRead.value);
  } catch {
    return { ok: false, message: 'Malformed registered hook list JSON.' };
  }
  if (!Array.isArray(parsedHooks)) {
    return { ok: false, message: 'Registered hook list is not an array.' };
  }

  const hooks: ModHookName[] = [];
  const hookSet = new Set<ModHookName>();
  for (const item of parsedHooks) {
    if (typeof item === 'string' && MOD_HOOK_NAME_SET.has(item)) {
      const hookName = item as ModHookName;
      if (!hookSet.has(hookName)) {
        hookSet.add(hookName);
        hooks.push(hookName);
      }
    }
  }
  return { ok: true, hooks, hookSet };
}

export type ModRuntimeLoadOutcome =
  | { readonly ok: true; readonly entry: LoadedModEntry; readonly result: ModLoadResult }
  | { readonly ok: false; readonly result: ModLoadResult };

export function loadModIntoRuntime(
  wasmModule: QuickJsModuleProvider,
  config: ResolvedRuntimeConfig,
  modId: string,
  code: string,
): ModRuntimeLoadOutcome {
  const startMs = performance.now();
  const interrupt: InterruptState = {
    deadlineMs: startMs + config.initCpuHardMs,
    interrupted: false,
    oomExceeded: false,
  };

  const runtime = wasmModule.newRuntime();
  runtime.setMemoryLimit(config.memoryLimitBytes);
  runtime.setMaxStackSize(config.effectiveStackLimitBytes);
  runtime.setInterruptHandler(() => {
    if (interrupt.deadlineMs > 0 && performance.now() >= interrupt.deadlineMs) {
      interrupt.interrupted = true;
      return true;
    }
    return false;
  });

  const context = runtime.newContext();
  // Attach our primary context so computeMemoryUsage() reuses it without creating a second context
  runtime.context = context;
  let dispatchFn: QuickJSHandle | null = null;
  let resetRoundFn: QuickJSHandle | null = null;
  let resetGuardFn: QuickJSHandle | null = null;
  const hookHandles = new Map<ModHookName, QuickJSHandle>();
  let committed = false;

  const failLoad = (codeName: SandboxErrorCode, message: string): ModRuntimeLoadOutcome => ({
    ok: false,
    result: {
      ok: false,
      cpuMs: Math.max(0, performance.now() - startMs),
      error: {
        code: codeName,
        message: truncateSandboxMessage(message),
      },
    },
  });

  try {
    // Phase 1: Evaluate trusted Guest bootstrap script (no untrusted code yet)
    interrupt.deadlineMs = 0;
    const bootstrapScript = buildGuestBootstrapScript(modId, {
      maxCommandsPerTick: config.maxCommandsPerTick,
      maxBatchBytes: config.maxBatchBytes,
      maxStoreBytes: config.maxStoreBytes,
      storeCheckIntervalTicks: config.storeCheckIntervalTicks,
    });

    const bootstrapResult = context.evalCode(bootstrapScript, 'sandbox:bootstrap.js', {
      type: 'global',
      strict: true,
    });
    let registerFn: QuickJSHandle | null = null;
    try {
      if (bootstrapResult.error) {
        const err = extractSandboxError(context, bootstrapResult.error, interrupt);
        return failLoad(err.code, `Bootstrap failed: ${err.message}`);
      }
      registerFn = context.getProp(bootstrapResult.value, 0);
      resetGuardFn = context.getProp(bootstrapResult.value, 1);
    } finally {
      bootstrapResult.dispose();
    }

    try {
      if (
        context.typeof(registerFn) !== 'function' ||
        resetGuardFn === null ||
        context.typeof(resetGuardFn) !== 'function'
      ) {
        return failLoad('RUNTIME_ERROR', 'Bootstrap failed to return registration helpers.');
      }

      // Cache locked global __dispatch and __resetRound handles
      dispatchFn = context.getProp(context.global, '__dispatch');
      resetRoundFn = context.getProp(context.global, '__resetRound');
      if (
        context.typeof(dispatchFn) !== 'function' ||
        context.typeof(resetRoundFn) !== 'function'
      ) {
        return failLoad('RUNTIME_ERROR', 'Bootstrap failed to expose __dispatch/__resetRound.');
      }

      // Phase 2: Enforce strict init CPU budget (<= 10 ms) on untrusted Mod <CODE>
      const modInitStartMs = performance.now();
      interrupt.interrupted = false;
      interrupt.oomExceeded = false;
      interrupt.deadlineMs = modInitStartMs + config.initCpuHardMs;

      const wrappedCode = wrapModSource(code);
      const modEvalResult = context.evalCode(wrappedCode, `mod:${modId}.js`, {
        type: 'global',
        strict: true,
      });
      let factoryFn: QuickJSHandle | null = null;
      try {
        if (modEvalResult.error) {
          const err = extractSandboxError(context, modEvalResult.error, interrupt);
          return failLoad(err.code, err.message);
        }
        factoryFn = modEvalResult.value.dup();
      } finally {
        modEvalResult.dispose();
      }

      try {
        if (context.typeof(factoryFn) !== 'function') {
          return failLoad('RUNTIME_ERROR', 'Mod wrapper did not evaluate to a function.');
        }

        const exportsHandle = context.newObject();
        try {
          const runFactoryResult = context.callFunction(
            factoryFn,
            context.undefined,
            exportsHandle,
          );
          try {
            if (runFactoryResult.error) {
              const err = extractSandboxError(context, runFactoryResult.error, interrupt);
              return failLoad(err.code, err.message);
            }
          } finally {
            runFactoryResult.dispose();
          }

          // Enforce multi-chunk heap ceiling even when Emscripten lacks malloc_usable_size
          if (getRuntimeMemoryUsedBytes(runtime, context) > config.memoryLimitBytes) {
            return failLoad('OOM', 'Mod exceeded 8 MB heap memory limit during initialization.');
          }

          // Phase 3: Extract ONLY the 8 allowed CommonJS hooks via private registrar
          const regResult = context.callFunction(registerFn, context.undefined, exportsHandle);
          try {
            if (regResult.error) {
              const err = extractSandboxError(context, regResult.error, interrupt);
              return failLoad(err.code, err.message);
            }
            const parsed = parseRegisteredHookList(context, regResult.value);
            if (!parsed.ok) {
              return failLoad('INVALID_ENVELOPE', parsed.message);
            }

            interrupt.deadlineMs = 0;
            interrupt.interrupted = false;
            interrupt.oomExceeded = false;

            for (const hookName of parsed.hooks) {
              hookHandles.set(hookName, context.newString(hookName));
            }

            const entry: LoadedModEntry = {
              modId,
              runtime,
              context,
              dispatchFn,
              resetRoundFn,
              resetGuardFn,
              hooks: parsed.hookSet,
              hookHandles,
              interrupt,
              dispatchCount: 0,
            };
            committed = true;

            return {
              ok: true,
              entry,
              result: {
                ok: true,
                info: {
                  modId,
                  hooks: parsed.hooks,
                  initCpuMs: Math.max(0, performance.now() - startMs),
                },
              },
            };
          } finally {
            regResult.dispose();
          }
        } finally {
          exportsHandle.dispose();
        }
      } finally {
        if (factoryFn !== null && factoryFn.alive) {
          factoryFn.dispose();
        }
      }
    } finally {
      if (registerFn !== null && registerFn.alive) {
        registerFn.dispose();
      }
    }
  } catch (err: unknown) {
    const classified = classifyHostCaughtError(err);
    return failLoad(classified.code, classified.message);
  } finally {
    interrupt.deadlineMs = 0;
    if (!committed) {
      for (const hookHandle of hookHandles.values()) {
        if (hookHandle.alive) {
          hookHandle.dispose();
        }
      }
      if (dispatchFn !== null && dispatchFn.alive) {
        dispatchFn.dispose();
      }
      if (resetRoundFn !== null && resetRoundFn.alive) {
        resetRoundFn.dispose();
      }
      if (resetGuardFn !== null && resetGuardFn.alive) {
        resetGuardFn.dispose();
      }
      runtime.removeInterruptHandler();
      if (context.alive) {
        context.dispose();
      }
      if (runtime.alive) {
        runtime.dispose();
      }
    }
  }
}

export function disposeLoadedModEntry(entry: LoadedModEntry): void {
  entry.interrupt.deadlineMs = 0;
  for (const hookHandle of entry.hookHandles.values()) {
    if (hookHandle.alive) {
      hookHandle.dispose();
    }
  }
  if (entry.dispatchFn.alive) {
    entry.dispatchFn.dispose();
  }
  if (entry.resetRoundFn.alive) {
    entry.resetRoundFn.dispose();
  }
  if (entry.resetGuardFn.alive) {
    entry.resetGuardFn.dispose();
  }
  if (entry.runtime.alive) {
    entry.runtime.removeInterruptHandler();
  }
  if (entry.context.alive) {
    entry.context.dispose();
  }
  if (entry.runtime.alive) {
    entry.runtime.dispose();
  }
}
