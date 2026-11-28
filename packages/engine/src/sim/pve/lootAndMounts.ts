import {
  COMPANION_CATALOG,
  DAMAGE_PCT_MIN,
  MAX_ENTITIES_PER_ROOM,
  PVE_ARMORY_WEAPONS,
  clamp,
  getPveLootDef,
  type PveLootKind,
} from '@monkeys-law/shared';
import {
  MAP_OWNER_MOD_ID,
  getWorldClampBounds,
  isPveSquadHero,
  type EntityState,
  type PlayerState,
  type PropState,
  type WorldState,
} from '../world.js';
import { activateTitanMode } from './mountsAndConsumables.js';
import { getTownBuffGoldMult } from './pveTownBuffsAndBounties.js';
import {
  HERO_MAX_POCKET_CONSUMABLES,
  ensureHeroProgress,
  syncHeroCombatStats,
} from './rpgStats.js';

export {
  TITAN_MODE_TICKS,
  activateTitanMode,
  fireCatapultBoulder,
  mountPveMountEntity,
  spawnPveMountEntity,
  tryAutoSaveWithPotion,
  tryUsePocketConsumable,
} from './mountsAndConsumables.js';

export function spawnPveLootEntity(
  world: WorldState,
  lootKind: PveLootKind,
  x: number,
  y: number,
  z = 0,
  opts?: { readonly ownerModId?: string; readonly vx?: number; readonly vy?: number },
): EntityState | null {
  if (world.entities.length >= MAX_ENTITIES_PER_ROOM) {
    return null;
  }
  const def = getPveLootDef(lootKind);
  const bounds = getWorldClampBounds(world);
  const bp = world.arena.beltPlane;
  const clampedZ = bp ? clamp(z, bp.minZ, bp.maxZ) : 0;
  const id = `pve_loot_${lootKind}_${world.nextEngineEntitySeq++}`;
  const ent: EntityState = {
    id,
    ownerModId: opts?.ownerModId ?? MAP_OWNER_MOD_ID,
    kind: 'pve_loot',
    lootKind,
    x: clamp(x, bounds.left + 20, bounds.right - 20),
    y: clamp(y, bounds.top + 20, bounds.bottom - 20),
    z: clampedZ,
    vx: opts?.vx ?? (world.pveRng() * 2 - 1) * 140,
    vy: opts?.vy ?? -210,
    radius: 16,
    solid: false,
    bounciness: 0.4,
    color: def.color,
    emoji: def.emoji,
    ttl: def.ttlSec,
    tag: lootKind,
    gravityScale: 0.85,
    label: def.name.slice(0, 32),
    labelZh: def.nameZh.slice(0, 32),
  };
  world.entities.push(ent);
  return ent;
}

function getSquadGoldBonusMult(world: WorldState): number {
  let mult = 1;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || !isPveSquadHero(p)) continue;
    if (p.companionId === 'glint_fox') mult = Math.max(mult, 1.25);
    if (p.companionId === 'golden_paw') mult = Math.max(mult, 1.15);
  }
  return mult * getTownBuffGoldMult(world.pve?.activeTownBuff);
}

export function collectPveLootEntity(
  world: WorldState,
  hero: PlayerState,
  ent: EntityState,
  removedIds: Set<string>,
): boolean {
  const pve = world.pve;
  const kind = ent.lootKind;
  if (!pve || !kind || !isPveSquadHero(hero) || removedIds.has(ent.id)) {
    return false;
  }
  removedIds.add(ent.id);
  const def = getPveLootDef(kind);
  const prog = ensureHeroProgress(pve, hero.id);
  const hy = hero.y + (world.arena.beltPlane ? hero.z : 0);
  const ey = ent.y + (world.arena.beltPlane ? (ent.z ?? 0) : 0);

  if (kind === 'gold_coin' || kind === 'gold_sack') {
    const amount = Math.max(1, Math.round((def.goldValue ?? 5) * getSquadGoldBonusMult(world)));
    pve.partyGold = Math.min(999999, pve.partyGold + amount);
    world.events.push(
      { k: 'sfx', id: 'loot_gold_chime', x: ent.x, y: ey },
      { k: 'fx', preset: 'stars', x: ent.x, y: ey, color: '#FACC15', count: 4 },
      {
        k: 'float',
        text: `+${amount}G`,
        textZh: `+${amount} 金币`,
        x: hero.x,
        y: hy - hero.radius - 14,
        color: '#FACC15',
      },
    );
    return true;
  }

  if (kind === 'food_apple' || kind === 'food_drumstick' || kind === 'food_roast_feast') {
    const foodBoostMult = hero.companionId === 'truffle_pup' ? 1.5 : 1;
    const healPct = Math.round((def.healPct ?? 20) * foodBoostMult * pve.relicBonuses.healingMult);
    if (hero.maxHp > 0) {
      const healHp = Math.max(1, Math.round((hero.maxHp * healPct) / 100));
      hero.hp = Math.min(hero.maxHp, hero.hp + healHp);
    }
    hero.damagePct = Math.max(DAMAGE_PCT_MIN, hero.damagePct - healPct);
    world.events.push(
      { k: 'sfx', id: 'food_chomp', x: hero.x, y: hy },
      { k: 'fx', preset: 'hearts', x: hero.x, y: hy, color: '#34D399', count: 5 },
      {
        k: 'float',
        text: `+${healPct}% HP!`,
        textZh: `+${healPct}% 生命！`,
        x: hero.x,
        y: hy - hero.radius - 14,
        color: '#34D399',
      },
    );
    return true;
  }

  if (kind === 'potion_heal') {
    if (prog.potions < HERO_MAX_POCKET_CONSUMABLES) {
      prog.potions += 1;
      hero.potions = prog.potions;
      world.events.push(
        { k: 'sfx', id: 'item_pickup', x: hero.x, y: hy },
        {
          k: 'float',
          text: '+1 POTION',
          textZh: '+1 生命药水',
          x: hero.x,
          y: hy - hero.radius - 14,
          color: '#E11D48',
        },
      );
    } else if (hero.maxHp > 0) {
      hero.hp = hero.maxHp;
      world.events.push({ k: 'sfx', id: 'potion_gulp', x: hero.x, y: hy });
    }
    return true;
  }

  if (kind === 'titan_tonic') {
    if (hero.titanTicks <= 0) {
      activateTitanMode(world, hero);
    } else if (prog.tonics < HERO_MAX_POCKET_CONSUMABLES) {
      prog.tonics += 1;
      hero.tonics = prog.tonics;
      world.events.push({ k: 'sfx', id: 'item_pickup', x: hero.x, y: hy });
    }
    return true;
  }

  if (kind === 'companion_egg') {
    const nextCompanion = COMPANION_CATALOG.find((c) => !prog.unlockedCompanionIds.includes(c.id));
    if (nextCompanion) {
      prog.unlockedCompanionIds.push(nextCompanion.id);
      if (prog.equippedCompanionId === null) {
        prog.equippedCompanionId = nextCompanion.id;
      }
      syncHeroCombatStats(world, hero);
      world.events.push(
        { k: 'sfx', id: 'card_legendary', x: hero.x, y: hy },
        {
          k: 'fx',
          preset: 'loot_fountain',
          x: hero.x,
          y: hy,
          color: nextCompanion.accentColor,
          count: 6,
        },
        {
          k: 'float',
          text: `COMPANION: ${nextCompanion.name.toUpperCase()}!`,
          textZh: `灵宠解锁：${nextCompanion.nameZh}！`,
          x: hero.x,
          y: hy - hero.radius - 18,
          color: nextCompanion.accentColor,
        },
      );
    } else {
      pve.partyGold = Math.min(999999, pve.partyGold + 40);
      world.events.push({ k: 'sfx', id: 'loot_gold_chime', x: hero.x, y: hy });
    }
    return true;
  }

  // armory_weapon
  const nextWeapon = PVE_ARMORY_WEAPONS.find((w) => !prog.unlockedWeaponIds.includes(w.id));
  if (nextWeapon) {
    prog.unlockedWeaponIds.push(nextWeapon.id);
    prog.equippedWeaponId = nextWeapon.id;
    syncHeroCombatStats(world, hero);
    world.events.push(
      { k: 'sfx', id: 'card_legendary', x: hero.x, y: hy },
      {
        k: 'fx',
        preset: 'loot_fountain',
        x: hero.x,
        y: hy,
        color: nextWeapon.accentHex,
        count: 6,
      },
      {
        k: 'float',
        text: `ARMORY: ${nextWeapon.name.slice(0, 26)}`,
        textZh: `神兵：${nextWeapon.nameZh.slice(0, 14)}`,
        x: hero.x,
        y: hy - hero.radius - 18,
        color: nextWeapon.accentHex,
      },
    );
  } else {
    pve.partyGold = Math.min(999999, pve.partyGold + 50);
    world.events.push({ k: 'sfx', id: 'loot_gold_chime', x: hero.x, y: hy });
  }
  return true;
}

export function dropEnemyDefeatLoot(world: WorldState, enemy: PlayerState): void {
  if (!world.pve) return;
  const r = world.pveRng();
  const z = enemy.z ?? 0;
  if (enemy.role === 'miniboss' || enemy.role === 'elite') {
    spawnPveLootEntity(world, 'gold_sack', enemy.x, enemy.y - 10, z);
    if (r < 0.45) {
      spawnPveLootEntity(world, 'food_drumstick', enemy.x + 24, enemy.y - 12, z);
    } else if (r < 0.65) {
      spawnPveLootEntity(world, 'titan_tonic', enemy.x + 24, enemy.y - 12, z);
    }
    return;
  }
  spawnPveLootEntity(world, 'gold_coin', enemy.x, enemy.y - 8, z);
  if (r < 0.22) {
    spawnPveLootEntity(world, 'food_apple', enemy.x + 18, enemy.y - 10, z);
  } else if (r < 0.3) {
    spawnPveLootEntity(world, 'potion_heal', enemy.x + 18, enemy.y - 10, z);
  }
}

export function dropBossLootFountain(world: WorldState, boss: PlayerState): void {
  if (!world.pve) return;
  const z = boss.z ?? 0;
  const drops: readonly PveLootKind[] = [
    'gold_sack',
    'gold_sack',
    'gold_coin',
    'gold_coin',
    'food_roast_feast',
    world.pveRng() < 0.5 ? 'armory_weapon' : 'companion_egg',
  ];
  for (let i = 0; i < drops.length; i++) {
    const spread = (i - (drops.length - 1) * 0.5) * 34;
    spawnPveLootEntity(world, drops[i]!, boss.x + spread * 0.4, boss.y - 14, z, {
      vx: spread * 3.2,
      vy: -280 - (i % 3) * 45,
    });
  }
}

export function dropChestLoot(world: WorldState, prop: PropState): void {
  const z = prop.z ?? 0;
  spawnPveLootEntity(world, 'gold_sack', prop.x - 16, prop.y - 10, z, { vx: -110, vy: -240 });
  spawnPveLootEntity(world, 'gold_coin', prop.x + 16, prop.y - 10, z, { vx: 110, vy: -240 });
  const roll = world.pveRng();
  const bonus: PveLootKind =
    roll < 0.28
      ? 'food_drumstick'
      : roll < 0.52
        ? 'titan_tonic'
        : roll < 0.72
          ? 'potion_heal'
          : roll < 0.88
            ? 'armory_weapon'
            : 'companion_egg';
  spawnPveLootEntity(world, bonus, prop.x, prop.y - 14, z, { vx: 0, vy: -290 });
}
