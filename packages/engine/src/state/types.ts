import type {
  ActiveRuleSlot,
  AgentControlMode,
  AllTownNpcId,
  CampaignMissionId,
  CampaignRelicId,
  ConservedEpochState,
  CrossroadsEncounterId,
  DifficultyLevel,
  EasterEggId,
  EnemyArchetypeId,
  FighterId,
  ForgedPveGear,
  GamePhase,
  HeroPveProgress,
  InteractTownPropMessage,
  LlmStatusSummary,
  MainChapterId,
  MatchAward,
  ModRuntimePort,
  OracleProphecySnapshot,
  PackedCrossroadsResolution,
  PackedPveBountyProgress,
  PveBountyId,
  PveCurioOfferId,
  PveShopItemKind,
  PveStatKey,
  PveTownBuffId,
  RoomConfig,
  RoomConfigPatch,
  RoomStatePayload,
  RoundSummary,
  RuleCardMeta,
  RuleDeckEntry,
  RuleDeckSnapshot,
  RuleEvictReason,
  SensoryEvent,
  ServerSnapshot,
  SideQuestId,
  SketchCommitPayload,
  SketchVectorDef,
  SkipStageCutsceneMessage,
  StoryDialogueLine,
  TownMoveIntentMessage,
  WishSlotStatus,
} from '@monkeys-law/shared';
import type { BreakerTripEvent } from '../sim/circuitBreaker.js';
import type { StepResult } from '../sim/step.js';
import type { PlayerState } from '../sim/world.js';

export * from './agentStateTypes.js';

export type {
  ActiveRuleSlot,
  AllTownNpcId,
  CampaignMissionId,
  CampaignRelicId,
  ConservedEpochState,
  FighterId,
  GamePhase,
  InteractTownPropMessage,
  LlmStatusSummary,
  MatchAward,
  ModRuntimePort,
  OracleProphecySnapshot,
  PveBountyId,
  PveCurioOfferId,
  PveShopItemKind,
  PveStatKey,
  PveTownBuffId,
  RoomConfig,
  RoomConfigPatch,
  RoomStatePayload,
  RoundSummary,
  RuleDeckEntry,
  RuleDeckSnapshot,
  SensoryEvent,
  SketchCommitPayload,
  SkipStageCutsceneMessage,
  TownMoveIntentMessage,
  WishSlotStatus,
};

export interface CompiledRuleInput {
  readonly meta: RuleCardMeta;
  readonly code: string;
}

export interface AddPlayerOptions {
  readonly id: string;
  readonly name: string;
  readonly isBot?: boolean;
  readonly isAgent?: boolean;
  readonly agentControlMode?: AgentControlMode;
  readonly graceExempt?: boolean;
  readonly reconnectToken?: string;
  readonly color?: string;
  readonly fighterId?: FighterId;
}

export interface AddPlayerResult {
  readonly ok: boolean;
  readonly player?: PlayerState;
  readonly reason?: 'ROOM_FULL' | 'DUPLICATE_ID';
}

export interface SubmitWishResult {
  readonly ok: boolean;
  readonly wishEpoch: string;
  readonly sanitizedText?: string;
  readonly reason?:
    | 'INVALID_PHASE'
    | 'STALE_EPOCH'
    | 'NOT_A_WISHER'
    | 'WISH_ALREADY_SUBMITTED'
    | 'EMPTY_WISH';
}

export interface DeliverCompiledWishResult {
  readonly accepted: boolean;
  readonly reason?: 'STALE_EPOCH' | 'INVALID_PHASE' | 'UNKNOWN_SLOT';
}

export type AbortMatchResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'UNAUTHORIZED' | 'INVALID_PHASE' };

export interface PveActionResult {
  readonly ok: boolean;
  readonly reason?:
    | 'INVALID_MODE'
    | 'INVALID_PHASE'
    | 'UNAUTHORIZED'
    | 'INVALID_RELIC'
    | 'INVALID_MISSION'
    | 'ALREADY_PICKED'
    | 'INVALID_NODE'
    | 'LOCKED_NODE'
    | 'NO_STAT_POINTS'
    | 'STAT_MAXED'
    | 'INVALID_LOADOUT'
    | 'INSUFFICIENT_GOLD'
    | 'INVALID_ITEM'
    | 'INVENTORY_FULL'
    | 'INVALID_BARGAIN'
    | 'ALREADY_FORGING';
}

export interface CampaignProgressSyncInput {
  readonly completedChapters: readonly MainChapterId[];
  readonly completedSideQuests: readonly SideQuestId[];
  readonly discoveredSecrets: readonly EasterEggId[];
  readonly schemaVersion?: number;
  readonly partyGold?: number;
  readonly unlockedNodeIds?: readonly string[];
  readonly completedNodeIds?: readonly string[];
  readonly heroProgress?: HeroPveProgress;
  readonly forgedGear?: readonly ForgedPveGear[];
  readonly talkedNpcIds?: readonly AllTownNpcId[];
  readonly activeTownBuff?: PveTownBuffId;
  readonly activeBounties?: readonly PackedPveBountyProgress[];
  readonly completedBountyIds?: readonly PveBountyId[];
  readonly purchasedCurioIds?: readonly PveCurioOfferId[];
  readonly epochState?: ConservedEpochState;
  readonly profileId?: string;
}

export interface DynamicStoryBriefingInput {
  readonly source: 'gemini' | 'fallback';
  readonly lines: readonly StoryDialogueLine[];
}

export interface PveCombatTelemetry {
  readonly bossHpPct: number;
  readonly maxCombo: number;
  readonly rangedHitRatio: number;
  readonly heroesDownedCount: number;
}

export interface CrossroadsResolutionInput {
  readonly resolution: PackedCrossroadsResolution;
  readonly compiledMutator?: CompiledRuleInput;
  readonly potionsDelta?: number;
  readonly tonicsDelta?: number;
}

export interface BossBanterInput {
  readonly bossActorId: string;
  readonly text: string;
  readonly textZh: string;
  readonly tone?: 'taunt' | 'panic' | 'chronicler' | 'paradox' | 'awakening';
  readonly source: 'gemini' | 'fallback';
}

export type MatchSideEffect =
  | {
      readonly type: 'PHASE_CHANGED';
      readonly from: GamePhase;
      readonly to: GamePhase;
      readonly round: number;
    }
  | {
      readonly type: 'WISH_PHASE_STARTED';
      readonly wishEpoch: string;
      readonly slots: readonly WishSlotStatus[];
    }
  | {
      readonly type: 'WISH_LOCKED';
      readonly wishEpoch: string;
      readonly playerId: string;
      readonly playerName: string;
      readonly isBot: boolean;
      readonly text: string;
    }
  | {
      readonly type: 'WISH_PROGRESS';
      readonly wishEpoch: string;
      readonly slots: readonly WishSlotStatus[];
    }
  | {
      readonly type: 'COMPILE_BUDGET_EXPIRED';
      readonly wishEpoch: string;
      readonly pendingPlayerIds: readonly string[];
    }
  | {
      readonly type: 'RULE_REVEAL';
      readonly round: number;
      readonly cards: readonly ActiveRuleSlot[];
      readonly evictedRuleIds: readonly string[];
    }
  | {
      readonly type: 'RULE_EVICTED';
      readonly ruleId: string;
      readonly slotIndex: number;
      readonly reason: RuleEvictReason;
      readonly title: string;
      readonly titleZh?: string;
      readonly monkeyPawNote?: string;
      readonly monkeyPawNoteZh?: string;
    }
  | {
      readonly type: 'HOST_MIGRATED';
      readonly previousHostId: string;
      readonly newHostId: string | null;
    }
  | {
      readonly type: 'PLAYER_REMOVED';
      readonly playerId: string;
      readonly reason: 'disconnect_grace_expired' | 'left';
    }
  | {
      readonly type: 'BREAKER_TRIPPED';
      readonly event: BreakerTripEvent;
    }
  | {
      readonly type: 'PVE_WAVE_ADVANCED';
    }
  | {
      readonly type: 'PVE_STORY_BRIEFING_REQUESTED';
      readonly missionId: CampaignMissionId;
      readonly chapterNumber: number;
      readonly difficulty: DifficultyLevel;
      readonly squadNames: readonly string[];
      readonly squadFighters: readonly FighterId[];
      readonly activeRelicIds: readonly CampaignRelicId[];
      readonly chronicleSummary?: string;
      readonly combatTelemetry?: PveCombatTelemetry;
      readonly epoch: string;
    }
  | {
      readonly type: 'PVE_ORACLE_TRIGGERED';
      readonly missionId: CampaignMissionId;
      readonly difficulty: DifficultyLevel;
      readonly squadNames: readonly string[];
      readonly squadFighters: readonly FighterId[];
      readonly discoveredSecrets: readonly EasterEggId[];
      readonly epoch: string;
    }
  | {
      readonly type: 'PVE_BOSS_MUTATOR_REQUESTED';
      readonly missionId: CampaignMissionId;
      readonly bossId: EnemyArchetypeId;
      readonly bossName: string;
      readonly difficulty: DifficultyLevel;
      readonly round: number;
      readonly chronicleSummary?: string;
      readonly combatTelemetry?: PveCombatTelemetry;
      readonly epoch: string;
    }
  | {
      readonly type: 'PVE_CROSSROADS_BARGAIN_REQUESTED';
      readonly nodeId: string;
      readonly encounterId: CrossroadsEncounterId;
      readonly choiceId?: string;
      readonly customWishText?: string;
      readonly difficulty: DifficultyLevel;
      readonly partyGold: number;
      readonly squadNames: readonly string[];
      readonly squadFighters: readonly FighterId[];
      readonly chronicleSummary?: string;
      readonly epoch: string;
    }
  | {
      readonly type: 'PVE_BOSS_BANTER_REQUESTED';
      readonly missionId: CampaignMissionId;
      readonly bossId: EnemyArchetypeId;
      readonly bossActorId: string;
      readonly bossName: string;
      readonly trigger: 'intro' | 'enrage' | 'high_combo' | 'hero_down';
      readonly bossHpPct: number;
      readonly chronicleSummary?: string;
      readonly epoch: string;
    }
  | {
      readonly type: 'SKETCH_DEFINED';
      readonly sketch: SketchVectorDef;
      readonly peelX?: number;
      readonly peelY?: number;
    };

export interface MatchTickResult {
  readonly snapshot: ServerSnapshot;
  readonly step: StepResult;
  readonly phaseChanged: boolean;
  readonly previousPhase: GamePhase;
  readonly currentPhase: GamePhase;
  readonly roomStateChanged: boolean;
  readonly sideEffects: readonly MatchSideEffect[];
}

export interface MatchMachineOptions {
  readonly roomId?: string;
  readonly roomCode?: string;
  readonly matchSeed?: number;
  readonly config?: Partial<RoomConfig>;
  readonly modRuntime?: ModRuntimePort;
  readonly roomCpuBudgetMs?: number;
  readonly fallbackRuleProvider?: (
    wishEpoch: string,
    playerId: string,
    index: number,
  ) => CompiledRuleInput | null;
}
