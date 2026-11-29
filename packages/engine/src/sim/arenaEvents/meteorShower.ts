import { DT, METEOR_IMPACT_GEOMETRY, clamp, getPlatformSurfaceYAtX } from '@monkeys-law/shared';
import { movingPlatformPositionAt } from '../maps/platformMotion.js';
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

export function meteorSpawnInterval(ev: ActiveArenaEventState): number {
  return ev.targetXs.length > 6 ? 0.72 : 0.95;
}

function launchDelayTicks(ev: ActiveArenaEventState, idx: number): number {
  let elapsed = ev.elapsedSec;
  let nextSpawn = ev.nextSpawnSec;
  let spawned = 0;
  const interval = meteorSpawnInterval(ev);
  const limit = Math.ceil((ev.telegraphSec + (idx + 1) * (interval + DT)) / DT) + 1;
  for (let ticks = 1; ticks <= limit; ticks++) {
    elapsed += DT;
    const activeElapsed = elapsed - ev.telegraphSec;
    if (activeElapsed < nextSpawn) continue;
    if (spawned++ === idx) return ticks;
    nextSpawn = activeElapsed + interval;
  }
  return limit;
}

const predictedPlatform = { x: 0, y: 0 };

/** Projects the same falling body and attaches its warning to the first supporting surface. */
export function forecastMeteorContact(
  world: WorldState,
  ev: ActiveArenaEventState,
  idx: number,
): EntityState | undefined {
  const probe = makeMeteor(world, ev, idx, '');
  const bounds = getWorldClampBounds(world);
  const gravityDelta = world.arena.gravityY - world.arena.baseGravityY;
  let flightTick = world.matchTick + launchDelayTicks(ev, idx);
  for (let remaining = probe.ttl - DT; remaining > 0; remaining -= DT, flightTick++) {
    const previousY = probe.y;
    advanceEntityMotion(world, probe, bounds, gravityDelta);
    for (const platform of world.arena.platforms) {
      const moves = movingPlatformPositionAt(platform, flightTick * DT, predictedPlatform);
      const dx = moves ? predictedPlatform.x - platform.x : 0;
      const dy = moves ? predictedPlatform.y - platform.y : 0;
      const surface = crossedEntitySurfaceY(platform, probe, previousY, dx, dy);
      if (surface === undefined) continue;
      if (moves || platform.isSeesaw || platform.destructible || platform.kind === 'crumbling') {
        probe.meteorWarningSupport = {
          platformId: platform.id,
          offsetX: probe.x - (platform.x + dx),
        };
      }
      probe.x -= dx;
      probe.y = surface - dy;
      return probe;
    }
    const blast = world.arena.blastZone;
    if (probe.y > blast.bottom + 80 || probe.x < blast.left - 80 || probe.x > blast.right + 80)
      break;
  }
  return undefined;
}

export function followMeteorWarningSurface(world: WorldState, marker: EntityState): void {
  const support = marker.meteorWarningSupport;
  if (!support) return;
  for (const platform of world.arena.platforms) {
    if (platform.id !== support.platformId || platform.state === 'broken') continue;
    marker.x = platform.x + support.offsetX;
    marker.y = getPlatformSurfaceYAtX(platform, marker.x) + METEOR_IMPACT_GEOMETRY.markerOffsetY;
    return;
  }
  marker.phase = 'decay';
  marker.ttl = 0;
}
