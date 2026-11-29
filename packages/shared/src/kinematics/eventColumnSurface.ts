import { SNAPSHOT_QUANT_SCALE, WORLD_COORD_MAX, WORLD_COORD_MIN } from '../constants/simulation.js';
import { MAGMA_GEYSER_GEOMETRY, type PackedArenaEvent } from '../events.js';
import type { PackedPlatform } from '../maps/types.js';
import { clamp } from '../prng.js';
import type { PackedEntity, PackedZone } from '../protocol/snapshot.js';
import { getPlatformSurfaceYAtX } from './platformGeometry.js';

type Column = Pick<PackedEntity, 'kind' | 'tag' | 'ownerModId' | 'shape' | 'x' | 'y' | 'w' | 'h'>;
type Focus = Pick<PackedArenaEvent, 'kind' | 'focusX' | 'focusY'>;
type Vent = Pick<PackedZone, 'ownerModId' | 'tag' | 'visualKind' | 'x' | 'y'>;
type Surface = Pick<
  PackedPlatform,
  'kind' | 'state' | 'x' | 'y' | 'w' | 'h' | 'passThrough' | 'tilt'
> & {
  readonly isSeesaw?: boolean;
};
type VerticalBounds = { readonly top: number; readonly bottom: number };
interface ColumnArena {
  readonly platforms: readonly Surface[];
  readonly worldBounds?: VerticalBounds;
}

// The packed center, target and platform extents are rounded independently.
const POSITION_TOLERANCE = 2 / SNAPSHOT_QUANT_SCALE;
const STORM_TARGET_OFFSET = 0.43;

/** A storm extends through its target. The original center can be clamped near a world edge. */
export function getLightningStormColumnCenterY(
  targetY: number,
  height: number,
  bounds?: VerticalBounds,
): number {
  const center = targetY - height * STORM_TARGET_OFFSET;
  return bounds
    ? clamp(
        center,
        Math.max(WORLD_COORD_MIN, bounds.top) + 80,
        Math.min(WORLD_COORD_MAX, bounds.bottom) - 80,
      )
    : center;
}

/** Belt stages display the long collision deck as a depth-dependent road. */
export function isBeltCollisionFloor(p: Pick<Surface, 'kind' | 'y'>, groundY: number): boolean {
  return p.kind === 'solid' && Math.abs(p.y - groundY) <= 48;
}

function getColumnHalfHeight(ent: Column): number {
  return ent.shape === 'column' &&
    ent.w !== undefined &&
    ent.w > 0 &&
    ent.h !== undefined &&
    ent.h > 0
    ? ent.h * 0.5
    : 0;
}

/** World-y offset of a real surface. Depth projection belongs to the caller. */
export function getEventColumnSurfaceOffset(
  ent: Column,
  beltGroundY?: number,
  arena?: ColumnArena,
  events?: readonly Focus[],
  zones?: readonly Vent[],
): number | undefined {
  const half = getColumnHalfHeight(ent);
  if (half === 0) return undefined;
  const laneOffset =
    beltGroundY !== undefined && Math.abs(beltGroundY - ent.y) <= half
      ? beltGroundY - ent.y
      : undefined;
  const storm = ent.tag === 'lightning_storm';
  const geyser = ent.tag === 'magma_geyser' || ent.kind === 'arena_geyser';
  if (!arena || ent.ownerModId !== '__engine__' || (!storm && !geyser)) return laneOffset;

  const height = ent.h!;
  const nominal = storm
    ? ent.y + height * STORM_TARGET_OFFSET
    : ent.y - MAGMA_GEYSER_GEOMETRY.columnOffsetY;
  let target: number | undefined;
  // Match both coordinates so two vents or storms on stacked decks cannot borrow each other's target.
  if (geyser && zones) {
    const markerY = nominal + MAGMA_GEYSER_GEOMETRY.markerOffsetY;
    for (const zone of zones) {
      if (
        zone.ownerModId === '__engine__' &&
        (zone.visualKind === 'magma_vent' || zone.tag === 'magma_vent') &&
        Math.abs(zone.x - ent.x) <= POSITION_TOLERANCE &&
        Math.abs(zone.y - markerY) <= POSITION_TOLERANCE
      ) {
        target = zone.y - MAGMA_GEYSER_GEOMETRY.markerOffsetY;
        break;
      }
    }
  }
  if (target === undefined && events) {
    for (const event of events) {
      if (
        event.kind !== (storm ? 'lightning_storm' : 'magma_geyser') ||
        event.focusX === undefined ||
        event.focusY === undefined ||
        Math.abs(event.focusX - ent.x) > POSITION_TOLERANCE
      )
        continue;
      const center = storm
        ? getLightningStormColumnCenterY(event.focusY, height, arena.worldBounds)
        : event.focusY + MAGMA_GEYSER_GEOMETRY.columnOffsetY;
      if (Math.abs(center - ent.y) <= POSITION_TOLERANCE) {
        target = event.focusY;
        break;
      }
    }
  }

  if (laneOffset !== undefined) {
    const distance =
      target === undefined && storm
        ? Math.abs(getLightningStormColumnCenterY(beltGroundY!, height, arena.worldBounds) - ent.y)
        : Math.abs(beltGroundY! - (target ?? nominal));
    if (distance <= POSITION_TOLERANCE) return laneOffset;
  }
  let bestDistance = Infinity;
  let bestNominal = Infinity;
  let bestY: number | undefined;
  for (const p of arena.platforms) {
    if (
      p.state === 'broken' ||
      p.kind === 'bumper' ||
      p.kind === 'spring' ||
      p.kind === 'breakable_wall' ||
      (beltGroundY !== undefined && isBeltCollisionFloor(p, beltGroundY)) ||
      Math.abs(p.x - ent.x) > p.w * 0.5 + POSITION_TOLERANCE
    )
      continue;
    const y = getPlatformSurfaceYAtX(p, ent.x);
    if (Math.abs(y - ent.y) > half) continue;
    // A moving support can travel between the initial warning and discharge.
    const tolerance = p.kind === 'moving' ? ent.w! * 0.5 : POSITION_TOLERANCE;
    const distance =
      target === undefined && storm
        ? Math.abs(getLightningStormColumnCenterY(y, height, arena.worldBounds) - ent.y)
        : Math.abs(y - (target ?? nominal));
    const nominalDistance = Math.abs(y - (target ?? nominal));
    if (
      distance <= tolerance &&
      (distance < bestDistance || (distance === bestDistance && nominalDistance < bestNominal))
    ) {
      bestY = y;
      bestDistance = distance;
      bestNominal = nominalDistance;
    }
  }
  return bestY === undefined ? undefined : bestY - ent.y;
}

/** An unsupported column emits at its suspended tip. Radius-only snapshots emit at their center. */
export function getEventColumnEmissionOffset(
  ent: Column,
  beltGroundY?: number,
  arena?: ColumnArena,
  events?: readonly Focus[],
  zones?: readonly Vent[],
): number {
  return (
    getEventColumnSurfaceOffset(ent, beltGroundY, arena, events, zones) ?? getColumnHalfHeight(ent)
  );
}
