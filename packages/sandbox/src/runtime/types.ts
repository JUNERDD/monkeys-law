import {
  MAX_COMMAND_BATCH_BYTES,
  MAX_COMMANDS_PER_TICK_PER_MOD,
  MAX_STORE_BYTES,
  MOD_CPU_HARD_MS,
  MOD_HEAP_LIMIT_BYTES,
  MOD_INIT_CPU_HARD_MS,
  MOD_STACK_LIMIT_BYTES,
  STORE_CHECK_INTERVAL_TICKS,
  type ModHookName,
} from '@monkeys-law/shared';
import type {
  QuickJSContext,
  QuickJSHandle,
  QuickJSRuntime,
  QuickJSWASMModule,
} from 'quickjs-emscripten';

/**
 * In Node/V8 WebAssembly, QuickJS's C stack frames occupy BOTH the Emscripten
 * linear-memory shadow stack (guarded by `setMaxStackSize`) AND V8's native
 * call stack (~984 KB default). Capping the QuickJS shadow stack to `<= 256 KB`
 * (strictly `<= MOD_STACK_LIMIT_BYTES = 512 KB`) guarantees QuickJS always raises
 * its own recoverable `InternalError: stack overflow` BEFORE V8's native stack
 * can overflow and abort the shared WASM module.
 */
export const SAFE_WASM_MAX_STACK_BYTES = 256 * 1024;

export type QuickJsModuleProvider = Pick<QuickJSWASMModule, 'newRuntime'> & {
  getWasmMemory?: () => { readonly buffer: ArrayBufferLike };
};

export interface QuickJsModRuntimeOptions {
  /** Heap memory limit per Mod runtime in bytes (default: 8 MB). */
  readonly memoryLimitBytes?: number;
  /** Max call stack size per Mod runtime in bytes (default: 512 KB, capped to safe WASM ceiling <= 256 KB). */
  readonly maxStackSizeBytes?: number;
  /** Hard CPU interrupt budget for Mod initialization in ms (default: 10.0 ms). */
  readonly initCpuHardMs?: number;
  /** Hard CPU interrupt budget per hook dispatch in ms (default: 2.0 ms). */
  readonly hookCpuHardMs?: number;
  /** Max commands per tick per Mod (default: 64). */
  readonly maxCommandsPerTick?: number;
  /** Max UTF-8 bytes for serialized command batch per tick (default: 32 KB). */
  readonly maxBatchBytes?: number;
  /** Max store size in bytes (default: 64 KB). */
  readonly maxStoreBytes?: number;
  /** Periodic store check interval in ticks (default: 30). */
  readonly storeCheckIntervalTicks?: number;
}

export interface ResolvedRuntimeConfig {
  readonly memoryLimitBytes: number;
  readonly effectiveStackLimitBytes: number;
  readonly initCpuHardMs: number;
  readonly hookCpuHardMs: number;
  readonly maxCommandsPerTick: number;
  readonly maxBatchBytes: number;
  readonly maxStoreBytes: number;
  readonly storeCheckIntervalTicks: number;
  readonly envelopeParseOptions: {
    readonly maxCommands: number;
    readonly maxBatchBytes: number;
  };
}

export type BoundedStringReadResult =
  | {
      readonly ok: true;
      readonly value: string;
      readonly byteLength: number;
      readonly truncated: boolean;
    }
  | { readonly ok: false; readonly reason: 'NOT_STRING' | 'TOO_LARGE' | 'OOM' };

export interface InterruptState {
  deadlineMs: number;
  interrupted: boolean;
  oomExceeded: boolean;
}

export interface LoadedModEntry {
  readonly modId: string;
  readonly runtime: QuickJSRuntime;
  readonly context: QuickJSContext;
  readonly dispatchFn: QuickJSHandle;
  readonly resetRoundFn: QuickJSHandle;
  readonly resetGuardFn: QuickJSHandle;
  readonly hooks: ReadonlySet<ModHookName>;
  readonly hookHandles: ReadonlyMap<ModHookName, QuickJSHandle>;
  readonly interrupt: InterruptState;
  dispatchCount: number;
}

export function resolveRuntimeConfig(
  options: QuickJsModRuntimeOptions = {},
): ResolvedRuntimeConfig {
  const requestedStack = options.maxStackSizeBytes ?? MOD_STACK_LIMIT_BYTES;
  const maxCommandsPerTick = options.maxCommandsPerTick ?? MAX_COMMANDS_PER_TICK_PER_MOD;
  const maxBatchBytes = options.maxBatchBytes ?? MAX_COMMAND_BATCH_BYTES;
  return {
    memoryLimitBytes: options.memoryLimitBytes ?? MOD_HEAP_LIMIT_BYTES,
    effectiveStackLimitBytes: Math.max(
      64 * 1024,
      Math.min(requestedStack, SAFE_WASM_MAX_STACK_BYTES),
    ),
    initCpuHardMs: options.initCpuHardMs ?? MOD_INIT_CPU_HARD_MS,
    hookCpuHardMs: options.hookCpuHardMs ?? MOD_CPU_HARD_MS,
    maxCommandsPerTick,
    maxBatchBytes,
    maxStoreBytes: options.maxStoreBytes ?? MAX_STORE_BYTES,
    storeCheckIntervalTicks: options.storeCheckIntervalTicks ?? STORE_CHECK_INTERVAL_TICKS,
    envelopeParseOptions: {
      maxCommands: maxCommandsPerTick,
      maxBatchBytes,
    },
  };
}
