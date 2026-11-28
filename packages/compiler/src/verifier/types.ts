import type {
  CampaignMissionId,
  EnemyArchetypeId,
  ExpandedPveTownId,
  FighterId,
  ModHookName,
} from '@monkeys-law/shared';
import type { CompiledMod } from '../schema.js';

// ---------------------------------------------------------------------------
// Dry-Run Verifier & Candidate Verification Types
// ---------------------------------------------------------------------------

export interface DryRunMetrics {
  readonly ticksSimulated: number;
  readonly initCpuMs: number;
  readonly maxTickCpuMs: number;
  readonly totalCommands: number;
  readonly appliedCommands: number;
  readonly rejectedCommands: number;
  readonly rejectedRatio: number;
  readonly observedEffects: number;
  readonly alivePlayers: number;
  readonly totalPlayers: number;
  readonly survivalRatio: number;
  readonly finalArenaRadius: number;
  readonly initialArenaRadius: number;
  readonly radiusRatio: number;
  readonly hooksTriggered: readonly ModHookName[];
}

export interface DryRunResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly failedHook: ModHookName | 'init' | null;
  readonly metrics: DryRunMetrics;
}

export interface DryRunVerifyOptions {
  readonly modId?: string;
  readonly wisherId?: string;
  readonly matchSeed?: number;
  readonly ticks?: number;
  readonly playerCount?: number;
  readonly maxTickCpuMs?: number;
  readonly memoryLimitBytes?: number;
  /** Dry-run world topology: PvP 4-fighter default or PvE (2 heroes + 2 minions + 1 boss + world.pve). */
  readonly mode?: 'pvp' | 'pve';
  readonly missionId?: CampaignMissionId;
  readonly bossId?: EnemyArchetypeId | string;
  readonly bossPhase?: number;
  readonly fighterIds?: readonly FighterId[];
  readonly enemyArchetypeIds?: readonly EnemyArchetypeId[];
  readonly stageStyle?: 'arena' | 'belt_scroll' | 'walkable_town';
  readonly townId?: ExpandedPveTownId;
  /**
   * When true (default), performs immediate confirmation passes if the ONLY failure
   * in pass 1 was a wall-clock CPU/timeout jitter spike (prevents host GC/OS preemption
   * flakes while still deterministically rejecting genuinely slow Mods).
   */
  readonly confirmCpuJitter?: boolean;
}

export type VerificationFailureStage = 'schema' | 'static_gate' | 'dry_run';

export type CandidateVerificationResult =
  | {
      readonly ok: true;
      readonly mod: CompiledMod;
      readonly hooks: readonly ModHookName[];
      readonly metrics: DryRunMetrics;
    }
  | {
      readonly ok: false;
      readonly stage: VerificationFailureStage;
      readonly errors: readonly string[];
      readonly failedHook: ModHookName | 'init' | null;
      readonly metrics?: DryRunMetrics;
    };
