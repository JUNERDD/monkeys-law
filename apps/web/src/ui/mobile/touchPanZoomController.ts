export const WORLD_MAP_MIN_SCALE = 0.85;
export const WORLD_MAP_MAX_SCALE = 2.6;
export const WORLD_MAP_DRAG_THRESHOLD_PX = 8;
export const WORLD_MAP_CLICK_SUPPRESS_MS = 220;
export const WORLD_MAP_DOUBLE_TAP_WINDOW_MS = 300;
export const WORLD_MAP_DOUBLE_TAP_MAX_DIST_PX = 36;
export const WORLD_MAP_ZOOM_STEP = 0.35;

export interface PanZoomTransform {
  readonly tx: number;
  readonly ty: number;
  readonly scale: number;
}

export interface StageRectLike {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface PointerLike {
  readonly pointerId: number;
  readonly pointerType?: string;
  readonly button?: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly currentTarget?: {
    readonly setPointerCapture?: (pointerId: number) => void;
    readonly releasePointerCapture?: (pointerId: number) => void;
    readonly hasPointerCapture?: (pointerId: number) => boolean;
    readonly getBoundingClientRect?: () => StageRectLike;
  } | null;
}

export interface ClickEventLike {
  readonly preventDefault: () => void;
  readonly stopPropagation: () => void;
}

interface TrackedPointer {
  startX: number;
  startY: number;
  x: number;
  y: number;
}

interface PinchBaseline {
  readonly dist: number;
  readonly midX: number;
  readonly midY: number;
  readonly scale: number;
  readonly tx: number;
  readonly ty: number;
}

export const DEFAULT_STAGE_RECT: StageRectLike = { left: 0, top: 0, width: 960, height: 540 };
export const INITIAL_PAN_ZOOM_TRANSFORM: PanZoomTransform = { tx: 0, ty: 0, scale: 1 };

export function clampPanZoomScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(WORLD_MAP_MAX_SCALE, Math.max(WORLD_MAP_MIN_SCALE, scale));
}

export function clampPanOffset(
  tx: number,
  ty: number,
  scale: number,
  stageWidth: number,
  stageHeight: number,
): { readonly tx: number; readonly ty: number } {
  const halfExtraRatio = scale > 1 ? (scale - 1) * 0.5 + 0.15 : 0.2;
  const maxX = Math.max(1, stageWidth) * halfExtraRatio;
  const maxY = Math.max(1, stageHeight) * halfExtraRatio;
  return { tx: Math.min(maxX, Math.max(-maxX, tx)), ty: Math.min(maxY, Math.max(-maxY, ty)) };
}

export interface TouchPanZoomControllerOptions {
  readonly getStageRect?: () => StageRectLike;
  readonly now?: () => number;
  readonly onTransformChange?: (next: PanZoomTransform) => void;
}

/**
 * Pure pan/pinch-zoom controller: 8px drag threshold before `setPointerCapture`,
 * 0.85x-2.6x midpoint pinch-zoom clamped to stage bounds, smooth 3->2->1 pointer handoff,
 * double-tap reset, and ~220ms post-gesture synthetic click suppression.
 */
export class TouchPanZoomController {
  private transform: PanZoomTransform = INITIAL_PAN_ZOOM_TRANSFORM;
  private readonly pointers = new Map<number, TrackedPointer>();
  private readonly capturedIds = new Set<number>();
  private panOrigin = { tx: 0, ty: 0 };
  private dragActive = false;
  private pinchActive = false;
  private gestureOccurred = false;
  private pinchBaseline: PinchBaseline | null = null;
  private lastTap: { readonly time: number; readonly x: number; readonly y: number } | null = null;
  private suppressClicksUntil = 0;

  private readonly getStageRect: () => StageRectLike;
  private readonly now: () => number;
  private readonly onTransformChange?: (next: PanZoomTransform) => void;

  constructor(options: TouchPanZoomControllerOptions = {}) {
    this.getStageRect = options.getStageRect ?? (() => DEFAULT_STAGE_RECT);
    this.now = options.now ?? (() => Date.now());
    this.onTransformChange = options.onTransformChange;
  }

  getTransform(): PanZoomTransform {
    return this.transform;
  }
  isInteracting(): boolean {
    return this.dragActive || this.pinchActive;
  }
  getActivePointerCount(): number {
    return this.pointers.size;
  }
  shouldSuppressClick(): boolean {
    return this.now() < this.suppressClicksUntil;
  }

  cancelAllPointers(): void {
    this.pointers.clear();
    this.capturedIds.clear();
    this.dragActive = false;
    this.pinchActive = false;
    this.gestureOccurred = false;
    this.pinchBaseline = null;
    this.lastTap = null;
  }

  private setTransform(next: PanZoomTransform): void {
    if (
      next.tx === this.transform.tx &&
      next.ty === this.transform.ty &&
      next.scale === this.transform.scale
    ) {
      return;
    }
    this.transform = next;
    this.onTransformChange?.(next);
  }

  private resolveRect(ev?: PointerLike): StageRectLike {
    const r = ev?.currentTarget?.getBoundingClientRect?.();
    return r && r.width > 0 && r.height > 0 ? r : this.getStageRect();
  }

  private capturePointer(ev: PointerLike, pointerId: number): void {
    if (this.capturedIds.has(pointerId)) return;
    try {
      ev.currentTarget?.setPointerCapture?.(pointerId);
      this.capturedIds.add(pointerId);
    } catch {
      // Ignore synthetic/detached pointer capture failures.
    }
  }

  private releasePointer(ev: PointerLike, pointerId: number): void {
    if (!this.capturedIds.delete(pointerId)) return;
    try {
      if (ev.currentTarget?.hasPointerCapture?.(pointerId) !== false) {
        ev.currentTarget?.releasePointerCapture?.(pointerId);
      }
    } catch {
      // Ignore synthetic/detached pointer release failures.
    }
  }

  private initPinchBaseline(): void {
    const [p1, p2] = Array.from(this.pointers.values());
    if (!p1 || !p2) return;
    this.pinchBaseline = {
      dist: Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
      midX: (p1.x + p2.x) * 0.5,
      midY: (p1.y + p2.y) * 0.5,
      scale: this.transform.scale,
      tx: this.transform.tx,
      ty: this.transform.ty,
    };
  }

  handlePointerDown(ev: PointerLike): void {
    if (ev.pointerType === 'mouse' && ev.button !== undefined && ev.button !== 0) return;
    this.pointers.set(ev.pointerId, {
      startX: ev.clientX,
      startY: ev.clientY,
      x: ev.clientX,
      y: ev.clientY,
    });

    if (this.pointers.size === 1) {
      this.dragActive = false;
      this.pinchActive = false;
      this.gestureOccurred = false;
      this.pinchBaseline = null;
      this.panOrigin = { tx: this.transform.tx, ty: this.transform.ty };
      return;
    }

    this.pinchActive = true;
    this.dragActive = false;
    this.gestureOccurred = true;
    this.lastTap = null;
    for (const id of this.pointers.keys()) this.capturePointer(ev, id);
    this.initPinchBaseline();
  }

  handlePointerMove(ev: PointerLike): void {
    const ptr = this.pointers.get(ev.pointerId);
    if (!ptr) return;
    ptr.x = ev.clientX;
    ptr.y = ev.clientY;
    const rect = this.resolveRect(ev);

    if (this.pointers.size >= 2) {
      this.handlePinchMove(rect);
      return;
    }

    const dx = ev.clientX - ptr.startX;
    const dy = ev.clientY - ptr.startY;
    if (!this.dragActive) {
      if (Math.hypot(dx, dy) < WORLD_MAP_DRAG_THRESHOLD_PX) return;
      this.dragActive = true;
      this.gestureOccurred = true;
      this.lastTap = null;
      this.capturePointer(ev, ev.pointerId);
    }

    const clamped = clampPanOffset(
      this.panOrigin.tx + dx,
      this.panOrigin.ty + dy,
      this.transform.scale,
      rect.width,
      rect.height,
    );
    this.setTransform({ tx: clamped.tx, ty: clamped.ty, scale: this.transform.scale });
  }

  private handlePinchMove(rect: StageRectLike): void {
    const [p1, p2] = Array.from(this.pointers.values());
    if (!p1 || !p2) return;
    if (!this.pinchActive || !this.pinchBaseline) {
      this.pinchActive = true;
      this.gestureOccurred = true;
      this.initPinchBaseline();
      return;
    }
    const dist = Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    const midX = (p1.x + p2.x) * 0.5;
    const midY = (p1.y + p2.y) * 0.5;
    const base = this.pinchBaseline;
    const nextScale = clampPanZoomScale(base.scale * (dist / base.dist));
    const centerX = rect.left + rect.width * 0.5;
    const centerY = rect.top + rect.height * 0.5;
    const scaleRatio = nextScale / base.scale;
    const rawTx = midX - centerX - (base.midX - centerX - base.tx) * scaleRatio;
    const rawTy = midY - centerY - (base.midY - centerY - base.ty) * scaleRatio;
    const clamped = clampPanOffset(rawTx, rawTy, nextScale, rect.width, rect.height);
    this.setTransform({ tx: clamped.tx, ty: clamped.ty, scale: nextScale });
  }

  handlePointerUp(ev: PointerLike, isCancel = false): void {
    const existed = this.pointers.delete(ev.pointerId);
    this.releasePointer(ev, ev.pointerId);
    if (!existed) return;

    if (this.pinchActive && this.pointers.size >= 2) {
      this.initPinchBaseline();
      return;
    }

    if (this.pinchActive && this.pointers.size === 1) {
      const [remaining] = Array.from(this.pointers.values());
      if (remaining) {
        remaining.startX = remaining.x;
        remaining.startY = remaining.y;
      }
      this.panOrigin = { tx: this.transform.tx, ty: this.transform.ty };
      this.pinchActive = false;
      this.pinchBaseline = null;
      this.dragActive = true;
      return;
    }

    if (this.pointers.size > 0) return;

    if (this.gestureOccurred) {
      this.suppressClicksUntil = this.now() + WORLD_MAP_CLICK_SUPPRESS_MS;
      this.cancelAllPointers();
      return;
    }

    if (isCancel) {
      this.lastTap = null;
      return;
    }

    const nowMs = this.now();
    const prevTap = this.lastTap;
    if (
      prevTap &&
      nowMs - prevTap.time <= WORLD_MAP_DOUBLE_TAP_WINDOW_MS &&
      Math.hypot(ev.clientX - prevTap.x, ev.clientY - prevTap.y) <= WORLD_MAP_DOUBLE_TAP_MAX_DIST_PX
    ) {
      this.lastTap = null;
      this.reset();
      this.suppressClicksUntil = nowMs + WORLD_MAP_CLICK_SUPPRESS_MS;
      return;
    }
    this.lastTap = { time: nowMs, x: ev.clientX, y: ev.clientY };
  }

  handleClickCapture(ev: ClickEventLike): boolean {
    if (!this.shouldSuppressClick()) return false;
    ev.preventDefault();
    ev.stopPropagation();
    return true;
  }

  zoomBy(delta: number): void {
    const rect = this.getStageRect();
    const nextScale = clampPanZoomScale(this.transform.scale + delta);
    const ratio = nextScale / this.transform.scale;
    const { tx, ty } = clampPanOffset(
      this.transform.tx * ratio,
      this.transform.ty * ratio,
      nextScale,
      rect.width,
      rect.height,
    );
    this.setTransform({ tx, ty, scale: nextScale });
  }
  zoomIn(): void {
    this.zoomBy(WORLD_MAP_ZOOM_STEP);
  }
  zoomOut(): void {
    this.zoomBy(-WORLD_MAP_ZOOM_STEP);
  }
  reset(): void {
    this.setTransform(INITIAL_PAN_ZOOM_TRANSFORM);
  }
}
