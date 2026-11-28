import { SKETCH_KINDS } from '@monkeys-law/shared';
import type {
  BlastZone,
  GamePhase,
  PackedPlatform,
  PackedPlayer,
  SketchCommitPayload,
  SketchPoint,
} from '@monkeys-law/shared';
import { setActiveSketchDraft } from '../render/sketch/sketchStore.js';
import type { ActiveGamepadWheelDraft } from '../render/sketch/sketchStore.js';
import type { SketchGamepadLatchMask } from './gamepad.js';
import { translateFrozenStrokesForPlayer } from './sketchCameraFreeze.js';
import type { PollSketchWheelDeps, SketchGamepadWheelState } from './sketchGamepadWheel.js';
import { buildFreehandSketchDraft, prepareFreehandCommitStrokes } from './sketchInputHelpers.js';
import type {
  MutableWorldPoint,
  SecondStrokeWindowTimer,
  SketchDraftRafBatcher,
} from './sketchInputHelpers.js';
import type {
  SketchFreehandState,
  SketchKeyCallbacks,
  SketchPointerCallbacks,
} from './sketchTouchBridge.js';
import { buildWheelDraftPreview } from './sketchWheelHelpers.js';
import type { TouchWheelPresetInput } from './sketchWheelHelpers.js';

export interface SecondStrokeCountdown {
  readonly awaiting: boolean;
  readonly timeLeftRatio: number;
  readonly remainingMs: number;
  readonly windowMs: number;
}

export interface SketchInputControllerOptions {
  readonly isEnabled: () => boolean;
  readonly getActivePhase: () => GamePhase;
  readonly getLocalPlayer: () => PackedPlayer | null;
  readonly getStagePlatforms: () => readonly PackedPlatform[];
  readonly getBlastZone?: () => BlastZone | null;
  readonly screenToWorld: (screenX: number, screenY: number) => SketchPoint;
  readonly onCommitSketch: (payload: SketchCommitPayload) => void;
  readonly onSuppressMouseAttack: (suppressed: boolean) => void;
  readonly onSuppressGamepadWheel?: (open: boolean, heldButtons?: SketchGamepadLatchMask) => void;
  readonly onPlaySfx?: (id: 'chalk_draw' | 'chalk_peel' | 'chalk_erase') => void;
  readonly getGamepads?: () => ArrayLike<Gamepad | null>;
}

export interface SketchControllerWiringHost {
  readonly wheelState: SketchGamepadWheelState;
  readonly draftBatcher: SketchDraftRafBatcher;
  readonly secondStrokeWindow: SecondStrokeWindowTimer;
  readonly getSwatchIndex: () => number;
  readonly advanceSwatch: () => void;
  readonly isDrawTriggerCode: (code: string) => boolean;
  readonly isFreehandDrawArmed: () => boolean;
  readonly hasActiveFreehandState: () => boolean;
  readonly resumeOrCommitPendingStrokes: () => void;
  readonly syncFreehandDraft: () => void;
  readonly commitCurrentFreehand: () => void;
  readonly cancelDraft: (playEraseSfx: boolean) => void;
}

export function createSketchControllerCallbacks(
  options: SketchInputControllerOptions,
  host: SketchControllerWiringHost,
): {
  readonly wheelDeps: PollSketchWheelDeps;
  readonly pointerCb: SketchPointerCallbacks;
  readonly keyCb: SketchKeyCallbacks;
} {
  const sfxOpt = options.onPlaySfx ? { onPlaySfx: options.onPlaySfx } : {};
  const wheelDeps: PollSketchWheelDeps = {
    isEnabled: options.isEnabled,
    state: host.wheelState,
    getSwatchIndex: host.getSwatchIndex,
    advanceSwatch: host.advanceSwatch,
    getLocalPlayer: options.getLocalPlayer,
    getStagePlatforms: options.getStagePlatforms,
    onCommitSketch: options.onCommitSketch,
    ...(options.getBlastZone ? { getBlastZone: options.getBlastZone } : {}),
    ...(options.onSuppressGamepadWheel
      ? { onSuppressGamepadWheel: options.onSuppressGamepadWheel }
      : {}),
    ...(options.getGamepads ? { getGamepads: options.getGamepads } : {}),
    ...sfxOpt,
  };
  const pointerCb: SketchPointerCallbacks = {
    isEnabled: options.isEnabled,
    isFreehandDrawArmed: host.isFreehandDrawArmed,
    hasSecondStrokeTimer: () => host.secondStrokeWindow.isArmed(),
    pauseSecondStrokeTimer: () => host.secondStrokeWindow.pause(),
    startSecondStrokeTimer: (ms) => host.secondStrokeWindow.start(ms),
    resumeOrCommitPendingStrokes: host.resumeOrCommitPendingStrokes,
    getLocalPlayer: options.getLocalPlayer,
    ...(options.getBlastZone ? { getBlastZone: options.getBlastZone } : {}),
    screenToWorld: options.screenToWorld,
    scheduleDraftSync: () => host.draftBatcher.schedule(),
    flushDraftSyncNow: () => host.draftBatcher.flushNow(),
    cancelDraftBatcher: () => host.draftBatcher.cancel(),
    syncFreehandDraft: host.syncFreehandDraft,
    commitCurrentFreehand: host.commitCurrentFreehand,
    cancelDraft: host.cancelDraft,
    ...sfxOpt,
  };
  const keyCb: SketchKeyCallbacks = {
    isEnabled: options.isEnabled,
    isDrawTriggerCode: host.isDrawTriggerCode,
    isFreehandDrawArmed: host.isFreehandDrawArmed,
    hasActiveFreehandState: host.hasActiveFreehandState,
    advanceSwatch: host.advanceSwatch,
    cancelDraftBatcher: () => host.draftBatcher.cancel(),
    syncFreehandDraft: host.syncFreehandDraft,
    commitCurrentFreehand: host.commitCurrentFreehand,
    cancelDraft: host.cancelDraft,
    clearActiveDraft: () => setActiveSketchDraft(null),
    onSuppressMouseAttack: options.onSuppressMouseAttack,
    ...sfxOpt,
  };
  return { wheelDeps, pointerCb, keyCb };
}

export function getActiveFreehandStrokes(freehand: SketchFreehandState): SketchPoint[][] {
  return freehand.activeStroke.length >= 2
    ? [...freehand.completedStrokes, freehand.activeStroke]
    : [...freehand.completedStrokes];
}

export interface SyncFreehandDraftParams {
  readonly freehand: SketchFreehandState;
  readonly isFreehandDrawArmed: boolean;
  readonly swatchIndex: number;
  readonly localPlayer: PackedPlayer | null;
  readonly platforms: readonly PackedPlatform[];
  readonly blastZone: BlastZone | null;
  readonly secondStrokeWindow: SecondStrokeWindowTimer;
  readonly anchorScratch: MutableWorldPoint;
}

/** Syncs the live freehand overlay draft, applying frozen-camera player translation when active. */
export function syncFreehandOverlayDraft(params: SyncFreehandDraftParams): void {
  const rawStrokes = getActiveFreehandStrokes(params.freehand);
  if (!params.isFreehandDrawArmed && rawStrokes.length === 0) {
    setActiveSketchDraft(null);
    return;
  }
  const strokes =
    params.freehand.cameraFreeze && rawStrokes.length > 0
      ? translateFrozenStrokesForPlayer(
          rawStrokes,
          params.freehand.cameraFreeze,
          params.localPlayer,
          params.blastZone,
        )
      : rawStrokes;
  setActiveSketchDraft(
    buildFreehandSketchDraft({
      strokes,
      swatchIndex: params.swatchIndex,
      localPlayer: params.localPlayer,
      platforms: params.platforms,
      blastZone: params.blastZone,
      awaitingSecondStroke: params.secondStrokeWindow.isArmed(),
      secondStrokeTimeLeftRatio: params.secondStrokeWindow.getTimeLeftRatio(),
      anchorScratch: params.anchorScratch,
    }),
  );
}

export interface CommitFreehandParams {
  readonly freehand: SketchFreehandState;
  readonly color: string;
  readonly localPlayer: PackedPlayer | null;
  readonly blastZone: BlastZone | null;
  readonly onCommitSketch: (payload: SketchCommitPayload) => void;
  readonly onPlayEraseSfx?: () => void;
}

/** Commits collected strokes, translating frozen touch strokes relative to the current player within 440px. */
export function commitCollectedFreehandStrokes(params: CommitFreehandParams): void {
  const strokes = getActiveFreehandStrokes(params.freehand);
  const freeze = params.freehand.cameraFreeze;
  params.freehand.cameraFreeze = null;
  params.freehand.activeStrokeCameraFreeze = null;
  params.freehand.completedStrokes = [];
  params.freehand.activeStroke = [];
  params.freehand.drawing = false;
  params.freehand.activeStrokePointerId = null;
  if (strokes.length === 0) return;

  let simplified = prepareFreehandCommitStrokes(strokes);
  if (simplified && freeze) {
    simplified = translateFrozenStrokesForPlayer(
      simplified,
      freeze,
      params.localPlayer,
      params.blastZone,
    );
  }
  if (simplified) {
    params.onCommitSketch({ strokes: simplified, color: params.color });
  } else {
    params.onPlayEraseSfx?.();
  }
}

export interface BuildTouchWheelPreviewParams {
  readonly preset: TouchWheelPresetInput;
  readonly swatchIndex: number;
  readonly localPlayer: PackedPlayer | null;
  readonly platforms: readonly PackedPlatform[];
  readonly blastZone: BlastZone | null;
  readonly anchorScratch: MutableWorldPoint;
}

/** Builds and activates a world-space ghost preview draft with `hideWorldWheel: true`. */
export function activateTouchWheelPreview(
  params: BuildTouchWheelPreviewParams,
): ActiveGamepadWheelDraft {
  const { preset } = params;
  const selectedIndex = Math.max(0, SKETCH_KINDS.indexOf(preset.kind));
  const draft = buildWheelDraftPreview({
    selectedIndex,
    kind: preset.kind,
    attachment: preset.attachment ?? 'none',
    sizeRatio: preset.sizeRatio ?? 0.52,
    angleRad: preset.angleRad ?? 0,
    ...(preset.offsetX !== undefined ? { offsetX: preset.offsetX } : {}),
    ...(preset.offsetY !== undefined ? { offsetY: preset.offsetY } : {}),
    swatchIndex: params.swatchIndex,
    ...(preset.color ? { preferredColor: preset.color } : {}),
    localPlayer: params.localPlayer,
    platforms: params.platforms,
    blastZone: params.blastZone,
    anchorScratch: params.anchorScratch,
    hideWorldWheel: true,
  });
  setActiveSketchDraft(draft);
  return draft;
}
