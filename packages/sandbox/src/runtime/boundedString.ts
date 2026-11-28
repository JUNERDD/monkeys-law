import type { QuickJSContext, QuickJSHandle } from 'quickjs-emscripten';
import type { BoundedStringReadResult } from './types.js';

const EMPTY_CMDS_JSON = '{"cmds":[]}';
const EMPTY_CMDS_BYTES = [123, 34, 99, 109, 100, 115, 34, 58, 91, 93, 125] as const;
const EMPTY_CMDS_READ_RESULT: BoundedStringReadResult = Object.freeze({
  ok: true,
  value: EMPTY_CMDS_JSON,
  byteLength: EMPTY_CMDS_BYTES.length,
  truncated: false,
});

function isEmptyCmdsEnvelope(heap: Uint8Array, ptr: number, byteLength: number): boolean {
  if (byteLength !== EMPTY_CMDS_BYTES.length) {
    return false;
  }
  for (let i = 0; i < EMPTY_CMDS_BYTES.length; i++) {
    if (heap[ptr + i] !== EMPTY_CMDS_BYTES[i]) {
      return false;
    }
  }
  return true;
}

interface QuickJsContextFfiInternals {
  readonly ctx: { readonly value: number };
  readonly ffi: {
    QTS_GetString(ctx: number, value: number): number;
    QTS_FreeCString(ctx: number, ptr: number): void;
  };
  readonly module: {
    readonly HEAPU8: Uint8Array;
    UTF8ToString(ptr: number, maxBytesToRead?: number): string;
  };
}

function getContextInternals(context: QuickJSContext): QuickJsContextFfiInternals | null {
  const candidate = context as unknown as Partial<QuickJsContextFfiInternals>;
  if (
    candidate.ctx &&
    typeof candidate.ctx.value === 'number' &&
    candidate.ffi &&
    typeof candidate.ffi.QTS_GetString === 'function' &&
    typeof candidate.ffi.QTS_FreeCString === 'function' &&
    candidate.module &&
    candidate.module.HEAPU8 instanceof Uint8Array &&
    typeof candidate.module.UTF8ToString === 'function'
  ) {
    return candidate as QuickJsContextFfiInternals;
  }
  return null;
}

/**
 * Adjusts a byte cut offset backward by at most 3 bytes so UTF-8 decoding never
 * slices through the middle of a multi-byte sequence.
 */
function alignUtf8TruncationBoundary(heap: Uint8Array, ptr: number, maxBytes: number): number {
  let len = maxBytes;
  if (len <= 0) {
    return 0;
  }
  // If the byte right after our slice is a UTF-8 continuation byte (10xxxxxx),
  // step back to the start of the incomplete multi-byte character.
  const nextByte = heap[ptr + len];
  if (nextByte !== undefined && (nextByte & 0xc0) === 0x80) {
    let steps = 0;
    while (len > 0 && steps < 4) {
      len -= 1;
      steps += 1;
      const b = heap[ptr + len];
      if (b !== undefined && (b & 0xc0) !== 0x80) {
        break;
      }
    }
  }
  return len;
}

/**
 * Defensively inspects a QuickJS string handle's C UTF-8 byte length inside
 * WASM linear memory BEFORE calling UTF-8 decoding into a Node.js string.
 *
 * - In `'reject'` mode: immediately returns `{ ok: false, reason: 'TOO_LARGE' }`
 *   when the C-string exceeds `maxBytes`, allocating ZERO Node string memory.
 * - In `'truncate'` mode: decodes at most `maxBytes` UTF-8 bytes cleanly.
 */
export function readBoundedGuestString(
  context: QuickJSContext,
  handle: QuickJSHandle,
  maxBytes: number,
  mode: 'reject' | 'truncate',
): BoundedStringReadResult {
  if (context.typeof(handle) !== 'string') {
    return { ok: false, reason: 'NOT_STRING' };
  }

  const internals = getContextInternals(context);
  if (internals !== null) {
    const ctxPtr = internals.ctx.value;
    const cstrPtr = internals.ffi.QTS_GetString(ctxPtr, handle.value);
    if (cstrPtr === 0) {
      return { ok: false, reason: 'OOM' };
    }

    try {
      // Read HEAPU8 fresh after QTS_GetString in case WASM memory grew.
      const heap = internals.module.HEAPU8;
      const scanLimit = Math.min(heap.length, cstrPtr + maxBytes + 1);
      let byteLength = -1;
      for (let i = cstrPtr; i < scanLimit; i++) {
        if (heap[i] === 0) {
          byteLength = i - cstrPtr;
          break;
        }
      }

      if (byteLength === -1) {
        if (mode === 'reject') {
          return { ok: false, reason: 'TOO_LARGE' };
        }
        const safeLen = alignUtf8TruncationBoundary(heap, cstrPtr, maxBytes);
        const partial = internals.module.UTF8ToString(cstrPtr, safeLen);
        return { ok: true, value: partial, byteLength: safeLen, truncated: true };
      }

      if (isEmptyCmdsEnvelope(heap, cstrPtr, byteLength)) {
        return EMPTY_CMDS_READ_RESULT;
      }

      const decoded = internals.module.UTF8ToString(cstrPtr, byteLength);
      return { ok: true, value: decoded, byteLength, truncated: false };
    } finally {
      internals.ffi.QTS_FreeCString(ctxPtr, cstrPtr);
    }
  }

  // Defensive fallback if internal FFI layout ever changes
  const lenHandle = context.getProp(handle, 'length');
  let utf16Len = 0;
  try {
    utf16Len = context.getNumber(lenHandle);
  } finally {
    lenHandle.dispose();
  }
  if (!Number.isFinite(utf16Len) || utf16Len > maxBytes) {
    if (mode === 'reject') {
      return { ok: false, reason: 'TOO_LARGE' };
    }
  }
  const full = context.getString(handle);
  const fullBytes = Buffer.byteLength(full, 'utf8');
  if (fullBytes > maxBytes) {
    if (mode === 'reject') {
      return { ok: false, reason: 'TOO_LARGE' };
    }
    return {
      ok: true,
      value: full.slice(0, maxBytes),
      byteLength: maxBytes,
      truncated: true,
    };
  }
  return { ok: true, value: full, byteLength: fullBytes, truncated: false };
}
