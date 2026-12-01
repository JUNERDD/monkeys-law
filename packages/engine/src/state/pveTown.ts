import {
  DEFAULT_CAMPAIGN_MISSION_ID,
  LOCAL_TOWN_RESIDENT_BY_ID,
  PVE_NPC_BY_ID,
  PVE_PHASE_DURATIONS,
  PVE_TOWN_BUFF_BY_ID,
  PVE_TOWN_BY_ID,
  clamp,
  getWalkableTownStage,
  isPveMatchMode,
  normalizeCampaignMissionId,
  sanitizeText,
  type AllTownNpcId,
  type LocalTownResidentId,
  type PveNpcId,
  type PveTownBuffId,
  type PveTownId,
  type PveWorldMapNodeId,
} from '@monkeys-law/shared';
import { createPveRuntimeState } from '../sim/pve/campaignState.js';
import { ensureHeroProgress, grantHeroXp, syncHeroCombatStats } from '../sim/pve/rpgStats.js';
import { populateWalkableTownStage } from '../sim/pve/walkableTownEngine.js';
import { findPlayer, isPveSquadHero, type PlayerState, type WorldState } from '../sim/world.js';
import { initializeAgentIntermissionTimer } from './pveIntermissionAuto.js';
import type { PveTransitionContext } from './pveTransitions.js';
import { recomputeUnlockedMapNodes, type PersistentWorldMapStore } from './pveWorldMap.js';
import { isRoomMember } from './rosterQueries.js';
import type { PveActionResult } from './types.js';

export {
  townAcceptBountyAction,
  townBuyCurioAction,
  townClaimBountyAction,
} from './pveTownBountiesAndCurios.js';

export const MAX_TOWN_GIFT_CONSUMABLES = 9;

export function getTownTargetHeroes(world: WorldState, fallbackPlayer: PlayerState): PlayerState[] {
  const squad = world.players.filter((p) => isPveSquadHero(p));
  return squad.length > 0 ? squad : [fallbackPlayer];
}

function findAuthorizedTownActor(ctx: PveTransitionContext, playerId: string): PlayerState | null {
  const player = findPlayer(ctx.world, playerId);
  if (
    !player ||
    !isRoomMember(player) ||
    player.isBot ||
    !player.connected ||
    player.team !== 'heroes' ||
    (player.lifecycle === 'SPECTATOR_QUEUED' && playerId !== ctx.roster.getHostPlayerId()) ||
    !ctx.roster.isAuthorizedPveActor(playerId)
  ) {
    return null;
  }
  return player;
}

export function guardTownAction(
  ctx: PveTransitionContext,
  playerId: string,
):
  | { readonly ok: true; readonly player: PlayerState; readonly townId: PveTownId }
  | { readonly ok: false; readonly result: PveActionResult } {
  const world = ctx.world;
  if (!isPveMatchMode(ctx.getConfig().matchMode)) {
    return { ok: false, result: { ok: false, reason: 'INVALID_MODE' } };
  }
  const pve = world.pve;
  if (world.phase !== 'PVE_TOWN' || !pve || !pve.currentTownId) {
    return { ok: false, result: { ok: false, reason: 'INVALID_PHASE' } };
  }
  const player = findAuthorizedTownActor(ctx, playerId);
  if (!player) {
    return { ok: false, result: { ok: false, reason: 'UNAUTHORIZED' } };
  }
  return { ok: true, player, townId: pve.currentTownId };
}

export function enterPveTownAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  nodeId: PveWorldMapNodeId,
  townId: PveTownId,
): void {
  const world = ctx.world;
  const from = world.phase;
  ctx.clearPveAsyncEpochs();

  if (!world.pve) {
    const missionId = normalizeCampaignMissionId(
      ctx.getConfig().campaignMissionId ?? DEFAULT_CAMPAIGN_MISSION_ID,
    );
    world.pve = createPveRuntimeState(missionId, ctx.getPersistentProgress());
  }
  const pve = world.pve;
  pve.currentNodeId = nodeId;
  pve.currentTownId = townId;
  pve.crossroads = null;
  store.currentNodeId = nodeId;
  store.currentTownId = townId;

  if (!pve.completedNodeIds.includes(nodeId)) {
    pve.completedNodeIds.push(nodeId);
  }
  const graph = recomputeUnlockedMapNodes(
    pve.completedNodeIds,
    pve.completedChapters,
    pve.completedSideQuests,
    pve.unlockedNodeIds,
    pve.epochState.cycle,
  );
  pve.completedNodeIds = graph.completedNodeIds;
  pve.unlockedNodeIds = graph.unlockedNodeIds;

  world.phase = 'PVE_TOWN';
  world.phaseTimeLeftSec = PVE_PHASE_DURATIONS.PVE_TOWN;
  initializeAgentIntermissionTimer(world, ctx.roster, 'PVE_TOWN');
  populateWalkableTownStage(world, townId, pve.epochState.cycle);
  ctx.syncPersistentFromWorld();
  ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'fanfare' });
  ctx.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from,
    to: 'PVE_TOWN',
    round: world.round,
  });
  ctx.markRoomStateDirty();
}

export function townTalkNpcAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  playerId: string,
  npcId: AllTownNpcId,
): PveActionResult {
  const guard = guardTownAction(ctx, playerId);
  if (!guard.ok) return guard.result;

  const town = PVE_TOWN_BY_ID[guard.townId];
  const world = ctx.world;
  const pve = world.pve!;
  const isCycle2OrLater = pve.epochState.cycle !== 'chronicle_1';
  const stageDef = getWalkableTownStage(guard.townId);
  const sched = stageDef.npcSchedules.find((s) => s.npcId === npcId);

  if (Object.prototype.hasOwnProperty.call(LOCAL_TOWN_RESIDENT_BY_ID, npcId)) {
    const resident = LOCAL_TOWN_RESIDENT_BY_ID[npcId as LocalTownResidentId];
    if (!resident || resident.townId !== guard.townId) {
      return { ok: false, reason: 'INVALID_ITEM' };
    }
    if (!pve.talkedNpcIds.includes(npcId)) {
      pve.talkedNpcIds.push(npcId);
      pve.partyGold = Math.min(999999, pve.partyGold + 25);
      ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'fanfare' });
    } else {
      ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'pop', pitch: 1.1 });
    }
    ctx.pendingSensoryEvents.push({
      k: 'speech_bubble',
      speakerId: npcId,
      text: sanitizeText(isCycle2OrLater ? resident.barkCycle2 : resident.barkCycle1, 160),
      textZh: sanitizeText(isCycle2OrLater ? resident.barkCycle2Zh : resident.barkCycle1Zh, 160),
      tone: 'chronicler',
      durationMs: 3800,
    });
    store.partyGold = pve.partyGold;
    ctx.syncPersistentFromWorld();
    ctx.markRoomStateDirty();
    return { ok: true };
  }

  const guildNpcId = npcId as PveNpcId;
  const npcDef = PVE_NPC_BY_ID[guildNpcId];
  if (!npcDef || !town.npcIds.includes(guildNpcId)) {
    return { ok: false, reason: 'INVALID_ITEM' };
  }

  if (!pve.talkedNpcIds.includes(guildNpcId)) {
    pve.talkedNpcIds.push(guildNpcId);
    const gift = npcDef.firstTalkGift;
    if (gift.kind === 'gold') {
      pve.partyGold = Math.min(999999, pve.partyGold + gift.amount);
    } else {
      for (const hero of getTownTargetHeroes(world, guard.player)) {
        const prog = ensureHeroProgress(pve, hero.id);
        if (gift.kind === 'potion') {
          prog.potions = clamp(prog.potions + gift.amount, 0, MAX_TOWN_GIFT_CONSUMABLES);
          syncHeroCombatStats(world, hero);
        } else if (gift.kind === 'tonic') {
          prog.tonics = clamp(prog.tonics + gift.amount, 0, MAX_TOWN_GIFT_CONSUMABLES);
          syncHeroCombatStats(world, hero);
        } else if (gift.kind === 'xp') {
          grantHeroXp(world, hero, gift.amount);
        }
      }
    }
    ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'fanfare' });
  } else {
    ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'pop', pitch: 1.1 });
  }
  const barkEn = sched
    ? isCycle2OrLater
      ? sched.ambientBarkCycle2
      : sched.ambientBarkCycle1
    : npcDef.dialogue.greeting;
  const barkZh = sched
    ? isCycle2OrLater
      ? sched.ambientBarkCycle2Zh
      : sched.ambientBarkCycle1Zh
    : npcDef.dialogue.greetingZh;
  ctx.pendingSensoryEvents.push({
    k: 'speech_bubble',
    speakerId: guildNpcId,
    text: sanitizeText(barkEn, 160),
    textZh: sanitizeText(barkZh, 160),
    tone: 'chronicler',
    durationMs: 3800,
  });

  store.partyGold = pve.partyGold;
  ctx.syncPersistentFromWorld();
  ctx.markRoomStateDirty();
  return { ok: true };
}

export function townOrderMealAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  playerId: string,
  buffId: PveTownBuffId,
): PveActionResult {
  const guard = guardTownAction(ctx, playerId);
  if (!guard.ok) return guard.result;

  const town = PVE_TOWN_BY_ID[guard.townId];
  const buffDef = PVE_TOWN_BUFF_BY_ID[buffId];
  if (!buffDef || !town.availableBuffIds.includes(buffId)) {
    return { ok: false, reason: 'INVALID_ITEM' };
  }

  const world = ctx.world;
  const pve = world.pve!;
  if (pve.partyGold < buffDef.goldCost) {
    return { ok: false, reason: 'INSUFFICIENT_GOLD' };
  }
  pve.partyGold -= buffDef.goldCost;
  pve.activeTownBuff = buffId;

  for (const hero of getTownTargetHeroes(world, guard.player)) {
    hero.damagePct = 0;
    syncHeroCombatStats(world, hero, { refillHp: true, refillMana: true });
  }

  store.partyGold = pve.partyGold;
  store.activeTownBuff = buffId;
  ctx.syncPersistentFromWorld();
  ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'food_chomp' });
  ctx.markRoomStateDirty();
  return { ok: true };
}

export function leaveTownAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  playerId: string,
): PveActionResult {
  const world = ctx.world;
  if (!isPveMatchMode(ctx.getConfig().matchMode)) {
    return { ok: false, reason: 'INVALID_MODE' };
  }
  if (world.phase !== 'PVE_TOWN' || !world.pve) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  if (!findAuthorizedTownActor(ctx, playerId)) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }

  world.pve.currentTownId = null;
  world.pve.walkableTown = null;
  store.currentTownId = null;
  world.phase = 'WORLD_MAP';
  world.phaseTimeLeftSec = 0;
  initializeAgentIntermissionTimer(world, ctx.roster, 'WORLD_MAP');
  ctx.syncPersistentFromWorld();
  ctx.pendingSideEffects.push({
    type: 'PHASE_CHANGED',
    from: 'PVE_TOWN',
    to: 'WORLD_MAP',
    round: world.round,
  });
  ctx.markRoomStateDirty();
  return { ok: true };
}
