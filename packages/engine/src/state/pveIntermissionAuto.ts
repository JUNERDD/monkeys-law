import {
  PVE_AGENT_INTERMISSION_DURATIONS,
  PVE_WORLD_MAP_NODES,
  PVE_WORLD_MAP_NODE_BY_ID,
  resolveWorldMapNavigationTarget,
  type CampaignMissionId,
  type PveTownId,
  type PveWorldMapNodeId,
} from '@monkeys-law/shared';
import type { PveWorldRuntimeState, WorldState } from '../sim/world.js';
import { isCycleSatisfied } from './epochTransition.js';
import type { PveTransitionContext } from './pveTransitions.js';
import { setPveWorldMapSelection, type PersistentWorldMapStore } from './pveWorldMap.js';
import type { RoomRosterManager } from './roomRoster.js';

export type AgentIntermissionPhase = keyof typeof PVE_AGENT_INTERMISSION_DURATIONS;

export interface PveIntermissionAutoState {
  autoLeftTownId: PveTownId | null;
}

export interface PveIntermissionAutoCallbacks {
  readonly enterStoryBriefing: (missionId: CampaignMissionId) => void;
  readonly enterCrossroads: (nodeId: PveWorldMapNodeId) => void;
  readonly enterTown: (nodeId: PveWorldMapNodeId, townId: PveTownId) => void;
}

/**
 * Sets deterministic virtual-time intermission timeouts ONLY when autonomous Agent
 * heroes or a `pve_dm` seat are present. Pure human PvE rooms retain infinite browse
 * (`WORLD_MAP: 0`, `PVE_TOWN: 0`) and original human briefing/crossroads durations.
 */
export function initializeAgentIntermissionTimer(
  world: WorldState,
  roster: Pick<RoomRosterManager, 'hasAutonomousPveParticipants'>,
  phase: AgentIntermissionPhase,
): void {
  if (!roster.hasAutonomousPveParticipants()) {
    return;
  }
  world.phaseTimeLeftSec = PVE_AGENT_INTERMISSION_DURATIONS[phase];
}

/**
 * Deterministically picks the next combat/progression World Map node for an autonomous
 * party when `WORLD_MAP` times out, skipping any town just auto-exited (`autoLeftTownId`)
 * so Agent rooms can never softlock in a town <-> map loop.
 */
export function selectAutoWorldMapTargetNode(
  pve: PveWorldRuntimeState | null,
  store: PersistentWorldMapStore,
  autoLeftTownId: PveTownId | null,
): PveWorldMapNodeId | null {
  const unlockedList = pve ? pve.unlockedNodeIds : store.unlockedNodeIds;
  const completedSet = new Set<PveWorldMapNodeId>(
    pve ? pve.completedNodeIds : store.completedNodeIds,
  );
  const cycle = pve ? pve.epochState.cycle : store.epochState.cycle;
  const unlockedSet = new Set<PveWorldMapNodeId>(unlockedList);

  const isEligible = (nodeId: PveWorldMapNodeId): boolean => {
    const def = PVE_WORLD_MAP_NODE_BY_ID[nodeId];
    if (!def || !unlockedSet.has(nodeId) || !isCycleSatisfied(cycle, def.requiredCycle)) {
      return false;
    }
    if (def.kind === 'town' && autoLeftTownId !== null && def.townId === autoLeftTownId) {
      return false;
    }
    return true;
  };

  // 1. Prefer the canonical navigation target if it is an uncompleted stage/shrine.
  const navTarget = resolveWorldMapNavigationTarget(
    pve
      ? pve
      : {
          currentNodeId: store.currentNodeId,
          unlockedNodeIds: store.unlockedNodeIds,
        },
  );
  if (navTarget && isEligible(navTarget)) {
    const def = PVE_WORLD_MAP_NODE_BY_ID[navTarget];
    if ((def.kind === 'stage' || def.kind === 'shrine') && !completedSet.has(navTarget)) {
      return navTarget;
    }
  }

  // 2. Prioritize uncompleted stage -> shrine -> crossroads -> any unlocked stage.
  const uncompletedStage = PVE_WORLD_MAP_NODES.find(
    (n) => n.kind === 'stage' && !completedSet.has(n.id) && isEligible(n.id),
  );
  if (uncompletedStage) return uncompletedStage.id;

  const uncompletedShrine = PVE_WORLD_MAP_NODES.find(
    (n) => n.kind === 'shrine' && !completedSet.has(n.id) && isEligible(n.id),
  );
  if (uncompletedShrine) return uncompletedShrine.id;

  const uncompletedCrossroads = PVE_WORLD_MAP_NODES.find(
    (n) => n.kind === 'crossroads' && !completedSet.has(n.id) && isEligible(n.id),
  );
  if (uncompletedCrossroads) return uncompletedCrossroads.id;

  const anyStage = PVE_WORLD_MAP_NODES.find((n) => n.kind === 'stage' && isEligible(n.id));
  if (anyStage) return anyStage.id;

  return navTarget && isEligible(navTarget) ? navTarget : null;
}

/**
 * Advances autonomous `WORLD_MAP` (`20s`) and `PVE_TOWN` (`25s`) timeouts during
 * `advanceMatchPhase` so pure-AI or Hero-vs-DM PvE rooms never stall between stages.
 */
export function stepPveIntermissionAutoTick(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  autoState: PveIntermissionAutoState,
  callbacks: PveIntermissionAutoCallbacks,
): void {
  const world = ctx.world;
  if (!ctx.roster.hasAutonomousPveParticipants() || world.phaseTimeLeftSec > 0) {
    return;
  }

  if (world.phase === 'PVE_TOWN') {
    const pve = world.pve;
    if (!pve) {
      return;
    }
    autoState.autoLeftTownId = pve.currentTownId;
    pve.currentTownId = null;
    pve.walkableTown = null;
    store.currentTownId = null;
    world.phase = 'WORLD_MAP';
    world.phaseTimeLeftSec = PVE_AGENT_INTERMISSION_DURATIONS.WORLD_MAP;
    ctx.syncPersistentFromWorld();
    ctx.pendingSideEffects.push({
      type: 'PHASE_CHANGED',
      from: 'PVE_TOWN',
      to: 'WORLD_MAP',
      round: world.round,
    });
    ctx.markRoomStateDirty();
    return;
  }

  if (world.phase === 'WORLD_MAP') {
    const targetId = selectAutoWorldMapTargetNode(world.pve, store, autoState.autoLeftTownId);
    if (!targetId) {
      return;
    }
    const node = PVE_WORLD_MAP_NODE_BY_ID[targetId];
    setPveWorldMapSelection(ctx, store, targetId);
    if ((node.kind === 'stage' || node.kind === 'shrine') && node.missionId) {
      autoState.autoLeftTownId = null;
      callbacks.enterStoryBriefing(node.missionId);
    } else if (node.kind === 'crossroads') {
      autoState.autoLeftTownId = null;
      callbacks.enterCrossroads(targetId);
    } else if (node.kind === 'town' && node.townId) {
      callbacks.enterTown(targetId, node.townId);
    }
  }
}
