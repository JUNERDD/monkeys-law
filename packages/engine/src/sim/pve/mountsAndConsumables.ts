import {
  DAMAGE_PCT_MIN,
  MAX_ENTITIES_PER_ROOM,
  clamp,
  getPveMountDef,
  type CombatantTeam,
  type PveMountKind,
} from '@monkeys-law/shared';
import {
  ENGINE_OWNER_MOD_ID,
  MAP_OWNER_MOD_ID,
  isPveSquadHero,
  recomputePlayerModifiers,
  type EntityState,
  type PlayerState,
  type PropState,
  type WorldState,
} from '../world.js';
import { ensureHeroProgress } from './rpgStats.js';

export const TITAN_MODE_TICKS = 300; // 10s @ 30Hz

export function spawnPveMountEntity(
  world: WorldState,
  mountKind: PveMountKind,
  x: number,
  y: number,
  z = 0,
): EntityState | null {
  if (world.entities.length >= MAX_ENTITIES_PER_ROOM) {
    return null;
  }
  const def = getPveMountDef(mountKind);
  const bp = world.arena.beltPlane;
  const id = `pve_mount_${mountKind}_${world.nextEngineEntitySeq++}`;
  const ent: EntityState = {
    id,
    ownerModId: MAP_OWNER_MOD_ID,
    kind: 'pve_mount',
    mountKind,
    x,
    y,
    z: bp ? clamp(z, bp.minZ, bp.maxZ) : 0,
    vx: 0,
    vy: 0,
    radius: 26,
    solid: false,
    static: true,
    persistent: true,
    bounciness: 0,
    color: def.primaryColor,
    emoji: def.emoji,
    ttl: 999,
    tag: mountKind,
    label: def.name.slice(0, 32),
    labelZh: def.nameZh.slice(0, 32),
  };
  world.entities.push(ent);
  return ent;
}

export function mountPveMountEntity(
  world: WorldState,
  hero: PlayerState,
  ent: EntityState,
  removedIds: Set<string>,
): boolean {
  if (
    !world.pve ||
    !ent.mountKind ||
    !isPveSquadHero(hero) ||
    hero.mountKind ||
    removedIds.has(ent.id)
  ) {
    return false;
  }
  removedIds.add(ent.id);
  const def = getPveMountDef(ent.mountKind);
  hero.mountKind = ent.mountKind;
  hero.mountHp = def.hp;
  recomputePlayerModifiers(world, hero);
  const hy = hero.y + (world.arena.beltPlane ? hero.z : 0);
  world.events.push(
    { k: 'sfx', id: 'fanfare', x: hero.x, y: hy, vol: 0.85 },
    { k: 'fx', preset: 'stars', x: hero.x, y: hy, color: def.accentColor, count: 6 },
    {
      k: 'float',
      text: `MOUNTED ${def.name.slice(0, 20).toUpperCase()}!`,
      textZh: `骑乘：${def.nameZh}！`,
      x: hero.x,
      y: hy - hero.radius - 18,
      color: def.accentColor,
    },
  );
  return true;
}

export function activateTitanMode(world: WorldState, hero: PlayerState): void {
  hero.titanTicks = TITAN_MODE_TICKS;
  recomputePlayerModifiers(world, hero);
  const hy = hero.y + (world.arena.beltPlane ? hero.z : 0);
  world.events.push(
    { k: 'sfx', id: 'titan_transform', x: hero.x, y: hy },
    { k: 'fx', preset: 'ultimate_aura', x: hero.x, y: hy, color: '#F97316', count: 8 },
    {
      k: 'float',
      text: 'TITAN MODE!',
      textZh: '巨神形态！',
      x: hero.x,
      y: hy - hero.radius - 20,
      color: '#F97316',
    },
  );
}

export function tryAutoSaveWithPotion(world: WorldState, hero: PlayerState): boolean {
  if (!world.pve || !isPveSquadHero(hero) || hero.potions <= 0) {
    return false;
  }
  const prog = ensureHeroProgress(world.pve, hero.id);
  const nextPotions = Math.max(0, Math.min(hero.potions, prog.potions) - 1);
  hero.potions = nextPotions;
  prog.potions = nextPotions;
  hero.hp = hero.maxHp > 0 ? hero.maxHp : 1;
  hero.damagePct = DAMAGE_PCT_MIN;
  hero.invulnTicks = Math.max(hero.invulnTicks, 45);
  const hy = hero.y + (world.arena.beltPlane ? hero.z : 0);
  world.events.push(
    { k: 'sfx', id: 'potion_gulp', x: hero.x, y: hy },
    { k: 'fx', preset: 'hearts', x: hero.x, y: hy, color: '#E11D48', count: 7 },
    {
      k: 'float',
      text: 'POTION AUTO-SAVE!',
      textZh: '红药水自动救命！',
      x: hero.x,
      y: hy - hero.radius - 18,
      color: '#FB7185',
    },
  );
  return true;
}

/**
 * Triggered when pressing `throwItem` while holding no stage weapon in PvE:
 * drinks a `potion_heal` if hurt (`hp < maxHp * 0.85` or `damagePct >= 30`),
 * otherwise drinks a carried `titan_tonic` to trigger 10s TITAN MODE!
 */
export function tryUsePocketConsumable(world: WorldState, hero: PlayerState): boolean {
  const pve = world.pve;
  if (!pve || !isPveSquadHero(hero)) {
    return false;
  }
  const prog = ensureHeroProgress(pve, hero.id);
  const isHurt =
    (hero.maxHp > 0 && hero.hp < hero.maxHp * 0.85) || (hero.maxHp <= 0 && hero.damagePct >= 30);

  if (isHurt && hero.potions > 0) {
    const next = Math.max(0, hero.potions - 1);
    hero.potions = next;
    prog.potions = next;
    if (hero.maxHp > 0) {
      hero.hp = hero.maxHp;
    }
    hero.damagePct = DAMAGE_PCT_MIN;
    const hy = hero.y + (world.arena.beltPlane ? hero.z : 0);
    world.events.push(
      { k: 'sfx', id: 'potion_gulp', x: hero.x, y: hy },
      { k: 'fx', preset: 'hearts', x: hero.x, y: hy, color: '#E11D48', count: 6 },
      {
        k: 'float',
        text: 'POTION FULL HEAL!',
        textZh: '生命药水回满！',
        x: hero.x,
        y: hy - hero.radius - 16,
        color: '#FB7185',
      },
    );
    return true;
  }

  if (hero.tonics > 0 && hero.titanTicks <= 0) {
    const next = Math.max(0, hero.tonics - 1);
    hero.tonics = next;
    prog.tonics = next;
    activateTitanMode(world, hero);
    return true;
  }

  return false;
}

export function fireCatapultBoulder(
  world: WorldState,
  prop: PropState,
  attackerId: string | null,
  attackerTeam?: CombatantTeam,
): boolean {
  if ((prop.catapultCooldownSec ?? 0) > 0 || world.entities.length >= MAX_ENTITIES_PER_ROOM) {
    return false;
  }
  prop.catapultCooldownSec = 2.5;
  const dir = attackerTeam === 'enemies' ? -1 : 1;
  world.entities.push({
    id: `pve_boulder_${world.nextEngineEntitySeq++}`,
    ownerModId: ENGINE_OWNER_MOD_ID,
    kind: 'catapult_boulder',
    projectileKind: 'catapult_boulder',
    visualKind: 'citrus_mortar',
    shape: 'circle',
    ...(attackerId ? { ownerPlayerId: attackerId } : {}),
    ownerTeam: attackerTeam ?? 'heroes',
    x: prop.x + dir * 32,
    y: prop.y - prop.h * 0.5 - 10,
    z: prop.z ?? 0,
    vx: dir * 640,
    vy: -390,
    radius: 22,
    solid: false,
    bounciness: 0.3,
    color: '#78716C',
    emoji: '☄️',
    ttl: 2.6,
    tag: 'catapult_boulder',
    damage: 44,
    baseKb: 380,
    kbScaling: 260,
    blastRadius: 145,
    gravityScale: 0.92,
  });
  const py = prop.y + (world.arena.beltPlane ? (prop.z ?? 0) : 0);
  world.events.push(
    { k: 'sfx', id: 'knockback_heavy', x: prop.x, y: py, pitch: 0.75 },
    { k: 'fx', preset: 'smoke', x: prop.x, y: py - 20, count: 5 },
    {
      k: 'float',
      text: 'CATAPULT FIRE!',
      textZh: '投石车发射！',
      x: prop.x,
      y: py - prop.h * 0.5 - 16,
      color: '#F97316',
    },
  );
  return true;
}
