import type { CandidateVerificationResult, DryRunVerifyOptions } from '../dryRunVerifier.js';
import { redactSecrets, type LlmProviderAdapter } from '../providers.js';
import { resolveAdapterFromBefore, runWithBudget, summarizeProviderError } from './helpers.js';
import type {
  BeforeAttemptResult,
  CompilePipelineCommonInput,
  VerifyCandidateFn,
} from './types.js';
import type { FallbackBuilder, TwoAttemptCompileOutcome } from './runner.js';

export type PreparedAttempt =
  | { readonly ok: true; readonly provider: LlmProviderAdapter; readonly budgetMs: number }
  | { readonly ok: false; readonly outcome: TwoAttemptCompileOutcome };

/**
 * Runs `beforeAttempt(1 | 2)`, checks external abort, resolves the provider adapter,
 * and validates the remaining attempt budget.
 */
export async function prepareAttemptProvider(opts: {
  readonly attempt: 1 | 2;
  readonly minBudgetMs: number;
  readonly attemptLimitMs: number;
  readonly remainingBudgetMs: () => number;
  readonly beforeAttempt?: CompilePipelineCommonInput['beforeAttempt'];
  readonly fallbackProvider: LlmProviderAdapter | undefined;
  readonly signal?: AbortSignal;
  readonly priorErrors: readonly string[];
  readonly abortMessage: string;
  readonly budgetExhaustedMessage?: string;
  readonly makeFallback: FallbackBuilder;
}): Promise<PreparedAttempt> {
  const recordedAttempts = opts.attempt - 1;
  let beforeRes: BeforeAttemptResult | undefined;
  if (opts.beforeAttempt) {
    try {
      beforeRes = await opts.beforeAttempt(opts.attempt);
    } catch (err: unknown) {
      const msg = redactSecrets(err instanceof Error ? err.message : String(err));
      return {
        ok: false,
        outcome: opts.makeFallback(recordedAttempts, `before_attempt_${opts.attempt}_error`, [
          ...opts.priorErrors,
          msg,
        ]),
      };
    }
    if (!beforeRes.ok) {
      const errs =
        opts.attempt === 1 ? [`Attempt 1 blocked: ${beforeRes.reason}`] : opts.priorErrors;
      return { ok: false, outcome: opts.makeFallback(recordedAttempts, beforeRes.reason, errs) };
    }
  }

  if (opts.signal?.aborted) {
    const errs = opts.attempt === 1 ? [opts.abortMessage] : opts.priorErrors;
    return { ok: false, outcome: opts.makeFallback(recordedAttempts, 'aborted', errs, true) };
  }

  let provider: LlmProviderAdapter | undefined;
  try {
    provider = resolveAdapterFromBefore(beforeRes, opts.fallbackProvider);
  } catch (err: unknown) {
    const info = summarizeProviderError(err);
    return {
      ok: false,
      outcome: opts.makeFallback(recordedAttempts, info.reason, [
        ...opts.priorErrors,
        info.message,
      ]),
    };
  }

  if (!provider) {
    const errs = opts.attempt === 1 ? ['No LLM provider configured'] : opts.priorErrors;
    return { ok: false, outcome: opts.makeFallback(recordedAttempts, 'no_provider', errs) };
  }

  const budgetMs = Math.min(opts.attemptLimitMs, opts.remainingBudgetMs());
  if (budgetMs < opts.minBudgetMs) {
    const errs = opts.budgetExhaustedMessage ? [opts.budgetExhaustedMessage] : opts.priorErrors;
    return { ok: false, outcome: opts.makeFallback(recordedAttempts, 'budget_exhausted', errs) };
  }

  return { ok: true, provider, budgetMs };
}

export type VerifiedAttempt =
  | { readonly ok: true; readonly result: CandidateVerificationResult }
  | { readonly ok: false; readonly outcome: TwoAttemptCompileOutcome };

/**
 * Runs `verifyCandidate(candidate, dryRunOpts, attemptSignal)` inside the remaining compile
 * budget so BOTH verification timeouts AND external aborts cancel the underlying verification.
 */
export async function runAttemptVerification(opts: {
  readonly attempt: 1 | 2;
  readonly candidate: unknown;
  readonly dryRunOpts: DryRunVerifyOptions;
  readonly verifyCandidate: VerifyCandidateFn;
  readonly remainingBudgetMs: () => number;
  readonly signal?: AbortSignal;
  readonly priorErrors: readonly string[];
  readonly makeFallback: FallbackBuilder;
}): Promise<VerifiedAttempt> {
  const verifyBudget = opts.remainingBudgetMs();
  if (verifyBudget < 20) {
    const msg =
      opts.attempt === 1
        ? 'Compile budget exhausted before Attempt 1 verification'
        : 'Budget exhausted before Attempt 2 verification';
    return {
      ok: false,
      outcome: opts.makeFallback(opts.attempt, 'budget_exhausted', [...opts.priorErrors, msg]),
    };
  }

  const verifyOutcome = await runWithBudget(
    (attemptSignal) =>
      Promise.resolve(opts.verifyCandidate(opts.candidate, opts.dryRunOpts, attemptSignal)),
    verifyBudget,
    opts.signal,
  );
  if (verifyOutcome.aborted) {
    const errs = opts.attempt === 1 ? ['Verification aborted'] : opts.priorErrors;
    return { ok: false, outcome: opts.makeFallback(opts.attempt, 'aborted', errs, true) };
  }
  if (verifyOutcome.timedOut || !verifyOutcome.ok) {
    const errMsg = verifyOutcome.timedOut
      ? `Attempt ${opts.attempt} verification timed out`
      : redactSecrets(
          verifyOutcome.error instanceof Error
            ? verifyOutcome.error.message
            : String(verifyOutcome.error),
        );
    return {
      ok: false,
      outcome: opts.makeFallback(opts.attempt, 'verify_error', [...opts.priorErrors, errMsg]),
    };
  }

  return { ok: true, result: verifyOutcome.value! };
}
