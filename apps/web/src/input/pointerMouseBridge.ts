import { markActionReleased } from './actionLatch.js';
import type { ActionLatchState } from './actionLatch.js';
import { recomputeAimFromPointer } from './frameSampler.js';
import type { AimTrackerState } from './frameSampler.js';
import {
  applyMouseButtonPress,
  isAttackHeld,
  isEditableElement,
  isGameUiTarget,
  isShieldHeld,
} from './keyBindings.js';
import type { KeyDownEventLike } from './keyBindings.js';
import type { InputModeController } from './touchCapabilities.js';
import {
  cancelTouchPointerState,
  isTouchActionHeld,
  recordRawTouchPointerDown,
  recordRawTouchPointerEnd,
} from './touchState.js';
import type { TouchActionId, TouchInputState } from './touchState.js';
import type { InputControllerOptions } from './types.js';

export interface PointerEventLike {
  readonly pointerType?: string;
  readonly pointerId?: number;
  readonly button?: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly preventDefault?: () => void;
}

export interface PointerUpEventLike {
  readonly pointerType?: string;
  readonly pointerId?: number;
  readonly button?: number;
}

export interface PointerMoveEventLike {
  readonly pointerType?: string;
  readonly pointerId?: number;
  readonly clientX: number;
  readonly clientY: number;
}

export interface PointerMouseState {
  mouseLeftDown: boolean;
  mouseLeftPointerId: number | null;
}

export interface PointerBridgeContext {
  readonly pointerState: PointerMouseState;
  readonly touchState: TouchInputState;
  readonly pressedKeys: ReadonlySet<string>;
  readonly latches: ActionLatchState;
  readonly aim: AimTrackerState;
  readonly modeController: InputModeController;
  readonly options: InputControllerOptions;
  readonly isPaused: () => boolean;
  readonly isMouseAttackSuppressed: () => boolean;
}

export function createPointerMouseState(): PointerMouseState {
  return { mouseLeftDown: false, mouseLeftPointerId: null };
}

export function resetPointerMouseState(state: PointerMouseState): void {
  state.mouseLeftDown = false;
  state.mouseLeftPointerId = null;
}

export function supportsPointerEvents(): boolean {
  return typeof PointerEvent !== 'undefined';
}

export function isTouchPointer(ev: { readonly pointerType?: string }): boolean {
  return ev.pointerType === 'touch';
}

export function isMouseOrPenPointer(ev: { readonly pointerType?: string }): boolean {
  return ev.pointerType === undefined || ev.pointerType === 'mouse' || ev.pointerType === 'pen';
}

export interface InputDomHandlerTarget {
  readonly handleFocusIn: (ev: FocusEvent) => void;
  readonly handleKeyDown: (ev: KeyDownEventLike) => void;
  readonly handleKeyUp: (ev: Pick<KeyboardEvent, 'code'>) => void;
  readonly handleBlur: () => void;
  readonly handlePageHide: () => void;
  readonly handleOrientationChange: () => void;
  readonly handleCompositionStart: () => void;
  readonly handleCompositionEnd: () => void;
  readonly handleMouseMove: (ev: Pick<MouseEvent, 'clientX' | 'clientY'>) => void;
  readonly handleMouseUp: (ev: Pick<MouseEvent, 'button'>) => void;
  readonly handleMouseDown: (
    ev: Pick<MouseEvent, 'button' | 'clientX' | 'clientY'> & { preventDefault?: () => void },
  ) => void;
  readonly handlePointerDown: (ev: PointerEventLike) => void;
  readonly handlePointerMove: (ev: PointerMoveEventLike) => void;
  readonly handlePointerUp: (ev: PointerUpEventLike) => void;
  readonly handlePointerCancel: (ev: PointerUpEventLike) => void;
  readonly handleVisibilityChange: () => void;
  readonly handleContextMenu: (ev: Pick<MouseEvent, 'preventDefault'>) => void;
}

function asEventListener(fn: unknown): EventListener {
  return fn as EventListener;
}

export function bindInputDomListeners(
  win: Window,
  doc: Document | null,
  canvas: HTMLElement | null,
  h: InputDomHandlerTarget,
  attach: boolean,
  usePointerEvents = supportsPointerEvents(),
): boolean {
  const method = attach ? 'addEventListener' : 'removeEventListener';
  // Menu navigation and native controls get first refusal on their DOM event.
  win[method]('keydown', asEventListener(h.handleKeyDown));
  doc?.[method]?.('focusin', asEventListener(h.handleFocusIn));
  win[method]('keyup', asEventListener(h.handleKeyUp));
  win[method]('blur', asEventListener(h.handleBlur));
  win[method]('pagehide', asEventListener(h.handlePageHide));
  win[method]('orientationchange', asEventListener(h.handleOrientationChange));
  win[method]('compositionstart', asEventListener(h.handleCompositionStart));
  win[method]('compositionend', asEventListener(h.handleCompositionEnd));
  doc?.[method]?.('visibilitychange', asEventListener(h.handleVisibilityChange));
  canvas?.[method]('contextmenu', asEventListener(h.handleContextMenu));

  if (usePointerEvents) {
    canvas?.[method]('pointerdown', asEventListener(h.handlePointerDown));
    win[method]('pointermove', asEventListener(h.handlePointerMove));
    win[method]('pointerup', asEventListener(h.handlePointerUp));
    win[method]('pointercancel', asEventListener(h.handlePointerCancel));
  } else {
    canvas?.[method]('mousedown', asEventListener(h.handleMouseDown));
    win[method]('mousemove', asEventListener(h.handleMouseMove));
    win[method]('mouseup', asEventListener(h.handleMouseUp));
  }
  return usePointerEvents;
}

/** Owns symmetric DOM attach/detach state and active-document editable checks for `InputController`. */
export class InputDomAttachment {
  private win: Window | null = null;
  private doc: Document | null = null;
  private canvas: HTMLElement | null = null;
  private boundPointerEvents = false;

  attach(win: Window, canvas: HTMLElement | null, h: InputDomHandlerTarget): void {
    this.detach(h);
    this.win = win;
    this.doc =
      (win as { document?: Document }).document ??
      (typeof document !== 'undefined' ? document : null);
    this.canvas = canvas;
    this.boundPointerEvents = bindInputDomListeners(win, this.doc, canvas, h, true);
  }

  detach(h: InputDomHandlerTarget): void {
    if (this.win) {
      bindInputDomListeners(this.win, this.doc, this.canvas, h, false, this.boundPointerEvents);
      this.win = null;
      this.doc = null;
      this.canvas = null;
    }
    this.boundPointerEvents = false;
  }

  getActiveDocument(): Document | null {
    return this.doc ?? (typeof document !== 'undefined' ? document : null);
  }

  isGameUiFocused(): boolean {
    return isGameUiTarget(this.getActiveDocument()?.activeElement);
  }

  isInputElementFocused(): boolean {
    const doc = this.getActiveDocument();
    return (
      Boolean(doc?.documentElement?.hasAttribute('data-game-dialog')) ||
      isEditableElement(doc?.activeElement)
    );
  }
}

export function processCanvasPointerDown(
  ctx: PointerBridgeContext,
  ev: PointerEventLike,
  nowMs: number,
): boolean {
  if (isTouchPointer(ev)) {
    ctx.options.onUserGesture?.();
    recordRawTouchPointerDown(ctx.touchState, ev.pointerId);
    ctx.modeController.recordTouchActivity(nowMs);
    return false;
  }
  if (!isMouseOrPenPointer(ev)) return false;
  ctx.options.onUserGesture?.();
  ctx.modeController.recordKeyboardOrMouseActivity();
  if (ctx.isPaused() || ctx.isMouseAttackSuppressed()) return false;
  ctx.aim.pointerX = ev.clientX;
  ctx.aim.pointerY = ev.clientY;
  recomputeAimFromPointer(ctx.aim, ctx.options);
  const res = applyMouseButtonPress(
    {
      button: ev.button ?? 0,
      ...(ev.preventDefault ? { preventDefault: () => ev.preventDefault?.() } : {}),
    },
    ctx.pressedKeys,
    ctx.latches,
    ctx.options,
  );
  if (res.setMouseLeftDown) {
    ctx.pointerState.mouseLeftDown = true;
    ctx.pointerState.mouseLeftPointerId =
      ev.pointerId !== undefined && Number.isFinite(ev.pointerId) ? ev.pointerId : null;
  }
  return res.triggered;
}

export function processWindowPointerMove(
  ctx: PointerBridgeContext,
  ev: PointerMoveEventLike,
  nowMs: number,
): void {
  if (isTouchPointer(ev)) {
    ctx.modeController.recordTouchActivity(nowMs);
    return;
  }
  if (!isMouseOrPenPointer(ev)) return;
  ctx.modeController.recordKeyboardOrMouseActivity();
  ctx.aim.pointerX = ev.clientX;
  ctx.aim.pointerY = ev.clientY;
  recomputeAimFromPointer(ctx.aim, ctx.options);
}

function shouldFlushReleasedTouchActions(releasedActions: readonly TouchActionId[]): boolean {
  for (let i = 0; i < releasedActions.length; i++) {
    const action = releasedActions[i];
    if (action === 'attack' || action === 'shield') return true;
  }
  return false;
}

export function processWindowPointerEnd(
  ctx: PointerBridgeContext,
  ev: PointerUpEventLike,
  isCancel: boolean,
  nowMs: number,
): boolean {
  if (isTouchPointer(ev)) {
    ctx.modeController.recordTouchActivity(nowMs);
    if (ev.pointerId !== undefined && Number.isFinite(ev.pointerId)) {
      const canceled = cancelTouchPointerState(ctx.touchState, ev.pointerId);
      for (let i = 0; i < canceled.releasedActions.length; i++) {
        const action = canceled.releasedActions[i]!;
        if (
          action === 'attack' &&
          !isAttackHeld(ctx.pressedKeys, ctx.pointerState.mouseLeftDown) &&
          !isTouchActionHeld(ctx.touchState, 'attack')
        ) {
          markActionReleased(ctx.latches, 'attack');
        } else if (
          action === 'shield' &&
          !isShieldHeld(ctx.pressedKeys) &&
          !isTouchActionHeld(ctx.touchState, 'shield')
        ) {
          markActionReleased(ctx.latches, 'shield');
        } else if (action !== 'attack' && action !== 'shield') {
          markActionReleased(ctx.latches, action);
        }
      }
      return shouldFlushReleasedTouchActions(canceled.releasedActions);
    }
    recordRawTouchPointerEnd(ctx.touchState, ev.pointerId);
    return false;
  }

  if (!isMouseOrPenPointer(ev)) return false;
  const matchesButton = isCancel || (ev.button ?? 0) === 0;
  const matchesPointer =
    ctx.pointerState.mouseLeftPointerId === null ||
    ev.pointerId === undefined ||
    ctx.pointerState.mouseLeftPointerId === ev.pointerId;
  if (matchesButton && matchesPointer && ctx.pointerState.mouseLeftDown) {
    ctx.pointerState.mouseLeftDown = false;
    ctx.pointerState.mouseLeftPointerId = null;
    if (!isAttackHeld(ctx.pressedKeys, false) && !isTouchActionHeld(ctx.touchState, 'attack')) {
      markActionReleased(ctx.latches, 'attack');
    }
    return true;
  }
  return false;
}
