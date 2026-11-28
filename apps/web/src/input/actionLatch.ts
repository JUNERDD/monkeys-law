import type { GamepadSample } from './gamepad.js';
import type { InputControllerOptions, RisingEdgeAction } from './types.js';

const MAX_QUEUED_TAPS = 2;

const ALL_RISING_ACTIONS: readonly RisingEdgeAction[] = [
  'jump',
  'attack',
  'special',
  'shield',
  'downSkill',
  'ultimate',
  'throwItem',
];

type GamepadTriggerField =
  | 'jumpPressed'
  | 'attackJustPressed'
  | 'specialPressed'
  | 'shieldJustPressed'
  | 'downSkillPressed'
  | 'ultimatePressed'
  | 'throwItemPressed';

type LocalActionCallbackKey =
  | 'onLocalJump'
  | 'onLocalAttack'
  | 'onLocalSpecial'
  | 'onLocalShield'
  | 'onLocalDownSkill'
  | 'onLocalUltimate'
  | 'onLocalThrowItem';

const GAMEPAD_ACTION_TRIGGERS: readonly {
  readonly field: GamepadTriggerField;
  readonly action: RisingEdgeAction;
  readonly callback: LocalActionCallbackKey;
}[] = [
  { field: 'jumpPressed', action: 'jump', callback: 'onLocalJump' },
  { field: 'attackJustPressed', action: 'attack', callback: 'onLocalAttack' },
  { field: 'specialPressed', action: 'special', callback: 'onLocalSpecial' },
  { field: 'shieldJustPressed', action: 'shield', callback: 'onLocalShield' },
  { field: 'downSkillPressed', action: 'downSkill', callback: 'onLocalDownSkill' },
  { field: 'ultimatePressed', action: 'ultimate', callback: 'onLocalUltimate' },
  { field: 'throwItemPressed', action: 'throwItem', callback: 'onLocalThrowItem' },
];

function createActionRecord<T>(initialValue: T): Record<RisingEdgeAction, T> {
  return {
    jump: initialValue,
    attack: initialValue,
    special: initialValue,
    shield: initialValue,
    downSkill: initialValue,
    ultimate: initialValue,
    throwItem: initialValue,
  };
}

export interface ActionLatchState {
  readonly pendingCount: Record<RisingEdgeAction, number>;
  readonly lastSent: Record<RisingEdgeAction, boolean>;
  readonly releasedSinceLastSend: Record<RisingEdgeAction, boolean>;
  /**
   * Per-tap Y-direction overrides (`-1 | 1 | null`) strictly bound 1:1 to queued `special`
   * rising edges so PvP up/down touch swipes survive valley frames without bleeding into
   * `attack`, `shield`, or ledge drops.
   */
  readonly specialOverrideDirYQueue: (-1 | 1 | null)[];
  latchedMoveX: number;
  latchedMoveY: number;
  hasLatchedMoveX: boolean;
  hasLatchedMoveY: boolean;
  actionDirX: number;
  actionDirY: number;
  hasActionDir: boolean;
}

export function createActionLatchState(): ActionLatchState {
  return {
    pendingCount: createActionRecord(0),
    lastSent: createActionRecord(false),
    releasedSinceLastSend: createActionRecord(false),
    specialOverrideDirYQueue: [],
    latchedMoveX: 0,
    latchedMoveY: 0,
    hasLatchedMoveX: false,
    hasLatchedMoveY: false,
    actionDirX: 0,
    actionDirY: 0,
    hasActionDir: false,
  };
}

export function clearActionLatches(state: ActionLatchState): void {
  for (let i = 0; i < ALL_RISING_ACTIONS.length; i++) {
    const action = ALL_RISING_ACTIONS[i]!;
    state.pendingCount[action] = 0;
    state.lastSent[action] = false;
    state.releasedSinceLastSend[action] = false;
  }
  state.specialOverrideDirYQueue.length = 0;
  state.latchedMoveX = 0;
  state.latchedMoveY = 0;
  state.hasLatchedMoveX = false;
  state.hasLatchedMoveY = false;
  state.actionDirX = 0;
  state.actionDirY = 0;
  state.hasActionDir = false;
}

export function latchMoveAxis(state: ActionLatchState, axis: 'x' | 'y', value: -1 | 1): void {
  if (axis === 'x') {
    state.latchedMoveX = value;
    state.hasLatchedMoveX = true;
  } else {
    state.latchedMoveY = value;
    state.hasLatchedMoveY = true;
  }
}

export function resolveMoveAxes(
  state: ActionLatchState,
  heldX: number,
  hasHeldX: boolean,
  heldY: number,
  hasHeldY: boolean,
): { readonly moveX: number; readonly moveY: number } {
  const moveX = hasHeldX ? heldX : state.hasLatchedMoveX ? state.latchedMoveX : 0;
  const moveY = hasHeldY ? heldY : state.hasLatchedMoveY ? state.latchedMoveY : 0;
  return { moveX, moveY };
}

export function consumeMoveAxes(
  state: ActionLatchState,
  heldX: number,
  hasHeldX: boolean,
  heldY: number,
  hasHeldY: boolean,
): { readonly moveX: number; readonly moveY: number } {
  const resolved = resolveMoveAxes(state, heldX, hasHeldX, heldY, hasHeldY);
  state.hasLatchedMoveX = false;
  state.hasLatchedMoveY = false;
  return resolved;
}

export function clearActionDirIfIdle(state: ActionLatchState): void {
  if (!hasPendingRisingEdge(state)) {
    state.hasActionDir = false;
  }
}

export function latchActionPress(
  state: ActionLatchState,
  action: RisingEdgeAction,
  moveX: number,
  moveY: number,
  specialOverrideDirY?: -1 | 1,
): void {
  if (action === 'special') {
    const overrideVal: -1 | 1 | null =
      specialOverrideDirY === -1 || specialOverrideDirY === 1 ? specialOverrideDirY : null;
    if (state.pendingCount.special < MAX_QUEUED_TAPS) {
      state.pendingCount.special += 1;
      state.specialOverrideDirYQueue.push(overrideVal);
    } else if (state.specialOverrideDirYQueue.length > 0) {
      state.specialOverrideDirYQueue[state.specialOverrideDirYQueue.length - 1] = overrideVal;
    } else {
      state.specialOverrideDirYQueue.push(overrideVal);
    }
  } else {
    state.pendingCount[action] = Math.min(MAX_QUEUED_TAPS, state.pendingCount[action] + 1);
  }
  state.actionDirX = moveX;
  state.actionDirY = moveY;
  state.hasActionDir = true;
}

export function markActionReleased(state: ActionLatchState, action: RisingEdgeAction): void {
  state.releasedSinceLastSend[action] = true;
}

export function hasPendingRisingEdge(state: ActionLatchState): boolean {
  for (let i = 0; i < ALL_RISING_ACTIONS.length; i++) {
    const action = ALL_RISING_ACTIONS[i]!;
    if (state.pendingCount[action] > 0) {
      return true;
    }
  }
  return false;
}

/**
 * Guarantees a clean `false -> true` rising edge for consecutive taps (including shield/air-dodge)
 * so the server's `input && !prevInput` edge detector never drops rapid taps, while keeping
 * continuously held buttons (e.g. Smash Charge or held Shield) intact even if an alternate binding
 * is pressed without releasing the first.
 */
export function consumeRisingEdge(
  state: ActionLatchState,
  action: RisingEdgeAction,
  held = false,
): boolean {
  let value = held;
  const pending = state.pendingCount[action];
  if (pending > 0) {
    if (state.lastSent[action]) {
      if (held && !state.releasedSinceLastSend[action]) {
        // Still continuously held from the previous frame — never drop Smash Charge or Shield!
        state.pendingCount[action] = 0;
        value = true;
      } else {
        value = false;
        state.releasedSinceLastSend[action] = false;
      }
    } else {
      value = true;
      state.pendingCount[action] = pending - 1;
      state.releasedSinceLastSend[action] = false;
    }
  } else {
    state.releasedSinceLastSend[action] = false;
  }
  state.lastSent[action] = value;
  return value;
}

export function consumeSpecialRisingEdge(state: ActionLatchState): {
  readonly active: boolean;
  readonly overrideDirY: -1 | 1 | null;
} {
  const wasLastSent = state.lastSent.special;
  const pendingBefore = state.pendingCount.special;
  const active = consumeRisingEdge(state, 'special');
  if (active && !wasLastSent && pendingBefore > 0) {
    return {
      active: true,
      overrideDirY: state.specialOverrideDirYQueue.shift() ?? null,
    };
  }
  return { active, overrideDirY: null };
}

export function applyGamepadActionTriggers(
  state: ActionLatchState,
  pad: GamepadSample,
  options: InputControllerOptions,
  resolvedMoveX = pad.moveX,
  resolvedMoveY = pad.moveY,
): void {
  const dir = { moveX: resolvedMoveX, moveY: resolvedMoveY };
  for (let i = 0; i < GAMEPAD_ACTION_TRIGGERS.length; i++) {
    const entry = GAMEPAD_ACTION_TRIGGERS[i]!;
    if (pad[entry.field]) {
      latchActionPress(state, entry.action, dir.moveX, dir.moveY);
      options[entry.callback]?.(dir);
    }
  }
}
