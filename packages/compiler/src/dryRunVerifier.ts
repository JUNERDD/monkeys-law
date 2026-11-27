import { parseAndSanitizeCompiledMod } from './schema.js';
import { runStaticGate } from './staticGate.js';
import { executeDryRunOnce } from './verifier/executeDryRun.js';
import type {
  CandidateVerificationResult,
  DryRunResult,
  DryRunVerifyOptions,
} from './verifier/types.js';
import { ensureQuickJsWarmedUp } from './verifier/worldHarness.js';

export type {
  CandidateVerificationResult,
  DryRunMetrics,
  DryRunResult,
  DryRunVerifyOptions,
  VerificationFailureStage,
} from './verifier/types.js';

const MAX_CPU_JITTER_CONFIRMATIONS = 4;

/**
 * Executes a candidate Mod inside an ephemeral `QuickJsModRuntime` + real
 * `@monkeys-law/engine` side-view arena simulation (`4` fighters on `crownhold_keep`)
 * for 20 ticks covering all 8 runtime hooks.
 */
export async function runDryRunVerifier(
  code: string,
  options: DryRunVerifyOptions = {},
): Promise<DryRunResult> {
  await ensureQuickJsWarmedUp();

  const maxConfirmations = options.confirmCpuJitter === false ? 0 : MAX_CPU_JITTER_CONFIRMATIONS;
  let lastAttempt = await executeDryRunOnce(code, options);
  if (lastAttempt.result.ok) {
    return lastAttempt.result;
  }

  for (let retry = 0; retry < maxConfirmations && lastAttempt.cpuOnlyFailure; retry++) {
    // Brief escalating backoff (15ms..60ms) lets transient OS thread-preemption / parallel
    // worker GC contention clear while preserving the strict 2.0ms MOD_CPU_HARD_MS runtime cap.
    await new Promise<void>((resolve) => setTimeout(resolve, 15 * (retry + 1)));
    lastAttempt = await executeDryRunOnce(code, options);
    if (lastAttempt.result.ok) {
      return lastAttempt.result;
    }
  }

  return lastAttempt.result;
}

/**
 * Pure, zero-network, zero-API-key verification entry point called by
 * `apps/server`'s isolated `worker_threads` `compileWorker.ts` on untrusted `{ code, meta }`.
 *
 * Runs in strict sequence:
 * 1. Zod schema validation + plain-text metadata sanitization (`parseAndSanitizeCompiledMod`)
 * 2. Acorn AST security gate (`runStaticGate`)
 * 3. Real 20-tick arena engine + ephemeral QuickJS dry-run (`runDryRunVerifier`)
 */
export async function verifyCompiledModCandidate(
  candidate: unknown,
  options: DryRunVerifyOptions = {},
): Promise<CandidateVerificationResult> {
  const parsed = parseAndSanitizeCompiledMod(candidate);
  if (!parsed.ok) {
    return {
      ok: false,
      stage: 'schema',
      errors: parsed.errors,
      failedHook: null,
    };
  }

  const staticRes = runStaticGate(parsed.mod.code);
  if (!staticRes.ok) {
    return {
      ok: false,
      stage: 'static_gate',
      errors: staticRes.errors,
      failedHook: null,
    };
  }

  const dryRunRes = await runDryRunVerifier(parsed.mod.code, options);
  if (!dryRunRes.ok) {
    return {
      ok: false,
      stage: 'dry_run',
      errors: dryRunRes.errors,
      failedHook: dryRunRes.failedHook,
      metrics: dryRunRes.metrics,
    };
  }

  return {
    ok: true,
    mod: parsed.mod,
    hooks: staticRes.hooks,
    metrics: dryRunRes.metrics,
  };
}
