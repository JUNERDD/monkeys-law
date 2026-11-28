import { clamp } from '@monkeys-law/shared';
import { latchActionPress, markActionReleased } from './actionLatch.js';
import type { ActionLatchState } from './actionLatch.js';
import { getInstantKeyboardMove, isAttackHeld, isShieldHeld } from './keyBindings.js';
import type { InputControllerOptions, RisingEdgeAction } from './types.js';

export type TouchActionId = RisingEdgeAction;

export interface TouchActionOptions {
  readonly overrideDirY?: -1 | 0 | 1;
  readonly pointerId?: number;
}

export interface TouchInputState {
  stickActive: boolean;
  stickX: number;
  stickY: number;
  stickPointerId: number | null;
  readonly heldActionPointers: Map<TouchActionId, Set<number>>;
  readonly heldAnonymousActions: Set<TouchActionId>;
  readonly rawTouchPointerIds: Set<number>;
}

export interface CancelTouchPointerResult {
  readonly stickReleased: boolean;
  readonly releasedActions: TouchActionId[];
  readonly rawRemoved: boolean;
}

type TouchActionCallbackKey =
  | 'onLocalJump'
  | 'onLocalAttack'
  | 'onLocalSpecial'
  | 'onLocalShield'
  | 'onLocalDownSkill'
  | 'onLocalUltimate'
  | 'onLocalThrowItem';

const TOUCH_ACTION_CALLBACKS: Readonly<Record<TouchActionId, TouchActionCallbackKey>> = {
  jump: 'onLocalJump',
  attack: 'onLocalAttack',
  special: 'onLocalSpecial',
  shield: 'onLocalShield',
  downSkill: 'onLocalDownSkill',
  ultimate: 'onLocalUltimate',
  throwItem: 'onLocalThrowItem',
};

export function createTouchInputState(): TouchInputState {
  return {
    stickActive: false,
    stickX: 0,
    stickY: 0,
    stickPointerId: null,
    heldActionPointers: new Map(),
    heldAnonymousActions: new Set(),
    rawTouchPointerIds: new Set(),
  };
}

export function resetTouchInputState(state: TouchInputState): void {
  state.stickActive = false;
  state.stickX = 0;
  state.stickY = 0;
  state.stickPointerId = null;
  state.heldActionPointers.clear();
  state.heldAnonymousActions.clear();
  state.rawTouchPointerIds.clear();
}

export function setTouchStickState(
  state: TouchInputState,
  moveX: number,
  moveY: number,
  pointerId?: number,
): void {
  state.stickActive = true;
  state.stickX = Number.isFinite(moveX) ? clamp(moveX, -1, 1) : 0;
  state.stickY = Number.isFinite(moveY) ? clamp(moveY, -1, 1) : 0;
  if (pointerId !== undefined && Number.isFinite(pointerId)) {
    state.stickPointerId = pointerId;
  } else if (!Number.isFinite(state.stickPointerId ?? Number.NaN)) {
    state.stickPointerId = null;
  }
}

export function releaseTouchStickState(state: TouchInputState, pointerId?: number): boolean {
  if (
    pointerId !== undefined &&
    state.stickPointerId !== null &&
    state.stickPointerId !== pointerId
  ) {
    return false;
  }
  if (
    !state.stickActive &&
    state.stickX === 0 &&
    state.stickY === 0 &&
    state.stickPointerId === null
  ) {
    return false;
  }
  state.stickActive = false;
  state.stickX = 0;
  state.stickY = 0;
  state.stickPointerId = null;
  return true;
}

export function recordTouchActionPress(
  state: TouchInputState,
  action: TouchActionId,
  pointerId?: number,
): void {
  if (pointerId !== undefined && Number.isFinite(pointerId)) {
    let pointers = state.heldActionPointers.get(action);
    if (!pointers) {
      pointers = new Set<number>();
      state.heldActionPointers.set(action, pointers);
    }
    pointers.add(pointerId);
    return;
  }
  state.heldAnonymousActions.add(action);
}

export function recordTouchActionRelease(
  state: TouchInputState,
  action: TouchActionId,
  pointerId?: number,
): boolean {
  if (pointerId !== undefined && Number.isFinite(pointerId)) {
    const pointers = state.heldActionPointers.get(action);
    if (!pointers || !pointers.delete(pointerId)) return false;
    if (pointers.size === 0) state.heldActionPointers.delete(action);
    return true;
  }
  const removedAnon = state.heldAnonymousActions.delete(action);
  const removedTracked = state.heldActionPointers.delete(action);
  return removedAnon || removedTracked;
}

export function isTouchActionHeld(state: TouchInputState, action: TouchActionId): boolean {
  if (state.heldAnonymousActions.has(action)) return true;
  const pointers = state.heldActionPointers.get(action);
  return pointers !== undefined && pointers.size > 0;
}

export function recordRawTouchPointerDown(state: TouchInputState, pointerId?: number): void {
  if (pointerId !== undefined && Number.isFinite(pointerId)) {
    state.rawTouchPointerIds.add(pointerId);
  }
}

export function recordRawTouchPointerEnd(state: TouchInputState, pointerId?: number): boolean {
  if (pointerId !== undefined && Number.isFinite(pointerId)) {
    return state.rawTouchPointerIds.delete(pointerId);
  }
  return false;
}

/** Releases strictly the stick, actions, and raw touch pointer owned by `pointerId`. */
export function cancelTouchPointerState(
  state: TouchInputState,
  pointerId: number,
): CancelTouchPointerResult {
  const rawRemoved = state.rawTouchPointerIds.delete(pointerId);
  const stickReleased =
    state.stickPointerId !== null && state.stickPointerId === pointerId
      ? releaseTouchStickState(state, pointerId)
      : false;
  const releasedActions: TouchActionId[] = [];
  for (const [action, pointers] of state.heldActionPointers.entries()) {
    if (pointers.delete(pointerId)) {
      releasedActions.push(action);
      if (pointers.size === 0) state.heldActionPointers.delete(action);
    }
  }
  return { stickReleased, releasedActions, rawRemoved };
}

/** Counts distinct active touch pointers across raw DOM touches, stick, and held actions. */
export function getActiveTouchPointerCount(state: TouchInputState): number {
  const distinctIds = new Set<number>(state.rawTouchPointerIds);
  let anonymousCount = 0;
  if (state.stickActive) {
    if (state.stickPointerId !== null) distinctIds.add(state.stickPointerId);
    else anonymousCount += 1;
  }
  for (const pointers of state.heldActionPointers.values()) {
    for (const id of pointers) distinctIds.add(id);
  }
  return distinctIds.size + anonymousCount + state.heldAnonymousActions.size;
}

export function hasAnyTouchInputHeld(state: TouchInputState): boolean {
  return (
    state.stickActive || state.heldAnonymousActions.size > 0 || state.heldActionPointers.size > 0
  );
}

/** Records a touch action press, latches its rising edge (with special `overrideDirY`), and fires local feedback. */
export function applyTouchActionPress(
  state: TouchInputState,
  action: TouchActionId,
  opts: TouchActionOptions | undefined,
  pressedKeys: ReadonlySet<string>,
  latches: ActionLatchState,
  beltScrollMode: boolean,
  options: InputControllerOptions,
): void {
  recordTouchActionPress(state, action, opts?.pointerId);
  const kbDir = getInstantKeyboardMove(pressedKeys, latches);
  const moveX = kbDir.moveX !== 0 ? kbDir.moveX : state.stickActive ? state.stickX : 0;
  const moveY = kbDir.moveY !== 0 ? kbDir.moveY : state.stickActive ? state.stickY : 0;
  const overrideDirY =
    action === 'special' &&
    !beltScrollMode &&
    (opts?.overrideDirY === -1 || opts?.overrideDirY === 1)
      ? opts.overrideDirY
      : undefined;
  latchActionPress(latches, action, moveX, moveY, overrideDirY);
  options[TOUCH_ACTION_CALLBACKS[action]]?.({ moveX, moveY: overrideDirY ?? moveY });
}

/** Releases a touch action by optional `pointerId`, marks release latches, and returns whether immediate flush is needed. */
export function applyTouchActionRelease(
  state: TouchInputState,
  action: TouchActionId,
  pointerId: number | undefined,
  pressedKeys: ReadonlySet<string>,
  mouseLeftDown: boolean,
  latches: ActionLatchState,
): boolean {
  if (!recordTouchActionRelease(state, action, pointerId)) return false;
  const stillHeld =
    action === 'attack'
      ? isAttackHeld(pressedKeys, mouseLeftDown) || isTouchActionHeld(state, 'attack')
      : action === 'shield'
        ? isShieldHeld(pressedKeys) || isTouchActionHeld(state, 'shield')
        : isTouchActionHeld(state, action);
  if (!stillHeld) {
    markActionReleased(latches, action);
  }
  return action === 'attack' || action === 'shield';
}

/** Resets all touch stick/action state and marks released latches for any previously held touch buttons. */
export function clearTouchStateWithLatches(
  state: TouchInputState,
  pressedKeys: ReadonlySet<string>,
  mouseLeftDown: boolean,
  latches: ActionLatchState,
): boolean {
  const hadAttack = isTouchActionHeld(state, 'attack');
  const hadShield = isTouchActionHeld(state, 'shield');
  const hadActive = hasAnyTouchInputHeld(state);
  resetTouchInputState(state);
  if (hadAttack && !isAttackHeld(pressedKeys, mouseLeftDown)) {
    markActionReleased(latches, 'attack');
  }
  if (hadShield && !isShieldHeld(pressedKeys)) {
    markActionReleased(latches, 'shield');
  }
  return hadActive;
}
