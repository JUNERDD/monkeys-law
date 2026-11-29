import { DT, METEOR_IMPACT_GEOMETRY, clamp } from '@monkeys-law/shared';
import { advanceEntityMotion, crossedEntitySurfaceY } from '../physics/entityMotion.js';
import {
  ENGINE_OWNER_MOD_ID,
  getWorldClampBounds,
  type ActiveArenaEventState,
  type EntityState,
  type WorldState,
} from '../world.js';

function makeMeteor(
  world: WorldState,
  ev: ActiveArenaEventState,
  idx: number,
  id: string,
): EntityState {
  const tx = ev.targetXs[idx % Math.max(1, ev.targetXs.length)] ?? 0;
  const ty = ev.targetYs[idx % Math.max(1, ev.targetYs.length)] ?? 220;
  const bz = world.arena.blastZone;
  const bounds = getWorldClampBounds(world);
  const dirX = ev.dirX ?? 1;
  const startY = Math.max(bounds.top + 60, bz.top + 80);
  const travelSec = Math.max(0.5, (ty - startY) / 560);
  const startX = clamp(tx - dirX * 240 * travelSec, bz.left + 80, bz.right - 80);

  return {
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
  };
}

export function spawnMeteorEntity(world: WorldState, ev: ActiveArenaEventState, idx: number): void {
  const id = `eng_ev_meteor_${world.nextEngineEntitySeq++}`;
  const meteor = makeMeteor(world, ev, idx, id);
  world.entities.push(meteor);
  ev.spawnedIds.push(id);
  const targetY = ev.targetYs[idx] ?? 220;
  world.events.push({
    k: 'sfx',
    id: 'whoosh',
    x: meteor.x,
    y: targetY - 160,
    pitch: 0.65,
    vol: 0.8,
  });
}

/** Projects the same falling body against current terrain. An unsupported flight has no ground marker. */
export function forecastMeteorContact(
  world: WorldState,
  ev: ActiveArenaEventState,
  idx: number,
): EntityState | undefined {
  const probe = makeMeteor(world, ev, idx, '');
  const bounds = getWorldClampBounds(world);
  const gravityDelta = world.arena.gravityY - world.arena.baseGravityY;
  for (let remaining = probe.ttl - DT; remaining > 0; remaining -= DT) {
    const previousY = probe.y;
    advanceEntityMotion(world, probe, bounds, gravityDelta);
    for (const platform of world.arena.platforms) {
      const surface = crossedEntitySurfaceY(platform, probe, previousY);
      if (surface === undefined) continue;
      probe.y = surface;
      return probe;
    }
    const blast = world.arena.blastZone;
    if (probe.y > blast.bottom + 80 || probe.x < blast.left - 80 || probe.x > blast.right + 80)
      break;
  }
  return undefined;
}
