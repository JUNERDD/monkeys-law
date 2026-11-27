import type { QuickJSContext, QuickJSHandle, QuickJSRuntime } from 'quickjs-emscripten';
import type { LoadedModEntry, QuickJsModuleProvider } from './types.js';

export function getWasmMemoryByteLength(wasmModule: QuickJsModuleProvider): number {
  try {
    return wasmModule.getWasmMemory?.().buffer.byteLength ?? 0;
  } catch {
    return 0;
  }
}

export function getRuntimeMemoryUsedBytes(
  runtime: QuickJSRuntime,
  context: QuickJSContext,
): number {
  let memObj: QuickJSHandle | null = null;
  let usedHandle: QuickJSHandle | null = null;
  try {
    memObj = runtime.computeMemoryUsage();
    usedHandle = context.getProp(memObj, 'memory_used_size');
    const used = context.getNumber(usedHandle);
    return Number.isFinite(used) ? used : 0;
  } catch {
    return 0;
  } finally {
    if (usedHandle !== null && usedHandle.alive) {
      usedHandle.dispose();
    }
    if (memObj !== null && memObj.alive) {
      memObj.dispose();
    }
  }
}

export function resetGuestDispatchGuard(entry: LoadedModEntry): void {
  const prevDeadline = entry.interrupt.deadlineMs;
  const prevInterrupted = entry.interrupt.interrupted;
  const prevOom = entry.interrupt.oomExceeded;
  entry.interrupt.deadlineMs = 0;
  entry.interrupt.interrupted = false;
  entry.interrupt.oomExceeded = false;
  try {
    const res = entry.context.callFunction(entry.resetGuardFn, entry.context.undefined);
    res.dispose();
  } catch {
    // Ignore secondary errors during guard reset (e.g. exhausted runtime)
  } finally {
    entry.interrupt.deadlineMs = prevDeadline;
    entry.interrupt.interrupted = prevInterrupted;
    entry.interrupt.oomExceeded = prevOom;
  }
}
