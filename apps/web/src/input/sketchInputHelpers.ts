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
import { supportsPointerEvents } from './pointerMouseBridge.js';
import type { SketchPointerEventLike } from './sketchTouchBridge.js';

export interface MutableWorldPoint {
  x: number;
  y: number;
}

const MIN_SAMPLE_DIST_SQ = 8 * 8;
export const MAX_RAW_POINTS = 192;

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
  readonly handleMouseDown: (ev: MouseEvent) => void;
  readonly handlePointerDown: (ev: SketchPointerEventLike) => void;
  readonly handlePointerMove: (ev: SketchPointerEventLike) => void;
  readonly handlePointerUp: (ev: SketchPointerEventLike) => void;
  readonly handlePointerCancel: (ev: SketchPointerEventLike) => void;
  readonly handleBlur: () => void;
  readonly handleGamepadConnected: () => void;
  readonly handleGamepadDisconnected: () => void;
  readonly handleVisibilityChange: () => void;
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
  usePointerEvents = supportsPointerEvents(),
): boolean {
  const method = attach ? 'addEventListener' : 'removeEventListener';
  const onBlur = h.handleBlur as EventListener;
  win[method]('keydown', h.handleKeyDown as EventListener, true);
  win[method]('keyup', h.handleKeyUp as EventListener, true);
  win[method]('blur', onBlur);
  win[method]('pagehide', onBlur);
  win[method]('orientationchange', onBlur);
  win[method]('gamepadconnected', h.handleGamepadConnected as EventListener);
  win[method]('gamepaddisconnected', h.handleGamepadDisconnected as EventListener);
  doc?.[method]?.('visibilitychange', h.handleVisibilityChange as EventListener);

  if (usePointerEvents) {
    win[method]('pointermove', h.handlePointerMove as unknown as EventListener);
    win[method]('pointerup', h.handlePointerUp as unknown as EventListener);
    win[method]('pointercancel', h.handlePointerCancel as unknown as EventListener);
    canvas?.[method]('pointerdown', h.handlePointerDown as unknown as EventListener, true);
  } else {
    win[method]('mousemove', h.handleMouseMove as EventListener);
    win[method]('mouseup', h.handleMouseUp as EventListener);
    canvas?.[method]('mousedown', h.handleMouseDown as EventListener, true);
  }
  return usePointerEvents;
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

/** Tracks the multi-stroke composition deadline so aborted/<8px 2nd attempts resume or commit cleanly. */
export class SecondStrokeWindowTimer {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private deadlineMs = 0;
  private windowMs = 420;
  constructor(private readonly onExpire: () => void) {}
  isArmed(): boolean {
    return this.timer !== null;
  }
  getTimeLeftRatio(nowMs = Date.now()): number {
    return this.timer !== null && this.windowMs > 0
      ? clamp((this.deadlineMs - nowMs) / this.windowMs, 0, 1)
      : 0;
  }
  start(windowMs: number): void {
    this.windowMs = windowMs;
    this.deadlineMs = Date.now() + windowMs;
    this.arm(windowMs);
  }
  pause(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
  resume(): boolean {
    const remainingMs = this.deadlineMs - Date.now();
    if (remainingMs > 0) {
      this.arm(remainingMs);
      return true;
    }
    this.clear();
    return false;
  }
  clear(): void {
    this.pause();
    this.deadlineMs = 0;
  }
  private arm(delayMs: number): void {
    this.pause();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.deadlineMs = 0;
      this.onExpire();
    }, delayMs);
  }
}
