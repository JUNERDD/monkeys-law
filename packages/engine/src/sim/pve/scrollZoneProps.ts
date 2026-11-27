import {
  MAX_STAGE_PROPS,
  PROP_STATS,
  clamp,
  type MapPropKind,
  type PveScrollStageSpec,
} from '@monkeys-law/shared';
import type { PropState, WorldState } from '../world.js';

export function createBeltScrollProp(
  id: string,
  kind: MapPropKind,
  x: number,
  groundY: number,
  z: number,
  opts?: { readonly anchorId?: string | null; readonly corrupted?: boolean },
): PropState {
  const stats = PROP_STATS[kind];
  return {
    id,
    anchorId: opts?.anchorId ?? null,
    kind,
    x,
    y: groundY - stats.h * 0.5,
    vx: 0,
    vy: 0,
    w: stats.w,
    h: stats.h,
    hp: stats.hp,
    maxHp: stats.hp,
    state: 'intact',
    fuseTicks: 0,
    grounded: true,
    standingPlatformId: 'belt_road_floor',
    lastHitBy: null,
    z,
    ...(opts?.corrupted ? { corrupted: true } : {}),
  };
}

/**
 * Recycles cleared far-behind non-essential props and spawns the target zone's
 * props dynamically so 5–7 zone stages never overflow `MAX_STAGE_PROPS = 72`.
 */
export function ensureBeltZonePropsSpawned(
  world: WorldState,
  spec: PveScrollStageSpec,
  zoneIndex: number,
): void {
  const pve = world.pve;
  const zone = spec.zones[zoneIndex];
  if (!pve || !zone) {
    return;
  }
  if (pve.scrollZonePropsSpawnedFlags[zoneIndex]) {
    return;
  }
  pve.scrollZonePropsSpawnedFlags[zoneIndex] = true;

  // Proactively recycle far-behind non-essential props once the squad advances past earlier zones
  if (zoneIndex >= 2) {
    const pruneBeforeX = zone.lockMinX - 900;
    for (let i = world.arena.props.length - 1; i >= 0; i--) {
      const pr = world.arena.props[i];
      if (
        pr &&
        pr.x < pruneBeforeX &&
        !pr.corrupted &&
        pr.kind !== 'castle_gate' &&
        !(pr.anchorId && pr.anchorId.startsWith('egg_'))
      ) {
        world.arena.props.splice(i, 1);
      }
    }
  }

  const laneMinZ = spec.beltPlane.minZ + 22;
  const laneMaxZ = spec.beltPlane.maxZ - 22;
  const groundY = spec.beltPlane.groundY;
  const stageW = spec.stageWidth;
  const idPrefix = `belt_prop_z${zoneIndex}_`;

  if (world.arena.props.some((pr) => pr.id.startsWith(idPrefix))) {
    return;
  }

  for (const p of zone.props) {
    while (world.arena.props.length >= MAX_STAGE_PROPS) {
      const recycleIdx = world.arena.props.findIndex(
        (pr) =>
          !pr.corrupted &&
          pr.kind !== 'castle_gate' &&
          !(pr.anchorId && pr.anchorId.startsWith('egg_')) &&
          pr.x < zone.lockMinX - 240,
      );
      if (recycleIdx === -1) {
        break;
      }
      world.arena.props.splice(recycleIdx, 1);
    }
    if (world.arena.props.length >= MAX_STAGE_PROPS) {
      break;
    }

    const seq = pve.scrollPropSeq++;
    const rawZ =
      p.z === 0 && p.kind !== 'castle_gate'
        ? (seq % 2 === 0 ? 1 : -1) * (40 + (seq % 3) * 24)
        : p.z;
    world.arena.props.push(
      createBeltScrollProp(
        `${idPrefix}${seq}`,
        p.kind,
        clamp(p.x, 60, stageW - 60),
        groundY,
        clamp(rawZ, laneMinZ, laneMaxZ),
        p.corrupted ? { corrupted: true } : undefined,
      ),
    );
  }
}
