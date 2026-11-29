import { getPlatformSurfaceYAtX, SNAPSHOT_QUANT_SCALE } from '@monkeys-law/shared';
import type { PackedEntity, ServerSnapshot } from '@monkeys-law/shared';
import { isBeltCollisionFloor } from '../props/platformCommon.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';
import { hasWorldBox } from './eventFootprint.js';

export type ColumnSurfaceScene = Pick<ServerSnapshot, 'arena' | 'arenaEvents' | 'zones'>;
export type ColumnSilhouetteDrawer = (
  ...args: [...Parameters<EntitySilhouetteDrawer>, piercesPlatform?: boolean]
) => void;

const QUANTUM = 1 / SNAPSHOT_QUANT_SCALE;

/** World-y distance from the column center to a surface. Lane depth is applied by the caller. */
export function getColumnSurfaceOffset(
  ent: PackedEntity,
  hh: number,
  beltGroundY?: number,
  scene?: ColumnSurfaceScene,
): number | undefined {
  if (!(hh > 0) || ent.shape !== 'column' || !hasWorldBox(ent)) return undefined;
  const laneOffset =
    beltGroundY !== undefined && Math.abs(beltGroundY - ent.y) <= hh
      ? beltGroundY - ent.y
      : undefined;
  if (!scene || ent.ownerModId !== '__engine__') return laneOffset;
  const kind =
    ent.tag === 'lightning_storm'
      ? 'lightning_storm'
      : ent.tag === 'magma_geyser' || ent.kind === 'arena_geyser'
        ? 'magma_geyser'
        : undefined;
  if (!kind) return laneOffset;

  const bottom = ent.y + hh;
  let low = kind === 'magma_geyser' ? Math.max(ent.y, bottom - ent.radius) : ent.y;
  let high = bottom;
  let target = bottom;
  let targetsLane = true;
  if (kind === 'magma_geyser') {
    // Every authored geyser has a collider-sized vent marker in the snapshot.
    for (let i = 0; i < scene.zones.length; i++) {
      const vent = scene.zones[i]!;
      if (
        vent.ownerModId !== '__engine__' ||
        vent.visualKind !== 'magma_vent' ||
        Math.abs(vent.x - ent.x) > QUANTUM
      )
        continue;
      const ventHalf = (vent.h ?? vent.radius * 2) * 0.5;
      const ventTop = vent.y - ventHalf;
      const ventBottom = vent.y + ventHalf;
      if (ventBottom < ent.y - hh || ventTop > bottom) continue;
      low = Math.max(ent.y - hh, ventTop);
      high = Math.min(bottom, ventBottom);
      target = Math.min(high, Math.max(low, vent.y));
      targetsLane = beltGroundY !== undefined && beltGroundY >= low && beltGroundY <= high;
      break;
    }
  }
  // Only the first of a random event's targets is published explicitly.
  const events = scene.arenaEvents;
  for (let i = 0; events && i < events.length; i++) {
    const event = events[i]!;
    if (
      event.kind !== kind ||
      event.focusX === undefined ||
      event.focusY === undefined ||
      Math.abs(event.focusX - ent.x) > QUANTUM ||
      Math.abs(event.focusY - ent.y) > hh
    )
      continue;
    target = event.focusY;
    targetsLane = beltGroundY !== undefined && Math.abs(beltGroundY - target) <= QUANTUM;
    const reach = Math.max(QUANTUM, (ent.w ?? ent.radius * 2) * 0.5);
    low = Math.max(ent.y - hh, target - reach);
    high = Math.min(bottom, target + reach);
    break;
  }

  // The belt director targets the road unless the packed event explicitly targets another surface.
  if (laneOffset !== undefined && targetsLane) return laneOffset;
  let closest = Infinity;
  let surface: number | undefined;
  const platforms = scene.arena.platforms;
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i]!;
    if (
      p.state === 'broken' ||
      p.kind === 'bumper' ||
      p.kind === 'spring' ||
      p.kind === 'breakable_wall' ||
      (beltGroundY !== undefined && isBeltCollisionFloor(p, beltGroundY)) ||
      Math.abs(p.x - ent.x) > p.w * 0.5
    )
      continue;
    const y = getPlatformSurfaceYAtX(p, ent.x);
    const distance = Math.abs(y - target);
    if (y >= low && y <= high && distance < closest) {
      closest = distance;
      surface = y;
    }
  }
  return surface === undefined ? undefined : surface - ent.y;
}
