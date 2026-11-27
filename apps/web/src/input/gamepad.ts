import { clamp } from '@monkeys-law/shared';

const GAMEPAD_DEADZONE = 0.24;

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
}

export function pollGamepadState(state: GamepadButtonState): GamepadSample | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return null;
  }
  let pads: (Gamepad | null)[];
  try {
    pads = Array.from(navigator.getGamepads());
  } catch {
    return null;
  }
  const pad = pads.find((p): p is Gamepad => p !== null && p.connected);
  if (!pad) {
    resetGamepadState(state);
    return null;
  }

  const axX = pad.axes[0] ?? 0;
  const axY = pad.axes[1] ?? 0;
  let moveX = Math.abs(axX) >= GAMEPAD_DEADZONE ? clamp(axX, -1, 1) : 0;
  let moveY = Math.abs(axY) >= GAMEPAD_DEADZONE ? clamp(axY, -1, 1) : 0;

  if (pad.buttons[14]?.pressed) moveX = -1;
  if (pad.buttons[15]?.pressed) moveX = 1;
  if (pad.buttons[12]?.pressed) moveY = -1;
  if (pad.buttons[13]?.pressed) moveY = 1;

  const lb = Boolean(pad.buttons[4]?.pressed);
  const rb = Boolean(pad.buttons[5]?.pressed);
  const lt = Boolean(pad.buttons[6]?.pressed);
  const rt = Boolean(pad.buttons[7]?.pressed);
  const l3 = Boolean(pad.buttons[10]?.pressed);
  const r3 = Boolean(pad.buttons[11]?.pressed);
  const ultimateChord = lb && rb;

  if (ultimateChord) {
    state.ultChordLatched = true;
  } else if (!lb && !rb) {
    state.ultChordLatched = false;
  }

  const shoulderSuppressed = state.ultChordLatched;
  const jumpNow = Boolean(pad.buttons[0]?.pressed || pad.buttons[3]?.pressed);
  const attackNow = Boolean(pad.buttons[2]?.pressed);
  const specialNow = Boolean(pad.buttons[1]?.pressed);
  const shieldNow = (lb && !shoulderSuppressed) || lt;
  const downSkillNow = rb && !shoulderSuppressed;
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
  };
}
