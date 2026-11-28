import { clamp } from '@monkeys-law/shared';
import type { CameraMode, PackedArena, PackedPlayer, PveScrollBounds } from '@monkeys-law/shared';
import { resolvePersonalFocusTarget } from './arenaCameraFraming.js';

const BELT_CORRIDOR_VIEW_W = 1320;
const BELT_VIEW_H = 540;
const BELT_DEADZONE_FRAC = 0.19;
const BELT_PERSONAL_ZOOM = 0.92;
const BELT_GLOBAL_MIN_ZOOM = 0.24;

export interface PveBeltCameraResult {
  x: number;
  y: number;
  zoom: number;
  posRate: number;
  zoomRate: number;
}

const scratchBeltResult: PveBeltCameraResult = {
  x: 0,
  y: 180,
  zoom: 0.78,
  posRate: 4.0,
  zoomRate: 4.0,
};

function resolveBeltCorridorAnchorX(
  players: readonly PackedPlayer[],
  localPlayerId: string | null,
  fallbackX: number,
): number {
  if (localPlayerId !== null) {
    for (let i = 0; i < players.length; i++) {
      const p = players[i]!;
      if (p.id === localPlayerId && p.lifecycle === 'ALIVE') {
        return p.x;
      }
    }
  }
  let heroSum = 0;
  let heroCount = 0;
  let anySum = 0;
  let anyCount = 0;
  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.lifecycle !== 'ALIVE') continue;
    anySum += p.x;
    anyCount += 1;
    if (p.team !== 'enemies' && p.team !== 'neutral') {
      heroSum += p.x;
      heroCount += 1;
    }
  }
  if (heroCount > 0) return heroSum / heroCount;
  if (anyCount > 0) return anySum / anyCount;
  return fallbackX;
}

function clampToScrollSpan(targetX: number, minX: number, maxX: number, halfVisW: number): number {
  const lo = minX + halfVisW;
  const hi = maxX - halfVisW;
  if (lo >= hi) return (minX + maxX) * 0.5;
  return clamp(targetX, lo, hi);
}

/**
 * Computes grounded, zero-dizziness camera targets for PvE 2.5D belt-scroll stages:
 * - Always locks Y to `beltPlane.groundY - 40` (zero jump or Z-lane horizon bobbing).
 * - Uses zero velocity lookahead across all camera modes.
 * - Locked combat zones (`scrollBounds.locked === true`) hold a stationary zone-centered frame.
 * - Advance corridors (`locked === false`) apply a wide ±19% horizontal deadzone with gentle damping.
 */
export function computePveBeltCameraFrame(
  arena: PackedArena,
  players: readonly PackedPlayer[],
  cameraMode: CameraMode,
  localPlayerId: string | null,
  scrollBounds: PveScrollBounds | null,
  camWorldX: number,
  camWorldY: number,
  camInitialized: boolean,
  safeW: number,
  safeH: number,
  baseScale: number,
  minZoom: number,
  maxZoom: number,
): PveBeltCameraResult {
  const belt = arena.beltPlane!;
  const lockedY = belt.groundY - 40;
  const invBaseScale = 1 / Math.max(0.001, baseScale);
  const bz = arena.blastZone;
  const spanMinX = scrollBounds ? scrollBounds.minX : (arena.playableBounds?.left ?? bz.left);
  const spanMaxX = scrollBounds ? scrollBounds.maxX : (arena.playableBounds?.right ?? bz.right);

  if (cameraMode === 'global') {
    const zoneSpanW = Math.max(980, spanMaxX - spanMinX + 60);
    const desiredScale = Math.min(safeW / zoneSpanW, safeH / BELT_VIEW_H);
    scratchBeltResult.x = (spanMinX + spanMaxX) * 0.5;
    scratchBeltResult.y = lockedY;
    scratchBeltResult.zoom = clamp(
      desiredScale * invBaseScale,
      Math.min(minZoom, BELT_GLOBAL_MIN_ZOOM),
      maxZoom,
    );
    scratchBeltResult.posRate = 8.0;
    scratchBeltResult.zoomRate = 6.0;
    return scratchBeltResult;
  }

  if (cameraMode === 'personal') {
    const focus = resolvePersonalFocusTarget(
      players,
      localPlayerId,
      true,
      true,
      camWorldX,
      camWorldY,
    );
    const desiredZoom = clamp(BELT_PERSONAL_ZOOM, minZoom, maxZoom);
    const halfVisW = (safeW * 0.5) / Math.max(0.001, baseScale * desiredZoom);
    const focusX = focus ? focus.x : resolveBeltCorridorAnchorX(players, localPlayerId, camWorldX);
    let targetX = focusX;
    if (camInitialized) {
      const deadzoneHalfW = halfVisW * 2 * BELT_DEADZONE_FRAC;
      if (focusX > camWorldX + deadzoneHalfW) targetX = focusX - deadzoneHalfW;
      else if (focusX < camWorldX - deadzoneHalfW) targetX = focusX + deadzoneHalfW;
      else targetX = camWorldX;
    }
    scratchBeltResult.x = scrollBounds
      ? clampToScrollSpan(targetX, scrollBounds.minX, scrollBounds.maxX, halfVisW)
      : clamp(targetX, bz.left + 120, bz.right - 120);
    scratchBeltResult.y = lockedY;
    scratchBeltResult.zoom = desiredZoom;
    scratchBeltResult.posRate = 4.5;
    scratchBeltResult.zoomRate = 4.5;
    return scratchBeltResult;
  }

  // Default `'auto'` mode on PvE belt-scroll
  if (scrollBounds?.locked) {
    const zoneW = Math.max(900, scrollBounds.maxX - scrollBounds.minX);
    const desiredScale = Math.min(safeW / (zoneW + 40), safeH / BELT_VIEW_H);
    const zoom = clamp(desiredScale * invBaseScale, minZoom, maxZoom);
    const visW = safeW / Math.max(0.001, baseScale * zoom);
    const halfVisW = visW * 0.5;
    const zoneMidX = (scrollBounds.minX + scrollBounds.maxX) * 0.5;

    let targetX = zoneMidX;
    if (visW < zoneW - 1) {
      // Wide locked combat zone (e.g. 1660-1880w on compact/mobile viewports): smoothly follow
      // the living local player clamped within `[zoneMinX + halfVisW, zoneMaxX - halfVisW]`.
      const anchorX = resolveBeltCorridorAnchorX(players, localPlayerId, zoneMidX);
      targetX = anchorX;
      if (camInitialized) {
        const deadzoneHalfW = visW * 0.14;
        if (anchorX > camWorldX + deadzoneHalfW) {
          targetX = anchorX - deadzoneHalfW;
        } else if (anchorX < camWorldX - deadzoneHalfW) {
          targetX = anchorX + deadzoneHalfW;
        } else {
          targetX = camWorldX;
        }
      }
      targetX = clampToScrollSpan(targetX, scrollBounds.minX, scrollBounds.maxX, halfVisW);
    }

    scratchBeltResult.x = targetX;
    scratchBeltResult.y = lockedY;
    scratchBeltResult.zoom = zoom;
    scratchBeltResult.posRate = 5.5;
    scratchBeltResult.zoomRate = 4.0;
    return scratchBeltResult;
  }

  const corridorScale = Math.min(safeW / BELT_CORRIDOR_VIEW_W, safeH / BELT_VIEW_H);
  const corridorZoom = clamp(corridorScale * invBaseScale, minZoom, maxZoom);
  const visW = safeW / Math.max(0.001, baseScale * corridorZoom);
  const halfVisW = visW * 0.5;
  const anchorX = resolveBeltCorridorAnchorX(players, localPlayerId, (spanMinX + spanMaxX) * 0.5);
  let targetX = anchorX;
  if (camInitialized) {
    const deadzoneHalfW = visW * BELT_DEADZONE_FRAC;
    if (anchorX > camWorldX + deadzoneHalfW) {
      targetX = anchorX - deadzoneHalfW;
    } else if (anchorX < camWorldX - deadzoneHalfW) {
      targetX = anchorX + deadzoneHalfW;
    } else {
      targetX = camWorldX;
    }
  }

  scratchBeltResult.x = scrollBounds
    ? clampToScrollSpan(targetX, scrollBounds.minX, scrollBounds.maxX, halfVisW)
    : clampToScrollSpan(targetX, spanMinX, spanMaxX, halfVisW);
  scratchBeltResult.y = lockedY;
  scratchBeltResult.zoom = corridorZoom;
  scratchBeltResult.posRate = 4.0;
  scratchBeltResult.zoomRate = 4.0;
  return scratchBeltResult;
}
