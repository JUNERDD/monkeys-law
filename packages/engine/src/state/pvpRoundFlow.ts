import {
  MIN_COMBATANTS,
  PHASE_DURATIONS,
  SCORE_SHARED_SURVIVOR,
  SCORE_SOLE_SURVIVOR,
  hash32,
  isSketchBrawlMode,
  mulberry32,
} from '@monkeys-law/shared';
import type {
  MatchAward,
  ModRuntimePort,
  RoomConfig,
  RoundSummary,
  SensoryEvent,
} from '@monkeys-law/shared';
import { populateMapLayout, resetCombatantsOnStage } from '../sim/maps.js';
import type { ResourceQuotaTracker } from '../sim/quotaTracker.js';
import {
  clearPlayerTransientInputs,
  isRoundContender,
  recomputeAllModifiers,
  resetArenaAndWorldTransientState,
  type PlayerState,
  type WorldState,
} from '../sim/world.js';
import { computeMatchAwards } from './awardsCalculator.js';
import { getCombatants, getRoomMembers, type RoomRosterManager } from './roomRoster.js';
import type { RuleSlotManager } from './ruleSlotManager.js';
import type { MatchSideEffect } from './types.js';

export interface PvpRoundFlowBridge {
  readonly world: WorldState;
  readonly getConfig: () => RoomConfig;
  readonly modRuntime: ModRuntimePort | undefined;
  readonly quotaTracker: ResourceQuotaTracker;
  readonly roster: RoomRosterManager;
  readonly rules: RuleSlotManager;
  readonly pendingSideEffects: MatchSideEffect[];
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly markRoomStateDirty: () => void;
  readonly setAwards: (awards: MatchAward[] | undefined) => void;
  readonly onPveRoundActive: () => void;
  readonly onSketchBrawlCompleted?: () => void;
}

export interface PvpRoundFlowState {
  lastRoundSummary: RoundSummary | undefined;
  lastCountdownSecond: number;
}

export function trackRoundIntroCountdown(
  bridge: PvpRoundFlowBridge,
  state: PvpRoundFlowState,
  introSecBefore: number,
): void {
  if (bridge.world.phase !== 'ROUND_INTRO') {
    return;
  }
  const introSecAfter = Math.ceil(bridge.world.phaseTimeLeftSec);
  if (
    introSecAfter > 0 &&
    introSecAfter !== introSecBefore &&
    introSecAfter !== state.lastCountdownSecond
  ) {
    state.lastCountdownSecond = introSecAfter;
    bridge.pendingSensoryEvents.push({ k: 'sfx', id: 'countdown_tick' });
  }
}

export function enterPvpMatchAwards(bridge: PvpRoundFlowBridge): void {
  const world = bridge.world;
  const from = world.phase;
  bridge.setAwards(computeMatchAwards(world, getRoomMembers(world)));
  if (isSketchBrawlMode(world.matchMode)) {
    bridge.onSketchBrawlCompleted?.();
  }
  world.phase = 'MATCH_AWARDS';
  world.phaseTimeLeftSec = PHASE_DURATIONS.MATCH_AWARDS;
  world.koBeatTimer = null;

  bridge.pendingSensoryEvents.push(
    { k: 'sfx', id: 'fanfare' },
    { k: 'voice', id: 'announce_victory' },
  );
  bridge.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'MATCH_AWARDS',
    round: world.round,
  });
  bridge.markRoomStateDirty();
}

export function enterPvpRoundIntro(bridge: PvpRoundFlowBridge, state: PvpRoundFlowState): void {
  const world = bridge.world;
  const config = bridge.getConfig();
  bridge.roster.promoteQueuedSpectators();

  let combatants = getCombatants(world);
  if (combatants.length < MIN_COMBATANTS) {
    if (config.autoFillBots) {
      bridge.roster.ensureBotsUpTo(MIN_COMBATANTS);
      combatants = getCombatants(world);
    }
    if (combatants.length < MIN_COMBATANTS) {
      enterPvpMatchAwards(bridge);
      return;
    }
  }

  const from = world.phase;
  world.round += 1;
  world.phase = 'ROUND_INTRO';
  bridge.roster.clampDisconnectGraceForCombat();
  world.phaseTimeLeftSec = PHASE_DURATIONS.ROUND_INTRO;
  world.roundTick = 0;
  world.roundStocks = config.stocks;
  world.koBeatTimer = null;
  world.botRng = mulberry32(hash32(world.matchSeed, world.round, 'bots'));
  world.mapRng = mulberry32(hash32(world.matchSeed, world.round, 'map'));
  state.lastCountdownSecond = PHASE_DURATIONS.ROUND_INTRO;

  resetArenaAndWorldTransientState(world);
  populateMapLayout(world);
  resetCombatantsOnStage(world);
  recomputeAllModifiers(world);
  bridge.rules.syncWorldModSlots();

  bridge.pendingSensoryEvents.length = 0;
  bridge.pendingSensoryEvents.push(
    { k: 'sfx', id: 'countdown_tick' },
    { k: 'voice', id: 'announce_ready' },
  );
  bridge.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'ROUND_INTRO',
    round: world.round,
  });
  bridge.markRoomStateDirty();
}

export function enterRoundActivePhase(bridge: PvpRoundFlowBridge): void {
  const world = bridge.world;
  const from = world.phase;
  world.phase = 'ROUND_ACTIVE';
  bridge.roster.clampDisconnectGraceForCombat();
  world.roundTick = 0;
  world.koBeatTimer = null;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p) {
      clearPlayerTransientInputs(p);
    }
  }
  bridge.rules.resetRoundStartFlags();

  if (world.pve !== null) {
    world.phaseTimeLeftSec = 0;
    bridge.modRuntime?.resetRound(world.round, world.matchSeed);
    bridge.quotaTracker.resetRoundCounters(world.matchTick);
    bridge.rules.syncWorldModSlots();
    bridge.onPveRoundActive();
  } else {
    world.phaseTimeLeftSec =
      world.round === 1 ? PHASE_DURATIONS.ROUND_ACTIVE_R1 : PHASE_DURATIONS.ROUND_ACTIVE_DEFAULT;
    bridge.modRuntime?.resetRound(world.round, world.matchSeed);
    bridge.quotaTracker.resetRoundCounters(world.matchTick);
    bridge.rules.syncWorldModSlots();
  }

  bridge.pendingSensoryEvents.push(
    { k: 'sfx', id: 'countdown_go' },
    { k: 'voice', id: 'announce_fight' },
  );
  bridge.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'ROUND_ACTIVE',
    round: world.round,
  });
  bridge.markRoomStateDirty();
}

export function enterPvpRoundEnd(bridge: PvpRoundFlowBridge, state: PvpRoundFlowState): void {
  const world = bridge.world;
  const from = world.phase;
  const contenders = world.players.filter((p) => isRoundContender(p));

  let winners: PlayerState[] = contenders;
  if (contenders.length > 1) {
    const maxStocks = Math.max(...contenders.map((p) => p.stocks));
    const topByStocks = contenders.filter((p) => p.stocks === maxStocks);
    const minDmg = Math.min(...topByStocks.map((p) => p.damagePct));
    winners = topByStocks.filter((p) => p.damagePct <= minDmg + 0.1);
  }

  const winnerIds = winners.map((p) => p.id);
  if (winners.length === 1) {
    const sole = winners[0];
    if (sole) {
      sole.score += SCORE_SOLE_SURVIVOR;
      sole.roundScoreDelta += SCORE_SOLE_SURVIVOR;
    }
  } else if (winners.length > 1) {
    for (const s of winners) {
      s.score += SCORE_SHARED_SURVIVOR;
      s.roundScoreDelta += SCORE_SHARED_SURVIVOR;
    }
  }

  const scoreDeltas: Record<string, number> = {};
  const koCounts: Record<string, number> = {};
  for (const p of world.players) {
    if (p.lifecycle !== 'SPECTATOR_QUEUED') {
      scoreDeltas[p.id] = p.roundScoreDelta;
      koCounts[p.id] = p.roundKoCount;
    }
  }

  state.lastRoundSummary = { round: world.round, winnerIds, scoreDeltas, koCounts };
  world.phase = 'ROUND_END';
  bridge.roster.clampDisconnectGraceForCombat();
  world.phaseTimeLeftSec = PHASE_DURATIONS.ROUND_END;
  world.koBeatTimer = null;

  bridge.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'ROUND_END',
    round: world.round,
  });
  bridge.markRoomStateDirty();
}
