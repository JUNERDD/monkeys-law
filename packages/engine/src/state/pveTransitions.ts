import {
  PHASE_DURATIONS,
  PVE_PHASE_DURATIONS,
  getCampaignMission,
  hash32,
  mulberry32,
} from '@monkeys-law/shared';
import type {
  CampaignMissionId,
  MatchAward,
  RoomConfig,
  RoomConfigPatch,
  SensoryEvent,
} from '@monkeys-law/shared';
import { populateMapLayout } from '../sim/maps.js';
import {
  cleanupPveEnemyHazards,
  clearActiveTownBuff,
  createPveRuntimeState,
  hasBeltScrollStage,
  populateBeltScrollStage,
  preparePveWaveIntro,
  recordPveMissionComplete,
  reviveDownedHeroesOnWaveClear,
  setupPveHeroesForMission,
  startMissionCutsceneTrigger,
  startPveWave,
  type PersistentCampaignProgress,
} from '../sim/pve.js';
import { resetArenaAndWorldTransientState, type WorldState } from '../sim/world.js';
import { computePveAwards } from './awardsCalculator.js';
import type { SyncWorldConfigOptions } from './configSync.js';
import { applyMissionCompletionToEpoch } from './epochTransition.js';
import { concludePveDmMatchIfEligible, initializePveDmStateForMission } from './pveDmDirector.js';
import { initializeAgentIntermissionTimer } from './pveIntermissionAuto.js';
import {
  buildChronicleSummary,
  buildPveCombatTelemetry,
  recomputeUnlockedMapNodes,
} from './pveWorldMap.js';
import {
  getRoomMembers,
  getSquadMeta,
  stripNonRoomActors,
  type RoomRosterManager,
} from './roomRoster.js';
import type { RuleSlotManager } from './ruleSlotManager.js';
import type { MatchSideEffect } from './types.js';

export interface PveTransitionContext {
  readonly world: WorldState;
  readonly getConfig: () => RoomConfig;
  readonly applyConfigAndSyncWorld: (
    nextConfig: RoomConfig,
    options?: SyncWorldConfigOptions & { readonly patch?: Partial<RoomConfig> | RoomConfigPatch },
  ) => void;
  readonly roster: RoomRosterManager;
  readonly rules: RuleSlotManager;
  readonly pendingSideEffects: MatchSideEffect[];
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly markRoomStateDirty: () => void;
  readonly setAwards: (awards: MatchAward[] | undefined) => void;
  readonly setLastCountdownSecond: (sec: number) => void;
  readonly clearPveAsyncEpochs: (opts?: { readonly keepStory?: boolean }) => void;
  readonly setStoryEpoch: (epoch: string | null) => void;
  readonly getPersistentProgress: () => PersistentCampaignProgress;
  readonly syncPersistentFromWorld: () => void;
  readonly getDiscoveredSecretsCount: () => number;
  readonly getSketchBrawlMatches: () => number;
  readonly getDmDuelSingleChapter?: () => boolean;
}

export function enterPveStoryBriefing(
  ctx: PveTransitionContext,
  missionId: CampaignMissionId,
): void {
  const world = ctx.world;
  const from = world.phase;
  const mission = getCampaignMission(missionId);

  ctx.clearPveAsyncEpochs();
  ctx.rules.unloadAllActiveRules();
  stripNonRoomActors(world);
  cleanupPveEnemyHazards(world);
  ctx.roster.promoteQueuedSpectators();

  ctx.applyConfigAndSyncWorld(
    {
      ...ctx.getConfig(),
      campaignMissionId: mission.id,
      mapId: mission.mapId,
      matchMode: mission.isSideQuest ? 'pve_side_quest' : 'pve_campaign',
    },
    {
      patch: { campaignMissionId: mission.id },
      syncTotalRounds: false,
      syncArenaMapId: true,
    },
  );
  world.totalRounds = mission.waves.length;
  world.round = 0;
  world.roundTick = 0;
  world.koBeatTimer = null;
  world.botRng = mulberry32(hash32(world.matchSeed, mission.id, 'bots'));
  world.mapRng = mulberry32(hash32(world.matchSeed, mission.id, 'map'));
  world.eventRng = mulberry32(hash32(world.matchSeed, mission.id, 'events'));
  world.pveRng = mulberry32(hash32(world.matchSeed, mission.id, 'pve'));

  resetArenaAndWorldTransientState(world);
  if (hasBeltScrollStage(mission.id)) {
    populateBeltScrollStage(world, mission.id);
  } else {
    populateMapLayout(world, mission.mapId);
  }
  world.pve = createPveRuntimeState(mission.id, ctx.getPersistentProgress());
  initializePveDmStateForMission(ctx, ctx.getDmDuelSingleChapter?.() ?? true);
  world.totalRounds = world.pve.totalWaves;
  setupPveHeroesForMission(world, { resetUlt: true });

  world.phase = 'STORY_BRIEFING';
  world.phaseTimeLeftSec = PVE_PHASE_DURATIONS.STORY_BRIEFING;
  initializeAgentIntermissionTimer(world, ctx.roster, 'STORY_BRIEFING');
  const storyEpoch = `${world.matchId}:story:${mission.id}:${world.matchTick}`;
  ctx.setStoryEpoch(storyEpoch);

  const { squadNames, squadFighters } = getSquadMeta(world);
  const chronicleSummary = buildChronicleSummary(world.pve.chronicleEvents);
  const combatTelemetry = buildPveCombatTelemetry(world);
  ctx.pendingSideEffects.push(
    { type: 'PHASE_CHANGED', from, to: 'STORY_BRIEFING', round: 0 },
    {
      type: 'PVE_STORY_BRIEFING_REQUESTED',
      missionId: mission.id,
      chapterNumber: mission.chapterNumber,
      difficulty: world.difficulty,
      squadNames,
      squadFighters,
      activeRelicIds: [...world.pve.activeRelicIds],
      ...(chronicleSummary !== undefined ? { chronicleSummary } : {}),
      combatTelemetry,
      epoch: storyEpoch,
    },
  );
  ctx.markRoomStateDirty();
}

export function enterPveWaveIntro(ctx: PveTransitionContext, waveIndex: number): void {
  const world = ctx.world;
  if (!world.pve) {
    return;
  }
  ctx.setStoryEpoch(null);
  const from = world.phase;
  world.round = waveIndex;
  world.phase = 'ROUND_INTRO';
  ctx.roster.clampDisconnectGraceForCombat();
  world.phaseTimeLeftSec = PHASE_DURATIONS.ROUND_INTRO;
  world.roundTick = 0;
  world.koBeatTimer = null;
  ctx.setLastCountdownSecond(PHASE_DURATIONS.ROUND_INTRO);
  preparePveWaveIntro(world, waveIndex);

  ctx.pendingSensoryEvents.push(
    { k: 'sfx', id: 'countdown_tick' },
    { k: 'voice', id: 'announce_ready' },
  );
  ctx.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'ROUND_INTRO',
    round: world.round,
  });
  ctx.markRoomStateDirty();
}

export function startNextPveWave(ctx: PveTransitionContext, waveIndex: number): void {
  const world = ctx.world;
  ctx.clearPveAsyncEpochs();
  reviveDownedHeroesOnWaveClear(world);
  world.round = waveIndex;
  world.roundTick = 0;
  world.phase = 'ROUND_ACTIVE';
  world.phaseTimeLeftSec = 0;
  world.koBeatTimer = null;
  ctx.rules.startRound();
  ctx.pendingSideEffects.push({ type: 'PVE_WAVE_ADVANCED' });
  startPveWave(world, waveIndex);
  ctx.markRoomStateDirty();
}

export function enterPveCampaignVictory(ctx: PveTransitionContext): void {
  const world = ctx.world;
  const from = world.phase;
  ctx.clearPveAsyncEpochs();
  cleanupPveEnemyHazards(world);
  ctx.syncPersistentFromWorld();
  stripNonRoomActors(world);
  ctx.rules.unloadAllActiveRules();
  ctx.setAwards(computePveAwards(world, getRoomMembers(world), ctx.getDiscoveredSecretsCount()));
  world.phase = 'CAMPAIGN_VICTORY';
  world.phaseTimeLeftSec = PVE_PHASE_DURATIONS.CAMPAIGN_VICTORY;
  world.koBeatTimer = null;

  ctx.pendingSensoryEvents.push(
    { k: 'sfx', id: 'fanfare' },
    { k: 'voice', id: 'announce_campaign_victory' },
  );
  ctx.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'CAMPAIGN_VICTORY',
    round: world.round,
  });
  concludePveDmMatchIfEligible(ctx, 'campaign_cleared');
  ctx.markRoomStateDirty();
}

export function enterPveChapterCompleteOrVictory(ctx: PveTransitionContext): void {
  const world = ctx.world;
  const pve = world.pve;
  if (!pve) {
    return;
  }
  ctx.clearPveAsyncEpochs();
  cleanupPveEnemyHazards(world);
  reviveDownedHeroesOnWaveClear(world);
  recordPveMissionComplete(world);
  const epochOutcome = applyMissionCompletionToEpoch(world, ctx.getSketchBrawlMatches());
  const mapGraph = recomputeUnlockedMapNodes(
    pve.completedNodeIds,
    pve.completedChapters,
    pve.completedSideQuests,
    pve.unlockedNodeIds,
    pve.epochState.cycle,
  );
  pve.completedNodeIds = mapGraph.completedNodeIds;
  pve.unlockedNodeIds = mapGraph.unlockedNodeIds;
  clearActiveTownBuff(world.pve);
  ctx.syncPersistentFromWorld();
  stripNonRoomActors(world);
  ctx.rules.unloadAllActiveRules();

  if (
    epochOutcome.completedAct5Finale ||
    (pve.missionId === 'ch8_astral_colosseum' && !epochOutcome.triggeredAct5Fork)
  ) {
    enterPveCampaignVictory(ctx);
    if (epochOutcome.triggeredNg1Rewind) {
      startMissionCutsceneTrigger(world, 'boss_clear', { cycleOverride: 'chronicle_1' });
    }
    return;
  }

  const from = world.phase;
  world.phase = 'CHAPTER_COMPLETE';
  world.phaseTimeLeftSec = PVE_PHASE_DURATIONS.CHAPTER_COMPLETE;
  initializeAgentIntermissionTimer(world, ctx.roster, 'CHAPTER_COMPLETE');
  world.koBeatTimer = null;

  if (epochOutcome.triggeredAct5Fork) {
    startMissionCutsceneTrigger(world, 'boss_clear', { cycleOverride: 'chronicle_2' });
  } else {
    startMissionCutsceneTrigger(world, 'boss_clear');
  }

  ctx.pendingSensoryEvents.push(
    { k: 'sfx', id: 'fanfare' },
    { k: 'voice', id: pve.isSideQuest ? 'announce_side_quest_clear' : 'announce_chapter_clear' },
  );
  ctx.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'CHAPTER_COMPLETE',
    round: world.round,
  });
  concludePveDmMatchIfEligible(ctx, 'chapter_cleared');
  ctx.markRoomStateDirty();
}

export function enterPveCampaignDefeat(ctx: PveTransitionContext): void {
  const world = ctx.world;
  const from = world.phase;
  ctx.clearPveAsyncEpochs();
  cleanupPveEnemyHazards(world);
  clearActiveTownBuff(world.pve);
  ctx.syncPersistentFromWorld();
  ctx.rules.unloadAllActiveRules();
  world.phase = 'CAMPAIGN_DEFEAT';
  world.phaseTimeLeftSec = PVE_PHASE_DURATIONS.CAMPAIGN_DEFEAT;
  world.koBeatTimer = null;

  ctx.pendingSensoryEvents.push(
    { k: 'sfx', id: 'trombone' },
    { k: 'voice', id: 'announce_team_defeat' },
  );
  ctx.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'CAMPAIGN_DEFEAT',
    round: world.round,
  });
  concludePveDmMatchIfEligible(ctx, 'heroes_defeated');
  ctx.markRoomStateDirty();
}
