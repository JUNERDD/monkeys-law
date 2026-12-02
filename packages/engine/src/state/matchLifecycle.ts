import {
  DEFAULT_CAMPAIGN_MISSION_ID,
  MIN_COMBATANTS,
  hash32,
  isPveMatchMode,
  isSketchBrawlMode,
  mulberry32,
  normalizeCampaignMissionId,
} from '@monkeys-law/shared';
import type {
  MatchAward,
  RoomConfig,
  RuleDeckSnapshot,
  SensoryEvent,
  ServerSnapshot,
  SketchCommitPayload,
} from '@monkeys-law/shared';
import { populateMapLayout, resetCombatantsOnStage } from '../sim/maps.js';
import { cleanupPveEnemyHazards } from '../sim/pve.js';
import { commitPlayerSketch, type CommitSketchResult } from '../sim/sketch.js';
import { buildServerSnapshot } from '../sim/snapshot.js';
import {
  createMatchTelemetry,
  recomputeAllModifiers,
  resetArenaAndWorldTransientState,
  type WorldState,
} from '../sim/world.js';
import type { AgentMatchController } from './agentControl.js';
import { resetRoomMembersForFreshMatch, type SyncWorldConfigOptions } from './configSync.js';
import type { PveDirector } from './pveDirector.js';
import { getCombatants, stripNonRoomActors, type RoomRosterManager } from './roomRoster.js';
import type { RuleSlotManager } from './ruleSlotManager.js';
import { cloneRuleDeckSnapshot } from './internalTypes.js';
import type { AbortMatchResult, MatchSideEffect } from './types.js';
import type { WishFlowManager } from './wishFlowManager.js';

export interface MatchLifecycleContext {
  readonly world: WorldState;
  readonly getConfig: () => RoomConfig;
  readonly applyConfigAndSyncWorld: (
    nextConfig: RoomConfig,
    options?: SyncWorldConfigOptions,
  ) => void;
  readonly loadDeck: (
    snapshot: RuleDeckSnapshot,
    options?: { readonly pureDeckReplay?: boolean },
  ) => void;
  readonly nextMatchSequence: () => { readonly matchId: string; readonly matchSeed: number };
  readonly roster: RoomRosterManager;
  readonly rules: RuleSlotManager;
  readonly wishFlow: WishFlowManager;
  readonly pve: PveDirector;
  readonly agent: AgentMatchController;
  readonly pendingSideEffects: MatchSideEffect[];
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly markRoomStateDirty: () => void;
  readonly setAwards: (awards: MatchAward[] | undefined) => void;
}

export function executeCommitSketch(
  ctx: MatchLifecycleContext,
  playerId: string,
  payload: SketchCommitPayload,
): CommitSketchResult {
  const prevEventsLen = ctx.world.events.length;
  const res = commitPlayerSketch(ctx.world, playerId, payload);
  if (ctx.world.events.length > prevEventsLen) {
    ctx.pendingSensoryEvents.push(...ctx.world.events.splice(prevEventsLen));
  }
  for (const item of ctx.world.pendingDefinedSketches.splice(0)) {
    ctx.pendingSideEffects.push({ type: 'SKETCH_DEFINED', ...item });
  }
  return res;
}

export function executeStartMatch(ctx: MatchLifecycleContext): {
  readonly ok: boolean;
  readonly reason?: 'INVALID_PHASE' | 'INSUFFICIENT_COMBATANTS';
} {
  const { world } = ctx;
  if (world.phase !== 'LOBBY_WARMUP') {
    return { ok: false, reason: 'INVALID_PHASE' };
  }

  const config = ctx.getConfig();
  if (isPveMatchMode(config.matchMode)) {
    stripNonRoomActors(world);
    ctx.roster.syncPveAllyBots();
    if (getCombatants(world).length < 1) {
      return { ok: false, reason: 'INSUFFICIENT_COMBATANTS' };
    }

    ctx.rules.unloadAllActiveRules();
    ctx.pve.resetRunState({ preserveActiveTownBuff: true });
    ctx.wishFlow.resetForNewMatch(false);
    ctx.setAwards(undefined);
    world.round = 0;
    world.telemetry = createMatchTelemetry();
    ctx.applyConfigAndSyncWorld(config, { syncTotalRounds: false });
    resetRoomMembersForFreshMatch(world, true);
    ctx.agent.resetForFreshMatch();

    const missionId = normalizeCampaignMissionId(
      ctx.getConfig().campaignMissionId ?? DEFAULT_CAMPAIGN_MISSION_ID,
    );
    ctx.pendingSensoryEvents.length = 0;
    ctx.pve.enterStoryBriefing(missionId);
    return { ok: true };
  }

  if (config.autoFillBots) {
    ctx.roster.ensureBotsUpTo(config.botFillCount);
  }
  if (getCombatants(world).length < MIN_COMBATANTS) {
    return { ok: false, reason: 'INSUFFICIENT_COMBATANTS' };
  }

  ctx.applyConfigAndSyncWorld(config);
  ctx.wishFlow.resetForNewMatch(false);
  ctx.setAwards(undefined);
  world.round = 0;
  world.telemetry = createMatchTelemetry();
  resetRoomMembersForFreshMatch(world, false);
  ctx.agent.resetForFreshMatch();

  ctx.pendingSensoryEvents.length = 0;
  ctx.wishFlow.enterRoundIntro();
  return { ok: true };
}

export function executePlayAgain(
  ctx: MatchLifecycleContext,
  mode: 'replay' | 'remix' = 'replay',
): void {
  const { world } = ctx;
  const prevPhase = world.phase;
  ctx.pendingSensoryEvents.length = 0;
  stripNonRoomActors(world);
  cleanupPveEnemyHazards(world);
  world.pve = null;
  ctx.pve.resetRunState();

  const { matchId, matchSeed } = ctx.nextMatchSequence();
  world.matchId = matchId;
  world.matchSeed = matchSeed;
  world.round = 0;
  world.roundTick = 0;
  world.koBeatTimer = null;
  ctx.wishFlow.resetForNewMatch(true);
  ctx.agent.resetForFreshMatch();
  ctx.rules.clearEvictVotes();
  ctx.setAwards(undefined);
  world.telemetry = createMatchTelemetry();
  world.botRng = mulberry32(hash32(world.matchSeed, 0, 'bots'));
  world.mapRng = mulberry32(hash32(world.matchSeed, 0, 'map'));
  world.eventRng = mulberry32(hash32(world.matchSeed, 0, 'events'));
  world.pveRng = mulberry32(hash32(world.matchSeed, 0, 'pve'));
  world.combatRng = mulberry32(hash32(world.matchSeed, 0, 'combat'));

  const wasPve = isPveMatchMode(ctx.getConfig().matchMode);
  if (wasPve && mode === 'remix') {
    ctx.rules.unloadAllActiveRules();
    ctx.applyConfigAndSyncWorld(
      {
        ...ctx.getConfig(),
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        mapId: 'crownhold_keep',
      },
      {
        patch: { matchMode: 'pve_campaign', campaignMissionId: 'ch1_crownhold_keep' },
        syncArenaMapId: true,
      },
    );
    ctx.roster.syncPveAllyBots();
    resetRoomMembersForFreshMatch(world, true, { resetLifecycleAndPveStats: true });
    if (getCombatants(world).length >= 1) {
      ctx.pve.enterStoryBriefing('ch1_crownhold_keep');
      return;
    }
  }

  resetArenaAndWorldTransientState(world);
  populateMapLayout(world);

  const originalDeck = ctx.rules.getOriginalDeck();
  if (mode === 'replay') {
    if (wasPve) {
      ctx.rules.unloadAllActiveRules();
    } else if (originalDeck) {
      ctx.loadDeck(cloneRuleDeckSnapshot(originalDeck), {
        pureDeckReplay: ctx.getConfig().pureDeckReplay,
      });
    } else {
      ctx.rules.unloadAllActiveRules();
    }
  } else if (!wasPve) {
    const currentConfig = ctx.getConfig();
    const nextMatchMode = isSketchBrawlMode(currentConfig.matchMode)
      ? 'sketch_brawl'
      : ctx.rules.getActiveRuleCount() > 0
        ? 'deck'
        : 'standard';
    ctx.applyConfigAndSyncWorld(
      {
        ...currentConfig,
        pureDeckReplay: false,
        matchMode: nextMatchMode,
      },
      { patch: { pureDeckReplay: false } },
    );
    ctx.rules.resetActiveRulesForRemix();
  } else {
    ctx.rules.unloadAllActiveRules();
  }

  ctx.applyConfigAndSyncWorld(ctx.getConfig());
  resetRoomMembersForFreshMatch(world, isPveMatchMode(ctx.getConfig().matchMode), {
    resetLifecycleAndPveStats: true,
  });
  resetCombatantsOnStage(world);
  recomputeAllModifiers(world);

  world.phase = 'LOBBY_WARMUP';
  world.phaseTimeLeftSec = 0;
  ctx.markRoomStateDirty();
  if (prevPhase !== 'LOBBY_WARMUP') {
    ctx.pendingSideEffects.push({
      type: 'PHASE_CHANGED',
      from: prevPhase,
      to: 'LOBBY_WARMUP',
      round: 0,
    });
  }
}

export function executeAbortMatch(ctx: MatchLifecycleContext, playerId: string): AbortMatchResult {
  if (ctx.roster.getHostPlayerId() !== playerId) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }
  if (ctx.world.phase === 'LOBBY_WARMUP') {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  executePlayAgain(ctx, 'replay');
  return { ok: true };
}

export function advanceMatchPhase(
  ctx: MatchLifecycleContext,
  roundShouldEnd: boolean,
  onAutoReplay: () => void,
): void {
  const { world } = ctx;
  const config = ctx.getConfig();
  switch (world.phase) {
    case 'LOBBY_WARMUP':
      break;
    case 'WORLD_MAP':
    case 'PVE_TOWN':
      ctx.pve.handleIntermissionTick();
      break;
    case 'PVE_CROSSROADS':
      ctx.pve.handleCrossroadsTick();
      break;
    case 'STORY_BRIEFING':
      if (world.phaseTimeLeftSec <= 0) {
        ctx.pve.enterWaveIntro(1);
      }
      break;
    case 'ROUND_INTRO':
      if (world.phaseTimeLeftSec <= 0) {
        ctx.wishFlow.enterRoundActive();
      }
      break;
    case 'WAVE_CLEAR': // Resume an encounter already cleared under the previous phase flow.
    case 'ROUND_ACTIVE':
      if (world.pve !== null) {
        ctx.pve.handleRoundActiveTick();
      } else if (roundShouldEnd) {
        ctx.wishFlow.enterRoundEnd();
      }
      break;
    case 'CHAPTER_COMPLETE':
      if (world.phaseTimeLeftSec <= 0 && world.pve !== null) {
        if (world.pve.dmState?.duelSingleChapter) {
          onAutoReplay();
        } else {
          ctx.pve.handleChapterCompleteTimeout();
        }
      }
      break;
    case 'CAMPAIGN_VICTORY':
    case 'CAMPAIGN_DEFEAT':
    case 'MATCH_AWARDS':
      if (world.phaseTimeLeftSec <= 0) {
        onAutoReplay();
      }
      break;
    case 'ROUND_END':
      if (world.phaseTimeLeftSec <= 0) {
        if (world.round >= config.totalRounds) {
          ctx.wishFlow.enterMatchAwards();
        } else if (config.pureDeckReplay) {
          ctx.wishFlow.enterRoundIntro();
        } else {
          ctx.wishFlow.enterWishPhase();
        }
      }
      break;
    case 'WISH_PHASE':
      if (world.phaseTimeLeftSec <= 0) {
        ctx.wishFlow.handleWishPhaseTimeout();
      }
      break;
    case 'COMPILING':
      if (world.phaseTimeLeftSec <= 0) {
        ctx.wishFlow.handleCompileBudgetExpired();
      }
      break;
    case 'CARD_REVEAL':
      if (world.phaseTimeLeftSec <= 0) {
        ctx.wishFlow.enterRoundIntro();
      }
      break;
  }
}

export function assemblePostTickSnapshot(
  world: WorldState,
  snapshotRoundTick: number,
  pendingSensoryEvents: SensoryEvent[],
  phaseChanged: boolean,
  dirtyRoomState: boolean,
): ServerSnapshot {
  const usePostAdvanceRoundTick = phaseChanged || (world.pve !== null && dirtyRoomState);
  const extraEvents = pendingSensoryEvents.length > 0 ? pendingSensoryEvents.splice(0) : undefined;
  return buildServerSnapshot(world, {
    ...(!usePostAdvanceRoundTick ? { roundTickOverride: snapshotRoundTick } : {}),
    ...(extraEvents ? { extraEvents } : {}),
  });
}
