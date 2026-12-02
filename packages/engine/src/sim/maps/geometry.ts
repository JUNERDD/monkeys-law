import {
  PLAYER_BASE_RADIUS,
  TELEPORT_SAFE_RADIUS_RATIO,
  clamp,
  getPlatformSurfaceYAtX,
  type BlastZone,
} from '@monkeys-law/shared';
import { getWorldClampBounds, type PlatformState, type WorldState } from '../world.js';

export { getPlatformSurfaceYAtX };

function filterPlatformsForCollapse(
  landable: PlatformState[],
  collapseBounds: BlastZone | null,
): PlatformState[] {
  if (!collapseBounds || landable.length === 0) {
    return landable;
  }
  const inside = landable.filter(
    (p) =>
      !p.collapsedByZone &&
      p.x + p.w * 0.5 >= collapseBounds.left &&
      p.x - p.w * 0.5 <= collapseBounds.right &&
      p.y >= collapseBounds.top &&
      p.y <= collapseBounds.bottom,
  );
  if (inside.length > 0) {
    return inside;
  }
  const uncollapsed = landable.filter((p) => !p.collapsedByZone);
  return uncollapsed.length > 0 ? uncollapsed : landable;
}

/**
 * Fast zero-allocation check for whether at least one intact horizontal landable platform exists.
 */
export function hasLandablePlatform(world: WorldState): boolean {
  const platforms = world.arena.platforms;
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (
      p &&
      p.state !== 'broken' &&
      p.kind !== 'bumper' &&
      p.kind !== 'spring' &&
      p.kind !== 'breakable_wall'
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Returns intact horizontal platforms suitable for standing/spawning
 * (excludes broken platforms, bumpers, springs, and narrow vertical breakable walls).
 */
export function getLandablePlatforms(world: WorldState): PlatformState[] {
  return world.arena.platforms.filter(
    (p) =>
      p.state !== 'broken' &&
      p.kind !== 'bumper' &&
      p.kind !== 'spring' &&
      p.kind !== 'breakable_wall',
  );
}

export interface SafeSpawnOptions {
  readonly minX?: number;
  readonly maxX?: number;
  readonly preferredSide?: -1 | 0 | 1;
  readonly preferHigh?: boolean;
  readonly corridorHalfWidth?: number;
}

/**
 * Finds a safe spawn point above an intact central/mid-stage main deck
 * (spreads fighters cleanly within the stage's `spawnCorridorHalfWidth` — `420` on
 * standard maps, wider on Large/Grand/Colossal stages — never inside solid terrain,
 * props, or over void).
 */
export function findSafeSpawnPoint(
  world: WorldState,
  slotIndex = 0,
  totalCount = 1,
  playerRadius = PLAYER_BASE_RADIUS,
  elevatedOffset = 0,
  opts?: SafeSpawnOptions,
): { readonly x: number; readonly y: number; readonly platformId: string | null } {
  const landable = filterPlatformsForCollapse(
    getLandablePlatforms(world),
    world.arena.collapseBounds,
  );
  const pb = world.arena.playableBounds;
  const corridorHalf = opts?.corridorHalfWidth ?? world.arena.spawnCorridorHalfWidth;
  const minDeckY = opts?.preferHigh ? pb.top + 80 : Math.max(40, pb.top * 0.2);
  const maxDeckY = opts?.preferHigh
    ? 240
    : Math.min(pb.bottom - 100, Math.max(420, pb.bottom * 0.65));
  const centerSpan = Math.max(550, corridorHalf + 130);

  let preferred: PlatformState[] = [];
  if (opts?.preferredSide === -1 || opts?.preferredSide === 1) {
    const side = opts.preferredSide;
    preferred = landable.filter(
      (p) =>
        p.x * side >= 140 &&
        p.x >= pb.left + 120 &&
        p.x <= pb.right - 120 &&
        p.y >= minDeckY &&
        p.y <= maxDeckY,
    );
    if (preferred.length === 0) {
      preferred = landable.filter(
        (p) => p.x * side >= 40 && p.y >= pb.top + 60 && p.y <= pb.bottom - 60,
      );
    }
  } else if (opts?.minX !== undefined || opts?.maxX !== undefined) {
    const lo = opts.minX ?? pb.left;
    const hi = opts.maxX ?? pb.right;
    preferred = landable.filter(
      (p) => p.x + p.w * 0.5 >= lo && p.x - p.w * 0.5 <= hi && p.y >= minDeckY && p.y <= maxDeckY,
    );
  }

  if (preferred.length === 0) {
    // Prefer intact central solid main decks (not outer wings, high roofs, or deep vaults)
    preferred = landable.filter(
      (p) => p.kind === 'solid' && p.y > minDeckY && p.y < maxDeckY && Math.abs(p.x) <= centerSpan,
    );
  }
  if (preferred.length === 0) {
    preferred = landable.filter((p) => p.kind === 'solid' && p.y > 40);
  }
  if (preferred.length === 0) {
    preferred = landable.filter((p) => p.kind === 'solid');
  }
  if (preferred.length === 0) {
    preferred = landable;
  }

  if (preferred.length === 0) {
    return { x: 0, y: 200 - playerRadius - elevatedOffset, platformId: null };
  }

  // Sort deterministically left-to-right
  const sorted = preferred.slice().sort((a, b) => a.x - b.x);
  const safeTotal = Math.max(1, totalCount);
  const safeIdx = ((Math.trunc(slotIndex) % safeTotal) + safeTotal) % safeTotal;

  // Spread across available decks
  const platIdx = safeIdx % sorted.length;
  const plat = sorted[platIdx]!;
  const samePlatCount = Math.max(1, Math.ceil(safeTotal / sorted.length));
  const localIdx = Math.floor(safeIdx / sorted.length);

  const margin = Math.min(plat.w * 0.24, playerRadius + 36);
  let minX = plat.x - Math.max(0, plat.w * 0.5 - margin);
  let maxX = plat.x + Math.max(0, plat.w * 0.5 - margin);

  if (opts?.minX !== undefined || opts?.maxX !== undefined) {
    const cMin = Math.max(minX, opts.minX ?? minX);
    const cMax = Math.min(maxX, opts.maxX ?? maxX);
    if (cMin <= cMax) {
      minX = cMin;
      maxX = cMax;
    }
  } else if (opts?.preferredSide === undefined || opts.preferredSide === 0) {
    // Keep initial spawns concentrated near the central action corridor when the deck overlaps it
    const corridorMin = Math.max(minX, -corridorHalf);
    const corridorMax = Math.min(maxX, corridorHalf);
    if (corridorMin <= corridorMax) {
      minX = corridorMin;
      maxX = corridorMax;
    }
  }

  if (world.arena.collapseBounds) {
    const cbMin = Math.max(minX, world.arena.collapseBounds.left + playerRadius + 16);
    const cbMax = Math.min(maxX, world.arena.collapseBounds.right - playerRadius - 16);
    if (cbMin <= cbMax) {
      minX = cbMin;
      maxX = cbMax;
    }
  }

  // Keep spawn range strictly clear of any flanking stone pillars standing on the same deck
  const platTopApprox = plat.y - plat.h * 0.5;
  for (let pi = 0; pi < world.arena.props.length; pi++) {
    const prop = world.arena.props[pi];
    if (!prop || prop.kind !== 'pillar') {
      continue;
    }
    if (Math.abs(prop.y + prop.h * 0.5 - platTopApprox) > 10) {
      continue;
    }
    if (prop.x < plat.x) {
      const clearMin = prop.x + prop.w * 0.5 + playerRadius + 22;
      if (clearMin <= maxX) {
        minX = Math.max(minX, clearMin);
      }
    } else if (prop.x > plat.x) {
      const clearMax = prop.x - prop.w * 0.5 - playerRadius - 22;
      if (minX <= clearMax) {
        maxX = Math.min(maxX, clearMax);
      }
    }
  }

  const t = samePlatCount <= 1 ? 0.5 : localIdx / (samePlatCount - 1);
  let x = minX + t * (maxX - minX);
  let surfaceY = getPlatformSurfaceYAtX(plat, x);
  let y = surfaceY - playerRadius - elevatedOffset;

  // Ensure zero overlap with any prop sitting on this deck (handles crates/barrels/crystals/pillars)
  if (elevatedOffset === 0) {
    for (let attempt = 0; attempt < 3; attempt++) {
      let nudged = false;
      for (let pi = 0; pi < world.arena.props.length; pi++) {
        const prop = world.arena.props[pi];
        if (!prop) continue;
        const overlapX = playerRadius + prop.w * 0.5 + 4 - Math.abs(x - prop.x);
        const overlapY = playerRadius + prop.h * 0.5 + 2 - Math.abs(y - prop.y);
        if (overlapX > 0 && overlapY > 0) {
          const pushRight = prop.x + prop.w * 0.5 + playerRadius + 6;
          const pushLeft = prop.x - prop.w * 0.5 - playerRadius - 6;
          if (pushRight <= maxX && (x >= prop.x || pushLeft < minX)) {
            x = pushRight;
          } else if (pushLeft >= minX) {
            x = pushLeft;
          } else {
            x = clamp(
              x >= prop.x ? pushRight : pushLeft,
              plat.x - plat.w * 0.5 + playerRadius + 4,
              plat.x + plat.w * 0.5 - playerRadius - 4,
            );
          }
          surfaceY = getPlatformSurfaceYAtX(plat, x);
          y = surfaceY - playerRadius - elevatedOffset;
          nudged = true;
        }
      }
      if (!nudged) break;
    }
  }

  return { x, y, platformId: plat.id };
}

/**
 * Clamps any requested teleport/swap coordinate safely above an intact platform
 * and strictly inside the blast zone (never inside solid terrain or over an abyss).
 */
export function clampToSafePlatform(
  world: WorldState,
  desiredX: number,
  desiredY: number,
  playerRadius = PLAYER_BASE_RADIUS,
): { readonly x: number; readonly y: number } {
  const bz = world.arena.blastZone;
  const landable = filterPlatformsForCollapse(
    getLandablePlatforms(world),
    world.arena.collapseBounds,
  );

  if (landable.length === 0) {
    const safeHalfX = Math.max(
      0,
      Math.min(world.arena.radius * TELEPORT_SAFE_RADIUS_RATIO, (bz.right - bz.left) * 0.35) -
        playerRadius,
    );
    const safeHalfY = Math.max(
      0,
      Math.min(world.arena.radius * TELEPORT_SAFE_RADIUS_RATIO, (bz.bottom - bz.top) * 0.35) -
        playerRadius,
    );
    return {
      x: clamp(desiredX, -safeHalfX, safeHalfX),
      y: clamp(desiredY, -safeHalfY, safeHalfY),
    };
  }

  // Pick nearest intact landable platform to the desired point
  let bestPlat = landable[0]!;
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (let i = 0; i < landable.length; i++) {
    const plat = landable[i]!;
    const minX = plat.x - plat.w * 0.5 + playerRadius + 4;
    const maxX = plat.x + plat.w * 0.5 - playerRadius - 4;
    const clampedX = minX <= maxX ? clamp(desiredX, minX, maxX) : plat.x;
    const surfaceY = getPlatformSurfaceYAtX(plat, clampedX) - playerRadius - 2;
    const dx = desiredX - clampedX;
    const dy = desiredY - surfaceY;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestPlat = plat;
    }
  }

  const minX = bestPlat.x - bestPlat.w * 0.5 + playerRadius + 6;
  const maxX = bestPlat.x + bestPlat.w * 0.5 - playerRadius - 6;
  let x = clamp(
    minX <= maxX ? clamp(desiredX, minX, maxX) : bestPlat.x,
    bz.left + playerRadius + 40,
    bz.right - playerRadius - 40,
  );

  const platTop = getPlatformSurfaceYAtX(bestPlat, x);
  const maxAllowedY = platTop - playerRadius - 2;
  const minAllowedY = Math.max(bz.top + playerRadius + 60, platTop - 220);
  let y = clamp(desiredY, minAllowedY, maxAllowedY);

  // Ensure the final point never overlaps inside any intact solid platform or breakable wall
  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (!plat || plat.state === 'broken' || plat.passThrough) {
      continue;
    }
    const left = plat.x - plat.w * 0.5 - playerRadius;
    const right = plat.x + plat.w * 0.5 + playerRadius;
    const top = plat.y - plat.h * 0.5 - playerRadius;
    const bottom = plat.y + plat.h * 0.5 + playerRadius;
    if (x > left && x < right && y > top && y < bottom) {
      if (plat.kind === 'breakable_wall') {
        x = x < plat.x ? left - 2 : right + 2;
      } else {
        y = Math.max(bz.top + playerRadius + 40, top - 2);
      }
    }
  }

  const bounds = getWorldClampBounds(world);
  return {
    x: clamp(x, bounds.left, bounds.right),
    y: clamp(y, bounds.top, bounds.bottom),
  };
}
