import { clamp, normalize2D } from '@monkeys-law/shared';
import {
  applyGamepadActionTriggers,
  clearActionDirIfIdle,
  clearActionLatches,
  consumeMoveAxes,
  consumeRisingEdge,
  consumeSpecialRisingEdge,
} from './actionLatch.js';
import type { ActionLatchState } from './actionLatch.js';
import { pollGamepadState } from './gamepad.js';
import type { GamepadButtonState, GamepadSample } from './gamepad.js';
import { readKeyboardState } from './keyBindings.js';
import { isTouchActionHeld } from './touchState.js';
import type { TouchInputState } from './touchState.js';
import type { InputControllerOptions, InputFramePayload } from './types.js';

export interface AimTrackerState {
  pointerX: number | null;
  pointerY: number | null;
  aimX: number;
  aimY: number;
  hasAim: boolean;
}

export function createAimTrackerState(): AimTrackerState {
  return { pointerX: null, pointerY: null, aimX: 1, aimY: 0, hasAim: false };
}

export function clearPointerAim(aim: AimTrackerState): void {
  aim.pointerX = null;
  aim.pointerY = null;
  aim.hasAim = false;
}

export function recomputeAimFromPointer(
  aim: AimTrackerState,
  options: InputControllerOptions,
): void {
  if (aim.pointerX === null || aim.pointerY === null) return;
  const origin = options.getLocalPlayerScreenPos?.();
  if (!origin) return;
  const norm = normalize2D(aim.pointerX - origin.x, aim.pointerY - origin.y);
  if (norm.length > 2) {
    aim.aimX = norm.x;
    aim.aimY = norm.y;
    aim.hasAim = true;
  }
}

export function isFrameActive(frame: InputFramePayload): boolean {
  return (
    frame.moveX !== 0 ||
    frame.moveY !== 0 ||
    frame.jump ||
    frame.attack ||
    frame.special ||
    frame.shield ||
    Boolean(frame.downSkill) ||
    Boolean(frame.ultimate) ||
    Boolean(frame.throwItem)
  );
}

export function buildSampledInputFrame(params: {
  readonly seq: number;
  readonly paused: boolean;
  readonly pressedKeys: ReadonlySet<string>;
  readonly mouseLeftDown: boolean;
  readonly latches: ActionLatchState;
  readonly gamepadState: GamepadButtonState;
  readonly aim: AimTrackerState;
  readonly options: InputControllerOptions;
  readonly touchState?: TouchInputState;
  readonly onGamepadSample?: (sample: GamepadSample) => void;
}): InputFramePayload {
  const {
    seq,
    paused,
    pressedKeys,
    mouseLeftDown,
    latches,
    gamepadState,
    aim,
    options,
    touchState,
    onGamepadSample,
  } = params;
  if (paused) {
    clearActionLatches(latches);
    return {
      seq,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
      downSkill: false,
      ultimate: false,
      throwItem: false,
      aimX: aim.aimX,
      aimY: aim.aimY,
    };
  }

  const kb = readKeyboardState(pressedKeys, mouseLeftDown);
  const resolvedMove = consumeMoveAxes(
    latches,
    kb.rawX,
    kb.hasHorizontalHeld,
    kb.rawY,
    kb.hasVerticalHeld,
  );
  let rawX = resolvedMove.moveX;
  let rawY = resolvedMove.moveY;
  let { attackHeld, shieldHeld } = kb;

  if (touchState) {
    if (touchState.stickActive) {
      if (!kb.hasHorizontalHeld && rawX === 0 && touchState.stickX !== 0) {
        rawX = touchState.stickX;
      }
      if (!kb.hasVerticalHeld && rawY === 0 && touchState.stickY !== 0) {
        rawY = touchState.stickY;
      }
    }
    attackHeld = attackHeld || isTouchActionHeld(touchState, 'attack');
    shieldHeld = shieldHeld || isTouchActionHeld(touchState, 'shield');
  }

  const pad = pollGamepadState(gamepadState);
  if (pad) {
    onGamepadSample?.(pad);
    if (rawX === 0 && pad.moveX !== 0) rawX = pad.moveX;
    if (rawY === 0 && pad.moveY !== 0) rawY = pad.moveY;
    applyGamepadActionTriggers(latches, pad, options, rawX, rawY);
    attackHeld = attackHeld || pad.attackHeld;
    shieldHeld = shieldHeld || pad.shieldHeld;
  }

  const hadActionDir = latches.hasActionDir;
  const actionDirX = latches.actionDirX;
  const actionDirY = latches.actionDirY;

  const jump = consumeRisingEdge(latches, 'jump');
  const attack = consumeRisingEdge(latches, 'attack', attackHeld);
  const specialEdge = consumeSpecialRisingEdge(latches);
  const special = specialEdge.active;
  const shield = consumeRisingEdge(latches, 'shield', shieldHeld);
  const downSkill = consumeRisingEdge(latches, 'downSkill');
  const ultimate = consumeRisingEdge(latches, 'ultimate');
  const throwItem = consumeRisingEdge(latches, 'throwItem');

  const anyActionActive = jump || attack || special || shield || downSkill || ultimate || throwItem;
  if (hadActionDir && anyActionActive) {
    if (!kb.hasHorizontalHeld && rawX === 0 && actionDirX !== 0) {
      rawX = actionDirX;
    }
    if (!kb.hasVerticalHeld && rawY === 0 && actionDirY !== 0) {
      rawY = actionDirY;
    }
  }
  if (special && specialEdge.overrideDirY !== null) {
    rawY = specialEdge.overrideDirY;
  }
  clearActionDirIfIdle(latches);

  const moveX = clamp(rawX, -1, 1);
  const moveY = clamp(rawY, -1, 1);

  recomputeAimFromPointer(aim, options);
  if (!aim.hasAim && (moveX !== 0 || moveY !== 0)) {
    const norm = normalize2D(moveX, moveY);
    if (norm.length > 0) {
      aim.aimX = norm.x;
      aim.aimY = norm.y;
    }
  }

  return {
    seq,
    moveX,
    moveY,
    jump,
    attack,
    special,
    shield,
    downSkill,
    ultimate,
    throwItem,
    aimX: aim.aimX,
    aimY: aim.aimY,
  };
}
