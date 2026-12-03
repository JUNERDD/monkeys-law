import {
  compileBossMutator,
  compileWish,
  isWishEpochCurrent,
  type CandidateVerificationResult,
  type CompilePipelineResult,
  type DryRunVerifyOptions,
  type StaticGateResult,
} from '@monkeys-law/compiler';
import { COMPILE_TOTAL_BUDGET_MS } from '@monkeys-law/shared';
import { createLinkedJobController } from './queue/signalHelpers.js';
import type {
  ActiveBossMutatorJobEntry,
  ActiveJobEntry,
  CompileQueueOptions as BaseCompileQueueOptions,
  EnqueueBossMutatorCompileInput,
  EnqueueBossMutatorCompileResult,
  EnqueueWishCompileInput,
  EnqueueWishCompileResult,
  WorkerEnvDiagnostics,
} from './queue/types.js';
import { CompileWorkerPool } from './queue/workerPool.js';

export interface CompileQueueOptions extends BaseCompileQueueOptions {
  /** Optional explicit worker module URL for bundled host runtimes. */
  readonly compileWorkerUrl?: URL;
}

export type {
  EnqueueBossMutatorCompileInput,
  EnqueueBossMutatorCompileResult,
  EnqueueWishCompileInput,
  EnqueueWishCompileResult,
  WorkerEnvDiagnostics,
} from './queue/types.js';

function resolveCompileWorkerUrl(override?: URL): URL {
  if (override) {
    return override;
  }
  const isTsSource = import.meta.url.endsWith('.ts');
  const isMjsBundle = import.meta.url.endsWith('.mjs');
  const fileName = isTsSource
    ? './compileWorker.ts'
    : isMjsBundle
      ? './compileWorker.mjs'
      : './compileWorker.js';
  return new URL(fileName, import.meta.url);
}

/**
 * Coordinates main-thread LLM compile jobs (`compileWish` & `compileBossMutator` from
 * `@monkeys-law/compiler`), zero-key `{ env: {} }` worker verification (`CompileWorkerPool`),
 * per-job idempotency maps, and room/epoch AbortController cancellation.
 */
export class CompileQueue {
  private readonly pool: CompileWorkerPool;
  private readonly defaultTotalBudgetMs: number;
  private readonly defaultAttempt1TimeoutMs: number | undefined;
  private readonly defaultAttempt2TimeoutMs: number | undefined;

  /** Idempotency map keyed by `${roomId}:${matchId}:${round}:${playerId}` */
  private readonly activeJobs = new Map<string, ActiveJobEntry>();
  private readonly completedResults = new Map<string, CompilePipelineResult>();
  private readonly activeBossJobs = new Map<string, ActiveBossMutatorJobEntry>();
  private disposed = false;

  constructor(options: CompileQueueOptions = {}) {
    this.pool = new CompileWorkerPool({
      workerUrl: resolveCompileWorkerUrl(options.compileWorkerUrl),
      ...(options.workerCount !== undefined ? { workerCount: options.workerCount } : {}),
      ...(options.orphanWatchdogMs !== undefined
        ? { orphanWatchdogMs: options.orphanWatchdogMs }
        : {}),
    });
    this.defaultTotalBudgetMs = options.totalBudgetMs ?? COMPILE_TOTAL_BUDGET_MS;
    this.defaultAttempt1TimeoutMs = options.attempt1TimeoutMs;
    this.defaultAttempt2TimeoutMs = options.attempt2TimeoutMs;
  }

  getWorkerHealthStats(): {
    readonly activeSlots: number;
    readonly totalRespawns: number;
    readonly totalWatchdogRecycles: number;
  } {
    return this.pool.getHealthStats();
  }

  /**
   * Delegates pure candidate verification (Zod + staticGate + 20-tick QuickJS Dry-Run)
   * to the isolated zero-key `compileWorker` thread.
   */
  verifyCandidate(
    candidate: unknown,
    options?: DryRunVerifyOptions,
    signal?: AbortSignal,
  ): Promise<CandidateVerificationResult> {
    return this.pool.verifyCandidate(candidate, options, signal);
  }

  /**
   * Runs `staticGate` inside the isolated `compileWorker` (used when loading `?deck=<id>` snapshots).
   */
  checkStaticGate(code: string, signal?: AbortSignal): Promise<StaticGateResult> {
    return this.pool.checkStaticGate(code, signal);
  }

  /**
   * Inspects worker thread environment isolation (verifies `hasEnvLlmKey === false` for `T-TOK-02`).
   */
  inspectWorkerEnv(): Promise<WorkerEnvDiagnostics> {
    return this.pool.inspectWorkerEnv();
  }

  /**
   * Executes async PvP wish compilation via `@monkeys-law/compiler`'s shared `compileWish`
   * pipeline while enforcing worker-thread verification, `(roomId, matchId, round, playerId)`
   * idempotency, epoch fencing, and attempt-level verification AbortSignal propagation (B2).
   */
  enqueueWishCompile(input: EnqueueWishCompileInput): Promise<EnqueueWishCompileResult> {
    const idempotencyKey = `${input.roomId}:${input.matchId}:${input.round}:${input.playerId}`;

    const existingActive = this.activeJobs.get(idempotencyKey);
    if (existingActive) {
      return existingActive.promise.then((res) => ({ ...res, deduplicated: true }));
    }

    const existingCompleted = this.completedResults.get(idempotencyKey);
    if (existingCompleted) {
      const currentEpoch = input.getCurrentWishEpoch?.() ?? input.wishEpoch;
      return Promise.resolve({
        result: existingCompleted,
        stale: !isWishEpochCurrent(input.wishEpoch, currentEpoch),
        deduplicated: true,
      });
    }

    const { controller: jobController, cleanup } = createLinkedJobController(
      input.byokSignal,
      input.signal,
    );

    const runPromise = (async (): Promise<EnqueueWishCompileResult> => {
      try {
        const result = await compileWish({
          wishText: input.wishText,
          wisherId: input.playerId,
          ...(input.playerName !== undefined ? { wisherName: input.playerName } : {}),
          round: input.round,
          ...(input.existingRuleTitles ? { existingRuleTitles: input.existingRuleTitles } : {}),
          wishEpoch: input.wishEpoch,
          fallbackSeedKey: `${input.roomId}:${input.wishEpoch}:${input.playerId}`,
          ...(input.excludeFallbackIds ? { excludeFallbackIds: input.excludeFallbackIds } : {}),
          ...(input.fallbackOnly !== undefined ? { fallbackOnly: input.fallbackOnly } : {}),
          ...(input.provider ? { provider: input.provider } : {}),
          ...(input.beforeAttempt ? { beforeAttempt: input.beforeAttempt } : {}),
          verifyCandidate: (candidate, opts, attemptSignal) =>
            this.verifyCandidate(candidate, opts, attemptSignal ?? jobController.signal),
          signal: jobController.signal,
          totalBudgetMs: input.totalBudgetMs ?? this.defaultTotalBudgetMs,
          ...(input.attempt1TimeoutMs !== undefined || this.defaultAttempt1TimeoutMs !== undefined
            ? { attempt1TimeoutMs: input.attempt1TimeoutMs ?? this.defaultAttempt1TimeoutMs }
            : {}),
          ...(input.attempt2TimeoutMs !== undefined || this.defaultAttempt2TimeoutMs !== undefined
            ? { attempt2TimeoutMs: input.attempt2TimeoutMs ?? this.defaultAttempt2TimeoutMs }
            : {}),
          ...(input.dryRunSeed !== undefined ? { dryRunSeed: input.dryRunSeed } : {}),
        });

        if (!result.aborted) {
          this.completedResults.set(idempotencyKey, result);
          if (this.completedResults.size > 512) {
            const firstKey = this.completedResults.keys().next().value;
            if (firstKey !== undefined) {
              this.completedResults.delete(firstKey);
            }
          }
        }

        const currentEpoch = input.getCurrentWishEpoch?.() ?? input.wishEpoch;
        const stale = !isWishEpochCurrent(input.wishEpoch, currentEpoch);
        return { result, stale, deduplicated: false };
      } finally {
        cleanup();
        this.activeJobs.delete(idempotencyKey);
      }
    })();

    this.activeJobs.set(idempotencyKey, {
      roomId: input.roomId,
      wishEpoch: input.wishEpoch,
      controller: jobController,
      promise: runPromise,
    });

    return runPromise;
  }

  /**
   * Executes difficulty-scaled PvE Boss Chaos Mutator compilation via `@monkeys-law/compiler`'s
   * shared `compileBossMutator` pipeline while forwarding `attemptSignal` into isolated worker
   * verification so timeouts arm orphan watchdogs and recycle wedged worker slots (B2/F6).
   */
  enqueueBossMutatorCompile(
    input: EnqueueBossMutatorCompileInput,
  ): Promise<EnqueueBossMutatorCompileResult> {
    const idempotencyKey = `boss:${input.roomId}:${input.epoch}`;
    const existingActive = this.activeBossJobs.get(idempotencyKey);
    if (existingActive) {
      return existingActive.promise.then((res) => ({ ...res, deduplicated: true }));
    }

    const { controller: jobController, cleanup } = createLinkedJobController(
      input.byokSignal,
      input.signal,
    );

    const runPromise = (async (): Promise<EnqueueBossMutatorCompileResult> => {
      try {
        const compiled = await compileBossMutator({
          epoch: input.epoch,
          round: input.round,
          missionId: input.missionId,
          bossId: input.bossId,
          bossName: input.bossName,
          chapterTitle: input.chapterTitle,
          difficulty: input.difficulty,
          mapId: input.mapId,
          ...(input.chronicleSummary ? { chronicleSummary: input.chronicleSummary } : {}),
          ...(input.combatTelemetry ? { combatTelemetry: input.combatTelemetry } : {}),
          ...(input.customCurseWish ? { customCurseWish: input.customCurseWish } : {}),
          fallbackSeedKey: `${input.roomId}:${input.epoch}`,
          ...(input.existingRuleTitles ? { existingRuleTitles: input.existingRuleTitles } : {}),
          ...(input.excludeFallbackIds ? { excludeFallbackIds: input.excludeFallbackIds } : {}),
          ...(input.fallbackOnly !== undefined ? { fallbackOnly: input.fallbackOnly } : {}),
          ...(input.provider ? { provider: input.provider } : {}),
          ...(input.beforeAttempt ? { beforeAttempt: input.beforeAttempt } : {}),
          verifyCandidate: (candidate, opts, attemptSignal) =>
            this.verifyCandidate(candidate, opts, attemptSignal ?? jobController.signal),
          signal: jobController.signal,
          totalBudgetMs: input.totalBudgetMs ?? this.defaultTotalBudgetMs,
          ...(input.attempt1TimeoutMs !== undefined || this.defaultAttempt1TimeoutMs !== undefined
            ? { attempt1TimeoutMs: input.attempt1TimeoutMs ?? this.defaultAttempt1TimeoutMs }
            : {}),
          ...(input.attempt2TimeoutMs !== undefined || this.defaultAttempt2TimeoutMs !== undefined
            ? { attempt2TimeoutMs: input.attempt2TimeoutMs ?? this.defaultAttempt2TimeoutMs }
            : {}),
          ...(input.dryRunSeed !== undefined ? { dryRunSeed: input.dryRunSeed } : {}),
        });

        return {
          status: compiled.status,
          epoch: compiled.epoch,
          mod: compiled.mod,
          ...(compiled.fallbackId !== undefined ? { fallbackId: compiled.fallbackId } : {}),
          attempts: compiled.attempts,
          durationMs: compiled.durationMs,
          ...(compiled.fallbackReason !== undefined
            ? { fallbackReason: compiled.fallbackReason }
            : {}),
          errors: compiled.errors,
          aborted: compiled.aborted,
          deduplicated: false,
        };
      } finally {
        cleanup();
        this.activeBossJobs.delete(idempotencyKey);
      }
    })();

    this.activeBossJobs.set(idempotencyKey, {
      roomId: input.roomId,
      epoch: input.epoch,
      controller: jobController,
      promise: runPromise,
    });

    return runPromise;
  }

  abortRoomBossJobs(roomId: string, reason = 'pve_transition'): void {
    for (const entry of this.activeBossJobs.values()) {
      if (entry.roomId === roomId) {
        entry.controller.abort(new Error(reason));
      }
    }
  }

  abortEpochJobs(roomId: string, wishEpoch: string, reason = 'epoch_expired'): void {
    for (const entry of this.activeJobs.values()) {
      if (entry.roomId === roomId && entry.wishEpoch === wishEpoch) {
        entry.controller.abort(new Error(reason));
      }
    }
    for (const entry of this.activeBossJobs.values()) {
      if (entry.roomId === roomId && entry.epoch === wishEpoch) {
        entry.controller.abort(new Error(reason));
      }
    }
  }

  abortRoomJobs(roomId: string, reason = 'room_closed'): void {
    for (const entry of this.activeJobs.values()) {
      if (entry.roomId === roomId) {
        entry.controller.abort(new Error(reason));
      }
    }
    for (const entry of this.activeBossJobs.values()) {
      if (entry.roomId === roomId) {
        entry.controller.abort(new Error(reason));
      }
    }
    const prefix = `${roomId}:`;
    for (const key of this.completedResults.keys()) {
      if (key.startsWith(prefix)) {
        this.completedResults.delete(key);
      }
    }
  }

  async dispose(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    for (const entry of this.activeJobs.values()) {
      entry.controller.abort(new Error('server_shutdown'));
    }
    this.activeJobs.clear();
    for (const entry of this.activeBossJobs.values()) {
      entry.controller.abort(new Error('server_shutdown'));
    }
    this.activeBossJobs.clear();
    this.completedResults.clear();

    await this.pool.dispose();
  }
}
