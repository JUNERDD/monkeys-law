import type { ModHookEventMap, ModHookName, SandboxExecResult } from '@monkeys-law/shared';
import type { QuickJSHandle } from 'quickjs-emscripten';
import {
  createSandboxErrorResult,
  createSandboxSuccessResult,
  parseSandboxEnvelope,
} from '../envelopeParser.js';
import { readBoundedGuestString } from './boundedString.js';
import { classifyHostCaughtError, extractSandboxError } from './errorExtractor.js';
import {
  getRuntimeMemoryUsedBytes,
  getWasmMemoryByteLength,
  resetGuestDispatchGuard,
} from './memoryGuard.js';
import type { LoadedModEntry, QuickJsModuleProvider, ResolvedRuntimeConfig } from './types.js';

export function resetModRound(
  entry: LoadedModEntry,
  config: ResolvedRuntimeConfig,
  roundIndex: number,
  matchSeed: number,
): void {
  const { context, resetRoundFn, interrupt } = entry;
  interrupt.interrupted = false;
  interrupt.deadlineMs = performance.now() + config.hookCpuHardMs;

  let roundArg: QuickJSHandle | null = null;
  let seedArg: QuickJSHandle | null = null;
  try {
    roundArg = context.newNumber(roundIndex);
    seedArg = context.newNumber(matchSeed);
    const callResult = context.callFunction(resetRoundFn, context.undefined, roundArg, seedArg);
    callResult.dispose();
  } catch {
    // Never propagate guest reset error to host loop
  } finally {
    if (roundArg !== null && roundArg.alive) {
      roundArg.dispose();
    }
    if (seedArg !== null && seedArg.alive) {
      seedArg.dispose();
    }
    interrupt.deadlineMs = 0;
    interrupt.interrupted = false;
  }
}

export function dispatchModHook<H extends ModHookName>(
  wasmModule: QuickJsModuleProvider,
  entry: LoadedModEntry,
  config: ResolvedRuntimeConfig,
  hook: H,
  worldJson: string,
  event?: ModHookEventMap[H],
): SandboxExecResult {
  if (!entry.hooks.has(hook)) {
    return createSandboxSuccessResult([], 0);
  }

  const { context, dispatchFn, interrupt, runtime } = entry;
  entry.dispatchCount += 1;
  const wasmMemBefore = getWasmMemoryByteLength(wasmModule);

  let hookArg: QuickJSHandle | null = null;
  let ownsHookArg = false;
  let worldArg: QuickJSHandle | null = null;
  let eventArg: QuickJSHandle | null = null;
  let startMs = performance.now();

  try {
    const cachedHook = entry.hookHandles.get(hook);
    if (cachedHook !== undefined && cachedHook.alive) {
      hookArg = cachedHook;
    } else {
      hookArg = context.newString(hook);
      ownsHookArg = true;
    }
    worldArg = context.newString(worldJson);
    if (event !== undefined) {
      eventArg = context.newString(JSON.stringify(event));
    }

    // Start CPU budget right at guest entry so host string marshaling doesn't eat guest budget
    startMs = performance.now();
    interrupt.interrupted = false;
    interrupt.oomExceeded = false;
    interrupt.deadlineMs = startMs + config.hookCpuHardMs;

    const callResult =
      eventArg !== null
        ? context.callFunction(dispatchFn, context.undefined, hookArg, worldArg, eventArg)
        : context.callFunction(dispatchFn, context.undefined, hookArg, worldArg);
    const cpuMs = Math.max(0, performance.now() - startMs);
    interrupt.deadlineMs = 0;

    try {
      if (callResult.error) {
        const err = extractSandboxError(context, callResult.error, interrupt);
        resetGuestDispatchGuard(entry);
        return createSandboxErrorResult(err.code, err.message, cpuMs);
      }

      // Guard against multi-chunk heap growth bypassing QuickJS when malloc_usable_size is unavailable
      const wasmMemAfter = getWasmMemoryByteLength(wasmModule);
      if (
        wasmMemAfter > wasmMemBefore ||
        cpuMs > 0.4 ||
        entry.dispatchCount % config.storeCheckIntervalTicks === 0
      ) {
        const usedBytes = getRuntimeMemoryUsedBytes(runtime, context);
        if (usedBytes > config.memoryLimitBytes) {
          return createSandboxErrorResult(
            'OOM',
            `Mod heap usage (${usedBytes} bytes) exceeded limit (${config.memoryLimitBytes} bytes).`,
            cpuMs,
          );
        }
      }

      // DEFENSIVE Host C-byte-length precheck BEFORE UTF-8 string decoding
      const rawRead = readBoundedGuestString(
        context,
        callResult.value,
        config.maxBatchBytes,
        'reject',
      );
      if (!rawRead.ok) {
        if (rawRead.reason === 'TOO_LARGE') {
          return createSandboxErrorResult(
            'BATCH_TOO_LARGE',
            `Guest output exceeded host C-byte limit (${config.maxBatchBytes} bytes).`,
            cpuMs,
          );
        }
        if (rawRead.reason === 'OOM') {
          return createSandboxErrorResult(
            'OOM',
            'Out of memory while reading guest command envelope.',
            cpuMs,
          );
        }
        return createSandboxErrorResult(
          'INVALID_ENVELOPE',
          'Guest __dispatch returned non-string value.',
          cpuMs,
        );
      }

      return parseSandboxEnvelope(rawRead.value, cpuMs, config.envelopeParseOptions);
    } finally {
      callResult.dispose();
    }
  } catch (err: unknown) {
    const cpuMs = Math.max(0, performance.now() - startMs);
    resetGuestDispatchGuard(entry);
    const classified = classifyHostCaughtError(err, interrupt);
    return createSandboxErrorResult(classified.code, classified.message, cpuMs);
  } finally {
    interrupt.deadlineMs = 0;
    interrupt.interrupted = false;
    interrupt.oomExceeded = false;
    if (ownsHookArg && hookArg !== null && hookArg.alive) {
      hookArg.dispose();
    }
    if (worldArg !== null && worldArg.alive) {
      worldArg.dispose();
    }
    if (eventArg !== null && eventArg.alive) {
      eventArg.dispose();
    }
  }
}
