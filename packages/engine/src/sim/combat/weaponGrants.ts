import {
  DAMAGE_PCT_MIN,
  MAX_ENTITIES_PER_ROOM,
  STAGE_ITEM_STATS,
  clamp,
  getWeaponDef,
  type MapPickupKind,
} from '@monkeys-law/shared';
import { createStageItemEntity } from '../maps.js';
import {
  MAP_OWNER_MOD_ID,
  getOrCreatePlayerTelemetry,
  isPveSquadHero,
  isTelemetryTrackedActor,
  recomputePlayerModifiers,
  type EntityState,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { addPlayerUltimateCharge } from './combatTypes.js';

export function consumeOneHeldItemUse(player: PlayerState, world?: WorldState): void {
  player.heldItemUses = Math.max(0, player.heldItemUses - 1);
  if (player.heldItemUses <= 0) {
    const hadSketch = player.heldSketchId !== null || player.heldSketchSpec !== null;
    player.heldItem = null;
    player.heldItemUses = 0;
    player.heldItemMaxUses = 0;
    player.heldSketchId = null;
    player.heldSketchSpec = null;
    if (hadSketch && world) {
      recomputePlayerModifiers(world, player);
    }
  }
}

/**
 * Equips an equippable weapon or instantly applies a consumable pickup (`peach_heal`,
 * `star_orb`, `ult_core`) to `player`. Shared by stage pickups and Mod `api.giveWeapon`.
 */
export function applyWeaponGrantToPlayer(
  world: WorldState,
  player: PlayerState,
  kind: MapPickupKind,
  explicitUses?: number,
): boolean {
  const def = getWeaponDef(kind);
  if (isTelemetryTrackedActor(player)) {
    getOrCreatePlayerTelemetry(world.telemetry, player.id).itemPickups += 1;
  }

  // Instant-effect consumables
  if (kind === 'peach_heal') {
    const healMult = world.pve && isPveSquadHero(player) ? world.pve.relicBonuses.healingMult : 1;
    const heal = Math.round(STAGE_ITEM_STATS.peach_heal.healPct * healMult);
    player.damagePct = Math.max(DAMAGE_PCT_MIN, player.damagePct - heal);
    world.events.push(
      { k: 'sfx', id: 'item_pickup', x: player.x, y: player.y },
      { k: 'fx', preset: 'hearts', x: player.x, y: player.y, color: def.color, count: 5 },
      {
        k: 'float',
        text: `-${heal}% HEAL!`,
        textZh: `-${heal}% 回复！`,
        x: player.x,
        y: player.y - player.radius - 12,
        color: '#FB7185',
      },
    );
    return true;
  }

  if (kind === 'star_orb') {
    const stats = STAGE_ITEM_STATS.star_orb;
    player.starArmorTimer = Math.max(player.starArmorTimer, stats.durationSec);
    world.events.push(
      { k: 'sfx', id: 'fanfare', x: player.x, y: player.y },
      { k: 'fx', preset: 'star_burst', x: player.x, y: player.y, color: stats.color, count: 6 },
      { k: 'fx', preset: 'stars', x: player.x, y: player.y, color: stats.color, count: 5 },
      {
        k: 'float',
        text: 'STAR ARMOR!',
        textZh: '星辉霸体！',
        x: player.x,
        y: player.y - player.radius - 12,
        color: '#FACC15',
      },
    );
    return true;
  }

  if (kind === 'ult_core') {
    const gain = STAGE_ITEM_STATS.ult_core.ultChargeGain;
    addPlayerUltimateCharge(world, player, gain);
    world.events.push(
      { k: 'sfx', id: 'item_pickup', x: player.x, y: player.y, pitch: 1.25 },
      { k: 'fx', preset: 'shockwave', x: player.x, y: player.y, color: '#F4C430', count: 1 },
      { k: 'fx', preset: 'ultimate_aura', x: player.x, y: player.y, color: def.color, count: 6 },
      {
        k: 'float',
        text: `${def.name.en.toUpperCase()}!`,
        textZh: `${def.name['zh-CN']}！`,
        x: player.x,
        y: player.y - player.radius - 12,
        color: def.color,
      },
    );
    return true;
  }

  // Equippable weapons/tools replace or fill heldItem slot
  const relicBonusUses =
    world.pve && isPveSquadHero(player) ? world.pve.relicBonuses.weaponBonusUses : 0;
  const uses =
    explicitUses !== undefined
      ? clamp(Math.round(explicitUses), 1, 10)
      : clamp(def.uses + relicBonusUses, 1, 10);
  const hadSketch = player.heldSketchId !== null || player.heldSketchSpec !== null;
  player.heldItem = kind;
  player.heldItemUses = uses;
  player.heldItemMaxUses = uses;
  player.heldSketchId = null;
  player.heldSketchSpec = null;
  player.itemFireCooldown = 0;
  if (hadSketch) {
    recomputePlayerModifiers(world, player);
  }

  world.events.push(
    { k: 'sfx', id: 'item_pickup', x: player.x, y: player.y },
    { k: 'fx', preset: 'stars', x: player.x, y: player.y, color: def.color, count: 4 },
    {
      k: 'float',
      text: `${def.name.en.toUpperCase()}!`,
      textZh: `${def.name['zh-CN']}！`,
      x: player.x,
      y: player.y - player.radius - 12,
      color: def.color,
    },
  );
  return true;
}

export function collectStageItem(
  world: WorldState,
  player: PlayerState,
  item: EntityState,
  removedIds: Set<string>,
): boolean {
  const kind = item.pickupKind;
  if (!kind || removedIds.has(item.id)) {
    return false;
  }
  removedIds.add(item.id);
  return applyWeaponGrantToPlayer(world, player, kind);
}

export function shatterSupplyCrateEntity(
  world: WorldState,
  crate: EntityState,
  removedIds: Set<string>,
): void {
  if (removedIds.has(crate.id)) {
    return;
  }
  removedIds.add(crate.id);
  const dropKind: MapPickupKind = crate.dropWeaponKind ?? 'katana';
  world.events.push(
    { k: 'sfx', id: 'wood_shatter', x: crate.x, y: crate.y },
    { k: 'fx', preset: 'debris_wood', x: crate.x, y: crate.y, count: 6 },
    { k: 'fx', preset: 'stars', x: crate.x, y: crate.y, color: '#F4C430', count: 4 },
  );
  if (world.entities.length < MAX_ENTITIES_PER_ROOM) {
    const item = createStageItemEntity(world, dropKind, crate.x, crate.y - 8, MAP_OWNER_MOD_ID);
    item.vy = -160;
    world.entities.push(item);
  }
}
