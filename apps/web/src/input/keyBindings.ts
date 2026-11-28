import {
  latchActionPress,
  latchMoveAxis,
  markActionReleased,
  resolveMoveAxes,
} from './actionLatch.js';
import type { ActionLatchState } from './actionLatch.js';
import type { InputControllerOptions, RisingEdgeAction } from './types.js';

export type KeyDownEventLike = Pick<KeyboardEvent, 'code' | 'repeat' | 'preventDefault'> & {
  target?: EventTarget | null;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  key?: string;
  keyCode?: number;
};

export const MOVE_KEYS: ReadonlySet<string> = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

export const JUMP_KEYS: ReadonlySet<string> = new Set(['Space', 'KeyW', 'ArrowUp']);
export const BELT_SCROLL_JUMP_KEYS: ReadonlySet<string> = new Set(['Space']);
export const ATTACK_KEYS: ReadonlySet<string> = new Set(['KeyJ', 'KeyZ']);
export const SPECIAL_KEYS: ReadonlySet<string> = new Set(['KeyK', 'KeyX', 'KeyE']);
export const SHIELD_KEYS: ReadonlySet<string> = new Set([
  'KeyL',
  'KeyC',
  'ShiftLeft',
  'ShiftRight',
]);
export const DOWN_SKILL_KEYS: ReadonlySet<string> = new Set(['KeyI', 'KeyQ']);
export const ULTIMATE_KEYS: ReadonlySet<string> = new Set(['KeyU', 'KeyR']);
export const THROW_ITEM_KEYS: ReadonlySet<string> = new Set(['KeyO', 'KeyF']);

export const META_KEY_CODES: ReadonlySet<string> = new Set(['MetaLeft', 'MetaRight']);

const MOVE_AXIS_BY_CODE: Readonly<
  Record<string, { readonly axis: 'x' | 'y'; readonly value: -1 | 1 }>
> = {
  KeyA: { axis: 'x', value: -1 },
  ArrowLeft: { axis: 'x', value: -1 },
  KeyD: { axis: 'x', value: 1 },
  ArrowRight: { axis: 'x', value: 1 },
  KeyW: { axis: 'y', value: -1 },
  ArrowUp: { axis: 'y', value: -1 },
  KeyS: { axis: 'y', value: 1 },
  ArrowDown: { axis: 'y', value: 1 },
};

type LocalActionCallbackKey =
  | 'onLocalJump'
  | 'onLocalAttack'
  | 'onLocalSpecial'
  | 'onLocalShield'
  | 'onLocalDownSkill'
  | 'onLocalUltimate'
  | 'onLocalThrowItem';

const KEYBOARD_ACTION_BINDINGS: readonly {
  readonly keys: ReadonlySet<string>;
  readonly action: RisingEdgeAction;
  readonly callback: LocalActionCallbackKey;
  readonly trackHeld: boolean;
}[] = [
  { keys: JUMP_KEYS, action: 'jump', callback: 'onLocalJump', trackHeld: false },
  { keys: ATTACK_KEYS, action: 'attack', callback: 'onLocalAttack', trackHeld: true },
  { keys: SPECIAL_KEYS, action: 'special', callback: 'onLocalSpecial', trackHeld: false },
  { keys: SHIELD_KEYS, action: 'shield', callback: 'onLocalShield', trackHeld: true },
  { keys: DOWN_SKILL_KEYS, action: 'downSkill', callback: 'onLocalDownSkill', trackHeld: false },
  { keys: ULTIMATE_KEYS, action: 'ultimate', callback: 'onLocalUltimate', trackHeld: false },
  { keys: THROW_ITEM_KEYS, action: 'throwItem', callback: 'onLocalThrowItem', trackHeld: false },
];

const NON_TEXT_INPUT_TYPES: ReadonlySet<string> = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'range',
  'color',
  'file',
  'image',
]);

export function isEditableElement(el: unknown): boolean {
  if (!el || typeof el !== 'object') {
    return false;
  }
  const maybeEl = el as { tagName?: unknown; type?: unknown; isContentEditable?: unknown };
  if (typeof maybeEl.tagName === 'string') {
    const tag = maybeEl.tagName.toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    if (tag === 'INPUT') {
      const inputType = typeof maybeEl.type === 'string' ? maybeEl.type.toLowerCase() : 'text';
      return !NON_TEXT_INPUT_TYPES.has(inputType);
    }
  }
  return Boolean(maybeEl.isContentEditable);
}

export interface KeyboardPressResult {
  readonly handled: boolean;
  readonly changed: boolean;
  readonly actionTriggered: boolean;
}

function hasAnyKey(pressedKeys: ReadonlySet<string>, keys: ReadonlySet<string>): boolean {
  for (const key of keys) {
    if (pressedKeys.has(key)) {
      return true;
    }
  }
  return false;
}

export function isAttackHeld(pressedKeys: ReadonlySet<string>, mouseLeftDown: boolean): boolean {
  return mouseLeftDown || hasAnyKey(pressedKeys, ATTACK_KEYS);
}

export function isShieldHeld(pressedKeys: ReadonlySet<string>): boolean {
  return hasAnyKey(pressedKeys, SHIELD_KEYS);
}

export function getInstantKeyboardMove(
  pressedKeys: ReadonlySet<string>,
  latches: ActionLatchState,
): { readonly moveX: number; readonly moveY: number } {
  const kb = readKeyboardState(pressedKeys, false);
  return resolveMoveAxes(latches, kb.rawX, kb.hasHorizontalHeld, kb.rawY, kb.hasVerticalHeld);
}

/**
 * Applies a non-modifier keyboard press to held keys (`MOVE_KEYS`, `ATTACK_KEYS`, `SHIELD_KEYS`),
 * sub-tick movement tap latches, and action latches with direction-at-press capture.
 */
export function applyKeyboardPress(
  code: string,
  repeat: boolean,
  pressedKeys: Set<string>,
  latches: ActionLatchState,
  options: InputControllerOptions,
  beltScrollMode = false,
): KeyboardPressResult {
  let handled = false;
  let changed = false;
  let actionTriggered = false;

  if (MOVE_KEYS.has(code)) {
    const wasDown = pressedKeys.has(code);
    pressedKeys.add(code);
    handled = true;
    if (!repeat && !wasDown) {
      changed = true;
      const moveAxis = MOVE_AXIS_BY_CODE[code];
      if (moveAxis) {
        latchMoveAxis(latches, moveAxis.axis, moveAxis.value);
      }
    }
  }

  let dir: { readonly moveX: number; readonly moveY: number } | null = null;
  for (let i = 0; i < KEYBOARD_ACTION_BINDINGS.length; i++) {
    const binding = KEYBOARD_ACTION_BINDINGS[i]!;
    const activeKeys =
      beltScrollMode && binding.action === 'jump' ? BELT_SCROLL_JUMP_KEYS : binding.keys;
    if (!activeKeys.has(code)) {
      continue;
    }
    const wasDown = binding.trackHeld ? pressedKeys.has(code) : false;
    if (binding.trackHeld) {
      pressedKeys.add(code);
    }
    handled = true;
    if (!repeat) {
      dir ??= getInstantKeyboardMove(pressedKeys, latches);
      latchActionPress(latches, binding.action, dir.moveX, dir.moveY);
      options[binding.callback]?.(dir);
      actionTriggered = true;
    } else if (binding.trackHeld && !wasDown) {
      changed = true;
    }
  }
  return { handled, changed, actionTriggered };
}

export function readKeyboardState(pressedKeys: ReadonlySet<string>, mouseLeftDown: boolean) {
  const left = pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft');
  const right = pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight');
  const up = pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp');
  const down = pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown');

  const rawX = (right ? 1 : 0) - (left ? 1 : 0);
  const rawY = (down ? 1 : 0) - (up ? 1 : 0);

  return {
    rawX,
    rawY,
    hasHorizontalHeld: left || right,
    hasVerticalHeld: up || down,
    attackHeld: isAttackHeld(pressedKeys, mouseLeftDown),
    shieldHeld: isShieldHeld(pressedKeys),
  };
}

/**
 * Applies a key release, preserving held movement keys on unrelated Control/Alt release while
 * clearing potentially stuck keys on macOS Meta/Cmd release. Returns `true` if state changed.
 */
export function applyKeyboardRelease(
  code: string,
  pressedKeys: Set<string>,
  mouseLeftDown: boolean,
  latches: ActionLatchState,
): boolean {
  if (META_KEY_CODES.has(code)) {
    if (pressedKeys.size === 0) {
      return false;
    }
    pressedKeys.clear();
    markActionReleased(latches, 'attack');
    markActionReleased(latches, 'shield');
    return true;
  }
  const wasAttackHeld = isAttackHeld(pressedKeys, mouseLeftDown);
  const wasShieldHeld = isShieldHeld(pressedKeys);
  if (!pressedKeys.delete(code)) {
    return false;
  }
  if (wasAttackHeld && !isAttackHeld(pressedKeys, mouseLeftDown)) {
    markActionReleased(latches, 'attack');
  }
  if (wasShieldHeld && !isShieldHeld(pressedKeys)) {
    markActionReleased(latches, 'shield');
  }
  return true;
}

export interface InputDomHandlerTarget {
  readonly handleKeyDown: (ev: KeyDownEventLike) => void;
  readonly handleKeyUp: (ev: Pick<KeyboardEvent, 'code'>) => void;
  readonly handleBlur: () => void;
  readonly handleCompositionStart: () => void;
  readonly handleCompositionEnd: () => void;
  readonly handleMouseMove: (ev: Pick<MouseEvent, 'clientX' | 'clientY'>) => void;
  readonly handleMouseUp: (ev: Pick<MouseEvent, 'button'>) => void;
  readonly handleVisibilityChange: () => void;
  readonly handleMouseDown: (
    ev: Pick<MouseEvent, 'button' | 'clientX' | 'clientY'> & { preventDefault?: () => void },
  ) => void;
  readonly handleContextMenu: (ev: Pick<MouseEvent, 'preventDefault'>) => void;
}

export function bindInputDomListeners(
  win: Window,
  doc: Document | null,
  canvas: HTMLElement | null,
  h: InputDomHandlerTarget,
  attach: boolean,
): void {
  if (attach) {
    win.addEventListener('keydown', h.handleKeyDown, true);
    win.addEventListener('keyup', h.handleKeyUp);
    win.addEventListener('blur', h.handleBlur);
    win.addEventListener('compositionstart', h.handleCompositionStart);
    win.addEventListener('compositionend', h.handleCompositionEnd);
    win.addEventListener('mousemove', h.handleMouseMove);
    win.addEventListener('mouseup', h.handleMouseUp);
    doc?.addEventListener?.('visibilitychange', h.handleVisibilityChange);
    canvas?.addEventListener('mousedown', h.handleMouseDown);
    canvas?.addEventListener('contextmenu', h.handleContextMenu);
  } else {
    win.removeEventListener('keydown', h.handleKeyDown, true);
    win.removeEventListener('keyup', h.handleKeyUp);
    win.removeEventListener('blur', h.handleBlur);
    win.removeEventListener('compositionstart', h.handleCompositionStart);
    win.removeEventListener('compositionend', h.handleCompositionEnd);
    win.removeEventListener('mousemove', h.handleMouseMove);
    win.removeEventListener('mouseup', h.handleMouseUp);
    doc?.removeEventListener?.('visibilitychange', h.handleVisibilityChange);
    canvas?.removeEventListener('mousedown', h.handleMouseDown);
    canvas?.removeEventListener('contextmenu', h.handleContextMenu);
  }
}

export function applyMouseButtonPress(
  ev: Pick<MouseEvent, 'button'> & { preventDefault?: () => void },
  pressedKeys: ReadonlySet<string>,
  latches: ActionLatchState,
  options: InputControllerOptions,
): { readonly setMouseLeftDown: boolean; readonly triggered: boolean } {
  const dir = getInstantKeyboardMove(pressedKeys, latches);
  if (ev.button === 0) {
    ev.preventDefault?.();
    latchActionPress(latches, 'attack', dir.moveX, dir.moveY);
    options.onLocalAttack?.(dir);
    return { setMouseLeftDown: true, triggered: true };
  }
  if (ev.button === 1) {
    ev.preventDefault?.();
    latchActionPress(latches, 'ultimate', dir.moveX, dir.moveY);
    options.onLocalUltimate?.(dir);
    return { setMouseLeftDown: false, triggered: true };
  }
  if (ev.button === 2) {
    ev.preventDefault?.();
    latchActionPress(latches, 'special', dir.moveX, dir.moveY);
    options.onLocalSpecial?.(dir);
    return { setMouseLeftDown: false, triggered: true };
  }
  return { setMouseLeftDown: false, triggered: false };
}
