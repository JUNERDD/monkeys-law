import {
  MOD_ERROR_MESSAGE_MAX_LEN,
  type SandboxError,
  type SandboxErrorCode,
} from '@monkeys-law/shared';
import type { QuickJSContext, QuickJSHandle } from 'quickjs-emscripten';
import { truncateSandboxMessage } from '../envelopeParser.js';
import { readBoundedGuestString } from './boundedString.js';
import type { InterruptState } from './types.js';

const ERROR_INSPECT_CPU_MS = 1.0;
const ERROR_MESSAGE_MAX_UTF8_BYTES = MOD_ERROR_MESSAGE_MAX_LEN * 4;
const ERROR_NAME_MAX_UTF8_BYTES = 128;

function classifyErrorFromParts(
  interrupted: boolean,
  name: string,
  message: string,
  oomDuringInspect: boolean,
): SandboxError {
  if (interrupted || (name === 'InternalError' && /interrupted/i.test(message))) {
    return {
      code: 'TIMEOUT',
      message: truncateSandboxMessage(
        message.length > 0 ? `Execution timed out (${message}).` : 'Execution timed out.',
      ),
    };
  }
  const combined = name.length > 0 && message.length > 0 ? `${name}: ${message}` : name || message;
  if (oomDuringInspect || /out of memory/i.test(combined)) {
    return {
      code: 'OOM',
      message: truncateSandboxMessage(
        combined.length > 0 ? combined : 'InternalError: out of memory',
      ),
    };
  }
  if (
    /stack overflow/i.test(combined) ||
    /maximum call stack/i.test(combined) ||
    (name === 'RangeError' && /stack/i.test(message))
  ) {
    return {
      code: 'STACK_OVERFLOW',
      message: truncateSandboxMessage(
        combined.length > 0 ? combined : 'RangeError: stack overflow',
      ),
    };
  }
  return {
    code: 'RUNTIME_ERROR',
    message: truncateSandboxMessage(
      combined.length > 0 ? combined : 'Uncaught guest runtime error.',
    ),
  };
}

function readSafeErrorProperty(
  context: QuickJSContext,
  objHandle: QuickJSHandle,
  prop: string,
  maxBytes: number,
  interrupt: InterruptState,
): { readonly value: string; readonly oom: boolean } {
  const prevDeadline = interrupt.deadlineMs;
  const prevInterrupted = interrupt.interrupted;
  interrupt.interrupted = false;
  interrupt.deadlineMs = performance.now() + ERROR_INSPECT_CPU_MS;
  let propHandle: QuickJSHandle | null = null;
  try {
    propHandle = context.getProp(objHandle, prop);
    if (context.typeof(propHandle) !== 'string') {
      return { value: '', oom: false };
    }
    const read = readBoundedGuestString(context, propHandle, maxBytes, 'truncate');
    if (!read.ok) {
      return { value: '', oom: read.reason === 'OOM' };
    }
    return { value: read.value, oom: false };
  } catch {
    return { value: '', oom: false };
  } finally {
    if (propHandle !== null && propHandle.alive) {
      propHandle.dispose();
    }
    interrupt.deadlineMs = prevDeadline;
    interrupt.interrupted = prevInterrupted;
  }
}

export function extractSandboxError(
  context: QuickJSContext,
  errHandle: QuickJSHandle,
  interrupt: InterruptState,
): SandboxError {
  if (interrupt.oomExceeded) {
    return classifyErrorFromParts(false, 'InternalError', 'out of memory', true);
  }
  if (interrupt.interrupted) {
    return classifyErrorFromParts(true, 'InternalError', 'interrupted', false);
  }

  const errType = context.typeof(errHandle);
  if (errType === 'string') {
    const read = readBoundedGuestString(
      context,
      errHandle,
      ERROR_MESSAGE_MAX_UTF8_BYTES,
      'truncate',
    );
    if (!read.ok) {
      return classifyErrorFromParts(false, '', '', read.reason === 'OOM');
    }
    return classifyErrorFromParts(false, '', read.value, false);
  }

  if (errType === 'object') {
    const nameProp = readSafeErrorProperty(
      context,
      errHandle,
      'name',
      ERROR_NAME_MAX_UTF8_BYTES,
      interrupt,
    );
    const msgProp = readSafeErrorProperty(
      context,
      errHandle,
      'message',
      ERROR_MESSAGE_MAX_UTF8_BYTES,
      interrupt,
    );
    return classifyErrorFromParts(
      false,
      nameProp.value,
      msgProp.value,
      nameProp.oom || msgProp.oom,
    );
  }

  if (errType === 'number') {
    return classifyErrorFromParts(false, 'Error', String(context.getNumber(errHandle)), false);
  }

  return classifyErrorFromParts(false, 'Error', `Guest threw ${errType} value.`, false);
}

export function classifyHostCaughtError(
  err: unknown,
  interrupt?: InterruptState,
): { readonly code: SandboxErrorCode; readonly message: string } {
  const message = err instanceof Error ? err.message : String(err);
  if (interrupt?.oomExceeded) {
    return { code: 'OOM', message };
  }
  if (interrupt?.interrupted) {
    return { code: 'TIMEOUT', message };
  }
  const code: SandboxErrorCode = /stack/i.test(message)
    ? 'STACK_OVERFLOW'
    : /memory/i.test(message)
      ? 'OOM'
      : 'RUNTIME_ERROR';
  return { code, message };
}
