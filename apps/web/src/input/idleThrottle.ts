import { hasPendingRisingEdge } from './actionLatch.js';
import type { ActionLatchState } from './actionLatch.js';
import { isFrameActive, recomputeAimFromPointer } from './frameSampler.js';
import type { AimTrackerState } from './frameSampler.js';
import { findConnectedGamepad, syncReleasedGamepadLatches } from './gamepad.js';
import type { GamepadButtonState } from './gamepad.js';
import { isTouchActionHeld } from './touchState.js';
import type { TouchInputState } from './touchState.js';
import type { InputControllerOptions, InputFramePayload } from './types.js';

export const DEFAULT_IDLE_KEEPALIVE_MS = 250;
export const AIM_CHANGE_EPSILON = 1e-3;
/** Coalesces simultaneous chord keypresses (<8ms apart) while keeping WS frame rate well inside server limits. */
export const MIN_IMMEDIATE_FLUSH_MS = 8;

const GAMEPAD_DEADZONE = 0.24;
const GAMEPAD_ACTIVE_BUTTONS = [0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15] as const;

/**
 * Returns `true` while continuous virtual stick deflection or a hold/charge touch button
 * (`attack` or `shield`) is active so `IdleInputGate` stays at full 30Hz instead of 4Hz.
 */
export function hasActiveTouchInput(touchState?: TouchInputState | null): boolean {
  if (!touchState) return false;
  if (touchState.stickActive && (touchState.stickX !== 0 || touchState.stickY !== 0)) {
    return true;
  }
  return isTouchActionHeld(touchState, 'attack') || isTouchActionHeld(touchState, 'shield');
}

/**
 * Checks for active gamepad axes or buttons without mutating edge-detection flags,
 * while syncing released post-wheel / chord latches so idle-throttled neutral ticks
 * cannot preserve stale suppression across a fast subsequent press.
 */
export function hasActiveGamepadInput(state: GamepadButtonState): boolean {
  if (
    state.jump ||
    state.special ||
    state.attack ||
    state.shield ||
    state.downSkill ||
    state.ultimate ||
    state.throwItem ||
    state.ultChordLatched
  ) {
    return true;
  }
  const pad = findConnectedGamepad();
  syncReleasedGamepadLatches(state, pad);
  if (!pad) return false;
  const axX = pad.axes[0] ?? 0;
  const axY = pad.axes[1] ?? 0;
  if (Math.abs(axX) >= GAMEPAD_DEADZONE || Math.abs(axY) >= GAMEPAD_DEADZONE) return true;
  for (let j = 0; j < GAMEPAD_ACTIVE_BUTTONS.length; j++) {
    if (pad.buttons[GAMEPAD_ACTIVE_BUTTONS[j]!]?.pressed) return true;
  }
  return false;
}

/**
 * Tracks last transmitted input activity and aim so `InputController` can
 * throttle idle C2S heartbeats to `idleKeepaliveMs` (default 4Hz) while
 * waking immediately on any keyboard, mouse, aim, touch, or gamepad change.
 */
export class IdleInputGate {
  readonly keepaliveMs: number;
  lastEmittedActive = false;
  lastEmitMs = Number.NEGATIVE_INFINITY;
  private lastEmittedAimX = 1;
  private lastEmittedAimY = 0;

  constructor(idleKeepaliveMs?: number) {
    this.keepaliveMs =
      idleKeepaliveMs === undefined || !Number.isFinite(idleKeepaliveMs)
        ? DEFAULT_IDLE_KEEPALIVE_MS
        : Math.max(0, idleKeepaliveMs);
  }

  reset(): void {
    this.lastEmittedActive = false;
    this.lastEmitMs = Number.NEGATIVE_INFINITY;
    this.lastEmittedAimX = 1;
    this.lastEmittedAimY = 0;
  }

  recordEmitted(frame: InputFramePayload, nowMs: number): void {
    this.lastEmitMs = nowMs;
    this.lastEmittedActive = isFrameActive(frame);
    if (frame.aimX !== undefined) this.lastEmittedAimX = frame.aimX;
    if (frame.aimY !== undefined) this.lastEmittedAimY = frame.aimY;
  }

  shouldSuppress(
    nowMs: number,
    pressedKeys: ReadonlySet<string>,
    mouseLeftDown: boolean,
    latches: ActionLatchState,
    gamepadState: GamepadButtonState,
    aim: AimTrackerState,
    options: InputControllerOptions,
    hasDeferredFlush: boolean,
    touchState?: TouchInputState | null,
  ): boolean {
    if (this.keepaliveMs <= 0 || this.lastEmittedActive || hasDeferredFlush) return false;
    if (nowMs - this.lastEmitMs >= this.keepaliveMs) return false;
    if (pressedKeys.size > 0 || mouseLeftDown) return false;
    if (
      hasPendingRisingEdge(latches) ||
      latches.hasLatchedMoveX ||
      latches.hasLatchedMoveY ||
      latches.hasActionDir
    ) {
      return false;
    }
    if (hasActiveTouchInput(touchState)) return false;
    if (hasActiveGamepadInput(gamepadState)) return false;

    recomputeAimFromPointer(aim, options);
    if (
      aim.hasAim &&
      (Math.abs(aim.aimX - this.lastEmittedAimX) > AIM_CHANGE_EPSILON ||
        Math.abs(aim.aimY - this.lastEmittedAimY) > AIM_CHANGE_EPSILON)
    ) {
      return false;
    }
    return true;
  }
}

export interface InputFlushSchedulerDeps {
  readonly tickMs: number;
  readonly idleKeepaliveMs?: number;
  readonly canEmitInput?: () => boolean;
  readonly isPaused: () => boolean;
  readonly hasPendingRisingEdge: () => boolean;
  readonly sampleFrame: (forceNeutral?: boolean) => InputFramePayload;
  readonly onInputFrame: (frame: InputFramePayload) => void;
  readonly shouldSuppressIdle: (
    gate: IdleInputGate,
    nowMs: number,
    hasDeferredFlush: boolean,
  ) => boolean;
}

/** Manages the 30Hz scheduled interval, <8ms chord coalescing, and rising-edge dispatch. */
export class InputFlushScheduler {
  private readonly deps: InputFlushSchedulerDeps;
  private readonly idleGate: IdleInputGate;
  private timer: ReturnType<typeof setInterval> | null = null;
  private deferredFlushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(deps: InputFlushSchedulerDeps) {
    this.deps = deps;
    this.idleGate = new IdleInputGate(deps.idleKeepaliveMs);
  }

  start(): void {
    this.stop();
    this.timer = setInterval(() => this.emitScheduledFrame(), this.deps.tickMs);
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.clearDeferredFlush();
    this.idleGate.reset();
  }

  flushStopFrameIfNeeded(): void {
    if (!this.canTransmit() || !this.idleGate.lastEmittedActive) return;
    this.clearDeferredFlush();
    this.dispatchFrame(this.deps.sampleFrame(true), Date.now());
    this.idleGate.lastEmittedActive = false;
  }

  scheduleImmediateFlush(): void {
    if (!this.canTransmit() || this.deps.isPaused()) return;
    const elapsedMs = Date.now() - this.idleGate.lastEmitMs;
    if (elapsedMs >= MIN_IMMEDIATE_FLUSH_MS) {
      this.emitImmediateNow();
      return;
    }
    if (this.deferredFlushTimer === null) {
      this.deferredFlushTimer = setTimeout(
        () => {
          this.deferredFlushTimer = null;
          this.emitImmediateNow();
        },
        Math.max(1, MIN_IMMEDIATE_FLUSH_MS - elapsedMs),
      );
    }
  }

  private clearDeferredFlush(): void {
    if (this.deferredFlushTimer !== null) {
      clearTimeout(this.deferredFlushTimer);
      this.deferredFlushTimer = null;
    }
  }

  private canTransmit(): boolean {
    if (this.timer === null) return false;
    if (this.deps.canEmitInput && !this.deps.canEmitInput()) {
      this.idleGate.lastEmittedActive = false;
      return false;
    }
    return true;
  }

  private dispatchFrame(frame: InputFramePayload, nowMs: number): void {
    this.idleGate.recordEmitted(frame, nowMs);
    this.deps.onInputFrame(frame);
  }

  private dispatchWithRisingEdge(nowMs: number): void {
    this.dispatchFrame(this.deps.sampleFrame(), nowMs);
    if (this.deps.hasPendingRisingEdge()) {
      this.dispatchFrame(this.deps.sampleFrame(), nowMs);
    }
  }

  private emitImmediateNow(): void {
    if (!this.canTransmit() || this.deps.isPaused()) return;
    this.clearDeferredFlush();
    this.dispatchWithRisingEdge(Date.now());
  }

  private emitScheduledFrame(): void {
    if (!this.canTransmit()) return;
    if (this.deps.isPaused()) {
      this.flushStopFrameIfNeeded();
      return;
    }
    const nowMs = Date.now();
    if (
      nowMs - this.idleGate.lastEmitMs < this.deps.tickMs * 0.5 &&
      !this.deps.hasPendingRisingEdge()
    ) {
      return;
    }
    if (this.deps.shouldSuppressIdle(this.idleGate, nowMs, this.deferredFlushTimer !== null)) {
      return;
    }
    this.clearDeferredFlush();
    this.dispatchWithRisingEdge(nowMs);
  }
}
