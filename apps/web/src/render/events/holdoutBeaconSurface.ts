import { isRangeSurface } from '../props/surfaceRange.js';
import {
  getMapCatalogEntry,
  getPlatformSurfaceYAtX,
  PVE_BEACON_GEOMETRY,
  OVERDRIVE_BEACON_LIFT,
} from '@monkeys-law/shared';
import type { PackedArena, PackedZone } from '@monkeys-law/shared';

export function isHoldoutBeacon(zone: PackedZone): boolean {
  return zone.ownerModId === '__engine__' && zone.tag === 'pve_beacon';
}

export function hasLivingBeacon(arena?: PackedArena): boolean {
  return !!arena?.mapId && getMapCatalogEntry(arena.mapId).themeStyle === 'canopy';
}

export function getHoldoutSupportY(
  zone: PackedZone,
  arena?: PackedArena,
  roadY?: number,
  lift = PVE_BEACON_GEOMETRY.spawnRadius + PVE_BEACON_GEOMETRY.lift,
): number | undefined {
  let floor =
    roadY !== undefined && roadY >= zone.y && roadY <= zone.y + zone.radius ? roadY : Infinity;
  const target = zone.y + lift;
  let nearest = Math.abs(floor - target);
  if (arena) {
    for (let i = 0; i < arena.platforms.length; i++) {
      const p = arena.platforms[i]!;
      if (!isRangeSurface(p, roadY) || Math.abs(zone.x - p.x) > p.w * 0.5) continue;
      const y = getPlatformSurfaceYAtX(p, zone.x);
      const distance = Math.abs(y - target);
      if (y >= zone.y - 1 && y <= zone.y + zone.radius && distance < nearest) {
        floor = y;
        nearest = distance;
      }
    }
  }
  return Number.isFinite(floor) ? floor : undefined;
}

export function holdoutBeaconScale(zone: PackedZone): number {
  return Math.min(1.2, zone.radius / 100);
}

export function holdoutEmitterY(zone: PackedZone, floor: number | undefined): number {
  return floor === undefined ? zone.y : floor - 35 * holdoutBeaconScale(zone);
}

export function overdriveLampOffset(
  zone: PackedZone,
  hh: number,
  scale: number,
  arena?: PackedArena,
  roadY?: number,
): number {
  if (zone.ownerModId === '__engine__' && zone.tag === 'overdrive_beacon') {
    const support = getHoldoutSupportY(zone, arena, roadY, OVERDRIVE_BEACON_LIFT);
    if (support !== undefined) return support - zone.y - 21 * scale;
  }
  return -Math.min(hh * 0.34, 60);
}
