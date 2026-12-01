import type { Worker } from 'node:worker_threads';
import type {
  BeforeAttemptResult,
  BossMutatorTelemetry,
  CompilePipelineResult,
  CompileStatus,
  CompiledMod,
  LlmProviderAdapter,
} from '@monkeys-law/compiler';
import type {
  CampaignMissionId,
  DifficultyLevel,
  EnemyArchetypeId,
  MapId,
} from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// CompileQueue Public Contracts & Internal Types
// ---------------------------------------------------------------------------

export interface WorkerEnvDiagnostics {
  readonly hasEnvLlmKey: boolean;
  readonly envKeyCount: number;
  readonly isMainThread: boolean;
}

export interface CompileQueueOptions {
  readonly workerCount?: number;
  readonly totalBudgetMs?: number;
  readonly attempt1TimeoutMs?: number;
  readonly attempt2TimeoutMs?: number;
  /** Grace window before a worker with an unacknowledged aborted job is terminated & respawned. */
  readonly orphanWatchdogMs?: number;
}

export interface EnqueueWishCompileInput {
  readonly roomId: string;
  readonly matchId: string;
  readonly round: number;
  readonly wishEpoch: string;
  readonly playerId: string;
  readonly playerName?: string;
  readonly wishText: string;
  readonly existingRuleTitles?: readonly string[];
  readonly excludeFallbackIds?: ReadonlySet<string> | readonly string[];
  readonly fallbackOnly?: boolean;
  readonly provider?: LlmProviderAdapter;
  readonly beforeAttempt?: (attempt: 1 | 2) => Promise<BeforeAttemptResult> | BeforeAttemptResult;
  readonly byokSignal?: AbortSignal;
  readonly signal?: AbortSignal;
  readonly totalBudgetMs?: number;
  readonly attempt1TimeoutMs?: number;
  readonly attempt2TimeoutMs?: number;
  readonly dryRunSeed?: number;
  /** Live fence predicate returning the room's current active wishEpoch. */
  readonly getCurrentWishEpoch?: () => string;
}

export interface EnqueueWishCompileResult {
  readonly result: CompilePipelineResult;
  readonly stale: boolean;
  readonly deduplicated: boolean;
}

export interface EnqueueBossMutatorCompileInput {
  readonly roomId: string;
  readonly matchId: string;
  readonly round: number;
  readonly epoch: string;
  readonly missionId: CampaignMissionId;
  readonly bossId: EnemyArchetypeId;
  readonly bossName: string;
  readonly chapterTitle: string;
  readonly difficulty: DifficultyLevel;
  readonly mapId: MapId;
  readonly chronicleSummary?: string;
  readonly combatTelemetry?: BossMutatorTelemetry;
  readonly customCurseWish?: string;
  readonly existingRuleTitles?: readonly string[];
  readonly excludeFallbackIds?: ReadonlySet<string> | readonly string[];
  readonly fallbackOnly?: boolean;
  readonly provider?: LlmProviderAdapter;
  readonly beforeAttempt?: (attempt: 1 | 2) => Promise<BeforeAttemptResult> | BeforeAttemptResult;
  readonly byokSignal?: AbortSignal;
  readonly signal?: AbortSignal;
  readonly totalBudgetMs?: number;
  readonly attempt1TimeoutMs?: number;
  readonly attempt2TimeoutMs?: number;
  readonly dryRunSeed?: number;
}

export interface EnqueueBossMutatorCompileResult {
  readonly status: CompileStatus;
  readonly epoch: string;
  readonly mod: CompiledMod;
  readonly fallbackId?: string;
  readonly attempts: number;
  readonly durationMs: number;
  readonly fallbackReason?: string;
  readonly errors: readonly string[];
  readonly aborted: boolean;
  readonly deduplicated: boolean;
}

export interface PendingWorkerRequest {
  readonly resolve: (value: unknown) => void;
  readonly reject: (reason: Error) => void;
  readonly cleanupAbort: () => void;
}

export interface WorkerSlot {
  worker: Worker;
  readonly pending: Map<number, PendingWorkerRequest>;
  readonly orphanedWatchdogs: Map<number, ReturnType<typeof setTimeout>>;
  draining: boolean;
}

export interface ActiveJobEntry {
  readonly roomId: string;
  readonly wishEpoch: string;
  readonly controller: AbortController;
  readonly promise: Promise<EnqueueWishCompileResult>;
}

export interface ActiveBossMutatorJobEntry {
  readonly roomId: string;
  readonly epoch: string;
  readonly controller: AbortController;
  readonly promise: Promise<EnqueueBossMutatorCompileResult>;
}

export const DEFAULT_ORPHAN_WATCHDOG_MS = 3000;

const ALLOWED_CANDIDATE_KEYS = new Set<string>([
  'title',
  'titleZh',
  'monkeyPawNote',
  'monkeyPawNoteZh',
  'category',
  'iconEmoji',
  'fairnessMode',
  'code',
]);

/**
 * Strips any unexpected properties before crossing the `worker_threads` boundary,
 * guaranteeing that ONLY untrusted Mod fields ever enter the verification Worker heap
 * (ZERO API keys / headers / room context).
 */
export function sanitizeCandidateForWorker(candidate: unknown): unknown {
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) {
    return candidate;
  }
  const source = candidate as Record<string, unknown>;
  const cleaned: Record<string, unknown> = {};
  for (const key of ALLOWED_CANDIDATE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      cleaned[key] = source[key];
    }
  }
  return cleaned;
}
