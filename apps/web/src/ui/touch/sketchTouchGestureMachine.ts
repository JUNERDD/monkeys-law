import { SKETCH_KINDS } from '@monkeys-law/shared';
import type { SketchAttachment } from '@monkeys-law/shared';
import type { SketchInputController } from '../../input/sketchInputController.js';
import {
  TOUCH_SKETCH_DRAG_PX,
  TOUCH_SKETCH_HOLD_MS,
  TOUCH_WHEEL_DEADZONE_PX,
  resolveTouchWheelAttachment,
  resolveTouchWheelSizeRatio,
  resolveWheelSectorIndex,
} from '../../input/sketchWheelHelpers.js';
import type { ActiveGamepadWheelDraft } from '../../render/sketch/sketchStore.js';

export type SketchTouchGestureMode = 'idle' | 'pending_tap' | 'wheel_active' | 'freehand_active';

export interface SketchTouchPointerLike {
  readonly pointerId?: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly nativeEvent?: unknown;
}

export interface SketchTouchViewState {
  readonly mode: SketchTouchGestureMode;
  readonly selectedIndex: number | null;
  readonly inCancelDeadzone: boolean;
  readonly selectedAttachment: SketchAttachment;
  readonly selectedColor: string;
  readonly previewDraft: ActiveGamepadWheelDraft | null;
  readonly anchorX: number;
  readonly anchorY: number;
}

export interface SketchTouchMachineHost {
  getController(): SketchInputController | null;
  canTrigger(): boolean;
  getWheelCenter?: (anchorX: number, anchorY: number) => { readonly x: number; readonly y: number };
  onStateChange(next: SketchTouchViewState): void;
  onHaptic(kind: 'tap' | 'confirm' | 'cancel'): void;
  onFreehandActiveChange(active: boolean): void;
}

/**
 * Explicit 3-state Ink Forge touch gesture state machine (`idle -> pending_tap -> wheel_active`,
 * plus `freehand_active` synced with `SketchInputController.isTouchFreehandActive()`).
 */
export class SketchTouchGestureMachine {
  private host: SketchTouchMachineHost;
  private mode: SketchTouchGestureMode = 'idle';
  private selectedIndex: number | null = null;
  private inCancelDeadzone = false;
  private selectedAttachment: SketchAttachment = 'none';
  private selectedColor = '#F8FAFC';
  private previewDraft: ActiveGamepadWheelDraft | null = null;
  private activePointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private wheelCenterX = 0;
  private wheelCenterY = 0;
  private hasMovedFromOrigin = false;
  private pressedAtMs = 0;
  private dragAngleRad = -Math.PI * 0.5;
  private sizeRatio = 0.52;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private lastHandledEvent: unknown = null;
  private notifiedFreehand = false;

  constructor(host: SketchTouchMachineHost) {
    this.host = host;
    const ctrl = host.getController();
    if (ctrl) {
      this.selectedColor = ctrl.getSelectedColor();
      if (ctrl.isTouchFreehandActive()) {
        this.mode = 'freehand_active';
        this.notifiedFreehand = true;
      }
    }
  }

  setHost(nextHost: SketchTouchMachineHost): void {
    this.host = nextHost;
  }
  getState(): SketchTouchViewState {
    return {
      mode: this.mode,
      selectedIndex: this.selectedIndex,
      inCancelDeadzone: this.inCancelDeadzone,
      selectedAttachment: this.selectedAttachment,
      selectedColor: this.selectedColor,
      previewDraft: this.previewDraft,
      anchorX: this.originX,
      anchorY: this.originY,
    };
  }
  syncControllerColor(): void {
    const color = this.host.getController()?.getSelectedColor();
    if (color && color !== this.selectedColor) {
      this.selectedColor = color;
      this.emitState();
    }
  }
  handleControllerTouchState(active: boolean): void {
    if (active) {
      this.clearHoldTimer();
      this.activePointerId = null;
      this.mode = 'freehand_active';
      this.previewDraft = null;
      this.emitState();
      this.notifyFreehand(true);
      return;
    }
    if (this.mode === 'freehand_active') this.resetToIdle();
    this.notifyFreehand(false);
  }
  handleInterrupt(): void {
    if (this.mode !== 'idle' || this.notifiedFreehand) {
      this.resetToIdle();
      this.notifyFreehand(false);
    }
  }
  handleDisabled(): void {
    if (this.mode !== 'idle' || this.notifiedFreehand) {
      this.host.getController()?.cancelTouchSketch();
      this.resetToIdle();
      this.notifyFreehand(false);
    }
  }

  pointerDown(ev: SketchTouchPointerLike): boolean {
    if (!this.host.canTrigger() || this.mode !== 'idle') return false;
    this.activePointerId = ev.pointerId ?? 1;
    this.originX = ev.clientX;
    this.originY = ev.clientY;
    const center = this.host.getWheelCenter?.(ev.clientX, ev.clientY);
    this.wheelCenterX = center?.x ?? ev.clientX;
    this.wheelCenterY = center?.y ?? ev.clientY;
    this.hasMovedFromOrigin = false;
    this.pressedAtMs = Date.now();
    this.selectedAttachment = 'none';
    this.mode = 'pending_tap';
    this.emitState();

    this.clearHoldTimer();
    this.holdTimer = setTimeout(() => {
      this.holdTimer = null;
      if (this.mode !== 'pending_tap') return;
      this.mode = 'wheel_active';
      this.inCancelDeadzone = true;
      this.selectedIndex = 0;
      this.dragAngleRad = -Math.PI * 0.5;
      this.sizeRatio = 0.52;
      this.refreshWheelPreview();
      this.emitState();
      this.host.onHaptic('tap');
    }, TOUCH_SKETCH_HOLD_MS);
    return true;
  }

  pointerMove(ev: SketchTouchPointerLike): void {
    if (!this.acceptTrackedEvent(ev)) return;
    const originDist = Math.hypot(ev.clientX - this.originX, ev.clientY - this.originY);
    if (originDist >= TOUCH_SKETCH_DRAG_PX) this.hasMovedFromOrigin = true;

    if (this.mode === 'pending_tap') {
      if (originDist < TOUCH_SKETCH_DRAG_PX) return;
      this.clearHoldTimer();
      this.mode = 'wheel_active';
      this.host.onHaptic('tap');
    }
    if (this.mode !== 'wheel_active' || !this.hasMovedFromOrigin) return;

    const dx = ev.clientX - this.wheelCenterX;
    const dy = ev.clientY - this.wheelCenterY;
    const dist = Math.hypot(dx, dy);
    if (dist < TOUCH_WHEEL_DEADZONE_PX) {
      this.inCancelDeadzone = true;
      this.selectedIndex = null;
      this.previewDraft = null;
      this.host.getController()?.clearTouchWheelPreview();
      this.emitState();
      return;
    }

    this.inCancelDeadzone = false;
    this.selectedIndex = resolveWheelSectorIndex(dx, dy);
    this.dragAngleRad = Math.atan2(dy, dx);
    this.sizeRatio = resolveTouchWheelSizeRatio(dist);
    this.refreshWheelPreview();
    this.emitState();
  }

  pointerUp(ev: SketchTouchPointerLike): void {
    if (!this.acceptTrackedEvent(ev)) return;
    this.clearHoldTimer();
    this.activePointerId = null;

    const ctrl = this.host.getController();
    const originDist = Math.hypot(ev.clientX - this.originX, ev.clientY - this.originY);
    const elapsedMs = Date.now() - this.pressedAtMs;

    if (
      this.mode === 'pending_tap' &&
      originDist < TOUCH_SKETCH_DRAG_PX &&
      elapsedMs < TOUCH_SKETCH_HOLD_MS
    ) {
      ctrl?.setTouchFreehandActive(true);
      if (ctrl?.isTouchFreehandActive()) {
        this.mode = 'freehand_active';
        this.previewDraft = null;
        this.emitState();
        this.notifyFreehand(true);
        this.host.onHaptic('tap');
        return;
      }
      this.resetToIdle();
      return;
    }

    const dx = ev.clientX - this.wheelCenterX;
    const dy = ev.clientY - this.wheelCenterY;
    const dist = Math.hypot(dx, dy);
    if (
      (!this.hasMovedFromOrigin && originDist < TOUCH_WHEEL_DEADZONE_PX) ||
      dist < TOUCH_WHEEL_DEADZONE_PX
    ) {
      ctrl?.cancelTouchSketch();
      this.resetToIdle();
      this.host.onHaptic('cancel');
      return;
    }

    const idx = resolveWheelSectorIndex(dx, dy);
    const kind = SKETCH_KINDS[idx] ?? 'platform';
    ctrl?.submitTouchWheelPreset({
      kind,
      sizeRatio: resolveTouchWheelSizeRatio(dist),
      angleRad: Math.atan2(dy, dx),
      attachment: resolveTouchWheelAttachment(kind, this.selectedAttachment),
      color: ctrl.getSelectedColor(),
    });
    this.resetToIdle();
    this.host.onHaptic('confirm');
  }

  pointerCancel(ev: SketchTouchPointerLike): void {
    if (!this.acceptTrackedEvent(ev)) return;
    if (this.mode === 'wheel_active') this.host.getController()?.cancelTouchSketch();
    this.resetToIdle();
  }
  selectAttachment(att: SketchAttachment): void {
    this.selectedAttachment = att;
    if (this.mode === 'wheel_active' && this.selectedIndex !== null) this.refreshWheelPreview();
    this.emitState();
  }
  cycleColor(): void {
    const ctrl = this.host.getController();
    if (!ctrl) return;
    this.selectedColor = ctrl.cycleSelectedColor();
    if (this.mode === 'wheel_active' && this.selectedIndex !== null) this.refreshWheelPreview();
    this.emitState();
  }
  commitFreehand(): void {
    const ctrl = this.host.getController();
    if (!ctrl) return;
    ctrl.setTouchFreehandActive(false);
    this.resetToIdle();
    this.notifyFreehand(false);
    this.host.onHaptic('confirm');
  }
  cancelFreehand(): void {
    this.host.getController()?.cancelTouchSketch(true);
    this.resetToIdle();
    this.notifyFreehand(false);
    this.host.onHaptic('cancel');
  }
  dispose(): void {
    this.clearHoldTimer();
    this.activePointerId = null;
    this.mode = 'idle';
    this.host.getController()?.cancelTouchSketch();
    this.notifiedFreehand = false;
    this.host.onFreehandActiveChange(false);
  }

  private acceptTrackedEvent(ev: SketchTouchPointerLike): boolean {
    const rawKey = ev.nativeEvent ?? ev;
    if (this.lastHandledEvent === rawKey) return false;
    if (
      this.activePointerId === null ||
      (ev.pointerId !== undefined && ev.pointerId !== this.activePointerId)
    ) {
      return false;
    }
    this.lastHandledEvent = rawKey;
    return true;
  }

  private refreshWheelPreview(): void {
    const ctrl = this.host.getController();
    if (!ctrl || this.selectedIndex === null) return;
    const kind = SKETCH_KINDS[this.selectedIndex];
    if (!kind) return;
    this.selectedColor = ctrl.getSelectedColor();
    this.previewDraft = ctrl.previewTouchWheelPreset({
      kind,
      sizeRatio: this.sizeRatio,
      angleRad: this.dragAngleRad,
      attachment: resolveTouchWheelAttachment(kind, this.selectedAttachment),
      color: this.selectedColor,
    });
  }

  private clearHoldTimer(): void {
    if (this.holdTimer !== null) {
      clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
  }

  private resetToIdle(): void {
    this.clearHoldTimer();
    this.activePointerId = null;
    this.selectedIndex = null;
    this.inCancelDeadzone = false;
    this.selectedAttachment = 'none';
    this.previewDraft = null;
    this.mode = 'idle';
    this.emitState();
  }

  private notifyFreehand(active: boolean): void {
    if (this.notifiedFreehand === active) return;
    this.notifiedFreehand = active;
    this.host.onFreehandActiveChange(active);
  }

  private emitState(): void {
    this.host.onStateChange(this.getState());
  }
}
