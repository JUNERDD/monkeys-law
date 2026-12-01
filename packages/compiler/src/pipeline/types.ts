import type {
  CampaignMissionId,
  DifficultyLevel,
  EnemyArchetypeId,
  MapId,
  ModHookName,
} from '@monkeys-law/shared';
import type { CandidateVerificationResult, DryRunVerifyOptions } from '../dryRunVerifier.js';
import type { BossMutatorTelemetry } from '../prompts.js';
import type { LlmProviderAdapter, ProviderAdapterConfig } from '../providers.js';
import type { CompiledMod } from '../schema.js';

// ---------------------------------------------------------------------------
// Compile Pipeline Public Types (Wish + Boss Chaos Mutator)
// ---------------------------------------------------------------------------

export type CompileStatus = 'compiled' | 'healed' | 'fallback';

export type BeforeAttemptResult =
  | {
      readonly ok: true;
      readonly provider?: LlmProviderAdapter;
      readonly credentials?: ProviderAdapterConfig;
    }
  | {
      readonly ok: false;
      readonly reason: string;
    };

export type VerifyCandidateFn = (
  candidate: unknown,
  options?: DryRunVerifyOptions,
  signal?: AbortSignal,
) => Promise<CandidateVerificationResult> | CandidateVerificationResult;

export interface CompilePipelineCommonInput {
  readonly round?: number;
  readonly existingRuleTitles?: readonly string[];
  readonly fallbackSeedKey?: string;
  readonly excludeFallbackIds?: ReadonlySet<string> | readonly string[];
  /** When true, skips LLM calls completely and returns a deterministic pre-verified fallback card. */
  readonly fallbackOnly?: boolean;
  /** Default provider adapter (may be supplied or refreshed dynamically by `beforeAttempt`). */
  readonly provider?: LlmProviderAdapter;
  /**
   * Optional verification hook. Defaults to in-process `verifyCompiledModCandidate`.
   * `apps/server` passes its isolated zero-key `worker_threads` compileWorker bridge here.
   * Receives `attemptSignal` (aborted on BOTH verification budget timeout AND external signal abort).
   */
  readonly verifyCandidate?: VerifyCandidateFn;
  /**
   * Pre-flight hook invoked BEFORE Attempt 1 and BEFORE Attempt 2 so `apps/server`
   * can re-verify BYOK key liveness or reserve a `BEGIN IMMEDIATE` quota slot.
   */
  readonly beforeAttempt?: (attempt: 1 | 2) => Promise<BeforeAttemptResult> | BeforeAttemptResult;
  readonly signal?: AbortSignal;
  /** Hard total compile budget in ms (defaults to `COMPILE_TOTAL_BUDGET_MS` = 8000ms). */
  readonly totalBudgetMs?: number;
  /** Attempt 1 timeout in ms (defaults to `COMPILE_ATTEMPT1_TIMEOUT_MS` = 4500ms). */
  readonly attempt1TimeoutMs?: number;
  /** Attempt 2 timeout in ms (defaults to `COMPILE_ATTEMPT2_TIMEOUT_MS` = 3000ms). */
  readonly attempt2TimeoutMs?: number;
  readonly dryRunSeed?: number;
}

export interface CompilePipelineInput extends CompilePipelineCommonInput {
  readonly wishText: string;
  readonly wisherId: string;
  readonly wisherName?: string;
  readonly wishEpoch: string;
}

export interface CompilePipelineResult {
  readonly status: CompileStatus;
  readonly wishEpoch: string;
  readonly mod: CompiledMod;
  readonly fallbackId?: string;
  readonly hooks: readonly ModHookName[];
  readonly attempts: number;
  readonly durationMs: number;
  readonly fallbackReason?: string;
  readonly errors: readonly string[];
  readonly aborted: boolean;
}

export interface CompileBossMutatorInput extends CompilePipelineCommonInput {
  readonly epoch: string;
  readonly missionId?: CampaignMissionId;
  readonly bossId: EnemyArchetypeId | string;
  readonly bossName: string;
  readonly chapterTitle: string;
  readonly difficulty: DifficultyLevel;
  readonly mapId: MapId;
  readonly chronicleSummary?: string;
  readonly combatTelemetry?: BossMutatorTelemetry;
  readonly customCurseWish?: string;
}

export interface CompileBossMutatorResult {
  readonly status: CompileStatus;
  readonly epoch: string;
  readonly mod: CompiledMod;
  readonly fallbackId?: string;
  readonly hooks: readonly ModHookName[];
  readonly attempts: number;
  readonly durationMs: number;
  readonly fallbackReason?: string;
  readonly errors: readonly string[];
  readonly aborted: boolean;
}
