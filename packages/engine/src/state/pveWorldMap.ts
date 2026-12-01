import {
  PVE_WORLD_MAP_NODES,
  PVE_WORLD_MAP_NODE_BY_ID,
  clamp,
  getInitialUnlockedMapNodeIds,
  isPveMatchMode,
  type AllTownNpcId,
  type CampaignCycle,
  type CampaignMissionId,
  type ConservedEpochState,
  type ForgedPveGear,
  type HeroPveProgress,
  type MainChapterId,
  type PackedPveBountyProgress,
  type PveBountyId,
  type PveCurioOfferId,
  type PveTownBuffId,
  type PveTownId,
  type PveWorldMapNodeId,
  type SideQuestId,
} from '@monkeys-law/shared';
import { createMatchTelemetry, type WorldState } from '../sim/world.js';
import { resetRoomMembersForFreshMatch } from './configSync.js';
import { isCycleSatisfied } from './epochTransition.js';
import { ensurePveRuntimeStateWithDm } from './pveDmDirector.js';
import { initializeAgentIntermissionTimer } from './pveIntermissionAuto.js';
import type { PveTransitionContext } from './pveTransitions.js';
import { getCombatants, stripNonRoomActors } from './roomRoster.js';
import type { PveActionResult, PveCombatTelemetry } from './types.js';

export interface PersistentWorldMapStore {
  currentNodeId: PveWorldMapNodeId;
  unlockedNodeIds: PveWorldMapNodeId[];
  completedNodeIds: PveWorldMapNodeId[];
  partyGold: number;
  heroProgress: Record<string, HeroPveProgress>;
  forgedGear: ForgedPveGear[];
  chronicleEvents: string[];
  currentTownId: PveTownId | null;
  talkedNpcIds: AllTownNpcId[];
  activeTownBuff: PveTownBuffId | null;
  activeBounties: PackedPveBountyProgress[];
  completedBountyIds: PveBountyId[];
  purchasedCurioIds: PveCurioOfferId[];
  epochState: ConservedEpochState;
  pvpSketchBrawlMatches: number;
}

export function isValidWorldMapNodeId(id: string): id is PveWorldMapNodeId {
  return Object.prototype.hasOwnProperty.call(PVE_WORLD_MAP_NODE_BY_ID, id);
}

export function recomputeUnlockedMapNodes(
  completedNodeIds: readonly PveWorldMapNodeId[],
  completedChapters: readonly MainChapterId[],
  completedSideQuests: readonly SideQuestId[],
  existingUnlocked: readonly PveWorldMapNodeId[],
  cycle: CampaignCycle = 'chronicle_1',
): {
  readonly completedNodeIds: PveWorldMapNodeId[];
  readonly unlockedNodeIds: PveWorldMapNodeId[];
} {
  const completedSet = new Set<PveWorldMapNodeId>(completedNodeIds);
  for (const node of PVE_WORLD_MAP_NODES) {
    if (
      node.missionId &&
      (completedChapters.includes(node.missionId as MainChapterId) ||
        completedSideQuests.includes(node.missionId as SideQuestId))
    ) {
      completedSet.add(node.id);
    }
  }

  const unlockedSet = new Set<PveWorldMapNodeId>(getInitialUnlockedMapNodeIds());
  for (const id of existingUnlocked) {
    const node = PVE_WORLD_MAP_NODE_BY_ID[id];
    if (node && isCycleSatisfied(cycle, node.requiredCycle)) {
      unlockedSet.add(id);
    }
  }
  for (const id of completedSet) {
    const node = PVE_WORLD_MAP_NODE_BY_ID[id];
    if (node && isCycleSatisfied(cycle, node.requiredCycle)) {
      unlockedSet.add(id);
    }
  }
  for (const node of PVE_WORLD_MAP_NODES) {
    if (!isCycleSatisfied(cycle, node.requiredCycle)) {
      continue;
    }
    if (
      node.parentIds.length === 0 ||
      node.parentIds.some((parentId) => completedSet.has(parentId))
    ) {
      unlockedSet.add(node.id);
    }
  }
  return {
    completedNodeIds: [...completedSet],
    unlockedNodeIds: [...unlockedSet],
  };
}

export function clipTextWithEllipsis(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const raw = text.slice(0, Math.max(1, maxLen - 1)).trimEnd();
  const nextChar = text[raw.length] ?? '';
  const trimmed =
    /[A-Za-z0-9]/.test(nextChar) && raw.lastIndexOf(' ') >= Math.floor(maxLen * 0.45)
      ? raw.slice(0, raw.lastIndexOf(' ')).trimEnd()
      : raw;
  return `${trimmed.replace(/[,;:]+$/, '')}…`;
}

export function buildChronicleSummary(events: readonly string[]): string | undefined {
  if (events.length === 0) {
    return undefined;
  }
  return events.slice(-4).join(' | ').slice(0, 240);
}

export function buildPveCombatTelemetry(world: WorldState): PveCombatTelemetry {
  const pve = world.pve;
  const boss = world.players.find(
    (p) => p.role === 'boss' && (p.lifecycle === 'ALIVE' || p.lifecycle === 'FALLING'),
  );
  const bossHpPct =
    boss && boss.maxHp > 0 ? Math.round(clamp((boss.hp / boss.maxHp) * 100, 0, 100)) : 100;
  const totalHits = pve?.totalHitsLanded ?? 0;
  const rangedRatio =
    totalHits > 0 ? Number(((pve?.rangedHitsLanded ?? 0) / totalHits).toFixed(2)) : 0;
  return {
    bossHpPct,
    maxCombo: pve?.maxSquadCombo ?? 0,
    rangedHitRatio: clamp(rangedRatio, 0, 1),
    heroesDownedCount: pve?.heroesDownedCount ?? 0,
  };
}

export function setPveWorldMapSelection(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  nodeId: PveWorldMapNodeId,
): void {
  store.currentNodeId = nodeId;
  if (ctx.world.pve) {
    ctx.world.pve.currentNodeId = nodeId;
  }
}

function isConcludedSingleChapterDuel(world: WorldState): boolean {
  const dm = world.pve?.dmState;
  return Boolean(dm?.duelSingleChapter && dm.matchOutcome !== 'ongoing');
}

export function enterPveWorldMap(ctx: PveTransitionContext): void {
  const { world } = ctx;
  const from = world.phase;
  const pve = ensurePveRuntimeStateWithDm(ctx);
  world.phase = 'WORLD_MAP';
  world.phaseTimeLeftSec = 0;
  initializeAgentIntermissionTimer(world, ctx.roster, 'WORLD_MAP');
  pve.crossroads = null;
  ctx.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'WORLD_MAP',
    round: world.round,
  });
  ctx.markRoomStateDirty();
}

export function selectMapNodeAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  playerId: string,
  nodeId: string,
  autoGrantFirstRelic: () => void,
): PveActionResult {
  const world = ctx.world;
  if (!isPveMatchMode(ctx.getConfig().matchMode)) {
    return { ok: false, reason: 'INVALID_MODE' };
  }
  const phase = world.phase;
  const canLeaveCrossroads =
    phase === 'PVE_CROSSROADS' && world.pve?.crossroads?.status === 'resolved';
  if (
    phase !== 'LOBBY_WARMUP' &&
    phase !== 'WORLD_MAP' &&
    phase !== 'CHAPTER_COMPLETE' &&
    !canLeaveCrossroads
  ) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  if (!ctx.roster.isAuthorizedPveActor(playerId)) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }
  if (phase === 'CHAPTER_COMPLETE' && isConcludedSingleChapterDuel(world)) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  if (!isValidWorldMapNodeId(nodeId)) {
    return { ok: false, reason: 'INVALID_NODE' };
  }

  const unlocked = world.pve ? world.pve.unlockedNodeIds : store.unlockedNodeIds;
  if (!unlocked.includes(nodeId)) {
    return { ok: false, reason: 'LOCKED_NODE' };
  }

  if (phase === 'CHAPTER_COMPLETE') {
    autoGrantFirstRelic();
  }
  setPveWorldMapSelection(ctx, store, nodeId);

  if (phase === 'CHAPTER_COMPLETE' || canLeaveCrossroads) {
    enterPveWorldMap(ctx);
  } else {
    ctx.markRoomStateDirty();
  }
  return { ok: true };
}

export function enterMapNodeAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  playerId: string,
  nodeId: string,
  callbacks: {
    readonly autoGrantFirstRelic: () => void;
    readonly enterStoryBriefing: (missionId: CampaignMissionId) => void;
    readonly enterCrossroads: (nodeId: PveWorldMapNodeId) => void;
    readonly enterTown: (nodeId: PveWorldMapNodeId, townId: PveTownId) => void;
  },
): PveActionResult {
  const world = ctx.world;
  if (!isPveMatchMode(ctx.getConfig().matchMode)) {
    return { ok: false, reason: 'INVALID_MODE' };
  }
  const phase = world.phase;
  if (phase !== 'LOBBY_WARMUP' && phase !== 'WORLD_MAP' && phase !== 'CHAPTER_COMPLETE') {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  if (!ctx.roster.isAuthorizedPveActor(playerId)) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }
  if (phase === 'CHAPTER_COMPLETE' && isConcludedSingleChapterDuel(world)) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  if (!isValidWorldMapNodeId(nodeId)) {
    return { ok: false, reason: 'INVALID_NODE' };
  }

  const unlocked = world.pve ? world.pve.unlockedNodeIds : store.unlockedNodeIds;
  const activeCycle = world.pve ? world.pve.epochState.cycle : store.epochState.cycle;
  const node = PVE_WORLD_MAP_NODE_BY_ID[nodeId];
  if (!unlocked.includes(nodeId) || !isCycleSatisfied(activeCycle, node.requiredCycle)) {
    return { ok: false, reason: 'LOCKED_NODE' };
  }

  if (phase === 'LOBBY_WARMUP') {
    stripNonRoomActors(world);
    ctx.roster.syncPveAllyBots();
    if (getCombatants(world).length < 1) {
      return { ok: false, reason: 'INVALID_PHASE' };
    }
    ctx.rules.unloadAllActiveRules();
    ctx.setAwards(undefined);
    world.round = 0;
    world.telemetry = createMatchTelemetry();
    resetRoomMembersForFreshMatch(world, true);
  } else if (phase === 'CHAPTER_COMPLETE') {
    callbacks.autoGrantFirstRelic();
  }

  setPveWorldMapSelection(ctx, store, nodeId);

  if ((node.kind === 'stage' || node.kind === 'shrine') && node.missionId) {
    callbacks.enterStoryBriefing(node.missionId);
    return { ok: true };
  }
  if (node.kind === 'crossroads') {
    callbacks.enterCrossroads(nodeId);
    return { ok: true };
  }
  if (node.kind === 'town' && node.townId) {
    callbacks.enterTown(nodeId, node.townId);
    return { ok: true };
  }

  if (world.phase !== 'WORLD_MAP') {
    enterPveWorldMap(ctx);
  } else {
    ctx.markRoomStateDirty();
  }
  return { ok: true };
}
