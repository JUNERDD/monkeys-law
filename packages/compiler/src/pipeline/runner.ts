import { randomUUID } from 'node:crypto';
import {
  COMPILE_ATTEMPT1_TIMEOUT_MS,
  COMPILE_ATTEMPT2_TIMEOUT_MS,
  COMPILE_TOTAL_BUDGET_MS,
  type ModHookName,
} from '@monkeys-law/shared';
import { verifyCompiledModCandidate, type DryRunVerifyOptions } from '../dryRunVerifier.js';
import { buildSelfHealPrompt } from '../prompts.js';
import { redactSecrets, type LlmTaskTier } from '../providers.js';
import type { CompiledMod } from '../schema.js';
import { prepareAttemptProvider, runAttemptVerification } from './attemptSteps.js';
import { parseProviderJsonPayload, runWithBudget, summarizeProviderError } from './helpers.js';
import type { CompilePipelineCommonInput, CompileStatus, VerifyCandidateFn } from './types.js';

// ---------------------------------------------------------------------------
// Shared 2-Attempt Self-Heal & Budget State Machine
// ---------------------------------------------------------------------------

export interface SelectedFallbackMod {
  readonly fallbackId: string;
  readonly mod: CompiledMod;
  readonly hooks: readonly ModHookName[];
}

export interface TwoAttemptCompileParams {
  readonly common: CompilePipelineCommonInput;
  readonly systemPrompt: string;
  readonly buildUserPrompt: () => string;
  readonly dryRunOpts: DryRunVerifyOptions;
  readonly selectFallback: () => SelectedFallbackMod;
  readonly abortLabelPrefix: string;
  /** Optional Gemini task tier for Attempt 1 (defaults to `'forge'`). */
  readonly attempt1TaskTier?: LlmTaskTier;
  /** Optional Gemini task tier for Attempt 2 self-heal (defaults to `'apex_forge'`). */
  readonly attempt2TaskTier?: LlmTaskTier;
}

export interface TwoAttemptCompileOutcome {
  readonly status: CompileStatus;
  readonly mod: CompiledMod;
  readonly fallbackId?: string;
  readonly hooks: readonly ModHookName[];
  readonly attempts: number;
  readonly durationMs: number;
  readonly fallbackReason?: string;
  readonly errors: readonly string[];
  readonly aborted: boolean;
}

export type FallbackBuilder = (
  attempts: number,
  fallbackReason: string,
  errors?: readonly string[],
  aborted?: boolean,
) => TwoAttemptCompileOutcome;

/**
 * Shared 2-attempt LLM compile + verification + single self-heal state machine powering
 * both `compileWish` and `compileBossMutator`.
 *
 * Strict invariants:
 * - NEVER throws unhandled; always returns a verified Mod or deterministic fallback card.
 * - ONLY triggers Attempt 2 self-heal after HTTP `200 OK` JSON/Zod/staticGate/dryRun failure.
 * - Forwards `attemptSignal` (linked to BOTH per-attempt verification timeout AND external
 *   cancellation) into `verifyCandidate` on BOTH Attempt 1 and Attempt 2.
 */
export async function runTwoAttemptCompilePipeline(
  params: TwoAttemptCompileParams,
): Promise<TwoAttemptCompileOutcome> {
  const { common } = params;
  const startedAt = performance.now();
  const totalBudgetMs = Math.max(100, common.totalBudgetMs ?? COMPILE_TOTAL_BUDGET_MS);
  const attempt1LimitMs = Math.max(50, common.attempt1TimeoutMs ?? COMPILE_ATTEMPT1_TIMEOUT_MS);
  const attempt2LimitMs = Math.max(50, common.attempt2TimeoutMs ?? COMPILE_ATTEMPT2_TIMEOUT_MS);
  const verifyCandidate: VerifyCandidateFn = common.verifyCandidate ?? verifyCompiledModCandidate;

  const makeFallback: FallbackBuilder = (
    attempts,
    fallbackReason,
    errors = [],
    aborted = false,
  ) => {
    const selected = params.selectFallback();
    return {
      status: 'fallback',
      mod: selected.mod,
      fallbackId: selected.fallbackId,
      hooks: selected.hooks,
      attempts,
      durationMs: Math.max(0, performance.now() - startedAt),
      fallbackReason,
      errors,
      aborted,
    };
  };

  const remainingBudgetMs = (): number => totalBudgetMs - (performance.now() - startedAt);

  try {
    if (common.signal?.aborted) {
      return makeFallback(0, 'aborted', [`${params.abortLabelPrefix} aborted before start`], true);
    }
    if (common.fallbackOnly) {
      return makeFallback(0, 'fallback_only');
    }

    const userPrompt = params.buildUserPrompt();
    const sessionId = randomUUID();

    // Attempt 1 (<= 4.5s)
    const prep1 = await prepareAttemptProvider({
      attempt: 1,
      minBudgetMs: 20,
      attemptLimitMs: attempt1LimitMs,
      remainingBudgetMs,
      beforeAttempt: common.beforeAttempt,
      fallbackProvider: common.provider,
      signal: common.signal,
      priorErrors: [],
      abortMessage: `${params.abortLabelPrefix} aborted before Attempt 1`,
      budgetExhaustedMessage: 'Total compile budget exhausted before Attempt 1',
      makeFallback,
    });
    if (!prep1.ok) {
      return prep1.outcome;
    }

    const attempt1Outcome = await runWithBudget(
      (attemptSignal) =>
        prep1.provider.generateJson({
          systemPrompt: params.systemPrompt,
          userPrompt,
          timeoutMs: prep1.budgetMs,
          signal: attemptSignal,
          sessionId,
          taskTier: params.attempt1TaskTier ?? 'forge',
        }),
      prep1.budgetMs,
      common.signal,
    );

    if (attempt1Outcome.aborted) {
      return makeFallback(1, 'aborted', ['Attempt 1 aborted'], true);
    }
    if (attempt1Outcome.timedOut) {
      return makeFallback(1, 'attempt_1_timeout', ['Attempt 1 timed out']);
    }

    let attempt1RawText = '';
    let attempt1Errors: readonly string[] = [];
    let attempt1FailedHook: ModHookName | 'init' | null = null;

    if (!attempt1Outcome.ok) {
      const info = summarizeProviderError(attempt1Outcome.error);
      if (!info.selfHealEligible) {
        return makeFallback(1, info.reason, [info.message]);
      }
      attempt1Errors = [info.message];
    } else {
      const response1 = attempt1Outcome.value!;
      attempt1RawText = response1.rawText;
      const parsed1 = parseProviderJsonPayload(response1);
      if (!parsed1.ok) {
        attempt1Errors = [parsed1.error];
      } else {
        const verified1 = await runAttemptVerification({
          attempt: 1,
          candidate: parsed1.candidate,
          dryRunOpts: params.dryRunOpts,
          verifyCandidate,
          remainingBudgetMs,
          signal: common.signal,
          priorErrors: [],
          makeFallback,
        });
        if (!verified1.ok) {
          return verified1.outcome;
        }
        if (verified1.result.ok) {
          return {
            status: 'compiled',
            mod: verified1.result.mod,
            hooks: verified1.result.hooks,
            attempts: 1,
            durationMs: Math.max(0, performance.now() - startedAt),
            errors: [],
            aborted: false,
          };
        }
        attempt1Errors = verified1.result.errors;
        attempt1FailedHook = verified1.result.failedHook;
      }
    }

    // Attempt 2: Single Self-Heal Retry (ONLY after HTTP 200 OK validation failure!)
    if (common.signal?.aborted) {
      return makeFallback(1, 'aborted', attempt1Errors, true);
    }
    if (remainingBudgetMs() < 50) {
      return makeFallback(1, 'budget_exhausted', attempt1Errors);
    }

    const prep2 = await prepareAttemptProvider({
      attempt: 2,
      minBudgetMs: 50,
      attemptLimitMs: attempt2LimitMs,
      remainingBudgetMs,
      beforeAttempt: common.beforeAttempt,
      fallbackProvider: prep1.provider,
      signal: common.signal,
      priorErrors: attempt1Errors,
      abortMessage: `${params.abortLabelPrefix} aborted before Attempt 2`,
      makeFallback,
    });
    if (!prep2.ok) {
      return prep2.outcome;
    }

    const healPrompt = buildSelfHealPrompt({
      originalWishPrompt: userPrompt,
      previousOutput: attempt1RawText,
      errors: attempt1Errors,
      failedHook: attempt1FailedHook,
    });

    const attempt2Outcome = await runWithBudget(
      (attemptSignal) =>
        prep2.provider.generateJson({
          systemPrompt: params.systemPrompt,
          userPrompt: healPrompt,
          timeoutMs: prep2.budgetMs,
          signal: attemptSignal,
          sessionId,
          taskTier: params.attempt2TaskTier ?? 'apex_forge',
        }),
      prep2.budgetMs,
      common.signal,
    );

    if (attempt2Outcome.aborted) {
      return makeFallback(2, 'aborted', attempt1Errors, true);
    }
    if (attempt2Outcome.timedOut) {
      return makeFallback(2, 'attempt_2_timeout', [...attempt1Errors, 'Attempt 2 timed out']);
    }
    if (!attempt2Outcome.ok) {
      const info = summarizeProviderError(attempt2Outcome.error);
      return makeFallback(2, info.reason, [...attempt1Errors, info.message]);
    }

    const parsed2 = parseProviderJsonPayload(attempt2Outcome.value!);
    if (!parsed2.ok) {
      return makeFallback(2, 'attempt_2_invalid_json', [...attempt1Errors, parsed2.error]);
    }

    const verified2 = await runAttemptVerification({
      attempt: 2,
      candidate: parsed2.candidate,
      dryRunOpts: params.dryRunOpts,
      verifyCandidate,
      remainingBudgetMs,
      signal: common.signal,
      priorErrors: attempt1Errors,
      makeFallback,
    });
    if (!verified2.ok) {
      return verified2.outcome;
    }
    if (verified2.result.ok) {
      return {
        status: 'healed',
        mod: verified2.result.mod,
        hooks: verified2.result.hooks,
        attempts: 2,
        durationMs: Math.max(0, performance.now() - startedAt),
        errors: [],
        aborted: false,
      };
    }

    return makeFallback(2, `attempt_2_${verified2.result.stage}_failed`, verified2.result.errors);
  } catch (unexpectedErr: unknown) {
    const msg = redactSecrets(
      unexpectedErr instanceof Error ? unexpectedErr.message : String(unexpectedErr),
    );
    return makeFallback(0, 'unexpected_error', [msg]);
  }
}
