import {
  MAX_COMMAND_BATCH_BYTES,
  MAX_COMMANDS_PER_TICK_PER_MOD,
  MOD_COMMAND_TYPES,
  MOD_ERROR_MESSAGE_MAX_LEN,
  type ModCommand,
  type SandboxErrorCode,
  type SandboxExecResult,
} from '@monkeys-law/shared';
import { isPlainRecord, validateCommandPayload } from './envelope/commandValidator.js';

const VALID_COMMAND_TYPE_SET: ReadonlySet<string> = new Set<string>(MOD_COMMAND_TYPES);
const EMPTY_COMMANDS: readonly ModCommand[] = Object.freeze([]);
const EMPTY_ENVELOPE_JSON = '{"cmds":[]}';

/**
 * Cleanly truncates any Guest or Host error message to `<= maxLen` characters
 * (default `MOD_ERROR_MESSAGE_MAX_LEN = 512`), replacing newlines/controls to
 * keep log lines bounded and safe.
 */
export function truncateSandboxMessage(
  message: string,
  maxLen: number = MOD_ERROR_MESSAGE_MAX_LEN,
): string {
  if (maxLen <= 0) {
    return '';
  }
  if (message.length <= maxLen) {
    return message;
  }
  if (maxLen <= 3) {
    return message.slice(0, maxLen);
  }
  return `${message.slice(0, maxLen - 3)}...`;
}

export function createSandboxErrorResult(
  code: SandboxErrorCode,
  message: string,
  cpuMs: number,
): SandboxExecResult {
  return {
    ok: false,
    commands: [],
    cpuMs,
    error: {
      code,
      message: truncateSandboxMessage(message),
    },
    timedOut: code === 'TIMEOUT',
    oom: code === 'OOM',
    batchTooLarge: code === 'BATCH_TOO_LARGE',
    storeTooLarge: code === 'STORE_TOO_LARGE',
  };
}

export function createSandboxSuccessResult(
  commands: readonly ModCommand[],
  cpuMs: number,
): SandboxExecResult {
  return {
    ok: true,
    commands,
    cpuMs,
    timedOut: false,
    oom: false,
    batchTooLarge: false,
    storeTooLarge: false,
  };
}

/**
 * Parses and validates the Host-side JSON envelope returned by Guest `__dispatch`
 * into a canonical `SandboxExecResult`.
 *
 * Maps Guest sentinels (`BATCH_TOO_LARGE`, `STORE_TOO_LARGE`), rejects malformed
 * envelopes (`INVALID_ENVELOPE`), enforces the per-tick command count/byte ceiling,
 * and truncates all error messages to `<= 512` characters.
 */
export function parseSandboxEnvelope(
  rawJson: string,
  cpuMs: number,
  options?: {
    readonly maxCommands?: number;
    readonly maxBatchBytes?: number;
  },
): SandboxExecResult {
  const maxCommands = options?.maxCommands ?? MAX_COMMANDS_PER_TICK_PER_MOD;
  const maxBatchBytes = options?.maxBatchBytes ?? MAX_COMMAND_BATCH_BYTES;

  if (typeof rawJson !== 'string') {
    return createSandboxErrorResult(
      'INVALID_ENVELOPE',
      'Guest returned non-string envelope.',
      cpuMs,
    );
  }

  if (rawJson === EMPTY_ENVELOPE_JSON && maxBatchBytes >= EMPTY_ENVELOPE_JSON.length) {
    return createSandboxSuccessResult(EMPTY_COMMANDS, cpuMs);
  }

  if (
    rawJson.length > maxBatchBytes ||
    (rawJson.length * 3 > maxBatchBytes && Buffer.byteLength(rawJson, 'utf8') > maxBatchBytes)
  ) {
    return createSandboxErrorResult(
      'BATCH_TOO_LARGE',
      `Command batch exceeded byte limit (${maxBatchBytes} bytes).`,
      cpuMs,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : String(err);
    return createSandboxErrorResult(
      'INVALID_ENVELOPE',
      `Malformed guest envelope JSON: ${detail}`,
      cpuMs,
    );
  }

  if (!isPlainRecord(parsed)) {
    return createSandboxErrorResult(
      'INVALID_ENVELOPE',
      'Guest envelope must be a JSON object.',
      cpuMs,
    );
  }

  if ('__err' in parsed) {
    const errSentinel = parsed['__err'];
    const detail = typeof parsed['message'] === 'string' ? parsed['message'] : undefined;
    if (errSentinel === 'BATCH_TOO_LARGE') {
      return createSandboxErrorResult(
        'BATCH_TOO_LARGE',
        detail ??
          `Command batch exceeded per-tick limit (max ${maxCommands} commands or ${maxBatchBytes} bytes).`,
        cpuMs,
      );
    }
    if (errSentinel === 'STORE_TOO_LARGE') {
      return createSandboxErrorResult(
        'STORE_TOO_LARGE',
        detail ?? 'Mod store exceeded 64 KB or contained non-serializable data.',
        cpuMs,
      );
    }
    return createSandboxErrorResult(
      'INVALID_ENVELOPE',
      detail ?? `Unknown guest sentinel error: ${String(errSentinel)}`,
      cpuMs,
    );
  }

  const rawCmds = parsed['cmds'];
  if (!Array.isArray(rawCmds)) {
    return createSandboxErrorResult(
      'INVALID_ENVELOPE',
      'Guest envelope missing valid "cmds" array.',
      cpuMs,
    );
  }

  if (rawCmds.length > maxCommands) {
    return createSandboxErrorResult(
      'BATCH_TOO_LARGE',
      `Command batch exceeded maximum command count (${rawCmds.length} > ${maxCommands}).`,
      cpuMs,
    );
  }

  if (rawCmds.length === 0) {
    return createSandboxSuccessResult(EMPTY_COMMANDS, cpuMs);
  }

  const validated: ModCommand[] = [];
  for (let i = 0; i < rawCmds.length; i++) {
    const item = rawCmds[i];
    if (!isPlainRecord(item) || typeof item['type'] !== 'string') {
      return createSandboxErrorResult(
        'INVALID_ENVELOPE',
        `Malformed command at index ${i}: expected object with string "type".`,
        cpuMs,
      );
    }
    if (!VALID_COMMAND_TYPE_SET.has(item['type'])) {
      return createSandboxErrorResult(
        'INVALID_ENVELOPE',
        `Unknown command type "${item['type']}" at index ${i}.`,
        cpuMs,
      );
    }
    const validationErr = validateCommandPayload(item, i);
    if (validationErr !== null) {
      return createSandboxErrorResult('INVALID_ENVELOPE', validationErr, cpuMs);
    }
    validated.push(item as unknown as ModCommand);
  }

  return createSandboxSuccessResult(validated, cpuMs);
}
