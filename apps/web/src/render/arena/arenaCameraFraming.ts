import { clamp } from '@monkeys-law/shared';
import type { MapCatalogEntry, PackedArena, PackedPlayer } from '@monkeys-law/shared';

const GLOBAL_CAMERA_MIN_ZOOM = 0.12;

export function playerRenderY(p: PackedPlayer, hasBeltPlane: boolean): number {
  return p.y + (hasBeltPlane && typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0);
}

export function resolvePersonalFocusTarget(
  players: readonly PackedPlayer[],
  localPlayerId: string | null,
  isPve: boolean,
  hasBeltPlane: boolean,
  camWorldX: number,
  camWorldY: number,
): PackedPlayer | null {
  const localRecord =
    localPlayerId !== null ? (players.find((p) => p.id === localPlayerId) ?? null) : null;
  if (localRecord !== null && localRecord.lifecycle === 'ALIVE') return localRecord;
  if (!isPve) return null;

  const refX = localRecord ? localRecord.x : camWorldX;
  const refY = localRecord ? playerRenderY(localRecord, hasBeltPlane) : camWorldY;
  let focusTarget: PackedPlayer | null = null;
  let bestDistSq = Infinity;
  for (const p of players) {
    if (p.lifecycle !== 'ALIVE' || p.team === 'enemies' || p.team === 'neutral') continue;
    const dx = p.x - refX;
    const dy = playerRenderY(p, hasBeltPlane) - refY;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      focusTarget = p;
    }
  }
  return focusTarget;
}

export interface CameraTargetFrame {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

/**
 * Computes fixed full-stage framing bounds for `'global'` camera mode so fighters never cause
 * unwanted zoom pumping or edge clipping across mega/colossal stages.
 */
export function computeGlobalCameraFrame(
  arena: PackedArena,
  mapEntry: MapCatalogEntry | undefined,
  safeW: number,
  safeH: number,
  baseScale: number,
  minZoom: number,
  maxZoom: number,
): CameraTargetFrame {
  const bz = arena.blastZone;
  const baseBounds = arena.playableBounds ?? mapEntry?.playableBounds;
  let sL = baseBounds ? baseBounds.left : Infinity;
  let sR = baseBounds ? baseBounds.right : -Infinity;
  let sT = baseBounds ? baseBounds.top : Infinity;
  let sB = baseBounds ? baseBounds.bottom : -Infinity;

  for (const plat of arena.platforms) {
    const hw = plat.w * 0.5;
    const hh = plat.h * 0.5;
    if (plat.x - hw < sL) sL = plat.x - hw;
    if (plat.x + hw > sR) sR = plat.x + hw;
    if (plat.y - hh < sT) sT = plat.y - hh;
    if (plat.y + hh > sB) sB = plat.y + hh;
  }

  if (arena.beltPlane) {
    const roadTop = arena.beltPlane.groundY + arena.beltPlane.minZ - 80;
    const roadBottom = arena.beltPlane.groundY + arena.beltPlane.maxZ + 32;
    if (roadTop < sT) sT = roadTop;
    if (roadBottom > sB) sB = roadBottom;
  }

  if (
    !Number.isFinite(sL) ||
    !Number.isFinite(sR) ||
    !Number.isFinite(sT) ||
    !Number.isFinite(sB)
  ) {
    sL = bz.left * 0.68;
    sR = bz.right * 0.68;
    sT = bz.top * 0.55;
    sB = bz.bottom * 0.65;
  }

  const fL = Math.max(bz.left, sL - 140);
  const fR = Math.min(bz.right, sR + 140);
  const fT = Math.max(bz.top, sT - 160);
  const fB = Math.min(bz.bottom, sB + 100);
  const desiredScale = Math.min(safeW / Math.max(480, fR - fL), safeH / Math.max(300, fB - fT));

  return {
    x: (fL + fR) * 0.5,
    y: (fT + fB) * 0.5,
    zoom: clamp(
      desiredScale / Math.max(0.001, baseScale),
      Math.min(minZoom, GLOBAL_CAMERA_MIN_ZOOM),
      maxZoom,
    ),
  };
}
