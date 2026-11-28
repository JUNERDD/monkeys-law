import {
  LEGENDARY_RELIC_IDS,
  PVE_BOUNTY_BY_ID,
  PVE_CURIO_BY_ID,
  PVE_TOWN_BY_ID,
  STANDARD_RELIC_IDS,
  clamp,
  hash32,
  type CampaignRelicId,
  type PveBountyId,
  type PveCurioOfferId,
} from '@monkeys-law/shared';
import { ensureHeroProgress, grantHeroXp, syncHeroCombatStats } from '../sim/pve/rpgStats.js';
import { grantSquadRelic } from './pveProgressSync.js';
import type { PveTransitionContext } from './pveTransitions.js';
import type { PersistentWorldMapStore } from './pveWorldMap.js';
import { MAX_TOWN_GIFT_CONSUMABLES, getTownTargetHeroes, guardTownAction } from './pveTown.js';
import type { PveActionResult } from './types.js';

const MAX_ACTIVE_BOUNTIES = 4;

export function townAcceptBountyAction(
  ctx: PveTransitionContext,
  _store: PersistentWorldMapStore,
  playerId: string,
  bountyId: PveBountyId,
): PveActionResult {
  const guard = guardTownAction(ctx, playerId);
  if (!guard.ok) return guard.result;

  const town = PVE_TOWN_BY_ID[guard.townId];
  const bountyDef = PVE_BOUNTY_BY_ID[bountyId];
  if (!bountyDef || !town.availableBountyIds.includes(bountyId)) {
    return { ok: false, reason: 'INVALID_ITEM' };
  }

  const pve = ctx.world.pve!;
  if (
    pve.completedBountyIds.includes(bountyId) ||
    pve.activeBounties.some((b) => b.bountyId === bountyId)
  ) {
    return { ok: false, reason: 'ALREADY_PICKED' };
  }
  if (pve.activeBounties.length >= MAX_ACTIVE_BOUNTIES) {
    return { ok: false, reason: 'INVENTORY_FULL' };
  }

  pve.activeBounties.push({ bountyId, progress: 0, completed: false });
  ctx.syncPersistentFromWorld();
  ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'card_flip' });
  ctx.markRoomStateDirty();
  return { ok: true };
}

export function townClaimBountyAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  playerId: string,
  bountyId: PveBountyId,
): PveActionResult {
  const guard = guardTownAction(ctx, playerId);
  if (!guard.ok) return guard.result;

  const world = ctx.world;
  const pve = world.pve!;
  const idx = pve.activeBounties.findIndex((b) => b.bountyId === bountyId);
  if (idx === -1) {
    return { ok: false, reason: 'INVALID_ITEM' };
  }
  const entry = pve.activeBounties[idx]!;
  if (!entry.completed) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }

  const def = PVE_BOUNTY_BY_ID[bountyId];
  pve.activeBounties.splice(idx, 1);
  if (!pve.completedBountyIds.includes(bountyId)) {
    pve.completedBountyIds.push(bountyId);
  }
  pve.partyGold = Math.min(999999, pve.partyGold + def.rewardGold);

  for (const hero of getTownTargetHeroes(world, guard.player)) {
    const prog = ensureHeroProgress(pve, hero.id);
    if (def.rewardStatPoints && def.rewardStatPoints > 0) {
      prog.statPoints = clamp(prog.statPoints + def.rewardStatPoints, 0, 200);
    }
    grantHeroXp(world, hero, def.rewardXp);
    syncHeroCombatStats(world, hero);
  }

  store.partyGold = pve.partyGold;
  ctx.syncPersistentFromWorld();
  ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'fanfare' });
  ctx.markRoomStateDirty();
  return { ok: true };
}

export function townBuyCurioAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  playerId: string,
  offerId: PveCurioOfferId,
): PveActionResult {
  const guard = guardTownAction(ctx, playerId);
  if (!guard.ok) return guard.result;

  const town = PVE_TOWN_BY_ID[guard.townId];
  const offerDef = PVE_CURIO_BY_ID[offerId];
  if (!offerDef || !town.availableCurioIds.includes(offerId)) {
    return { ok: false, reason: 'INVALID_ITEM' };
  }

  const world = ctx.world;
  const pve = world.pve!;
  if (offerDef.oneTimePerRun && pve.purchasedCurioIds.includes(offerId)) {
    return { ok: false, reason: 'ALREADY_PICKED' };
  }
  if (pve.partyGold < offerDef.goldCost) {
    return { ok: false, reason: 'INSUFFICIENT_GOLD' };
  }

  pve.partyGold -= offerDef.goldCost;
  for (const hero of getTownTargetHeroes(world, guard.player)) {
    const prog = ensureHeroProgress(pve, hero.id);
    if (offerDef.potionsDelta) {
      prog.potions = clamp(prog.potions + offerDef.potionsDelta, 0, MAX_TOWN_GIFT_CONSUMABLES);
    }
    if (offerDef.tonicsDelta) {
      prog.tonics = clamp(prog.tonics + offerDef.tonicsDelta, 0, MAX_TOWN_GIFT_CONSUMABLES);
    }
    if (offerDef.statPointsDelta) {
      prog.statPoints = clamp(prog.statPoints + offerDef.statPointsDelta, 0, 200);
    }
    if (offerDef.xpDelta) {
      grantHeroXp(world, hero, offerDef.xpDelta);
    }
    syncHeroCombatStats(world, hero);
  }

  if (offerDef.grantRandomRelic) {
    const owned = new Set<CampaignRelicId>(pve.activeRelicIds);
    const stdPool = STANDARD_RELIC_IDS.filter((id) => !owned.has(id));
    const pool: readonly CampaignRelicId[] =
      stdPool.length > 0 ? stdPool : LEGENDARY_RELIC_IDS.filter((id) => !owned.has(id));
    if (pool.length > 0) {
      const pickIdx = hash32(world.matchSeed, offerId, pve.purchasedCurioIds.length) % pool.length;
      const relicId = pool[pickIdx];
      if (relicId) {
        grantSquadRelic(world, relicId);
      }
    } else {
      pve.partyGold = Math.min(999999, pve.partyGold + Math.round(offerDef.goldCost * 0.5));
    }
  }

  if (offerDef.oneTimePerRun && !pve.purchasedCurioIds.includes(offerId)) {
    pve.purchasedCurioIds.push(offerId);
  }

  store.partyGold = pve.partyGold;
  ctx.syncPersistentFromWorld();
  ctx.pendingSensoryEvents.push({
    k: 'sfx',
    id: offerDef.grantRandomRelic ? 'card_legendary' : 'loot_gold_chime',
  });
  ctx.markRoomStateDirty();
  return { ok: true };
}
