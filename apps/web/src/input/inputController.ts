import { TICK_MS } from '@monkeys-law/shared';
import {
  clearActionLatches,
  createActionLatchState,
  hasPendingRisingEdge,
  markActionReleased,
} from './actionLatch.js';
import type { ActionLatchState } from './actionLatch.js';
import { buildSampledInputFrame, recomputeAimFromPointer } from './frameSampler.js';
import type { AimTrackerState } from './frameSampler.js';
import { createGamepadState, resetGamepadState } from './gamepad.js';
import type { GamepadButtonState } from './gamepad.js';
import { IdleInputGate } from './idleThrottle.js';
import {
  applyKeyboardPress,
  applyKeyboardRelease,
  applyMouseButtonPress,
  isAttackHeld,
  isEditableElement,
} from './keyBindings.js';
import type { KeyDownEventLike } from './keyBindings.js';
import type { InputControllerOptions, InputFramePayload, LocalAimSnapshot } from './types.js';

export { isEditableElement };
export type { InputControllerOptions, InputFramePayload, LocalAimSnapshot };

/** Coalesces simultaneous chord keypresses (<8ms apart) while keeping WS frame rate well inside server limits. */
const MIN_IMMEDIATE_FLUSH_MS = 8;

/**
 * Event-driven + 30Hz active / 4Hz idle-keepalive platform-fighter input controller
 * merging keyboard, mouse, and Gamepad API.
 */
export class InputController {
  private readonly options: InputControllerOptions;
  private readonly tickMs: number;
  private readonly idleGate: IdleInputGate;
  private readonly pressedKeys = new Set<string>();
  private readonly latches: ActionLatchState = createActionLatchState();
  private readonly gamepadState: GamepadButtonState = createGamepadState();
  private readonly aim: AimTrackerState = {
    pointerX: null,
    pointerY: null,
    aimX: 1,
    aimY: 0,
    hasAim: false,
  };

  private mouseLeftDown = false;
  private suppressMouseAttack = false;
  private seq = 0;
  private paused = false;
  private beltScrollMode = false;
  private composing = false;

  private targetWindow: Window | null = null;
  private targetDocument: Document | null = null;
  private canvasEl: HTMLElement | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private deferredFlushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: InputControllerOptions) {
    this.options = options;
    this.tickMs = options.tickMs ?? TICK_MS;
    this.idleGate = new IdleInputGate(options.idleKeepaliveMs);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.clearTransientState();
      this.flushStopFrameIfNeeded();
    }
  }

  setBeltScrollMode(enabled: boolean): void {
    this.beltScrollMode = enabled;
  }

  setSuppressMouseAttack(suppressed: boolean): void {
    this.suppressMouseAttack = suppressed;
    if (suppressed && this.mouseLeftDown) {
      this.mouseLeftDown = false;
      markActionReleased(this.latches, 'attack');
    }
  }

  isBeltScrollMode(): boolean {
    return this.beltScrollMode;
  }

  isPaused(): boolean {
    return this.paused || this.isInputElementFocused();
  }

  getLocalAim(): LocalAimSnapshot {
    recomputeAimFromPointer(this.aim, this.options);
    return { aimX: this.aim.aimX, aimY: this.aim.aimY, hasAim: this.aim.hasAim };
  }

  attach(win: Window, canvas: HTMLElement | null): void {
    this.detach();
    this.targetWindow = win;
    this.targetDocument =
      (win as { document?: Document }).document ??
      (typeof document !== 'undefined' ? document : null);
    this.canvasEl = canvas;

    win.addEventListener('keydown', this.handleKeyDown, true);
    win.addEventListener('keyup', this.handleKeyUp);
    win.addEventListener('blur', this.handleBlur);
    win.addEventListener('compositionstart', this.handleCompositionStart);
    win.addEventListener('compositionend', this.handleCompositionEnd);
    win.addEventListener('mousemove', this.handleMouseMove);
    win.addEventListener('mouseup', this.handleMouseUp);
    this.targetDocument?.addEventListener?.('visibilitychange', this.handleVisibilityChange);
    canvas?.addEventListener('mousedown', this.handleMouseDown);
    canvas?.addEventListener('contextmenu', this.handleContextMenu);

    this.timer = setInterval(() => {
      this.emitScheduledFrame();
    }, this.tickMs);
  }

  detach(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.clearDeferredFlush();
    if (this.targetWindow) {
      this.targetWindow.removeEventListener('keydown', this.handleKeyDown, true);
      this.targetWindow.removeEventListener('keyup', this.handleKeyUp);
      this.targetWindow.removeEventListener('blur', this.handleBlur);
      this.targetWindow.removeEventListener('compositionstart', this.handleCompositionStart);
      this.targetWindow.removeEventListener('compositionend', this.handleCompositionEnd);
      this.targetWindow.removeEventListener('mousemove', this.handleMouseMove);
      this.targetWindow.removeEventListener('mouseup', this.handleMouseUp);
      this.targetWindow = null;
    }
    if (this.targetDocument) {
      this.targetDocument.removeEventListener?.('visibilitychange', this.handleVisibilityChange);
      this.targetDocument = null;
    }
    if (this.canvasEl) {
      this.canvasEl.removeEventListener('mousedown', this.handleMouseDown);
      this.canvasEl.removeEventListener('contextmenu', this.handleContextMenu);
      this.canvasEl = null;
    }
    this.idleGate.reset();
    this.clearTransientState();
  }

  private clearDeferredFlush(): void {
    if (this.deferredFlushTimer !== null) {
      clearTimeout(this.deferredFlushTimer);
      this.deferredFlushTimer = null;
    }
  }

  private canTransmit(): boolean {
    if (this.timer === null) return false;
    if (this.options.canEmitInput && !this.options.canEmitInput()) {
      this.idleGate.lastEmittedActive = false;
      return false;
    }
    return true;
  }

  private dispatchFrame(frame: InputFramePayload, nowMs: number): void {
    this.idleGate.recordEmitted(frame, nowMs);
    this.options.onInputFrame(frame);
  }

  private dispatchWithRisingEdge(nowMs: number): void {
    // Emit up to 2 frames back-to-back if a fresh press needs a false -> true reset edge on the wire
    this.dispatchFrame(this.sampleFrame(), nowMs);
    if (hasPendingRisingEdge(this.latches)) {
      this.dispatchFrame(this.sampleFrame(), nowMs);
    }
  }

  private flushStopFrameIfNeeded(): void {
    if (!this.canTransmit() || !this.idleGate.lastEmittedActive) return;
    this.clearDeferredFlush();
    this.dispatchFrame(this.sampleFrame(), Date.now());
    this.idleGate.lastEmittedActive = false;
  }

  private emitImmediateNow(): void {
    if (!this.canTransmit() || this.isPaused()) return;
    this.clearDeferredFlush();
    this.dispatchWithRisingEdge(Date.now());
  }

  private scheduleImmediateFlush(): void {
    if (!this.canTransmit() || this.isPaused()) return;
    const nowMs = Date.now();
    const elapsedMs = nowMs - this.idleGate.lastEmitMs;
    if (elapsedMs >= MIN_IMMEDIATE_FLUSH_MS) {
      this.emitImmediateNow();
      return;
    }
    if (this.deferredFlushTimer === null) {
      const delayMs = Math.max(1, MIN_IMMEDIATE_FLUSH_MS - elapsedMs);
      this.deferredFlushTimer = setTimeout(() => {
        this.deferredFlushTimer = null;
        this.emitImmediateNow();
      }, delayMs);
    }
  }

  private emitScheduledFrame(): void {
    if (!this.canTransmit()) return;
    if (this.isPaused()) {
      this.flushStopFrameIfNeeded();
      return;
    }
    const nowMs = Date.now();
    if (
      nowMs - this.idleGate.lastEmitMs < this.tickMs * 0.5 &&
      !hasPendingRisingEdge(this.latches)
    ) {
      return;
    }
    if (
      this.idleGate.shouldSuppress(
        nowMs,
        this.pressedKeys,
        this.mouseLeftDown,
        this.latches,
        this.gamepadState,
        this.aim,
        this.options,
        this.deferredFlushTimer !== null,
      )
    ) {
      return;
    }
    this.clearDeferredFlush();
    this.dispatchWithRisingEdge(nowMs);
  }

  handleKeyDown = (ev: KeyDownEventLike): void => {
    if (ev.isComposing || ev.keyCode === 229 || ev.key === 'Process' || this.composing) return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    this.options.onUserGesture?.();
    if (this.paused || isEditableElement(ev.target) || this.isInputElementFocused()) return;
    const result = applyKeyboardPress(
      ev.code,
      ev.repeat,
      this.pressedKeys,
      this.latches,
      this.options,
      this.beltScrollMode,
    );
    if (result.handled) ev.preventDefault();
    if (result.actionTriggered || result.changed) this.scheduleImmediateFlush();
  };

  handleKeyUp = (ev: Pick<KeyboardEvent, 'code'>): void => {
    if (applyKeyboardRelease(ev.code, this.pressedKeys, this.mouseLeftDown, this.latches)) {
      this.scheduleImmediateFlush();
    }
  };

  handleMouseMove = (ev: Pick<MouseEvent, 'clientX' | 'clientY'>): void => {
    this.aim.pointerX = ev.clientX;
    this.aim.pointerY = ev.clientY;
    recomputeAimFromPointer(this.aim, this.options);
  };

  handleMouseDown = (
    ev: Pick<MouseEvent, 'button' | 'clientX' | 'clientY'> & { preventDefault?: () => void },
  ): void => {
    this.options.onUserGesture?.();
    if (this.isPaused() || this.suppressMouseAttack) return;
    this.aim.pointerX = ev.clientX;
    this.aim.pointerY = ev.clientY;
    recomputeAimFromPointer(this.aim, this.options);
    const res = applyMouseButtonPress(ev, this.pressedKeys, this.latches, this.options);
    if (res.setMouseLeftDown) this.mouseLeftDown = true;
    if (res.triggered) this.scheduleImmediateFlush();
  };

  handleMouseUp = (ev: Pick<MouseEvent, 'button'>): void => {
    if (ev.button === 0 && this.mouseLeftDown) {
      this.mouseLeftDown = false;
      if (!isAttackHeld(this.pressedKeys, this.mouseLeftDown)) {
        markActionReleased(this.latches, 'attack');
      }
      this.scheduleImmediateFlush();
    }
  };

  handleContextMenu = (ev: Pick<MouseEvent, 'preventDefault'>): void => {
    ev.preventDefault();
  };

  handleCompositionStart = (): void => {
    this.composing = true;
  };

  handleCompositionEnd = (): void => {
    this.composing = false;
  };

  handleBlur = (): void => {
    this.clearTransientState();
    this.flushStopFrameIfNeeded();
  };

  handleVisibilityChange = (): void => {
    const doc = this.targetDocument ?? (typeof document !== 'undefined' ? document : null);
    if (doc?.visibilityState === 'hidden') {
      this.clearTransientState();
      this.flushStopFrameIfNeeded();
    }
  };

  sampleFrame(): InputFramePayload {
    this.seq += 1;
    return buildSampledInputFrame({
      seq: this.seq,
      paused: this.isPaused(),
      pressedKeys: this.pressedKeys,
      mouseLeftDown: this.mouseLeftDown,
      latches: this.latches,
      gamepadState: this.gamepadState,
      aim: this.aim,
      options: this.options,
    });
  }

  private isInputElementFocused(): boolean {
    const doc = this.targetDocument ?? (typeof document !== 'undefined' ? document : null);
    return isEditableElement(doc?.activeElement);
  }

  private clearTransientState(): void {
    this.pressedKeys.clear();
    this.mouseLeftDown = false;
    this.composing = false;
    clearActionLatches(this.latches);
    resetGamepadState(this.gamepadState);
  }
}
