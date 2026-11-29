import type { ModHookName } from '@monkeys-law/shared';
import type { FallbackCard } from '../fallbackDeck.js';
import {
  ProviderRequestError,
  createLlmProviderAdapter,
  redactSecrets,
  type LlmProviderAdapter,
  type LlmProviderResponse,
} from '../providers.js';
import { runStaticGate } from '../staticGate.js';
import type { BeforeAttemptResult } from './types.js';

// ---------------------------------------------------------------------------
// Internal Compile Pipeline Helpers
// ---------------------------------------------------------------------------

const fallbackHooks = new WeakMap<
  FallbackCard,
  { readonly code: string; readonly hooks: readonly ModHookName[] }
>();

export function extractFallbackHooks(card: FallbackCard): readonly ModHookName[] {
  const code = card.code;
  const cached = fallbackHooks.get(card);
  if (cached?.code === code) return cached.hooks.slice();

  const result = runStaticGate(code);
  if (!result.ok) return ['onRoundStart'];
  fallbackHooks.set(card, { code, hooks: result.hooks });
  return result.hooks.slice();
}

export function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed);
  return match?.[1] !== undefined ? match[1].trim() : trimmed;
}

export function parseProviderJsonPayload(
  response: LlmProviderResponse,
):
  | { readonly ok: true; readonly candidate: unknown }
  | { readonly ok: false; readonly error: string } {
  if (response.parsedJson !== undefined) {
    return { ok: true, candidate: response.parsedJson };
  }
  const cleaned = stripJsonFences(response.rawText);
  if (cleaned.length === 0) {
    return { ok: false, error: 'LLM returned empty JSON output' };
  }
  try {
    return { ok: true, candidate: JSON.parse(cleaned) };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Invalid JSON output from LLM: ${msg}` };
  }
}

export interface BoundedRaceOutcome<T> {
  readonly ok: boolean;
  readonly value?: T;
  readonly error?: unknown;
  readonly timedOut: boolean;
  readonly aborted: boolean;
}

/**
 * Races an async operation against both a hard timeout AND an external `AbortSignal`,
 * cleaning up timers/listeners cleanly and suppressing late unhandled rejections.
 */
export async function runWithBudget<T>(
  work: (attemptSignal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<BoundedRaceOutcome<T>> {
  if (externalSignal?.aborted) {
    return { ok: false, timedOut: false, aborted: true };
  }
  if (timeoutMs <= 0) {
    return { ok: false, timedOut: true, aborted: false };
  }

  const controller = new AbortController();
  let settled = false;
  let timedOut = false;
  let aborted = false;

  return await new Promise<BoundedRaceOutcome<T>>((resolve) => {
    const finish = (outcome: BoundedRaceOutcome<T>): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onAbort);
      resolve(outcome);
    };

    const onAbort = (): void => {
      aborted = true;
      controller.abort();
      finish({ ok: false, timedOut: false, aborted: true });
    };

    externalSignal?.addEventListener('abort', onAbort, { once: true });

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
      finish({ ok: false, timedOut: true, aborted: false });
    }, timeoutMs);

    let promise: Promise<T>;
    try {
      promise = work(controller.signal);
    } catch (syncErr: unknown) {
      finish({ ok: false, error: syncErr, timedOut, aborted });
      return;
    }

    promise.then(
      (value) => finish({ ok: true, value, timedOut: false, aborted: false }),
      (error: unknown) => finish({ ok: false, error, timedOut, aborted }),
    );
  });
}

export function resolveAdapterFromBefore(
  beforeRes: BeforeAttemptResult | undefined,
  fallbackAdapter: LlmProviderAdapter | undefined,
): LlmProviderAdapter | undefined {
  if (beforeRes && beforeRes.ok) {
    if (beforeRes.provider) {
      return beforeRes.provider;
    }
    if (beforeRes.credentials) {
      return createLlmProviderAdapter(beforeRes.credentials);
    }
  }
  return fallbackAdapter;
}

export function summarizeProviderError(err: unknown): {
  readonly reason: string;
  readonly message: string;
  readonly selfHealEligible: boolean;
} {
  if (err instanceof ProviderRequestError) {
    const reason =
      err.kind === 'HTTP_ERROR' && err.httpStatus !== undefined
        ? `http_${err.httpStatus}`
        : err.kind.toLowerCase();
    return {
      reason,
      message: err.message,
      selfHealEligible: err.selfHealEligible,
    };
  }
  const msg = redactSecrets(err instanceof Error ? err.message : String(err));
  return {
    reason: 'provider_error',
    message: msg,
    selfHealEligible: false,
  };
}
