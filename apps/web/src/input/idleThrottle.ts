import { hasPendingRisingEdge } from './actionLatch.js';
import type { ActionLatchState } from './actionLatch.js';
import { isFrameActive, recomputeAimFromPointer } from './frameSampler.js';
import type { AimTrackerState } from './frameSampler.js';
import type { GamepadButtonState } from './gamepad.js';
import type { InputControllerOptions, InputFramePayload } from './types.js';

export const DEFAULT_IDLE_KEEPALIVE_MS = 250;
export const AIM_CHANGE_EPSILON = 1e-3;
const GAMEPAD_DEADZONE = 0.24;
const GAMEPAD_ACTIVE_BUTTONS = [0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15] as const;

/**
 * Read-only check for active gamepad axes or buttons without mutating
 * `GamepadButtonState` edge-detection flags.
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
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return false;
  }
  let pads: ArrayLike<Gamepad | null>;
  try {
    pads = navigator.getGamepads();
  } catch {
    return false;
  }
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    if (!pad || !pad.connected) continue;
    const axX = pad.axes[0] ?? 0;
    const axY = pad.axes[1] ?? 0;
    if (Math.abs(axX) >= GAMEPAD_DEADZONE || Math.abs(axY) >= GAMEPAD_DEADZONE) {
      return true;
    }
    for (let j = 0; j < GAMEPAD_ACTIVE_BUTTONS.length; j++) {
      if (pad.buttons[GAMEPAD_ACTIVE_BUTTONS[j]!]?.pressed) {
        return true;
      }
    }
    break;
  }
  return false;
}

/**
 * Tracks last transmitted input activity and aim so `InputController` can
 * throttle idle C2S heartbeats to `idleKeepaliveMs` (default 4Hz) while
 * waking immediately on any keyboard, mouse, aim, or gamepad change.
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
