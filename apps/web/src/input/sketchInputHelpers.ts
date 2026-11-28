import {
  CHALK_PALETTE,
  SKETCH_MAX_COMMIT_DISTANCE_PX,
  SKETCH_MAX_TOTAL_POINTS,
  SKETCH_MAX_WORLD_COORD,
  SKETCH_MIN_SPAN_PX,
  SKETCH_WALL_PROXIMITY_PX,
  clamp,
  recognizeSketchStrokes,
  simplifyStrokeRdp,
  synthesizeSketchStats,
} from '@monkeys-law/shared';
import type { BlastZone, PackedPlatform, PackedPlayer, SketchPoint } from '@monkeys-law/shared';
import type { ActiveFreehandSketchDraft } from '../render/sketch/sketchStore.js';

export interface MutableWorldPoint {
  x: number;
  y: number;
}

const MIN_SAMPLE_DIST_SQ = 8 * 8;
const MAX_RAW_POINTS = 64;

/** Clamps a world-space sketch coordinate to wire-safe finite bounds (`±SKETCH_MAX_WORLD_COORD`). */
export function clampSketchWorldCoord(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return clamp(value, -SKETCH_MAX_WORLD_COORD, SKETCH_MAX_WORLD_COORD);
}

/** Clamps a sampled sketch point to wire-safe world bounds (`±SKETCH_MAX_WORLD_COORD`). */
export function clampSketchPoint(pt: SketchPoint): SketchPoint {
  return { x: clampSketchWorldCoord(pt.x), y: clampSketchWorldCoord(pt.y) };
}

/**
 * Scalar distance pre-check + world clamp for `mousemove` sampling: skips allocating a
 * `{ x, y }` object whenever cursor movement is below `8px`.
 */
export function appendSampledStrokePoint(
  activeStroke: SketchPoint[],
  rawX: number,
  rawY: number,
): boolean {
  const wx = clampSketchWorldCoord(rawX);
  const wy = clampSketchWorldCoord(rawY);
  const prev = activeStroke[activeStroke.length - 1];
  if (prev) {
    const dx = wx - prev.x;
    const dy = wy - prev.y;
    if (dx * dx + dy * dy < MIN_SAMPLE_DIST_SQ) return false;
  }
  if (activeStroke.length < MAX_RAW_POINTS) {
    activeStroke.push({ x: wx, y: wy });
  } else {
    activeStroke[activeStroke.length - 1] = { x: wx, y: wy };
  }
  return true;
}

/**
 * Matches server `clampConstructPosition` (`packages/engine/src/sim/sketch/sketchCommit.ts`):
 * clamps the commit anchor to `SKETCH_MAX_COMMIT_DISTANCE_PX` Euclidean distance from the
 * local fighter and inside `blastZone ± 80` when available.
 */
export function clampSketchAnchor(
  localPlayer: PackedPlayer | null,
  rawX: number,
  rawY: number,
  blastZone: BlastZone | null,
  out?: MutableWorldPoint,
): MutableWorldPoint {
  let x = clampSketchWorldCoord(rawX);
  let y = clampSketchWorldCoord(rawY);
  if (localPlayer) {
    const dx = x - localPlayer.x;
    const dy = y - localPlayer.y;
    const distSq = dx * dx + dy * dy;
    const maxDist = SKETCH_MAX_COMMIT_DISTANCE_PX;
    if (distSq > maxDist * maxDist && distSq > 1e-8) {
      const scale = maxDist / Math.sqrt(distSq);
      x = localPlayer.x + dx * scale;
      y = localPlayer.y + dy * scale;
    }
  }
  if (blastZone) {
    x = clamp(x, blastZone.left + 80, blastZone.right - 80);
    y = clamp(y, blastZone.top + 80, blastZone.bottom - 80);
  }
  if (out) {
    out.x = x;
    out.y = y;
    return out;
  }
  return { x, y };
}

/**
 * Matches server `isSketchNearSolidWall` (`packages/engine/src/sim/sketch/sketchCommit.ts`):
 * checks AABB proximity (`dx <= SKETCH_WALL_PROXIMITY_PX && dy <= SKETCH_WALL_PROXIMITY_PX`)
 * against all non-broken, non-sketch stage platforms.
 */
export function isNearStageSurface(
  worldX: number,
  worldY: number,
  platforms: readonly PackedPlatform[],
): boolean {
  const pad = SKETCH_WALL_PROXIMITY_PX;
  for (let i = 0; i < platforms.length; i++) {
    const plat = platforms[i]!;
    if (
      plat.state === 'broken' ||
      plat.id.startsWith('skp_') ||
      plat.styleTag?.startsWith('ink_')
    ) {
      continue;
    }
    const dx = Math.max(0, Math.abs(worldX - plat.x) - plat.w * 0.5);
    const dy = Math.max(0, Math.abs(worldY - plat.y) - plat.h * 0.5);
    if (dx <= pad && dy <= pad) {
      return true;
    }
  }
  return false;
}

/** Builds a server-parity freehand preview draft with clamped anchor and AABB wall proximity. */
export function buildFreehandSketchDraft(params: {
  readonly strokes: readonly (readonly SketchPoint[])[];
  readonly swatchIndex: number;
  readonly localPlayer: PackedPlayer | null;
  readonly platforms: readonly PackedPlatform[];
  readonly blastZone: BlastZone | null;
  readonly awaitingSecondStroke: boolean;
  readonly secondStrokeTimeLeftRatio: number;
  readonly anchorScratch: MutableWorldPoint;
}): ActiveFreehandSketchDraft {
  const {
    strokes,
    swatchIndex,
    localPlayer,
    platforms,
    blastZone,
    awaitingSecondStroke,
    secondStrokeTimeLeftRatio,
    anchorScratch,
  } = params;
  const swatch = CHALK_PALETTE[swatchIndex] ?? CHALK_PALETTE[0]!;
  const chalk = localPlayer?.chalk ?? 0;
  const recognition = strokes.length > 0 ? recognizeSketchStrokes(strokes) : null;
  let nearSurface = false;
  if (recognition) {
    const anchor = clampSketchAnchor(
      localPlayer,
      recognition.bounds.centerX,
      recognition.bounds.centerY,
      blastZone,
      anchorScratch,
    );
    nearSurface = isNearStageSurface(anchor.x, anchor.y, platforms);
  }
  const previewStats = recognition ? synthesizeSketchStats(recognition, nearSurface) : null;

  return {
    mode: 'freehand',
    strokes,
    color: swatch.color,
    accentColor: swatch.accent,
    recognition,
    previewStats,
    awaitingSecondStroke,
    secondStrokeTimeLeftRatio,
    canAfford: previewStats ? chalk >= previewStats.chalkCost : true,
  };
}

/** Simplifies strokes within `SKETCH_MAX_TOTAL_POINTS` and verifies minimum recognizable span. */
export function prepareFreehandCommitStrokes(
  strokes: readonly (readonly SketchPoint[])[],
): SketchPoint[][] | null {
  if (strokes.length === 0) return null;
  const maxPointsPerStroke =
    strokes.length > 1 ? Math.floor(SKETCH_MAX_TOTAL_POINTS / strokes.length) : 24;
  const simplified = strokes.map((s) => simplifyStrokeRdp(s, 4, maxPointsPerStroke));
  const recognition = recognizeSketchStrokes(simplified);
  if (!recognition) return null;
  const span = Math.max(recognition.bounds.width, recognition.bounds.height);
  if (span < SKETCH_MIN_SPAN_PX) return null;
  return simplified;
}

export interface SketchDomHandlerTarget {
  readonly handleKeyDown: (ev: KeyboardEvent) => void;
  readonly handleKeyUp: (ev: KeyboardEvent) => void;
  readonly handleMouseMove: (ev: MouseEvent) => void;
  readonly handleMouseUp: (ev: MouseEvent) => void;
  readonly handleBlur: () => void;
  readonly handleGamepadConnected: () => void;
  readonly handleGamepadDisconnected: () => void;
  readonly handleVisibilityChange: () => void;
  readonly handleMouseDown: (ev: MouseEvent) => void;
}

export function resolveWindowDocument(win: Window | null): Document | null {
  return (
    (win as { document?: Document } | null)?.document ??
    (typeof document !== 'undefined' ? document : null)
  );
}

export function bindSketchDomListeners(
  win: Window,
  doc: Document | null,
  canvas: HTMLElement | null,
  h: SketchDomHandlerTarget,
  attach: boolean,
): void {
  const onKeyDown = h.handleKeyDown as EventListener;
  const onKeyUp = h.handleKeyUp as EventListener;
  const onMove = h.handleMouseMove as EventListener;
  const onUp = h.handleMouseUp as EventListener;
  const onBlur = h.handleBlur as EventListener;
  const onPadConn = h.handleGamepadConnected as EventListener;
  const onPadDisc = h.handleGamepadDisconnected as EventListener;
  const onVis = h.handleVisibilityChange as EventListener;
  const onDown = h.handleMouseDown as EventListener;
  if (attach) {
    win.addEventListener('keydown', onKeyDown, true);
    win.addEventListener('keyup', onKeyUp, true);
    win.addEventListener('mousemove', onMove);
    win.addEventListener('mouseup', onUp);
    win.addEventListener('blur', onBlur);
    win.addEventListener('gamepadconnected', onPadConn);
    win.addEventListener('gamepaddisconnected', onPadDisc);
    doc?.addEventListener?.('visibilitychange', onVis);
    canvas?.addEventListener('mousedown', onDown, true);
  } else {
    win.removeEventListener('keydown', onKeyDown, true);
    win.removeEventListener('keyup', onKeyUp, true);
    win.removeEventListener('mousemove', onMove);
    win.removeEventListener('mouseup', onUp);
    win.removeEventListener('blur', onBlur);
    win.removeEventListener('gamepadconnected', onPadConn);
    win.removeEventListener('gamepaddisconnected', onPadDisc);
    doc?.removeEventListener?.('visibilitychange', onVis);
    canvas?.removeEventListener('mousedown', onDown, true);
  }
}

/** Coalesces high-frequency `mousemove` draft updates to at most one sync per animation frame. */
export class SketchDraftRafBatcher {
  private readonly onFlush: () => void;
  private dirty = false;
  private rafId: number | null = null;
  private win: Window | null = null;

  constructor(onFlush: () => void) {
    this.onFlush = onFlush;
  }

  setWindow(win: Window | null): void {
    this.win = win;
  }

  schedule(): void {
    this.dirty = true;
    if (this.rafId !== null) return;
    if (this.win && typeof this.win.requestAnimationFrame === 'function') {
      this.rafId = this.win.requestAnimationFrame(this.handleRaf);
      return;
    }
    if (typeof requestAnimationFrame === 'function') {
      this.rafId = requestAnimationFrame(this.handleRaf);
      return;
    }
    this.dirty = false;
    this.onFlush();
  }

  flushNow(): void {
    const wasDirty = this.dirty;
    this.cancel();
    if (wasDirty) this.onFlush();
  }

  cancel(): void {
    this.dirty = false;
    if (this.rafId === null) return;
    const id = this.rafId;
    this.rafId = null;
    if (this.win && typeof this.win.cancelAnimationFrame === 'function') {
      this.win.cancelAnimationFrame(id);
    } else if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(id);
    }
  }

  private readonly handleRaf = (): void => {
    this.rafId = null;
    if (!this.dirty) return;
    this.dirty = false;
    this.onFlush();
  };
}
