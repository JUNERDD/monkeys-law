import { clamp } from '@monkeys-law/shared';
import {
  createGamepadWakeBaselineState,
  resetGamepadWakeBaselineState,
  sampleGamepadWakeActivity,
} from './touchCapabilities.js';
import type { GamepadWakeBaselineState } from './touchCapabilities.js';

const GAMEPAD_DEADZONE = 0.24;

export interface SketchGamepadLatchMask {
  readonly lb?: boolean;
  readonly rb?: boolean;
  readonly y?: boolean;
  readonly b?: boolean;
  readonly releaseUltimateChord?: boolean;
}

export interface GamepadButtonState {
  jump: boolean;
  special: boolean;
  attack: boolean;
  shield: boolean;
  downSkill: boolean;
  ultimate: boolean;
  throwItem: boolean;
  /**
   * Latched when LB+RB Ultimate chord activates and cleared only once BOTH
   * shoulder buttons are released, preventing staggered 1-tick release from
   * misfiring Shield (LB) or Down-Skill (RB).
   */
  ultChordLatched: boolean;
  /** True while Sketch Brawl gamepad wheel input is enabled (reserves LB for wheel; LT still shields). */
  sketchModeActive: boolean;
  /** True while the Sketch Brawl radial wheel is open. */
  sketchWheelOpen: boolean;
  /** Per-button suppression latches held across wheel close/cancel until physical button release. */
  sketchLbLatched: boolean;
  sketchRbLatched: boolean;
  sketchYLatched: boolean;
  sketchBLatched: boolean;
  /** Captured rest baseline for Bluetooth gamepad wake deflection detection. */
  readonly wakeBaseline: GamepadWakeBaselineState;
}

export interface GamepadSample {
  readonly moveX: number;
  readonly moveY: number;
  readonly jumpPressed: boolean;
  readonly attackHeld: boolean;
  readonly attackJustPressed: boolean;
  readonly specialPressed: boolean;
  readonly shieldHeld: boolean;
  readonly shieldJustPressed: boolean;
  readonly downSkillPressed: boolean;
  readonly ultimatePressed: boolean;
  readonly throwItemPressed: boolean;
  readonly buttonRisingEdge: boolean;
  readonly stickDeflection: number;
}

export function createGamepadState(): GamepadButtonState {
  return {
    jump: false,
    special: false,
    attack: false,
    shield: false,
    downSkill: false,
    ultimate: false,
    throwItem: false,
    ultChordLatched: false,
    sketchModeActive: false,
    sketchWheelOpen: false,
    sketchLbLatched: false,
    sketchRbLatched: false,
    sketchYLatched: false,
    sketchBLatched: false,
    wakeBaseline: createGamepadWakeBaselineState(),
  };
}

export function resetGamepadState(state: GamepadButtonState): void {
  state.jump = false;
  state.special = false;
  state.attack = false;
  state.shield = false;
  state.downSkill = false;
  state.ultimate = false;
  state.throwItem = false;
  state.ultChordLatched = false;
  state.sketchWheelOpen = false;
  state.sketchLbLatched = false;
  state.sketchRbLatched = false;
  state.sketchYLatched = false;
  state.sketchBLatched = false;
  resetGamepadWakeBaselineState(state.wakeBaseline);
}

export function setGamepadSketchMode(state: GamepadButtonState, active: boolean): void {
  state.sketchModeActive = active;
  if (!active) {
    setGamepadSketchWheelSuppressed(state, false);
  }
}

export function setGamepadSketchWheelSuppressed(
  state: GamepadButtonState,
  open: boolean,
  heldButtons?: SketchGamepadLatchMask,
): void {
  const wasOpen = state.sketchWheelOpen;
  state.sketchWheelOpen = open;
  if (open) {
    if (heldButtons) {
      if (heldButtons.lb !== undefined) state.sketchLbLatched = heldButtons.lb;
      if (heldButtons.rb !== undefined) state.sketchRbLatched = heldButtons.rb;
      if (heldButtons.y !== undefined) state.sketchYLatched = heldButtons.y;
      if (heldButtons.b !== undefined) state.sketchBLatched = heldButtons.b;
    }
    return;
  }
  if (heldButtons) {
    if (heldButtons.releaseUltimateChord) {
      state.sketchLbLatched = false;
      state.sketchRbLatched = false;
    } else {
      if (heldButtons.lb !== undefined) state.sketchLbLatched = heldButtons.lb;
      if (heldButtons.rb !== undefined) state.sketchRbLatched = heldButtons.rb;
    }
    if (heldButtons.y !== undefined) state.sketchYLatched = heldButtons.y;
    if (heldButtons.b !== undefined) state.sketchBLatched = heldButtons.b;
  } else if (
    wasOpen ||
    state.sketchLbLatched ||
    state.sketchRbLatched ||
    state.sketchYLatched ||
    state.sketchBLatched
  ) {
    const pad = findConnectedGamepad();
    if (wasOpen) {
      state.sketchLbLatched = Boolean(pad?.buttons[4]?.pressed);
      state.sketchRbLatched = Boolean(pad?.buttons[5]?.pressed);
      state.sketchYLatched = Boolean(pad?.buttons[3]?.pressed);
      state.sketchBLatched = Boolean(pad?.buttons[1]?.pressed);
    } else {
      syncReleasedGamepadLatches(state, pad);
    }
  }
}

/**
 * Clears any post-wheel or ultimate-chord suppression latches whose physical buttons are
 * released (or when no gamepad is connected), without mutating edge-detection state.
 */
export function syncReleasedGamepadLatches(state: GamepadButtonState, pad: Gamepad | null): void {
  if (!pad) {
    state.sketchLbLatched = false;
    state.sketchRbLatched = false;
    state.sketchYLatched = false;
    state.sketchBLatched = false;
    state.ultChordLatched = false;
    return;
  }
  const lb = Boolean(pad.buttons[4]?.pressed);
  const rb = Boolean(pad.buttons[5]?.pressed);
  if (!lb) state.sketchLbLatched = false;
  if (!rb) state.sketchRbLatched = false;
  if (!pad.buttons[3]?.pressed) state.sketchYLatched = false;
  if (!pad.buttons[1]?.pressed) state.sketchBLatched = false;
  if (!lb && !rb) state.ultChordLatched = false;
}

/**
 * Safely finds the first connected gamepad with zero array/closure allocations.
 * Catches `SecurityError` under restrictive `Permissions-Policy` environments.
 */
export function findConnectedGamepad(
  getGamepads?: () => ArrayLike<Gamepad | null> | null | undefined,
): Gamepad | null {
  let pads: ArrayLike<Gamepad | null> | null | undefined;
  if (getGamepads) {
    try {
      pads = getGamepads();
    } catch {
      return null;
    }
  } else {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return null;
    }
    try {
      pads = navigator.getGamepads();
    } catch {
      return null;
    }
  }
  if (!pads) return null;
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    if (pad !== null && pad !== undefined && pad.connected) {
      return pad;
    }
  }
  return null;
}

export function pollGamepadState(state: GamepadButtonState): GamepadSample | null {
  const pad = findConnectedGamepad();
  if (!pad) {
    resetGamepadState(state);
    return null;
  }

  const wake = sampleGamepadWakeActivity(state.wakeBaseline, pad);
  const axX = pad.axes[0] ?? 0;
  const axY = pad.axes[1] ?? 0;
  let moveX = Math.abs(axX) >= GAMEPAD_DEADZONE ? clamp(axX, -1, 1) : 0;
  let moveY = Math.abs(axY) >= GAMEPAD_DEADZONE ? clamp(axY, -1, 1) : 0;

  if (pad.buttons[14]?.pressed) moveX = -1;
  if (pad.buttons[15]?.pressed) moveX = 1;
  if (pad.buttons[12]?.pressed) moveY = -1;
  if (pad.buttons[13]?.pressed) moveY = 1;

  const aBtn = Boolean(pad.buttons[0]?.pressed);
  const bBtn = Boolean(pad.buttons[1]?.pressed);
  const xBtn = Boolean(pad.buttons[2]?.pressed);
  const yBtn = Boolean(pad.buttons[3]?.pressed);
  const lb = Boolean(pad.buttons[4]?.pressed);
  const rb = Boolean(pad.buttons[5]?.pressed);
  const lt = Boolean(pad.buttons[6]?.pressed);
  const rt = Boolean(pad.buttons[7]?.pressed);
  const backBtn = Boolean(pad.buttons[8]?.pressed);
  const l3 = Boolean(pad.buttons[10]?.pressed);
  const r3 = Boolean(pad.buttons[11]?.pressed);

  // Close 1-tick rAF vs 30Hz race when LB or Back opens the wheel before rAF runs.
  const preOpenWheelActive = state.sketchModeActive && !rb && (backBtn || lb);
  const wheelSuppressAll = state.sketchWheelOpen || preOpenWheelActive;

  if (!lb) state.sketchLbLatched = false;
  else if (wheelSuppressAll) state.sketchLbLatched = true;

  if (!rb) state.sketchRbLatched = false;
  else if (wheelSuppressAll) state.sketchRbLatched = true;

  if (!yBtn) state.sketchYLatched = false;
  else if (wheelSuppressAll) state.sketchYLatched = true;

  if (!bBtn) state.sketchBLatched = false;
  else if (wheelSuppressAll) state.sketchBLatched = true;

  const lbSuppressed = wheelSuppressAll || state.sketchLbLatched || state.sketchModeActive;
  const rbSuppressed = wheelSuppressAll || state.sketchRbLatched;
  const ySuppressed = wheelSuppressAll || state.sketchYLatched;
  const bSuppressed = wheelSuppressAll || state.sketchBLatched;

  const ultimateChord =
    lb && rb && !wheelSuppressAll && !state.sketchLbLatched && !state.sketchRbLatched;

  if (ultimateChord) {
    state.ultChordLatched = true;
  } else if (!lb && !rb) {
    state.ultChordLatched = false;
  }

  const shoulderSuppressed = state.ultChordLatched;
  const jumpNow = aBtn || (yBtn && !ySuppressed);
  const attackNow = xBtn;
  const specialNow = bBtn && !bSuppressed;
  const shieldNow = (lb && !lbSuppressed && !shoulderSuppressed) || lt;
  const downSkillNow = rb && !rbSuppressed && !shoulderSuppressed;
  const ultimateNow = l3 || r3 || ultimateChord;
  const throwItemNow = rt;

  const jumpPressed = jumpNow && !state.jump;
  const attackJustPressed = attackNow && !state.attack;
  const specialPressed = specialNow && !state.special;
  const shieldJustPressed = shieldNow && !state.shield;
  const downSkillPressed = downSkillNow && !state.downSkill;
  const ultimatePressed = ultimateNow && !state.ultimate;
  const throwItemPressed = throwItemNow && !state.throwItem;

  state.jump = jumpNow;
  state.attack = attackNow;
  state.special = specialNow;
  state.shield = shieldNow;
  state.downSkill = downSkillNow;
  state.ultimate = ultimateNow;
  state.throwItem = throwItemNow;

  return {
    moveX,
    moveY,
    jumpPressed,
    attackHeld: attackNow,
    attackJustPressed,
    specialPressed,
    shieldHeld: shieldNow,
    shieldJustPressed,
    downSkillPressed,
    ultimatePressed,
    throwItemPressed,
    buttonRisingEdge: wake.buttonRisingEdge,
    stickDeflection: wake.stickDeflection,
  };
}
