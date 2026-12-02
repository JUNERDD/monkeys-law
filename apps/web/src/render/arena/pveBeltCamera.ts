import { clamp } from '@monkeys-law/shared';
import type { CameraMode, PackedArena, PackedPlayer } from '@monkeys-law/shared';
import { resolvePersonalFocusTarget } from './arenaCameraFraming.js';

const BELT_CORRIDOR_VIEW_W = 1080;
const BELT_VIEW_H = 480;
const BELT_DEADZONE_FRAC = 0.19;
const BELT_PERSONAL_ZOOM = 0.92;

export interface PveBeltCameraResult {
  x: number;
  y: number;
  zoom: number;
  posRate: number;
  zoomRate: number;
  focusX: number | null;
}

const scratchBeltResult: PveBeltCameraResult = {
  x: 0,
  y: 180,
  zoom: 0.78,
  posRate: 4.0,
  zoomRate: 4.0,
  focusX: null,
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

function clampToStage(targetX: number, minX: number, maxX: number, halfVisW: number): number {
  const lo = minX + halfVisW;
  const hi = maxX - halfVisW;
  if (lo >= hi) return (minX + maxX) * 0.5;
  return clamp(targetX, lo, hi);
}

/** Keeps the combat horizon steady while following heroes across the whole authored street. */
export function computePveBeltCameraFrame(
  arena: PackedArena,
  players: readonly PackedPlayer[],
  cameraMode: CameraMode,
  localPlayerId: string | null,
  camWorldX: number,
  camWorldY: number,
  camInitialized: boolean,
  safeW: number,
  safeH: number,
  baseScale: number,
  minZoom: number,
  maxZoom: number,
): PveBeltCameraResult {
  const bounds = arena.playableBounds ?? arena.blastZone;
  const midX = (bounds.left + bounds.right) * 0.5;
  scratchBeltResult.y = arena.beltPlane!.groundY - 40;
  if (cameraMode === 'global') {
    const stageWidth = Math.max(980, bounds.right - bounds.left + 60);
    const fitScale = Math.min(safeW / stageWidth, safeH / BELT_VIEW_H);
    scratchBeltResult.x = midX;
    scratchBeltResult.zoom = clamp(fitScale / baseScale, 0.001, maxZoom);
    scratchBeltResult.focusX = null;
    scratchBeltResult.posRate = 8;
    scratchBeltResult.zoomRate = 6;
    return scratchBeltResult;
  }

  const personal = cameraMode === 'personal';
  const autoScale = Math.min(safeW / BELT_CORRIDOR_VIEW_W, safeH / BELT_VIEW_H);
  const autoZoom = autoScale / Math.max(0.001, baseScale);
  const zoom = clamp(
    personal ? Math.max(BELT_PERSONAL_ZOOM, autoZoom) : autoZoom,
    minZoom,
    maxZoom,
  );
  const halfView = (safeW * 0.5) / (baseScale * zoom);
  const focus = personal
    ? resolvePersonalFocusTarget(players, localPlayerId, true, true, camWorldX, camWorldY)
    : null;
  const anchor = focus?.x ?? resolveBeltCorridorAnchorX(players, localPlayerId, midX);
  scratchBeltResult.focusX = anchor;
  const deadzone = halfView * 2 * BELT_DEADZONE_FRAC;
  const targetX = camInitialized ? clamp(camWorldX, anchor - deadzone, anchor + deadzone) : anchor;
  scratchBeltResult.x = clampToStage(targetX, bounds.left, bounds.right, halfView);
  scratchBeltResult.zoom = zoom;
  scratchBeltResult.posRate = personal ? 4.5 : 4;
  scratchBeltResult.zoomRate = scratchBeltResult.posRate;
  return scratchBeltResult;
}
