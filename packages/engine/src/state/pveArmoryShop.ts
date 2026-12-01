import {
  COMPANION_CATALOG,
  PVE_ARMORY_WEAPONS,
  PVE_SHOP_CONSUMABLE_PRICES,
  isPveMatchMode,
  type HeroPveProgress,
  type PveShopItemKind,
  type PveStatKey,
} from '@monkeys-law/shared';
import {
  HERO_MAX_POCKET_CONSUMABLES,
  cloneHeroProgress,
  createDefaultHeroProgress,
  ensureHeroProgress,
  syncHeroCombatStats,
} from '../sim/pve/rpgStats.js';
import { findPlayer, type PveWorldRuntimeState, type WorldState } from '../sim/world.js';
import type { PveTransitionContext } from './pveTransitions.js';
import type { PersistentWorldMapStore } from './pveWorldMap.js';
import { isRoomMember } from './rosterQueries.js';
import type { PveActionResult } from './types.js';

const VALID_STAT_KEYS: ReadonlySet<string> = new Set(['str', 'def', 'mag', 'agi']);
const MAX_STAT_VALUE = 30;

function findAuthorizedHeroForPersonalPveAction(
  world: WorldState,
  playerId: string,
): ReturnType<typeof findPlayer> {
  const player = findPlayer(world, playerId);
  if (
    !player ||
    !isRoomMember(player) ||
    player.isBot ||
    !player.connected ||
    player.team !== 'heroes'
  ) {
    return undefined;
  }
  return player;
}

function getOrCreateHeroProgress(
  world: WorldState,
  store: PersistentWorldMapStore,
  playerId: string,
): HeroPveProgress {
  if (world.pve) {
    return ensureHeroProgress(world.pve, playerId);
  }
  let prog = store.heroProgress[playerId];
  if (!prog) {
    prog = createDefaultHeroProgress();
    store.heroProgress[playerId] = prog;
  }
  return prog;
}

function syncHeroProgressToStore(
  world: WorldState,
  store: PersistentWorldMapStore,
  playerId: string,
): void {
  const player = findPlayer(world, playerId);
  if (world.pve) {
    const live = world.pve.heroProgress[playerId];
    if (live) {
      store.heroProgress[playerId] = cloneHeroProgress(live);
    }
    store.partyGold = world.pve.partyGold;
    if (player) {
      syncHeroCombatStats(world, player);
    }
  }
}

export function allocateStatPointAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  playerId: string,
  stat: PveStatKey,
): PveActionResult {
  const world = ctx.world;
  if (!isPveMatchMode(ctx.getConfig().matchMode)) {
    return { ok: false, reason: 'INVALID_MODE' };
  }
  if (world.phase === 'CAMPAIGN_VICTORY' || world.phase === 'CAMPAIGN_DEFEAT') {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  if (!VALID_STAT_KEYS.has(stat)) {
    return { ok: false, reason: 'INVALID_ITEM' };
  }
  const player = findAuthorizedHeroForPersonalPveAction(world, playerId);
  if (!player) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }
  const prog = getOrCreateHeroProgress(world, store, playerId);
  if (prog.statPoints <= 0) {
    return { ok: false, reason: 'NO_STAT_POINTS' };
  }
  if (prog.stats[stat] >= MAX_STAT_VALUE) {
    return { ok: false, reason: 'STAT_MAXED' };
  }
  prog.statPoints -= 1;
  prog.stats = { ...prog.stats, [stat]: prog.stats[stat] + 1 };
  syncHeroProgressToStore(world, store, playerId);
  ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'pop', pitch: 1.3 });
  ctx.markRoomStateDirty();
  return { ok: true };
}

export function equipPveLoadoutAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  playerId: string,
  loadout: { readonly weaponId?: string; readonly companionId?: string | null },
): PveActionResult {
  const world = ctx.world;
  if (!isPveMatchMode(ctx.getConfig().matchMode)) {
    return { ok: false, reason: 'INVALID_MODE' };
  }
  if (
    world.phase !== 'LOBBY_WARMUP' &&
    world.phase !== 'WORLD_MAP' &&
    world.phase !== 'PVE_TOWN' &&
    world.phase !== 'CHAPTER_COMPLETE' &&
    world.phase !== 'STORY_BRIEFING' &&
    world.phase !== 'PVE_CROSSROADS'
  ) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  const player = findAuthorizedHeroForPersonalPveAction(world, playerId);
  if (!player) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }
  const prog = getOrCreateHeroProgress(world, store, playerId);
  const forged = world.pve ? world.pve.forgedGear : store.forgedGear;

  if (loadout.weaponId !== undefined) {
    const owned =
      prog.unlockedWeaponIds.includes(loadout.weaponId) ||
      forged.some((g) => g.id === loadout.weaponId && g.slot === 'weapon');
    if (!owned) {
      return { ok: false, reason: 'INVALID_LOADOUT' };
    }
    const catalogWeapon = PVE_ARMORY_WEAPONS.find((w) => w.id === loadout.weaponId);
    if (catalogWeapon && prog.level < catalogWeapon.levelReq) {
      return { ok: false, reason: 'INVALID_LOADOUT' };
    }
    prog.equippedWeaponId = loadout.weaponId;
  }
  if (loadout.companionId !== undefined) {
    if (loadout.companionId === null) {
      prog.equippedCompanionId = null;
    } else {
      const owned =
        prog.unlockedCompanionIds.includes(loadout.companionId) ||
        forged.some((g) => g.id === loadout.companionId && g.slot === 'companion');
      if (!owned) {
        return { ok: false, reason: 'INVALID_LOADOUT' };
      }
      prog.equippedCompanionId = loadout.companionId;
    }
  }
  syncHeroProgressToStore(world, store, playerId);
  ctx.markRoomStateDirty();
  return { ok: true };
}

export function buyShopItemAction(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  playerId: string,
  itemKind: PveShopItemKind,
  itemId?: string,
): PveActionResult {
  const world = ctx.world;
  if (!isPveMatchMode(ctx.getConfig().matchMode)) {
    return { ok: false, reason: 'INVALID_MODE' };
  }
  if (
    world.phase !== 'LOBBY_WARMUP' &&
    world.phase !== 'WORLD_MAP' &&
    world.phase !== 'PVE_TOWN' &&
    world.phase !== 'CHAPTER_COMPLETE' &&
    world.phase !== 'PVE_CROSSROADS'
  ) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  const player = findAuthorizedHeroForPersonalPveAction(world, playerId);
  if (
    !player ||
    (player.lifecycle === 'SPECTATOR_QUEUED' && playerId !== ctx.roster.getHostPlayerId())
  ) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }
  const pve: PveWorldRuntimeState | null = world.pve;
  const gold = pve ? pve.partyGold : store.partyGold;
  const prog = getOrCreateHeroProgress(world, store, playerId);

  const spend = (cost: number): boolean => {
    if (gold < cost) return false;
    const nextGold = gold - cost;
    store.partyGold = nextGold;
    if (pve) pve.partyGold = nextGold;
    return true;
  };

  if (itemKind === 'potion_heal') {
    if (prog.potions >= HERO_MAX_POCKET_CONSUMABLES) return { ok: false, reason: 'INVENTORY_FULL' };
    if (!spend(PVE_SHOP_CONSUMABLE_PRICES.potion_heal)) {
      return { ok: false, reason: 'INSUFFICIENT_GOLD' };
    }
    prog.potions += 1;
  } else if (itemKind === 'titan_tonic') {
    if (prog.tonics >= HERO_MAX_POCKET_CONSUMABLES) {
      return { ok: false, reason: 'INVENTORY_FULL' };
    }
    if (!spend(PVE_SHOP_CONSUMABLE_PRICES.titan_tonic)) {
      return { ok: false, reason: 'INSUFFICIENT_GOLD' };
    }
    prog.tonics += 1;
  } else if (itemKind === 'armory_weapon') {
    const weapon = PVE_ARMORY_WEAPONS.find((w) => w.id === itemId);
    if (!weapon) return { ok: false, reason: 'INVALID_ITEM' };
    if (prog.level < weapon.levelReq) return { ok: false, reason: 'INVALID_ITEM' };
    if (prog.unlockedWeaponIds.includes(weapon.id)) {
      return { ok: false, reason: 'ALREADY_PICKED' };
    }
    if (!spend(weapon.shopCost)) return { ok: false, reason: 'INSUFFICIENT_GOLD' };
    prog.unlockedWeaponIds.push(weapon.id);
    prog.equippedWeaponId = weapon.id;
  } else if (itemKind === 'spirit_companion') {
    const companion = COMPANION_CATALOG.find((c) => c.id === itemId);
    if (!companion) return { ok: false, reason: 'INVALID_ITEM' };
    if (prog.unlockedCompanionIds.includes(companion.id)) {
      return { ok: false, reason: 'ALREADY_PICKED' };
    }
    if (!spend(companion.shopCost)) return { ok: false, reason: 'INSUFFICIENT_GOLD' };
    prog.unlockedCompanionIds.push(companion.id);
    prog.equippedCompanionId = companion.id;
  } else {
    return { ok: false, reason: 'INVALID_ITEM' };
  }

  syncHeroProgressToStore(world, store, playerId);
  ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'loot_gold_chime' });
  ctx.markRoomStateDirty();
  return { ok: true };
}
