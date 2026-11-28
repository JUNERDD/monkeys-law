import { CAMERA_DEFAULT_ZOOM, PLAYER_BASE_RADIUS, clamp } from '@monkeys-law/shared';
import type {
  MapCatalogEntry,
  PackedArena,
  PackedPlayer,
  PveScrollBounds,
} from '@monkeys-law/shared';
import { detectTouchCapabilities } from '../../input/touchCapabilities.js';

const GLOBAL_CAMERA_MIN_ZOOM = 0.12;
export const COMPACT_AUTO_MIN_ZOOM = 0.58;
export const COMPACT_READABILITY_MAX_ZOOM_CEIL = 1.45;
export const MIN_COMPACT_FIGHTER_CSS_PX = 28;
export const CANONICAL_FIGHTER_WORLD_HEIGHT = PLAYER_BASE_RADIUS * 2;

const scratchGlobalFrame = { x: 0, y: 0, zoom: 1 };
const scratchPriorityTargets: PackedPlayer[] = [];
const scratchFallbackTargets: PackedPlayer[] = [];
const scratchAutoFrame = { x: 0, y: -14, zoom: CAMERA_DEFAULT_ZOOM };

export function isCompactCameraViewport(
  width: number,
  height: number,
  isTouchPrimary?: boolean,
): boolean {
  const touch = isTouchPrimary ?? detectTouchCapabilities().isTouchPrimary;
  return width < 960 || height < 500 || height > width || (touch && width < 1024);
}

/**
 * Resolves the effective `'auto'` camera `minZoom` floor.
 * On compact/touch/portrait viewports, enforces `minZoom >= 0.58` and keeps a canonical
 * fighter (`2 * PLAYER_BASE_RADIUS = 44` world units) at `>= 28 CSS px` without ever
 * clamping manual `'global'` or `'personal'` camera modes.
 */
export function resolveEffectiveAutoMinZoom(
  mapMinZoom: number,
  maxZoom: number,
  baseScale: number,
  width: number,
  height: number,
  isTouchPrimary?: boolean,
): number {
  if (!isCompactCameraViewport(width, height, isTouchPrimary)) {
    return mapMinZoom;
  }
  const minReadableScale = MIN_COMPACT_FIGHTER_CSS_PX / CANONICAL_FIGHTER_WORLD_HEIGHT;
  const readabilityMinZoom = minReadableScale / Math.max(0.001, baseScale);
  const compactUpperBound = Math.max(maxZoom, COMPACT_READABILITY_MAX_ZOOM_CEIL);
  return clamp(
    Math.max(mapMinZoom, COMPACT_AUTO_MIN_ZOOM, readabilityMinZoom),
    mapMinZoom,
    compactUpperBound,
  );
}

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
  scrollBounds?: PveScrollBounds | null,
): CameraTargetFrame {
  const bz = arena.blastZone;
  if (arena.beltPlane && scrollBounds) {
    const fL = scrollBounds.minX - 30;
    const fR = scrollBounds.maxX + 30;
    const desiredScale = Math.min(safeW / Math.max(480, fR - fL), safeH / 540);
    scratchGlobalFrame.x = (fL + fR) * 0.5;
    scratchGlobalFrame.y = arena.beltPlane.groundY - 40;
    scratchGlobalFrame.zoom = clamp(
      desiredScale / Math.max(0.001, baseScale),
      Math.min(minZoom, GLOBAL_CAMERA_MIN_ZOOM),
      maxZoom,
    );
    return scratchGlobalFrame;
  }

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

  scratchGlobalFrame.x = (fL + fR) * 0.5;
  scratchGlobalFrame.y = (fT + fB) * 0.5;
  scratchGlobalFrame.zoom = clamp(
    desiredScale / Math.max(0.001, baseScale),
    Math.min(minZoom, GLOBAL_CAMERA_MIN_ZOOM),
    maxZoom,
  );
  return scratchGlobalFrame;
}

function tetherCameraToLocalPlayer(
  targetX: number,
  targetY: number,
  localPlayer: PackedPlayer,
  bz: PackedArena['blastZone'],
  hasBeltPlane: boolean,
  safeW: number,
  safeH: number,
  activeScale: number,
): { readonly x: number; readonly y: number } {
  const halfVisW = (safeW * 0.5) / Math.max(0.001, activeScale);
  const halfVisH = (safeH * 0.5) / Math.max(0.001, activeScale);
  const localX = clamp(localPlayer.x + localPlayer.vx * 0.1, bz.left + 120, bz.right - 120);
  const localY = clamp(
    playerRenderY(localPlayer, hasBeltPlane) + localPlayer.vy * 0.07,
    bz.top + 100,
    bz.bottom - 80,
  );
  const edgeMarginX = clamp(halfVisW * 0.24, 52, 140);
  const edgeMarginY = clamp(halfVisH * 0.24, 44, 115);
  const facingLead = Math.min(84, halfVisW * 0.16);
  const facingDir = localPlayer.facing === -1 ? -1 : 1;
  const leftClearance = Math.min(
    halfVisW * 0.72,
    edgeMarginX + (facingDir === -1 ? facingLead : 0),
  );
  const rightClearance = Math.min(
    halfVisW * 0.72,
    edgeMarginX + (facingDir === 1 ? facingLead : 0),
  );
  const minCamX = localX - Math.max(0, halfVisW - rightClearance);
  const maxCamX = localX + Math.max(0, halfVisW - leftClearance);
  const tetheredX =
    minCamX <= maxCamX
      ? clamp(targetX, minCamX, maxCamX)
      : localX + facingDir * Math.min(facingLead, halfVisW * 0.25);

  const minCamY = localY - Math.max(0, halfVisH - edgeMarginY);
  const maxCamY = localY + Math.max(0, halfVisH - edgeMarginY);
  const tetheredY = minCamY <= maxCamY ? clamp(targetY, minCamY, maxCamY) : localY;

  return { x: tetheredX, y: tetheredY };
}

export function computeAutoCameraFrame(
  players: readonly PackedPlayer[],
  bz: PackedArena['blastZone'],
  isPve: boolean,
  isLargeMap: boolean,
  hasBeltPlane: boolean,
  safeW: number,
  safeH: number,
  baseScale: number,
  minZoom: number,
  maxZoom: number,
  localPlayerId: string | null = null,
): CameraTargetFrame {
  const useSquadPriority = isPve || isLargeMap;
  scratchPriorityTargets.length = 0;
  scratchFallbackTargets.length = 0;

  try {
    let aliveLocalPlayer: PackedPlayer | null = null;
    for (let i = 0; i < players.length; i++) {
      const p = players[i]!;
      if (p.lifecycle !== 'ALIVE') continue;
      if (localPlayerId !== null && p.id === localPlayerId) {
        aliveLocalPlayer = p;
      }
      scratchFallbackTargets.push(p);
      if (
        !useSquadPriority ||
        (p.team !== 'enemies' && p.team !== 'neutral') ||
        p.role === 'boss' ||
        p.role === 'miniboss'
      ) {
        scratchPriorityTargets.push(p);
      }
    }

    const tracked =
      scratchPriorityTargets.length > 0 ? scratchPriorityTargets : scratchFallbackTargets;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < tracked.length; i++) {
      const p = tracked[i]!;
      const px = clamp(p.x + p.vx * 0.1, bz.left + 120, bz.right - 120);
      const py = clamp(playerRenderY(p, hasBeltPlane) + p.vy * 0.07, bz.top + 100, bz.bottom - 80);
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    let x = 0;
    let y = -14;
    let zoom = clamp(CAMERA_DEFAULT_ZOOM, minZoom, maxZoom);

    if (tracked.length > 0) {
      const fighterMidX = (minX + maxX) * 0.5;
      const fighterMidY = (minY + maxY) * 0.5;
      const centerBiasX = isLargeMap ? 1.0 : 0.92;
      const centerBiasY = isLargeMap ? 1.0 : 0.86;
      x = fighterMidX * centerBiasX;
      y = fighterMidY * centerBiasY - 10;

      const spanX = Math.max(460, maxX - minX + 380);
      const spanY = Math.max(280, maxY - minY + 280);
      const desiredScale = Math.min(safeW / spanX, safeH / spanY);
      const rawZoom = desiredScale / Math.max(0.001, baseScale);
      zoom = clamp(rawZoom, minZoom, maxZoom);

      // Local-Player Viewport Tethering: whenever `'auto'` zoom is clamped by `minZoom` on wide
      // maps with dispersed fighters, keep the living local player + facing lead inside safe bounds.
      if (aliveLocalPlayer !== null && rawZoom < minZoom) {
        const tethered = tetherCameraToLocalPlayer(
          x,
          y,
          aliveLocalPlayer,
          bz,
          hasBeltPlane,
          safeW,
          safeH,
          baseScale * zoom,
        );
        x = tethered.x;
        y = tethered.y;
      }
    }

    scratchAutoFrame.x = x;
    scratchAutoFrame.y = y;
    scratchAutoFrame.zoom = zoom;
    return scratchAutoFrame;
  } finally {
    scratchPriorityTargets.length = 0;
    scratchFallbackTargets.length = 0;
  }
}
