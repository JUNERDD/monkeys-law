import { CHALK_PALETTE, isSketchConstructKind, recognizeSketchStrokes } from '@monkeys-law/shared';
import type { BlastZone, PackedPlayer, SketchPoint } from '@monkeys-law/shared';
import { META_KEY_CODES, isGameUiTarget } from './keyBindings.js';
import {
  captureCameraFreezeSnapshot,
  computeFrozenStrokesShift,
  projectWithAlignedCameraFreeze,
  projectWithCameraFreeze,
  type CameraFreezeSnapshot,
  type StrokeCameraFreezeProjection,
} from './sketchCameraFreeze.js';
import { appendSampledStrokePoint, clampSketchPoint } from './sketchInputHelpers.js';

export {
  buildSanitizedTouchWheelCommit,
  type TouchWheelPresetInput,
} from './sketchWheelHelpers.js';

export const DESKTOP_SECOND_STROKE_WINDOW_MS = 420;
export const TOUCH_SECOND_STROKE_WINDOW_MS = 900;

export interface SketchPointerEventLike {
  readonly pointerType?: string;
  readonly pointerId?: number;
  readonly button?: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly preventDefault?: () => void;
  readonly stopPropagation?: () => void;
  readonly stopImmediatePropagation?: () => void;
}

export interface SketchFreehandState {
  touchFreehandActive: boolean;
  activeStrokePointerId: number | null;
  activeSecondStrokeWindowMs: number;
  drawing: boolean;
  cameraFreeze: CameraFreezeSnapshot | null;
  activeStrokeCameraFreeze: StrokeCameraFreezeProjection | null;
  completedStrokes: SketchPoint[][];
  activeStroke: SketchPoint[];
}

export interface SketchPointerCallbacks {
  readonly isEnabled: () => boolean;
  readonly isFreehandDrawArmed: () => boolean;
  readonly hasSecondStrokeTimer: () => boolean;
  readonly pauseSecondStrokeTimer: () => void;
  readonly startSecondStrokeTimer: (windowMs: number) => void;
  readonly resumeOrCommitPendingStrokes: () => void;
  readonly getLocalPlayer?: () => PackedPlayer | null;
  readonly getBlastZone?: () => BlastZone | null;
  readonly screenToWorld: (screenX: number, screenY: number) => SketchPoint;
  readonly scheduleDraftSync: () => void;
  readonly flushDraftSyncNow: () => void;
  readonly cancelDraftBatcher: () => void;
  readonly syncFreehandDraft: () => void;
  readonly commitCurrentFreehand: () => void;
  readonly cancelDraft: (playEraseSfx: boolean) => void;
  readonly onPlaySfx?: (id: 'chalk_draw' | 'chalk_peel' | 'chalk_erase') => void;
}

export function createSketchFreehandState(): SketchFreehandState {
  return {
    touchFreehandActive: false,
    activeStrokePointerId: null,
    activeSecondStrokeWindowMs: DESKTOP_SECOND_STROKE_WINDOW_MS,
    drawing: false,
    cameraFreeze: null,
    activeStrokeCameraFreeze: null,
    completedStrokes: [],
    activeStroke: [],
  };
}

export function resetSketchFreehandState(state: SketchFreehandState): void {
  state.touchFreehandActive = false;
  state.activeStrokePointerId = null;
  state.activeSecondStrokeWindowMs = DESKTOP_SECOND_STROKE_WINDOW_MS;
  state.drawing = false;
  state.cameraFreeze = null;
  state.activeStrokeCameraFreeze = null;
  state.completedStrokes = [];
  state.activeStroke = [];
}

export function resolveSecondStrokeWindowMs(touchFreehandActive: boolean): number {
  return touchFreehandActive ? TOUCH_SECOND_STROKE_WINDOW_MS : DESKTOP_SECOND_STROKE_WINDOW_MS;
}

/**
 * Accepts `'mouse'`, `'pen'`, or legacy mouse events (`pointerType === undefined`).
 * Accepts `'touch'` ONLY while `touchFreehandActive` is explicitly enabled so bare-canvas
 * touches never hijack combat or start unintended freehand strokes.
 */
export function shouldAcceptSketchPointer(
  ev: Pick<SketchPointerEventLike, 'pointerType'>,
  touchFreehandActive: boolean,
): boolean {
  if (ev.pointerType === 'touch') return touchFreehandActive;
  return ev.pointerType === undefined || ev.pointerType === 'mouse' || ev.pointerType === 'pen';
}

function isPrimarySketchStrokeButton(
  ev: Pick<SketchPointerEventLike, 'pointerType' | 'button'>,
): boolean {
  return ev.pointerType === 'touch' ? ev.button === undefined || ev.button === 0 : ev.button === 0;
}

function matchesActiveStrokePointer(
  state: SketchFreehandState,
  ev: Pick<SketchPointerEventLike, 'pointerId'>,
): boolean {
  return (
    state.activeStrokePointerId === null ||
    ev.pointerId === undefined ||
    ev.pointerId === state.activeStrokePointerId
  );
}

export function handleSketchPointerDown(
  state: SketchFreehandState,
  ev: SketchPointerEventLike,
  cb: SketchPointerCallbacks,
): void {
  if (!cb.isEnabled()) return;
  if (!shouldAcceptSketchPointer(ev, state.touchFreehandActive)) return;
  if (!cb.isFreehandDrawArmed() && !cb.hasSecondStrokeTimer()) return;
  if (ev.pointerType !== 'touch' && ev.button === 2) {
    ev.preventDefault?.();
    ev.stopImmediatePropagation?.();
    ev.stopPropagation?.();
    cb.cancelDraft(true);
    return;
  }
  if (!isPrimarySketchStrokeButton(ev) || state.drawing) return;

  ev.preventDefault?.();
  ev.stopImmediatePropagation?.();
  cb.pauseSecondStrokeTimer();
  state.activeStrokePointerId =
    ev.pointerId !== undefined && Number.isFinite(ev.pointerId) ? ev.pointerId : null;
  let startWorld: SketchPoint;
  if (state.touchFreehandActive && state.completedStrokes.length === 0 && !state.cameraFreeze) {
    const snapshot = captureCameraFreezeSnapshot(
      ev.clientX,
      ev.clientY,
      cb.screenToWorld,
      cb.getLocalPlayer?.() ?? null,
    );
    state.cameraFreeze = snapshot;
    state.activeStrokeCameraFreeze = { snapshot, offsetX: 0, offsetY: 0 };
    startWorld = { x: snapshot.originWorldX, y: snapshot.originWorldY };
  } else if (state.cameraFreeze) {
    const currentPlayer = cb.getLocalPlayer?.() ?? null;
    const stroke2Snapshot = captureCameraFreezeSnapshot(
      ev.clientX,
      ev.clientY,
      cb.screenToWorld,
      currentPlayer,
    );
    const shift = computeFrozenStrokesShift(
      state.completedStrokes,
      state.cameraFreeze,
      currentPlayer,
      cb.getBlastZone?.() ?? null,
    );
    const projection: StrokeCameraFreezeProjection = {
      snapshot: stroke2Snapshot,
      offsetX: -(shift?.shiftX ?? 0),
      offsetY: -(shift?.shiftY ?? 0),
    };
    state.activeStrokeCameraFreeze = projection;
    startWorld = projectWithAlignedCameraFreeze(projection, ev.clientX, ev.clientY);
  } else {
    state.activeStrokeCameraFreeze = null;
    startWorld = cb.screenToWorld(ev.clientX, ev.clientY);
  }
  state.activeStroke = [clampSketchPoint(startWorld)];
  state.drawing = true;
  cb.onPlaySfx?.('chalk_draw');
  cb.cancelDraftBatcher();
  cb.syncFreehandDraft();
}

export function handleSketchPointerMove(
  state: SketchFreehandState,
  ev: SketchPointerEventLike,
  cb: SketchPointerCallbacks,
): void {
  if (!state.drawing) return;
  if (!shouldAcceptSketchPointer(ev, state.touchFreehandActive)) return;
  if (!matchesActiveStrokePointer(state, ev)) return;
  const raw = state.activeStrokeCameraFreeze
    ? projectWithAlignedCameraFreeze(state.activeStrokeCameraFreeze, ev.clientX, ev.clientY)
    : state.cameraFreeze
      ? projectWithCameraFreeze(state.cameraFreeze, ev.clientX, ev.clientY)
      : cb.screenToWorld(ev.clientX, ev.clientY);
  if (appendSampledStrokePoint(state.activeStroke, raw.x, raw.y)) {
    cb.scheduleDraftSync();
  }
}

export function handleSketchPointerUp(
  state: SketchFreehandState,
  ev: SketchPointerEventLike,
  cb: SketchPointerCallbacks,
): void {
  if (!state.drawing) return;
  if (!shouldAcceptSketchPointer(ev, state.touchFreehandActive)) return;
  if (!matchesActiveStrokePointer(state, ev) || !isPrimarySketchStrokeButton(ev)) return;
  cb.flushDraftSyncNow();
  state.drawing = false;
  state.activeStrokePointerId = null;
  state.activeStrokeCameraFreeze = null;
  if (state.activeStroke.length < 2) {
    state.activeStroke = [];
    if (state.completedStrokes.length === 0) state.cameraFreeze = null;
    cb.resumeOrCommitPendingStrokes();
    return;
  }
  state.completedStrokes.push(state.activeStroke);
  state.activeStroke = [];
  const recognition = recognizeSketchStrokes(state.completedStrokes);
  if (!recognition) {
    state.completedStrokes = [];
    state.cameraFreeze = null;
    cb.onPlaySfx?.('chalk_erase');
    cb.resumeOrCommitPendingStrokes();
    return;
  }
  if (
    state.completedStrokes.length >= 2 ||
    isSketchConstructKind(recognition.kind) ||
    !cb.isFreehandDrawArmed()
  ) {
    cb.commitCurrentFreehand();
    return;
  }
  const windowMs = resolveSecondStrokeWindowMs(state.touchFreehandActive);
  state.activeSecondStrokeWindowMs = windowMs;
  cb.startSecondStrokeTimer(windowMs);
  cb.syncFreehandDraft();
}

export function handleSketchPointerCancel(
  state: SketchFreehandState,
  ev: SketchPointerEventLike,
  cb: SketchPointerCallbacks,
): void {
  if (!state.drawing || !matchesActiveStrokePointer(state, ev)) return;
  cb.cancelDraftBatcher();
  state.drawing = false;
  state.activeStrokePointerId = null;
  state.activeStrokeCameraFreeze = null;
  state.activeStroke = [];
  if (state.completedStrokes.length === 0) state.cameraFreeze = null;
  cb.resumeOrCommitPendingStrokes();
}

export interface SketchKeyCallbacks {
  readonly isEnabled: () => boolean;
  readonly isDrawTriggerCode: (code: string) => boolean;
  readonly isFreehandDrawArmed: () => boolean;
  readonly hasActiveFreehandState: () => boolean;
  readonly advanceSwatch: () => void;
  readonly cancelDraftBatcher: () => void;
  readonly syncFreehandDraft: () => void;
  readonly commitCurrentFreehand: () => void;
  readonly cancelDraft: (playEraseSfx: boolean) => void;
  readonly clearActiveDraft: () => void;
  readonly onSuppressMouseAttack: (suppressed: boolean) => void;
  readonly onPlaySfx?: (id: 'chalk_draw' | 'chalk_peel' | 'chalk_erase') => void;
}

export function handleSketchKeyDown(
  state: SketchFreehandState,
  heldTriggerCodes: Set<string>,
  ev: KeyboardEvent,
  cb: SketchKeyCallbacks,
): void {
  if (META_KEY_CODES.has(ev.code)) {
    if (cb.hasActiveFreehandState()) cb.cancelDraft(false);
    return;
  }
  if (!cb.isEnabled()) return;
  if (
    ev.defaultPrevented ||
    ev.isComposing ||
    ev.metaKey ||
    ev.ctrlKey ||
    ev.altKey ||
    isGameUiTarget(ev.target)
  )
    return;
  if (ev.repeat) {
    if (cb.isDrawTriggerCode(ev.code)) ev.preventDefault();
    return;
  }
  if (ev.code === 'KeyB') {
    cb.advanceSwatch();
    cb.onPlaySfx?.('chalk_draw');
    if (cb.isFreehandDrawArmed() || state.completedStrokes.length > 0) {
      cb.cancelDraftBatcher();
      cb.syncFreehandDraft();
    }
    return;
  }
  if (ev.code === 'Escape' && (cb.isFreehandDrawArmed() || state.completedStrokes.length > 0)) {
    ev.preventDefault();
    cb.cancelDraft(true);
    return;
  }
  if (cb.isDrawTriggerCode(ev.code)) {
    ev.preventDefault();
    const wasArmed = cb.isFreehandDrawArmed();
    heldTriggerCodes.add(ev.code);
    if (!wasArmed) {
      cb.onSuppressMouseAttack(true);
      cb.syncFreehandDraft();
    }
  }
}

export function handleSketchKeyUp(
  state: SketchFreehandState,
  heldTriggerCodes: Set<string>,
  ev: KeyboardEvent,
  cb: SketchKeyCallbacks,
): void {
  if (META_KEY_CODES.has(ev.code)) {
    if (cb.hasActiveFreehandState()) cb.cancelDraft(false);
    return;
  }
  if (!heldTriggerCodes.delete(ev.code) || cb.isFreehandDrawArmed()) return;
  cb.onSuppressMouseAttack(false);
  if (state.drawing || state.completedStrokes.length > 0) {
    cb.commitCurrentFreehand();
  } else {
    cb.cancelDraftBatcher();
    cb.clearActiveDraft();
  }
}

export function nextChalkSwatchIndex(index: number): number {
  return (index + 1) % CHALK_PALETTE.length;
}
