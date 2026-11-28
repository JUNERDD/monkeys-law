import type { BlastZone, PackedPlayer, SketchPoint } from '@monkeys-law/shared';
import { clampSketchAnchor, clampSketchPoint } from './sketchInputHelpers.js';

const AFFINE_SAMPLE_STEP_PX = 100;

/**
 * Frozen affine screen-to-world camera snapshot captured on the first stroke's `pointerdown`
 * in touch freehand mode so simultaneous joystick/camera movement never skews stroke geometry
 * or tears 2-stroke weapon attachments apart.
 */
export interface CameraFreezeSnapshot {
  readonly originScreenX: number;
  readonly originScreenY: number;
  readonly originWorldX: number;
  readonly originWorldY: number;
  readonly mxx: number;
  readonly mxy: number;
  readonly myx: number;
  readonly myy: number;
  readonly originPlayerX: number | null;
  readonly originPlayerY: number | null;
}

/**
 * Per-stroke frozen camera projection mapped back into Stroke-1 frozen world coordinates.
 * Stroke 1 uses zero offset; Stroke 2 captures live camera at Stroke 2 start and subtracts
 * Stroke 1's rendered shift so tapping on rendered Stroke 1 has 0px tear across camera zoom/pan.
 */
export interface StrokeCameraFreezeProjection {
  readonly snapshot: CameraFreezeSnapshot;
  readonly offsetX: number;
  readonly offsetY: number;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/** Captures the live `screenToWorld` affine transform and player reference anchor at stroke 1 start. */
export function captureCameraFreezeSnapshot(
  screenX: number,
  screenY: number,
  screenToWorld: (sx: number, sy: number) => SketchPoint,
  localPlayer: PackedPlayer | null,
): CameraFreezeSnapshot {
  const sx0 = finiteOr(screenX, 0);
  const sy0 = finiteOr(screenY, 0);
  const p0 = screenToWorld(sx0, sy0);
  const px = screenToWorld(sx0 + AFFINE_SAMPLE_STEP_PX, sy0);
  const py = screenToWorld(sx0, sy0 + AFFINE_SAMPLE_STEP_PX);
  const ox = finiteOr(p0.x, 0);
  const oy = finiteOr(p0.y, 0);

  return {
    originScreenX: sx0,
    originScreenY: sy0,
    originWorldX: ox,
    originWorldY: oy,
    mxx: finiteOr((px.x - ox) / AFFINE_SAMPLE_STEP_PX, 1),
    myx: finiteOr((px.y - oy) / AFFINE_SAMPLE_STEP_PX, 0),
    mxy: finiteOr((py.x - ox) / AFFINE_SAMPLE_STEP_PX, 0),
    myy: finiteOr((py.y - oy) / AFFINE_SAMPLE_STEP_PX, 1),
    originPlayerX: localPlayer && Number.isFinite(localPlayer.x) ? localPlayer.x : null,
    originPlayerY: localPlayer && Number.isFinite(localPlayer.y) ? localPlayer.y : null,
  };
}

/** Converts a screen point through a frozen first-stroke camera snapshot (immune to live camera motion). */
export function projectWithCameraFreeze(
  snapshot: CameraFreezeSnapshot,
  screenX: number,
  screenY: number,
): SketchPoint {
  const dx = finiteOr(screenX, snapshot.originScreenX) - snapshot.originScreenX;
  const dy = finiteOr(screenY, snapshot.originScreenY) - snapshot.originScreenY;
  return {
    x: snapshot.originWorldX + dx * snapshot.mxx + dy * snapshot.mxy,
    y: snapshot.originWorldY + dx * snapshot.myx + dy * snapshot.myy,
  };
}

/** Converts a screen point through a stroke-aligned frozen camera projection back into Stroke-1 space. */
export function projectWithAlignedCameraFreeze(
  projection: StrokeCameraFreezeProjection,
  screenX: number,
  screenY: number,
): SketchPoint {
  const world = projectWithCameraFreeze(projection.snapshot, screenX, screenY);
  return {
    x: world.x + projection.offsetX,
    y: world.y + projection.offsetY,
  };
}

/**
 * Computes the exact rigid world-space shift `(shiftX, shiftY)` currently applied to `strokes`
 * when rendering or committing relative to `currentPlayer` (including 440px / blastZone clamping).
 */
export function computeFrozenStrokesShift(
  strokes: readonly (readonly SketchPoint[])[],
  snapshot: CameraFreezeSnapshot,
  currentPlayer: PackedPlayer | null,
  blastZone: BlastZone | null,
): { readonly shiftX: number; readonly shiftY: number } | null {
  if (strokes.length === 0) return null;

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let s = 0; s < strokes.length; s++) {
    const stroke = strokes[s]!;
    for (let i = 0; i < stroke.length; i++) {
      const pt = stroke[i]!;
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;
  const moveDx =
    currentPlayer && snapshot.originPlayerX !== null ? currentPlayer.x - snapshot.originPlayerX : 0;
  const moveDy =
    currentPlayer && snapshot.originPlayerY !== null ? currentPlayer.y - snapshot.originPlayerY : 0;

  const clampedTarget = clampSketchAnchor(
    currentPlayer,
    centerX + moveDx,
    centerY + moveDy,
    blastZone,
  );
  return {
    shiftX: clampedTarget.x - centerX,
    shiftY: clampedTarget.y - centerY,
  };
}

/**
 * Rigidly translates frozen freehand strokes relative to the player's current position and clamps
 * the resulting construct centroid strictly within `SKETCH_MAX_COMMIT_DISTANCE_PX` (440px) and
 * `blastZone ± 80` while preserving exact stroke geometry and 2-stroke attachment alignment.
 */
export function translateFrozenStrokesForPlayer(
  strokes: readonly (readonly SketchPoint[])[],
  snapshot: CameraFreezeSnapshot,
  currentPlayer: PackedPlayer | null,
  blastZone: BlastZone | null,
): SketchPoint[][] {
  const shift = computeFrozenStrokesShift(strokes, snapshot, currentPlayer, blastZone);
  if (!shift) return [];
  const { shiftX, shiftY } = shift;
  return strokes.map((stroke) =>
    stroke.map((pt) => clampSketchPoint({ x: pt.x + shiftX, y: pt.y + shiftY })),
  );
}
