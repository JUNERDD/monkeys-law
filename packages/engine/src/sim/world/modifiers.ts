import {
  ARENA_GRAVITY_MAX_MAGNITUDE,
  ARENA_RULE_CLAMPS,
  DT,
  EFFECTIVE_GRAVITY_Y_MAX,
  EFFECTIVE_GRAVITY_Y_MIN,
  PLAYER_MOD_NUMERIC_CLAMPS,
  clamp,
  getPveMountDef,
} from '@monkeys-law/shared';
import type { PlayerModKey, PlayerModValueMap } from '@monkeys-law/shared';
import {
  getTownBuffAttackDamageMult,
  getTownBuffMoveSpeedMult,
} from '../pve/pveTownBuffsAndBounties.js';
import { syncHeroAwakeningState } from '../pve/enemyRigState.js';
import {
  computeEffectiveHeroBuild,
  computeHeroAgiSpeedMult,
  computeHeroStrDamageMult,
} from '../pve/rpgStats.js';
import { isPveSquadHero } from './hostility.js';
import { MAP_OWNER_MOD_ID, type ModModifierRecord, type PlayerState } from './playerTypes.js';
import { trackModInRegistry } from './registry.js';
import type { ActiveModSlotInfo, WorldState } from './worldTypes.js';

/**
 * Applies a timed player modifier owned by `'__map__'` (used for collectible stage items).
 */
export function setTimedMapPlayerMod<K extends PlayerModKey>(
  world: WorldState,
  playerId: string,
  key: K,
  value: PlayerModValueMap[K],
  durationSec: number,
): void {
  trackModInRegistry(world.modifiers, MAP_OWNER_MOD_ID);
  let byPlayer = world.modifiers.playerMods.get(MAP_OWNER_MOD_ID);
  if (!byPlayer) {
    byPlayer = new Map();
    world.modifiers.playerMods.set(MAP_OWNER_MOD_ID, byPlayer);
  }
  let byKey = byPlayer.get(playerId);
  if (!byKey) {
    byKey = new Map();
    byPlayer.set(playerId, byKey);
  }
  byKey.set(key, {
    modId: MAP_OWNER_MOD_ID,
    key,
    value,
    expiresAtTime: world.matchTick * DT + durationSec,
  });
}

function getOrderedActiveModIds(world: WorldState): string[] {
  const excluded = new Set<string>();
  const activeSlots: ActiveModSlotInfo[] = [];

  for (const slot of world.activeModSlots) {
    if (slot.status === 'DISABLED_BY_BREAKER' || slot.status === 'EVICTED') {
      excluded.add(slot.modId);
    } else {
      activeSlots.push(slot);
    }
  }

  activeSlots.sort((a, b) => {
    if (a.activatedAtRound !== b.activatedAtRound) {
      return a.activatedAtRound - b.activatedAtRound;
    }
    if (a.activatedOrder !== b.activatedOrder) {
      return a.activatedOrder - b.activatedOrder;
    }
    return a.slotIndex - b.slotIndex;
  });

  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const slot of activeSlots) {
    if (!seen.has(slot.modId)) {
      seen.add(slot.modId);
      ordered.push(slot.modId);
    }
  }

  for (const modId of world.modifiers.insertionOrder) {
    if (!seen.has(modId) && !excluded.has(modId)) {
      seen.add(modId);
      ordered.push(modId);
    }
  }

  return ordered;
}

export function expireTimedModifiers(world: WorldState): boolean {
  const nowSec = world.matchTick * DT;
  let changed = false;

  for (const [modId, byPlayer] of world.modifiers.playerMods) {
    for (const [playerId, byKey] of byPlayer) {
      for (const [key, record] of byKey) {
        if (record.expiresAtTime !== null && nowSec >= record.expiresAtTime - 1e-9) {
          byKey.delete(key);
          changed = true;
        }
      }
      if (byKey.size === 0) {
        byPlayer.delete(playerId);
      }
    }
    if (byPlayer.size === 0) {
      world.modifiers.playerMods.delete(modId);
    }
  }

  return changed;
}

type NumericPlayerModKey = keyof typeof PLAYER_MOD_NUMERIC_CLAMPS;

const NUMERIC_PLAYER_MOD_KEYS: readonly NumericPlayerModKey[] = [
  'scale',
  'speedMult',
  'dashPowerMult',
  'dashCooldownMult',
  'knockbackTakenMult',
  'bounciness',
  'jumpMult',
  'gravityMult',
  'damageDealtMult',
];

function multiplyPerModNumeric(
  byKey: Map<PlayerModKey, ModModifierRecord>,
  key: NumericPlayerModKey,
  current: number,
): number {
  const rec = byKey.get(key);
  if (!rec || typeof rec.value !== 'number') {
    return current;
  }
  const bounds = PLAYER_MOD_NUMERIC_CLAMPS[key].perMod;
  return current * clamp(rec.value, bounds.min, bounds.max);
}

export function recomputePlayerModifiers(world: WorldState, player: PlayerState): void {
  const orderedModIds = getOrderedActiveModIds(world);
  const sketchSpeedPenalty = player.heldSketchSpec ? player.heldSketchSpec.speedPenaltyMult : 1;
  const acc: Record<NumericPlayerModKey, number> = {
    scale: player.scale,
    speedMult: player.pveSpeedMult * sketchSpeedPenalty,
    dashPowerMult: 1,
    dashCooldownMult: 1,
    knockbackTakenMult: 1,
    bounciness: 1,
    jumpMult: 1,
    gravityMult: 1,
    damageDealtMult: 1,
  };
  let invertControls = false;
  let slippery = false;
  let badgeEmoji: string | null = null;

  // Apply persistent PvE Squad Relic + RPG + Awakening + Titan + Mount modifiers to active Heroes
  if (world.pve && isPveSquadHero(player)) {
    const relic = world.pve.relicBonuses;
    const awakenMods = syncHeroAwakeningState(world, player);
    acc.speedMult *= relic.speedMult * awakenMods.speedMult;
    acc.knockbackTakenMult *= relic.knockbackTakenMult;
    acc.jumpMult *= relic.jumpMult;
    acc.damageDealtMult *= relic.damageDealtMult * awakenMods.damageDealtMult;
    acc.dashCooldownMult *= awakenMods.cooldownMult;

    const prog = world.pve.heroProgress[player.id];
    if (prog) {
      const build = computeEffectiveHeroBuild(prog, world.pve.forgedGear);
      acc.damageDealtMult *= computeHeroStrDamageMult(build.stats);
      acc.speedMult *= computeHeroAgiSpeedMult(build.stats);
    }
    if (player.titanTicks > 0) {
      acc.scale *= 1.45;
      acc.damageDealtMult *= 1.45;
    }
    if (player.mountKind) {
      acc.speedMult *= getPveMountDef(player.mountKind).speedMult;
    }
    if (world.pve.activeTownBuff) {
      acc.speedMult *= getTownBuffMoveSpeedMult(world.pve.activeTownBuff);
      acc.damageDealtMult *= getTownBuffAttackDamageMult(world.pve.activeTownBuff);
    }
  } else {
    player.awakenedTier = 0;
    delete player.sealAuraMask;
  }

  for (const modId of orderedModIds) {
    const byKey = world.modifiers.playerMods.get(modId)?.get(player.id);
    if (!byKey) {
      continue;
    }
    for (const key of NUMERIC_PLAYER_MOD_KEYS) {
      acc[key] = multiplyPerModNumeric(byKey, key, acc[key]);
    }

    const invertRec = byKey.get('invertControls');
    if (invertRec && typeof invertRec.value === 'boolean') {
      invertControls = invertControls !== invertRec.value;
    }

    const slipRec = byKey.get('slippery');
    if (slipRec && typeof slipRec.value === 'boolean') {
      slippery = slippery || slipRec.value;
    }

    const badgeRec = byKey.get('badgeEmoji');
    if (badgeRec) {
      badgeEmoji = typeof badgeRec.value === 'string' ? badgeRec.value : null;
    }
  }

  for (const key of NUMERIC_PLAYER_MOD_KEYS) {
    const bounds = PLAYER_MOD_NUMERIC_CLAMPS[key].global;
    player.mods[key] = clamp(acc[key], bounds.min, bounds.max);
  }
  player.mods.invertControls = invertControls;
  player.mods.slippery = slippery;
  player.mods.badgeEmoji = badgeEmoji;
  player.radius = player.baseRadius * player.mods.scale;
}

export function recomputeArenaRules(world: WorldState): void {
  const orderedModIds = getOrderedActiveModIds(world);

  let frictionMult = 1;
  let shrinkRateMult = 1;
  let modGravityX = 0;
  let modGravityY = 0;
  let bumpBorder = false;
  let themeTint: string | null = null;

  for (const modId of orderedModIds) {
    const entry = world.modifiers.arenaRules.get(modId);
    if (!entry) {
      continue;
    }
    if (entry.frictionMult !== undefined) {
      frictionMult *= clamp(
        entry.frictionMult,
        ARENA_RULE_CLAMPS.frictionMult.perMod.min,
        ARENA_RULE_CLAMPS.frictionMult.perMod.max,
      );
    }
    if (entry.shrinkRateMult !== undefined) {
      shrinkRateMult *= clamp(
        entry.shrinkRateMult,
        ARENA_RULE_CLAMPS.shrinkRateMult.perMod.min,
        ARENA_RULE_CLAMPS.shrinkRateMult.perMod.max,
      );
    }
    if (entry.gravityX !== undefined) {
      modGravityX += clamp(
        entry.gravityX,
        ARENA_RULE_CLAMPS.gravityX.perMod.min,
        ARENA_RULE_CLAMPS.gravityX.perMod.max,
      );
    }
    if (entry.gravityY !== undefined) {
      modGravityY += clamp(
        entry.gravityY,
        ARENA_RULE_CLAMPS.gravityY.perMod.min,
        ARENA_RULE_CLAMPS.gravityY.perMod.max,
      );
    }
    if (entry.bumpBorder !== undefined) {
      bumpBorder = bumpBorder || entry.bumpBorder;
    }
    if (entry.themeTint !== undefined) {
      themeTint = entry.themeTint;
    }
  }

  frictionMult = clamp(
    frictionMult,
    ARENA_RULE_CLAMPS.frictionMult.global.min,
    ARENA_RULE_CLAMPS.frictionMult.global.max,
  );
  shrinkRateMult = clamp(
    shrinkRateMult,
    ARENA_RULE_CLAMPS.shrinkRateMult.global.min,
    ARENA_RULE_CLAMPS.shrinkRateMult.global.max,
  );
  modGravityX = clamp(
    modGravityX,
    ARENA_RULE_CLAMPS.gravityX.global.min,
    ARENA_RULE_CLAMPS.gravityX.global.max,
  );
  modGravityY = clamp(
    modGravityY,
    ARENA_RULE_CLAMPS.gravityY.global.min,
    ARENA_RULE_CLAMPS.gravityY.global.max,
  );

  const gMag = Math.hypot(modGravityX, modGravityY);
  if (gMag > ARENA_GRAVITY_MAX_MAGNITUDE) {
    const scale = ARENA_GRAVITY_MAX_MAGNITUDE / gMag;
    modGravityX *= scale;
    modGravityY *= scale;
  }

  world.arena.frictionMult = frictionMult;
  world.arena.shrinkRateMult = shrinkRateMult;
  world.arena.gravityX = modGravityX;
  world.arena.gravityY = clamp(
    world.arena.baseGravityY + modGravityY,
    EFFECTIVE_GRAVITY_Y_MIN,
    EFFECTIVE_GRAVITY_Y_MAX,
  );
  world.arena.bumpBorder = bumpBorder && !world.arena.beltPlane;
  world.arena.themeTint = themeTint;
}

export function recomputeAllModifiers(world: WorldState): void {
  recomputeArenaRules(world);
  for (let i = 0; i < world.players.length; i++) {
    const player = world.players[i];
    if (player) {
      recomputePlayerModifiers(world, player);
    }
  }
}
