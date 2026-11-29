import { TICK_MS } from '@monkeys-law/shared';
import {
  clearActionLatches,
  createActionLatchState,
  hasPendingRisingEdge,
  markActionReleased,
} from './actionLatch.js';
import type { ActionLatchState } from './actionLatch.js';
import {
  buildSampledInputFrame,
  clearPointerAim,
  createAimTrackerState,
  recomputeAimFromPointer,
} from './frameSampler.js';
import type { AimTrackerState } from './frameSampler.js';
import {
  createGamepadState,
  resetGamepadState,
  setGamepadSketchMode,
  setGamepadSketchWheelSuppressed,
} from './gamepad.js';
import type { GamepadButtonState, GamepadSample, SketchGamepadLatchMask } from './gamepad.js';
import { InputFlushScheduler } from './idleThrottle.js';
import {
  applyKeyboardRelease,
  handleGuardedKeyDown,
  isAttackHeld,
  isEditableElement,
  isGameUiTarget,
} from './keyBindings.js';
import type { KeyDownEventLike } from './keyBindings.js';
import {
  InputDomAttachment,
  createPointerMouseState,
  processCanvasPointerDown,
  processWindowPointerEnd,
  processWindowPointerMove,
  resetPointerMouseState,
} from './pointerMouseBridge.js';
import type {
  PointerBridgeContext,
  PointerEventLike,
  PointerMouseState,
  PointerMoveEventLike,
  PointerUpEventLike,
} from './pointerMouseBridge.js';
import { InputModeController } from './touchCapabilities.js';
import type { InputMode, InputModeListener } from './touchCapabilities.js';
import {
  applyTouchActionPress,
  applyTouchActionRelease,
  clearTouchStateWithLatches,
  createTouchInputState,
  getActiveTouchPointerCount,
  isTouchActionHeld,
  releaseTouchStickState,
  setTouchStickState,
} from './touchState.js';
import type { TouchActionId, TouchActionOptions, TouchInputState } from './touchState.js';
import type { InputControllerOptions, InputFramePayload, LocalAimSnapshot } from './types.js';

export { isEditableElement };
export type {
  InputControllerOptions,
  InputFramePayload,
  InputMode,
  InputModeListener,
  LocalAimSnapshot,
  TouchActionId,
  TouchActionOptions,
};

/** Merges keyboard, pointer, touch and gamepad input at 30Hz active / 4Hz idle. */
export class InputController {
  private readonly options: InputControllerOptions;
  private readonly scheduler: InputFlushScheduler;
  private readonly dom = new InputDomAttachment();
  private readonly pressedKeys = new Set<string>();
  private readonly latches: ActionLatchState = createActionLatchState();
  private readonly gamepadState: GamepadButtonState = createGamepadState();
  private readonly aim: AimTrackerState = createAimTrackerState();
  private readonly touchState: TouchInputState = createTouchInputState();
  private readonly pointerState: PointerMouseState = createPointerMouseState();
  private readonly modeController: InputModeController;
  private readonly pointerCtx: PointerBridgeContext;

  private suppressMouseAttack = false;
  private seq = 0;
  private paused = false;
  private beltScrollMode = false;
  private composing = false;

  constructor(options: InputControllerOptions) {
    this.options = options;
    this.modeController = new InputModeController({
      onClearPointerAim: () => clearPointerAim(this.aim),
    });
    this.pointerCtx = {
      pointerState: this.pointerState,
      touchState: this.touchState,
      pressedKeys: this.pressedKeys,
      latches: this.latches,
      aim: this.aim,
      modeController: this.modeController,
      options: this.options,
      isPaused: () => this.isPaused(),
      isMouseAttackSuppressed: () => this.suppressMouseAttack,
    };
    this.scheduler = new InputFlushScheduler({
      tickMs: options.tickMs ?? TICK_MS,
      ...(options.idleKeepaliveMs !== undefined
        ? { idleKeepaliveMs: options.idleKeepaliveMs }
        : {}),
      ...(options.canEmitInput ? { canEmitInput: options.canEmitInput } : {}),
      isPaused: () => this.isPaused(),
      hasPendingRisingEdge: () => hasPendingRisingEdge(this.latches),
      sampleFrame: (forceNeutral) => this.sampleFrame(forceNeutral),
      onInputFrame: (frame) => this.options.onInputFrame(frame),
      shouldSuppressIdle: (gate, nowMs, hasDeferred) =>
        gate.shouldSuppress(
          nowMs,
          this.pressedKeys,
          this.pointerState.mouseLeftDown,
          this.latches,
          this.gamepadState,
          this.aim,
          this.options,
          hasDeferred,
          this.touchState,
        ),
    });
  }

  getInputMode(): InputMode {
    return this.modeController.getMode();
  }
  subscribeInputMode(listener: InputModeListener): () => void {
    return this.modeController.subscribe(listener);
  }
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.clearTransientState();
      this.scheduler.flushStopFrameIfNeeded();
    }
  }
  setBeltScrollMode(enabled: boolean): void {
    this.beltScrollMode = enabled;
  }
  setSuppressMouseAttack(suppressed: boolean): void {
    this.suppressMouseAttack = suppressed;
    if (suppressed && this.pointerState.mouseLeftDown) {
      resetPointerMouseState(this.pointerState);
      if (!isAttackHeld(this.pressedKeys, false) && !isTouchActionHeld(this.touchState, 'attack')) {
        markActionReleased(this.latches, 'attack');
      }
    }
  }
  setSketchGamepadMode(active: boolean): void {
    setGamepadSketchMode(this.gamepadState, active);
  }
  setSuppressGamepadWheel(open: boolean, heldButtons?: SketchGamepadLatchMask): void {
    setGamepadSketchWheelSuppressed(this.gamepadState, open, heldButtons);
    if (open && this.gamepadState.shield) {
      this.gamepadState.shield = false;
      markActionReleased(this.latches, 'shield');
    }
  }
  isBeltScrollMode(): boolean {
    return this.beltScrollMode;
  }
  isPaused(): boolean {
    return this.paused || this.dom.isInputElementFocused();
  }
  getLocalAim(): LocalAimSnapshot {
    recomputeAimFromPointer(this.aim, this.options);
    return { aimX: this.aim.aimX, aimY: this.aim.aimY, hasAim: this.aim.hasAim };
  }
  setTouchStick(moveX: number, moveY: number, pointerId?: number): void {
    this.modeController.recordTouchActivity(Date.now());
    if (!this.isPaused()) setTouchStickState(this.touchState, moveX, moveY, pointerId);
  }
  releaseTouchStick(pointerId?: number): void {
    this.modeController.recordTouchActivity(Date.now());
    releaseTouchStickState(this.touchState, pointerId);
  }

  pressTouchAction(action: TouchActionId, opts?: TouchActionOptions): void {
    this.options.onUserGesture?.();
    this.modeController.recordTouchActivity(Date.now());
    if (this.isPaused()) return;
    applyTouchActionPress(
      this.touchState,
      action,
      opts,
      this.pressedKeys,
      this.latches,
      this.beltScrollMode,
      this.options,
    );
    this.scheduler.scheduleImmediateFlush();
  }

  releaseTouchAction(action: TouchActionId, pointerId?: number): void {
    this.modeController.recordTouchActivity(Date.now());
    const shouldFlush = applyTouchActionRelease(
      this.touchState,
      action,
      pointerId,
      this.pressedKeys,
      this.pointerState.mouseLeftDown,
      this.latches,
    );
    if (shouldFlush) this.scheduler.scheduleImmediateFlush();
  }

  clearTouchState(): void {
    const hadActive = clearTouchStateWithLatches(
      this.touchState,
      this.pressedKeys,
      this.pointerState.mouseLeftDown,
      this.latches,
    );
    if (hadActive) this.scheduler.scheduleImmediateFlush();
  }

  attach(win: Window, canvas: HTMLElement | null, pollFrames = true): void {
    this.detach();
    this.dom.attach(win, canvas, this);
    if (pollFrames) this.scheduler.start();
  }

  setFramePolling(enabled: boolean): void {
    this.handleBlur();
    if (enabled) this.scheduler.start();
    else this.scheduler.stop();
  }

  detach(): void {
    this.scheduler.stop();
    this.dom.detach(this);
    this.clearTransientState();
  }

  dispose(): void {
    this.detach();
  }

  private readonly handleGamepadSample = (sample: GamepadSample): void => {
    this.modeController.trySwitchToGamepad({
      nowMs: Date.now(),
      activeTouchPointers: getActiveTouchPointerCount(this.touchState),
      buttonRisingEdge: sample.buttonRisingEdge,
      stickDeflection: sample.stickDeflection,
    });
  };

  handleKeyDown = (ev: KeyDownEventLike): void => {
    const flush = handleGuardedKeyDown({
      ev,
      composing: this.composing,
      paused: this.isPaused(),
      isInputFocused: this.dom.isGameUiFocused(),
      beltScrollMode: this.beltScrollMode,
      pressedKeys: this.pressedKeys,
      latches: this.latches,
      options: this.options,
      onActiveKeyboard: () => this.modeController.recordKeyboardOrMouseActivity(),
    });
    if (flush) this.scheduler.scheduleImmediateFlush();
  };

  handleKeyUp = (ev: Pick<KeyboardEvent, 'code'>): void => {
    const changed = applyKeyboardRelease(
      ev.code,
      this.pressedKeys,
      this.pointerState.mouseLeftDown,
      this.latches,
      isTouchActionHeld(this.touchState, 'attack'),
      isTouchActionHeld(this.touchState, 'shield'),
    );
    if (changed) this.scheduler.scheduleImmediateFlush();
  };

  handlePointerMove = (ev: PointerMoveEventLike): void =>
    processWindowPointerMove(this.pointerCtx, ev, Date.now());
  handlePointerDown = (ev: PointerEventLike): void => {
    if (processCanvasPointerDown(this.pointerCtx, ev, Date.now()))
      this.scheduler.scheduleImmediateFlush();
  };
  handlePointerUp = (ev: PointerUpEventLike): void => {
    if (processWindowPointerEnd(this.pointerCtx, ev, false, Date.now()))
      this.scheduler.scheduleImmediateFlush();
  };
  handlePointerCancel = (ev: PointerUpEventLike): void => {
    if (processWindowPointerEnd(this.pointerCtx, ev, true, Date.now()))
      this.scheduler.scheduleImmediateFlush();
  };
  handleMouseMove = (ev: Pick<MouseEvent, 'clientX' | 'clientY'>): void =>
    this.handlePointerMove(ev);
  handleMouseDown = (
    ev: Pick<MouseEvent, 'button' | 'clientX' | 'clientY'> & { preventDefault?: () => void },
  ): void => this.handlePointerDown(ev);
  handleMouseUp = (ev: Pick<MouseEvent, 'button'>): void => this.handlePointerUp(ev);
  handleContextMenu = (ev: Pick<MouseEvent, 'preventDefault'>): void => ev.preventDefault();
  handleCompositionStart = (): void => {
    this.composing = true;
  };
  handleCompositionEnd = (): void => {
    this.composing = false;
  };
  handleBlur = (): void => {
    this.clearTransientState();
    this.scheduler.flushStopFrameIfNeeded();
  };
  handleFocusIn = (ev: FocusEvent): void => {
    if (isGameUiTarget(ev.target)) this.handleBlur();
  };
  handlePageHide = (): void => this.handleBlur();
  handleOrientationChange = (): void => this.handleBlur();
  handleVisibilityChange = (): void => {
    if (this.dom.getActiveDocument()?.visibilityState === 'hidden') this.handleBlur();
  };

  sampleFrame(forceNeutral = false): InputFramePayload {
    this.seq += 1;
    return buildSampledInputFrame({
      seq: this.seq,
      paused: forceNeutral || this.isPaused(),
      pressedKeys: this.pressedKeys,
      mouseLeftDown: this.pointerState.mouseLeftDown,
      latches: this.latches,
      gamepadState: this.gamepadState,
      aim: this.aim,
      options: this.options,
      touchState: this.touchState,
      onGamepadSample: this.handleGamepadSample,
    });
  }

  private clearTransientState(): void {
    this.pressedKeys.clear();
    resetPointerMouseState(this.pointerState);
    this.composing = false;
    clearTouchStateWithLatches(this.touchState, this.pressedKeys, false, this.latches);
    clearActionLatches(this.latches);
    resetGamepadState(this.gamepadState);
  }
}
