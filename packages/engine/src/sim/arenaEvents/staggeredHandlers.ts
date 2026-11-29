import {
  METEOR_IMPACT_GEOMETRY,
  MAX_ENTITIES_PER_ROOM,
  clamp,
  getLightningStormColumnCenterY,
  getEventColumnEmissionOffset,
} from '@monkeys-law/shared';
import type { MapPickupKind } from '@monkeys-law/shared';
import {
  ENGINE_OWNER_MOD_ID,
  getWorldClampBounds,
  type ActiveArenaEventState,
  type EntityState,
  type WorldState,
} from '../world.js';
import type { ArenaEventHandler } from './types.js';

const AIRLIFT_HIGH_TIER_WEAPONS: readonly MapPickupKind[] = [
  'katana',
  'greatsword',
  'railgun',
  'frost_staff',
  'lightning_rod',
  'ult_core',
];

function stepStaggeredSpawn(
  world: WorldState,
  ev: ActiveArenaEventState,
  activeElapsed: number,
  intervalSec: number,
  spawnOne: (world: WorldState, ev: ActiveArenaEventState, idx: number) => void,
): void {
  if (ev.spawnedCount < ev.targetXs.length && activeElapsed >= ev.nextSpawnSec) {
    if (world.entities.length < MAX_ENTITIES_PER_ROOM) {
      spawnOne(world, ev, ev.spawnedCount);
    }
    ev.spawnedCount += 1;
    ev.nextSpawnSec = activeElapsed + intervalSec;
  }
}

function spawnMeteorEntity(world: WorldState, ev: ActiveArenaEventState, idx: number): void {
  const tx = ev.targetXs[idx % Math.max(1, ev.targetXs.length)] ?? 0;
  const ty = ev.targetYs[idx % Math.max(1, ev.targetYs.length)] ?? 220;
  const bz = world.arena.blastZone;
  const bounds = getWorldClampBounds(world);
  const dirX = ev.dirX ?? 1;
  const startY = Math.max(bounds.top + 60, bz.top + 80);
  const travelSec = Math.max(0.5, (ty - startY) / 560);
  const startX = clamp(tx - dirX * 240 * travelSec, bz.left + 80, bz.right - 80);
  const id = `eng_ev_meteor_${world.nextEngineEntitySeq++}`;

  world.entities.push({
    id,
    ownerModId: ENGINE_OWNER_MOD_ID,
    kind: 'arena_meteor',
    projectileKind: 'arena_meteor',
    visualKind: 'meteor',
    shape: 'circle',
    x: startX,
    y: startY,
    vx: dirX * 240,
    vy: 560,
    radius: 26,
    solid: false,
    bounciness: 0.2,
    color: '#EF4444',
    emoji: '☄️',
    ttl: 4.5,
    tag: 'arena_meteor',
    phase: 'active',
    dirX,
    dirY: 0.9,
    rotation: Math.atan2(560, dirX * 240),
    damage: 18,
    baseKb: 440,
    kbScaling: 420,
    angleDeg: -42,
    gravityScale: 0.15,
    blastRadius: METEOR_IMPACT_GEOMETRY.blastRadius,
    label: 'METEOR',
    labelZh: '陨石',
  });
  ev.spawnedIds.push(id);
  world.events.push({ k: 'sfx', id: 'whoosh', x: startX, y: ty - 160, pitch: 0.65, vol: 0.8 });
}

function spawnLightningBoltEntity(world: WorldState, ev: ActiveArenaEventState, idx: number): void {
  const tx = ev.targetXs[idx % Math.max(1, ev.targetXs.length)] ?? 0;
  const ty = ev.targetYs[idx % Math.max(1, ev.targetYs.length)] ?? 220;
  const bz = world.arena.blastZone;
  const id = `eng_ev_bolt_${world.nextEngineEntitySeq++}`;
  const colH = clamp(Math.round((bz.bottom - bz.top) * 0.55), 980, 1900);
  const colY = getLightningStormColumnCenterY(ty, colH, world.arena.worldBounds);

  const bolt: EntityState = {
    id,
    ownerModId: ENGINE_OWNER_MOD_ID,
    kind: 'lightning_strike',
    projectileKind: 'lightning_strike',
    visualKind: 'lightning_bolt',
    shape: 'column',
    w: 84,
    h: colH,
    x: tx,
    y: colY,
    vx: 0,
    vy: 0,
    radius: 42,
    solid: false,
    bounciness: 0,
    color: '#38BDF8',
    emoji: '⚡',
    ttl: 1.5,
    tag: 'lightning_storm',
    static: true,
    phase: 'telegraph',
    telegraphProgress: 0,
    telegraphSec: 1.0,
    telegraphRemainingSec: 1.0,
    activeTtlSec: 0.45,
    damage: 20,
    baseKb: 480,
    kbScaling: 460,
    angleDeg: -82,
    hitTargetIds: new Set<string>(),
    label: 'LIGHTNING',
    labelZh: '高压雷柱',
  };
  world.entities.push(bolt);
  ev.spawnedIds.push(id);
  const sourceY =
    colY +
    getEventColumnEmissionOffset(
      bolt,
      world.arena.beltPlane?.groundY,
      world.arena,
      world.activeArenaEvents,
      world.zones,
    );
  world.events.push({ k: 'sfx', id: 'zap', x: tx, y: sourceY, pitch: 1.4, vol: 0.55 });
}

function spawnSupplyCrateEntity(world: WorldState, ev: ActiveArenaEventState, idx: number): void {
  const tx = ev.targetXs[idx % Math.max(1, ev.targetXs.length)] ?? 0;
  const ty = ev.targetYs[idx % Math.max(1, ev.targetYs.length)] ?? 220;
  const bz = world.arena.blastZone;
  const id = `eng_ev_crate_${world.nextEngineEntitySeq++}`;
  const startY = Math.max(bz.top + 140, ty - 460);
  const dropWeapon =
    AIRLIFT_HIGH_TIER_WEAPONS[
      Math.floor(world.eventRng() * AIRLIFT_HIGH_TIER_WEAPONS.length) %
        AIRLIFT_HIGH_TIER_WEAPONS.length
    ] ?? 'katana';

  world.entities.push({
    id,
    ownerModId: ENGINE_OWNER_MOD_ID,
    kind: 'supply_crate',
    projectileKind: 'supply_crate',
    visualKind: 'supply_crate',
    shape: 'rect',
    w: 44,
    h: 44,
    x: tx,
    y: startY,
    vx: (world.eventRng() - 0.5) * 32,
    vy: 145,
    radius: 24,
    solid: false,
    bounciness: 0.1,
    color: '#10B981',
    emoji: '📦',
    ttl: 5.5,
    tag: 'supply_crate',
    phase: 'active',
    gravityScale: 0,
    dropWeaponKind: dropWeapon,
    label: 'SUPPLY DROP',
    labelZh: '空投补给',
  });
  ev.spawnedIds.push(id);
  world.events.push({ k: 'sfx', id: 'pop', x: tx, y: startY, pitch: 0.9 });
}

export const meteorShowerHandler: ArenaEventHandler = {
  usesDirection: true,
  getTargetCount: (sizeTier) =>
    sizeTier === 'colossal' ? 10 : sizeTier === 'large' || sizeTier === 'grand' ? 8 : 6,
  onTelegraphStart(world, ev, def) {
    // Ground warning reticles during telegraph phase (visual warning only, zero damage!)
    for (let i = 0; i < Math.min(3, ev.targetXs.length); i++) {
      if (world.entities.length >= MAX_ENTITIES_PER_ROOM) {
        break;
      }
      const rx = ev.targetXs[i]!;
      const ry = ev.targetYs[i]!;
      const eId = `eng_ev_mwarn_${world.nextEngineEntitySeq++}`;
      world.entities.push({
        id: eId,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'meteor_reticle',
        visualKind: 'meteor',
        shape: 'circle',
        x: rx,
        y: ry + METEOR_IMPACT_GEOMETRY.markerOffsetY,
        vx: 0,
        vy: 0,
        radius: 36,
        solid: false,
        static: true,
        bounciness: 0,
        color: def.color,
        emoji: def.emoji,
        ttl: def.telegraphSec,
        tag: 'meteor_telegraph',
        phase: 'telegraph',
        telegraphProgress: 0,
        telegraphSec: def.telegraphSec,
        telegraphRemainingSec: def.telegraphSec,
        activeTtlSec: 0.05,
        label: 'IMPACT',
        labelZh: '陨石落点',
      });
      ev.spawnedIds.push(eId);
    }
  },
  stepActive(world, ev, activeElapsed) {
    const intervalSec = ev.targetXs.length > 6 ? 0.72 : 0.95;
    stepStaggeredSpawn(world, ev, activeElapsed, intervalSec, spawnMeteorEntity);
  },
};

export const lightningStormHandler: ArenaEventHandler = {
  getTargetCount: () => 4,
  stepActive(world, ev, activeElapsed) {
    stepStaggeredSpawn(world, ev, activeElapsed, 1.15, spawnLightningBoltEntity);
  },
};

export const supplyAirliftHandler: ArenaEventHandler = {
  getTargetCount: () => 3,
  stepActive(world, ev, activeElapsed) {
    stepStaggeredSpawn(world, ev, activeElapsed, 0.9, spawnSupplyCrateEntity);
  },
};
