import type {
  AllTownNpcId,
  CampaignMissionId,
  CampaignRelicId,
  CombatantRole,
  ConservedEpochState,
  CrossroadsWaveTwist,
  DifficultyLevel,
  DmBossAggression,
  DmMatchOutcome,
  DmSpawnPackId,
  EasterEggId,
  EnemyArchetypeId,
  FighterId,
  ForgedPveGear,
  HeroPveProgress,
  MainChapterId,
  OracleProphecySnapshot,
  PackedCrossroadsState,
  PackedPveBountyProgress,
  PveBountyId,
  PveCurioOfferId,
  PveEncounterKind,
  PveRoadAction,
  PveScrollBounds,
  PveSideObjectiveKind,
  PveTownBuffId,
  PveTownId,
  PveWorldMapNodeId,
  SideQuestId,
  SquadRelicBonuses,
  StageBeatMode,
  StageTransformKind,
  StoryDialogueLine,
  TownCycleLayer,
  TownInteractivePropKind,
  TownNpcIdlePose,
} from '@monkeys-law/shared';

export interface PveActiveCutsceneRuntime {
  readonly scriptId: string;
  readonly mode: StageBeatMode;
  elapsedTicks: number;
  readonly totalTicks: number;
  readonly skippable: boolean;
  nextCueIdx: number;
  activeTransformKind: StageTransformKind | null;
  transformEndTick: number;
}

export interface WalkableTownNpcRuntime {
  readonly npcId: AllTownNpcId;
  x: number;
  z: number;
  waypointIdx: number;
  facing: -1 | 1;
  dwellTicks: number;
  readonly idlePose: TownNpcIdlePose;
}

export interface WalkableTownDummyTracker {
  hits: number;
  totalDamage: number;
  comboCount: number;
  lastHitTick: number;
  windowStartTick: number;
  dps: number;
}

export interface WalkableTownPropInteraction {
  readonly propId: string;
  readonly kind: TownInteractivePropKind;
  readonly serviceKind: string;
  readonly tick: number;
}

export interface WalkableTownRuntimeState {
  readonly townId: PveTownId;
  readonly cycleLayer: TownCycleLayer;
  readonly gravityMult: number;
  readonly npcs: WalkableTownNpcRuntime[];
  readonly moveIntents: Record<
    string,
    { targetX: number; targetZ: number; pendingPropId?: string }
  >;
  readonly dummyTrackers: Record<string, WalkableTownDummyTracker>;
  inkWallPeelCount: number;
  readonly inspectedSealAlcoves: string[];
  lastPropInteraction: WalkableTownPropInteraction | null;
}

export interface PvePendingSpawn {
  readonly archetypeId: EnemyArchetypeId;
  readonly role: CombatantRole;
  readonly side: -1 | 0 | 1;
  delayRemainingSec: number;
  readonly mirrorFighterId?: FighterId;
  readonly customName?: string;
  readonly spawnMinX?: number;
  readonly spawnMaxX?: number;
  readonly spawnZ?: number;
}

export interface PveSideObjectiveRuntime {
  readonly id: string;
  readonly kind: PveSideObjectiveKind;
  readonly waveIndex: number;
  readonly title: string;
  readonly titleZh: string;
  progress: number;
  readonly target: number;
  status: 'active' | 'completed' | 'failed';
  elapsedSec: number;
  readonly timeLimitSec?: number;
  readonly bonusUltCharge: number;
  waveHeroStockLosses: number;
}

export type PveBossBanterTrigger = 'intro' | 'enrage' | 'high_combo' | 'hero_down';

export interface PveDmCurseWindowRuntime {
  readonly epoch: string;
  readonly bossId: EnemyArchetypeId;
  readonly bossName: string;
  readonly difficulty: DifficultyLevel;
  readonly round: number;
  remainingTicks: number;
  status: 'open' | 'compiling' | 'resolved' | 'timed_out';
}

export interface PveDmBossDirectiveRuntime {
  readonly focusHeroId: string | null;
  readonly focusHeroSlot: string | null;
  readonly aggression: DmBossAggression;
  readonly appliedAtTick: number;
}

export interface PveDmRuntimeState {
  active: boolean;
  dmParticipantId: string | null;
  duelSingleChapter: boolean;
  threat: number;
  readonly maxThreat: number;
  packCooldownTicks: Record<DmSpawnPackId, number>;
  eventCooldownTicks: number;
  bossDirectiveCooldownTicks: number;
  bossDirective: PveDmBossDirectiveRuntime | null;
  curseUsedThisChapter: boolean;
  curseWindow: PveDmCurseWindowRuntime | null;
  packsSpawnedCount: number;
  eventsTriggeredCount: number;
  matchOutcome: DmMatchOutcome;
}

export interface PveRuntimeSideEffect {
  readonly type:
    | 'PVE_ORACLE_TRIGGERED'
    | 'PVE_BOSS_MUTATOR_REQUESTED'
    | 'PVE_BOSS_BANTER_REQUESTED'
    | 'PVE_DM_THREAT_READY';
  readonly bossId?: EnemyArchetypeId;
  readonly bossActorId?: string;
  readonly bossName?: string;
  readonly trigger?: PveBossBanterTrigger;
  readonly bossHpPct?: number;
  readonly dmCurseWishText?: string;
  readonly epoch?: string;
  readonly dmThreat?: number;
}

export interface PveWorldRuntimeState {
  missionId: CampaignMissionId;
  isSideQuest: boolean;
  chapterNumber: number;
  chapterTitle: string;
  chapterTitleZh: string;
  waveIndex: number;
  totalWaves: number;
  waveElapsedSec: number;
  waveKind: PveEncounterKind;
  waveObjectiveLabel: string;
  waveObjectiveLabelZh: string;
  waveObjectiveProgress: number;
  waveObjectiveTarget: number;
  waveTimeLeftSec: number | null;
  waveFocusX?: number;
  waveFocusY?: number;
  waveFocusZ: number | null;
  waveRoadAction: PveRoadAction | null;
  waveWeaponRain: boolean;
  waveWeaponRainTimer: number;
  beaconIntegrity: number;
  beaconX: number;
  beaconY: number;
  beaconZoneId: string | null;
  corruptedCrystalIds: string[];
  pendingSpawns: PvePendingSpawn[];
  enemiesDefeatedTotal: number;
  enemiesDefeatedInWave: number;
  nextEnemySeq: number;
  sideObjective: PveSideObjectiveRuntime | null;
  dialogueLines: StoryDialogueLine[];
  dialogueIndex: number;
  storySource: 'gemini' | 'fallback';
  activeRelicIds: CampaignRelicId[];
  relicBonuses: SquadRelicBonuses;
  relicChoices: CampaignRelicId[];
  relicPickedId: CampaignRelicId | null;
  completedChapters: MainChapterId[];
  completedSideQuests: SideQuestId[];
  unlockedSideQuestId: SideQuestId | null;
  discoveredSecrets: EasterEggId[];
  trueEndingUnlocked: boolean;
  campaignElapsedSec: number;
  nextMissionId: CampaignMissionId | null;
  returnChapterAfterSideQuest: MainChapterId | null;
  oracleProphecy: OracleProphecySnapshot | null;
  arcadeTriadBroken: string[];
  goldenPawTriggered: boolean;
  arcadeGhostTriggered: boolean;
  tearoomTriggered: boolean;
  oracleTriggered: boolean;
  mercyCourierId: string | null;
  mercyCourierDamaged: boolean;
  mercyCourierTimerSec: number;
  mercyCourierAllied: boolean;
  mercyCourierDropTimerSec: number;
  bossMutatorRequestedCount: number;
  awakenedPhase3Triggered: boolean;
  waveClearedThisTick: boolean;
  allHeroesWipedThisTick: boolean;
  // 2.5D Belt-Scroll, Walkable Sanctuary Town, World Map, RPG Progression & Crossroads Runtime
  stageStyle: 'arena' | 'belt_scroll' | 'walkable_town';
  scrollBounds: PveScrollBounds | null;
  scrollStageWidth: number;
  scrollZoneIndex: number;
  scrollZoneActive: boolean;
  scrollZoneClearedFlags: boolean[];
  scrollZoneElapsedSec: number;
  scrollZoneTriggeredReinforcements: boolean[];
  scrollZoneHoldoutRemainingSec: number;
  scrollZoneCampCompleted: boolean;
  scrollZoneHazardTimer: number;
  currentNodeId: PveWorldMapNodeId;
  unlockedNodeIds: PveWorldMapNodeId[];
  completedNodeIds: PveWorldMapNodeId[];
  partyGold: number;
  heroProgress: Record<string, HeroPveProgress>;
  forgedGear: ForgedPveGear[];
  crossroads: PackedCrossroadsState | null;
  crossroadsForgingTicks: number;
  pendingWaveTwist: CrossroadsWaveTwist;
  currentTownId: PveTownId | null;
  talkedNpcIds: AllTownNpcId[];
  activeTownBuff: PveTownBuffId | null;
  activeBounties: PackedPveBountyProgress[];
  completedBountyIds: PveBountyId[];
  purchasedCurioIds: PveCurioOfferId[];
  // Two-Cycle Epoch State, Live 30Hz Cutscenes & Walkable Town Runtime
  epochState: ConservedEpochState;
  activeCutscene: PveActiveCutsceneRuntime | null;
  playedCutsceneIds: string[];
  committedStageTransforms: StageTransformKind[];
  ch20ClashLockTriggered: boolean;
  ch20ClashLockCompleted: boolean;
  walkableTown: WalkableTownRuntimeState | null;
  dmState: PveDmRuntimeState | null;
  bossBanterSentKeys: string[];
  rangedHitsLanded: number;
  totalHitsLanded: number;
  maxSquadCombo: number;
  heroesDownedCount: number;
  chronicleEvents: string[];
  readonly pendingEffects: PveRuntimeSideEffect[];
}
