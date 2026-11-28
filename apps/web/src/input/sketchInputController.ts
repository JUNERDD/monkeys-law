import { CHALK_PALETTE, clamp } from '@monkeys-law/shared';
import type {
  BlastZone,
  GamePhase,
  PackedPlatform,
  PackedPlayer,
  SketchCommitPayload,
  SketchPoint,
} from '@monkeys-law/shared';
import { setActiveSketchDraft } from '../render/sketch/sketchStore.js';
import type { SketchGamepadLatchMask } from './gamepad.js';
import {
  createSketchGamepadWheelState,
  pollSketchGamepadWheel,
  resetSketchGamepadWheelState,
} from './sketchGamepadWheel.js';
import type { PollSketchWheelDeps } from './sketchGamepadWheel.js';
import {
  SketchDraftRafBatcher,
  bindSketchDomListeners,
  buildFreehandSketchDraft,
  prepareFreehandCommitStrokes,
  resolveWindowDocument,
} from './sketchInputHelpers.js';
import {
  buildSanitizedTouchWheelCommit,
  createSketchFreehandState,
  handleSketchKeyDown,
  handleSketchKeyUp,
  handleSketchPointerCancel,
  handleSketchPointerDown,
  handleSketchPointerMove,
  handleSketchPointerUp,
  nextChalkSwatchIndex,
  resetSketchFreehandState,
} from './sketchTouchBridge.js';
import type {
  SketchKeyCallbacks,
  SketchPointerCallbacks,
  SketchPointerEventLike,
  TouchWheelPresetInput,
} from './sketchTouchBridge.js';

export type { SketchPointerEventLike, TouchWheelPresetInput };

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

export class SketchInputController {
  private readonly options: SketchInputControllerOptions;
  private readonly wheelState = createSketchGamepadWheelState();
  private readonly wheelDeps: PollSketchWheelDeps;
  private readonly heldTriggerCodes = new Set<string>();
  private readonly anchorScratch = { x: 0, y: 0 };
  private readonly draftBatcher: SketchDraftRafBatcher;
  private readonly freehand = createSketchFreehandState();
  private readonly pointerCb: SketchPointerCallbacks;
  private readonly keyCb: SketchKeyCallbacks;

  private targetWindow: Window | null = null;
  private targetDocument: Document | null = null;
  private canvasEl: HTMLElement | null = null;
  private boundPointerEvents = false;
  private swatchIndex = 0;
  private secondStrokeTimer: ReturnType<typeof setTimeout> | null = null;
  private secondStrokeDeadlineMs = 0;
  private hasConnectedGamepad: boolean | null = null;

  constructor(options: SketchInputControllerOptions) {
    this.options = options;
    this.draftBatcher = new SketchDraftRafBatcher(() => this.syncFreehandDraft());
    const advanceSwatch = () => {
      this.swatchIndex = nextChalkSwatchIndex(this.swatchIndex);
    };
    const sfxOpt = options.onPlaySfx ? { onPlaySfx: options.onPlaySfx } : {};
    this.wheelDeps = {
      isEnabled: options.isEnabled,
      state: this.wheelState,
      getSwatchIndex: () => this.swatchIndex,
      advanceSwatch,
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
    this.pointerCb = {
      isEnabled: options.isEnabled,
      isFreehandDrawArmed: () => this.isFreehandDrawArmed(),
      hasSecondStrokeTimer: () => this.secondStrokeTimer !== null,
      clearSecondStrokeTimer: () => this.clearSecondStrokeTimer(),
      startSecondStrokeTimer: (ms) => this.startSecondStrokeTimer(ms),
      screenToWorld: options.screenToWorld,
      scheduleDraftSync: () => this.draftBatcher.schedule(),
      flushDraftSyncNow: () => this.draftBatcher.flushNow(),
      cancelDraftBatcher: () => this.draftBatcher.cancel(),
      syncFreehandDraft: () => this.syncFreehandDraft(),
      commitCurrentFreehand: () => this.commitCurrentFreehand(),
      cancelDraft: (playSfx) => this.cancelDraft(playSfx),
      ...sfxOpt,
    };
    this.keyCb = {
      isEnabled: options.isEnabled,
      isDrawTriggerCode: (code) => this.isDrawTriggerCode(code),
      isFreehandDrawArmed: () => this.isFreehandDrawArmed(),
      hasActiveFreehandState: () => this.hasActiveFreehandState(),
      advanceSwatch,
      cancelDraftBatcher: () => this.draftBatcher.cancel(),
      syncFreehandDraft: () => this.syncFreehandDraft(),
      commitCurrentFreehand: () => this.commitCurrentFreehand(),
      cancelDraft: (playSfx) => this.cancelDraft(playSfx),
      clearActiveDraft: () => setActiveSketchDraft(null),
      onSuppressMouseAttack: options.onSuppressMouseAttack,
      ...sfxOpt,
    };
  }

  getSelectedColor(): string {
    return (CHALK_PALETTE[this.swatchIndex] ?? CHALK_PALETTE[0]!).color;
  }

  isTouchFreehandActive(): boolean {
    return this.freehand.touchFreehandActive;
  }

  setTouchFreehandActive(active: boolean): void {
    if (active === this.freehand.touchFreehandActive) return;
    if (active) {
      if (!this.options.isEnabled()) return;
      this.freehand.touchFreehandActive = true;
      this.options.onSuppressMouseAttack(true);
      this.syncFreehandDraft();
      return;
    }
    this.freehand.touchFreehandActive = false;
    if (this.heldTriggerCodes.size === 0) this.options.onSuppressMouseAttack(false);
    if (this.freehand.drawing || this.freehand.completedStrokes.length > 0) {
      this.commitCurrentFreehand();
    } else {
      this.draftBatcher.cancel();
      this.syncFreehandDraft();
    }
  }

  submitTouchWheelPreset(preset: TouchWheelPresetInput): boolean {
    if (!this.options.isEnabled()) return false;
    this.cancelDraft(false);
    this.options.onCommitSketch(buildSanitizedTouchWheelCommit(preset, this.getSelectedColor()));
    return true;
  }

  cancelTouchSketch(playEraseSfx = false): void {
    this.cancelDraft(playEraseSfx);
  }

  attach(win: Window, canvas: HTMLElement | null): void {
    this.detach();
    this.targetWindow = win;
    this.targetDocument = resolveWindowDocument(win);
    this.canvasEl = canvas;
    this.hasConnectedGamepad = null;
    this.draftBatcher.setWindow(win);
    this.boundPointerEvents = bindSketchDomListeners(win, this.targetDocument, canvas, this, true);
  }

  detach(): void {
    this.cancelDraft(false);
    if (this.targetWindow) {
      bindSketchDomListeners(
        this.targetWindow,
        this.targetDocument,
        this.canvasEl,
        this,
        false,
        this.boundPointerEvents,
      );
      this.targetWindow = null;
      this.targetDocument = null;
      this.canvasEl = null;
    }
    this.boundPointerEvents = false;
    this.draftBatcher.setWindow(null);
    this.hasConnectedGamepad = null;
  }

  private isDrawTriggerCode(code: string): boolean {
    return code === 'KeyV' || (code === 'Tab' && this.options.getActivePhase() === 'ROUND_ACTIVE');
  }

  private isFreehandDrawArmed(): boolean {
    return this.heldTriggerCodes.size > 0 || this.freehand.touchFreehandActive;
  }

  private hasActiveFreehandState(): boolean {
    return (
      this.isFreehandDrawArmed() ||
      this.freehand.drawing ||
      this.freehand.completedStrokes.length > 0
    );
  }

  private clearSecondStrokeTimer(): void {
    if (this.secondStrokeTimer !== null) clearTimeout(this.secondStrokeTimer);
    this.secondStrokeTimer = null;
    this.secondStrokeDeadlineMs = 0;
  }

  private startSecondStrokeTimer(windowMs: number): void {
    this.secondStrokeDeadlineMs = Date.now() + windowMs;
    this.secondStrokeTimer = setTimeout(() => {
      this.secondStrokeTimer = null;
      if (this.freehand.completedStrokes.length > 0 && !this.freehand.drawing) {
        this.commitCurrentFreehand();
      }
    }, windowMs);
  }

  private getCurrentStrokes(): SketchPoint[][] {
    return this.freehand.activeStroke.length >= 2
      ? [...this.freehand.completedStrokes, this.freehand.activeStroke]
      : [...this.freehand.completedStrokes];
  }

  private syncFreehandDraft(): void {
    const strokes = this.getCurrentStrokes();
    if (!this.isFreehandDrawArmed() && strokes.length === 0) {
      setActiveSketchDraft(null);
      return;
    }
    const awaitingSecondStroke = this.secondStrokeTimer !== null;
    const windowMs = this.freehand.activeSecondStrokeWindowMs;
    const secondStrokeTimeLeftRatio = awaitingSecondStroke
      ? clamp((this.secondStrokeDeadlineMs - Date.now()) / windowMs, 0, 1)
      : 0;
    setActiveSketchDraft(
      buildFreehandSketchDraft({
        strokes,
        swatchIndex: this.swatchIndex,
        localPlayer: this.options.getLocalPlayer(),
        platforms: this.options.getStagePlatforms(),
        blastZone: this.options.getBlastZone?.() ?? null,
        awaitingSecondStroke,
        secondStrokeTimeLeftRatio,
        anchorScratch: this.anchorScratch,
      }),
    );
  }

  private commitCurrentFreehand(): void {
    this.clearSecondStrokeTimer();
    this.draftBatcher.cancel();
    const strokes = this.getCurrentStrokes();
    this.freehand.completedStrokes = [];
    this.freehand.activeStroke = [];
    this.freehand.drawing = false;
    this.freehand.activeStrokePointerId = null;
    if (strokes.length > 0) {
      const simplified = prepareFreehandCommitStrokes(strokes);
      if (simplified) {
        this.options.onCommitSketch({ strokes: simplified, color: this.getSelectedColor() });
      } else {
        this.options.onPlaySfx?.('chalk_erase');
      }
    }
    this.syncFreehandDraft();
  }

  cancelDraft(playEraseSfx = true): void {
    const wasWheelOpen = this.wheelState.open;
    const hadAnything =
      this.hasActiveFreehandState() || this.freehand.activeStroke.length > 0 || wasWheelOpen;
    this.clearSecondStrokeTimer();
    this.draftBatcher.cancel();
    this.heldTriggerCodes.clear();
    resetSketchFreehandState(this.freehand);
    resetSketchGamepadWheelState(this.wheelState);
    this.options.onSuppressMouseAttack(false);
    if (wasWheelOpen) this.options.onSuppressGamepadWheel?.(false);
    setActiveSketchDraft(null);
    if (hadAnything && playEraseSfx) this.options.onPlaySfx?.('chalk_erase');
  }

  handleKeyDown = (ev: KeyboardEvent): void =>
    handleSketchKeyDown(this.freehand, this.heldTriggerCodes, ev, this.keyCb);
  handleKeyUp = (ev: KeyboardEvent): void =>
    handleSketchKeyUp(this.freehand, this.heldTriggerCodes, ev, this.keyCb);
  handlePointerDown = (ev: SketchPointerEventLike): void =>
    handleSketchPointerDown(this.freehand, ev, this.pointerCb);
  handlePointerMove = (ev: SketchPointerEventLike): void =>
    handleSketchPointerMove(this.freehand, ev, this.pointerCb);
  handlePointerUp = (ev: SketchPointerEventLike): void =>
    handleSketchPointerUp(this.freehand, ev, this.pointerCb);
  handlePointerCancel = (ev: SketchPointerEventLike): void =>
    handleSketchPointerCancel(this.freehand, ev, this.pointerCb);
  handleMouseDown = (ev: MouseEvent): void => this.handlePointerDown(ev);
  handleMouseMove = (ev: MouseEvent): void => this.handlePointerMove(ev);
  handleMouseUp = (ev: MouseEvent): void => this.handlePointerUp(ev);
  handleBlur = (): void => this.cancelDraft(false);

  handleVisibilityChange = (): void => {
    const doc = this.targetDocument ?? resolveWindowDocument(this.targetWindow);
    if (doc?.hidden || doc?.visibilityState === 'hidden') this.cancelDraft(false);
  };

  handleGamepadConnected = (): void => {
    this.hasConnectedGamepad = true;
  };

  handleGamepadDisconnected = (): void => {
    this.hasConnectedGamepad = null;
  };

  tickGamepad(): void {
    const usePresenceGate = !this.options.getGamepads && this.targetWindow !== null;
    if (usePresenceGate && this.hasConnectedGamepad === false) {
      if (this.wheelState.open) {
        resetSketchGamepadWheelState(this.wheelState);
        this.options.onSuppressGamepadWheel?.(false);
        setActiveSketchDraft(null);
      }
      return;
    }
    const foundPad = pollSketchGamepadWheel(this.wheelDeps);
    if (usePresenceGate) this.hasConnectedGamepad = foundPad;
  }
}
