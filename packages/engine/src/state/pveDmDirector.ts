import {
  DEFAULT_CAMPAIGN_MISSION_ID,
  DM_THREAT_CONSTANTS,
  normalizeCampaignMissionId,
  type EnemyArchetypeId,
  type PveDmAction,
  type RoomSeatSummary,
} from '@monkeys-law/shared';
import { createPveRuntimeState } from '../sim/pve/campaignState.js';
import {
  executePveDmActionOnWorld,
  expireDmCurseWindowToFallback,
  openDmCurseWindow,
  type ExecutePveDmActionResult,
} from '../sim/pve/dmExecutor.js';
import { createPveDmRuntimeState, resetDmWaveThreat } from '../sim/pve/dmState.js';
import type { PveWorldRuntimeState, WorldState } from '../sim/world.js';
import type { NonCombatantSeat, PveCombatTelemetry } from './agentStateTypes.js';
import type { PveAsyncEpochState, PveRuntimeHooksContext } from './pveRuntimeHooks.js';
import type { PveTransitionContext } from './pveTransitions.js';

/**
 * Binds `world.pve.dmState` at mission start whenever a `pve_dm` seat exists in the room.
 */
export function initializePveDmStateForMission(
  ctx: PveTransitionContext,
  duelSingleChapter: boolean,
): void {
  const pve = ctx.world.pve;
  if (!pve) {
    return;
  }
  const dmSeat = ctx.roster.buildDmSeatSummary();
  if (!dmSeat) {
    pve.dmState = null;
    return;
  }
  pve.dmState = createPveDmRuntimeState({
    dmParticipantId: dmSeat.id,
    active: dmSeat.connected,
    duelSingleChapter,
  });
}

/**
 * Ensures `world.pve` exists for pre-stage intermissions (`PVE_TOWN`, `PVE_CROSSROADS`,
 * `WORLD_MAP`) and binds `world.pve.dmState` whenever a `pve_dm` seat is already present.
 */
export function ensurePveRuntimeStateWithDm(ctx: PveTransitionContext): PveWorldRuntimeState {
  const world = ctx.world;
  if (!world.pve) {
    const missionId = normalizeCampaignMissionId(
      ctx.getConfig().campaignMissionId ?? DEFAULT_CAMPAIGN_MISSION_ID,
    );
    world.pve = createPveRuntimeState(missionId, ctx.getPersistentProgress());
    initializePveDmStateForMission(ctx, ctx.getDmDuelSingleChapter?.() ?? true);
  } else if (!world.pve.dmState) {
    initializePveDmStateForMission(ctx, ctx.getDmDuelSingleChapter?.() ?? true);
  }
  return world.pve;
}

/**
 * Binds or re-activates `world.pve.dmState` when a `pve_dm` seat joins or reconnects mid-run
 * without resetting once-per-chapter curse usage.
 */
export function syncDmSeatBoundToWorld(
  world: WorldState,
  seat: NonCombatantSeat | RoomSeatSummary | null,
  duelSingleChapter: boolean,
): void {
  const pve = world.pve;
  if (!pve || !seat) {
    return;
  }
  if (!pve.dmState) {
    pve.dmState = createPveDmRuntimeState({
      dmParticipantId: seat.id,
      active: seat.connected,
      duelSingleChapter,
    });
    if (world.phase === 'ROUND_ACTIVE' && pve.waveIndex > 0) {
      resetDmWaveThreat(world, pve.waveIndex);
    }
    return;
  }
  pve.dmState.dmParticipantId = seat.id;
  pve.dmState.active = seat.connected;
}

/**
 * Executes a Dungeon Master action on the live world and immediately drains any
 * released `PVE_BOSS_MUTATOR_REQUESTED` side effect (e.g., `submit_curse_wish`).
 */
export function executePveDmDirectorAction(
  ctx: PveRuntimeHooksContext,
  participantId: string,
  action: PveDmAction,
  drainEffects: () => void,
): ExecutePveDmActionResult {
  const res = executePveDmActionOnWorld(ctx.world, participantId, action);
  if (!res.ok) {
    return res;
  }
  if (action.kind === 'submit_curse_wish') {
    drainEffects();
  }
  ctx.markRoomStateDirty();
  return res;
}

/**
 * Intercepts a fresh `PVE_BOSS_MUTATOR_REQUESTED` when an active DM has not yet used
 * their once-per-chapter `12s` (`360`-tick) curse window. Returns `true` if intercepted.
 */
export function handleDmCurseWindowIntercept(
  ctx: PveRuntimeHooksContext,
  epochs: PveAsyncEpochState,
  bossId: EnemyArchetypeId,
  bossName: string,
  mutEpoch: string,
  combatTelemetry: PveCombatTelemetry,
): boolean {
  const world = ctx.world;
  const pve = world.pve;
  const dm = pve?.dmState;
  if (!pve || !dm || !dm.active || dm.curseUsedThisChapter) {
    return false;
  }
  const round = Math.max(1, world.round);
  const opened = openDmCurseWindow(world, {
    epoch: mutEpoch,
    bossId,
    bossName,
    difficulty: world.difficulty,
    round,
  });
  if (!opened) {
    return false;
  }
  epochs.pendingBossMutatorEpochs.add(mutEpoch);
  ctx.pendingSideEffects.push({
    type: 'PVE_DM_CURSE_WINDOW_OPENED',
    missionId: pve.missionId,
    bossId,
    bossName,
    difficulty: world.difficulty,
    round,
    remainingSec: DM_THREAT_CONSTANTS.curseWindowSec,
    combatTelemetry,
    epoch: mutEpoch,
  });
  ctx.markRoomStateDirty();
  return true;
}

/**
 * Deactivates `dmState` when the Dungeon Master disconnects or leaves, immediately
 * expiring any open `12s` curse window into the default Boss Mutator fallback so
 * boss fights never stall.
 */
export function handleDmDisconnectedInWindow(
  ctx: PveRuntimeHooksContext,
  seatId: string,
  drainEffects: () => void,
): boolean {
  const pve = ctx.world.pve;
  const dm = pve?.dmState;
  if (!pve || !dm) {
    return false;
  }
  if (dm.dmParticipantId !== null && dm.dmParticipantId !== seatId) {
    return false;
  }
  dm.active = false;
  dm.dmParticipantId = null;
  if (expireDmCurseWindowToFallback(ctx.world)) {
    drainEffects();
  }
  ctx.markRoomStateDirty();
  return true;
}

/**
 * Concludes asymmetrical PvE Hero vs DM win/loss outcomes and emits
 * `PVE_DM_MATCH_CONCLUDED` at most once per match.
 */
export function concludePveDmMatchIfEligible(
  ctx: PveTransitionContext,
  outcome: 'chapter_cleared' | 'campaign_cleared' | 'heroes_defeated',
): boolean {
  const pve = ctx.world.pve;
  const dm = pve?.dmState;
  if (!pve || !dm || dm.matchOutcome !== 'ongoing') {
    return false;
  }
  if (outcome === 'chapter_cleared' && !dm.duelSingleChapter) {
    return false;
  }
  dm.matchOutcome = outcome === 'heroes_defeated' ? 'dm_victory' : 'heroes_victory';
  ctx.pendingSideEffects.push({
    type: 'PVE_DM_MATCH_CONCLUDED',
    missionId: pve.missionId,
    winnerSide: dm.matchOutcome === 'dm_victory' ? 'pve_dm' : 'heroes',
    reason: outcome,
    duelSingleChapter: dm.duelSingleChapter,
  });
  return true;
}
