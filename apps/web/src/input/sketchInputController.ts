import { CHALK_PALETTE } from '@monkeys-law/shared';
import { setActiveSketchDraft } from '../render/sketch/sketchStore.js';
import type { ActiveGamepadWheelDraft } from '../render/sketch/sketchStore.js';
import {
  activateTouchWheelPreview,
  commitCollectedFreehandStrokes,
  createSketchControllerCallbacks,
  syncFreehandOverlayDraft,
} from './sketchControllerGlue.js';
import type {
  SecondStrokeCountdown,
  SketchInputControllerOptions,
} from './sketchControllerGlue.js';
import {
  createSketchGamepadWheelState,
  pollSketchGamepadWheel,
  resetSketchGamepadWheelState,
} from './sketchGamepadWheel.js';
import type { PollSketchWheelDeps } from './sketchGamepadWheel.js';
import {
  SecondStrokeWindowTimer,
  SketchDraftRafBatcher,
  bindSketchDomListeners,
  resolveWindowDocument,
} from './sketchInputHelpers.js';
import { TouchSketchEventBus } from './sketchTimers.js';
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

export type {
  SecondStrokeCountdown,
  SketchInputControllerOptions,
  SketchPointerEventLike,
  TouchWheelPresetInput,
};

export class SketchInputController {
  private readonly options: SketchInputControllerOptions;
  private readonly wheelState = createSketchGamepadWheelState();
  private readonly wheelDeps: PollSketchWheelDeps;
  private readonly heldTriggerCodes = new Set<string>();
  private readonly anchorScratch = { x: 0, y: 0 };
  private readonly draftBatcher: SketchDraftRafBatcher;
  private readonly secondStrokeWindow: SecondStrokeWindowTimer;
  private readonly freehand = createSketchFreehandState();
  private readonly touchBus = new TouchSketchEventBus();
  private readonly pointerCb: SketchPointerCallbacks;
  private readonly keyCb: SketchKeyCallbacks;

  private targetWindow: Window | null = null;
  private targetDocument: Document | null = null;
  private canvasEl: HTMLElement | null = null;
  private boundPointerEvents = false;
  private swatchIndex = 0;
  private touchWheelPreviewActive = false;
  private hasConnectedGamepad: boolean | null = null;

  constructor(options: SketchInputControllerOptions) {
    this.options = options;
    this.draftBatcher = new SketchDraftRafBatcher(() => this.syncFreehandDraft());
    this.secondStrokeWindow = new SecondStrokeWindowTimer(() => {
      if (this.freehand.completedStrokes.length > 0 && !this.freehand.drawing) {
        this.commitCurrentFreehand();
      }
    });
    const wired = createSketchControllerCallbacks(options, {
      wheelState: this.wheelState,
      draftBatcher: this.draftBatcher,
      secondStrokeWindow: this.secondStrokeWindow,
      getSwatchIndex: () => this.swatchIndex,
      advanceSwatch: () => {
        this.swatchIndex = nextChalkSwatchIndex(this.swatchIndex);
      },
      isDrawTriggerCode: (code) => this.isDrawTriggerCode(code),
      isFreehandDrawArmed: () => this.isFreehandDrawArmed(),
      hasActiveFreehandState: () => this.hasActiveFreehandState(),
      resumeOrCommitPendingStrokes: () => this.resumeOrCommitPendingStrokes(),
      syncFreehandDraft: () => this.syncFreehandDraft(),
      commitCurrentFreehand: () => this.commitCurrentFreehand(),
      cancelDraft: (playSfx) => this.cancelDraft(playSfx),
    });
    this.wheelDeps = wired.wheelDeps;
    this.pointerCb = wired.pointerCb;
    this.keyCb = wired.keyCb;
  }

  getSelectedColor(): string {
    return (CHALK_PALETTE[this.swatchIndex] ?? CHALK_PALETTE[0]!).color;
  }
  getSelectedSwatchIndex(): number {
    return this.swatchIndex;
  }
  cycleSelectedColor(): string {
    this.swatchIndex = nextChalkSwatchIndex(this.swatchIndex);
    this.options.onPlaySfx?.('chalk_draw');
    if (this.isFreehandDrawArmed() || this.freehand.completedStrokes.length > 0) {
      this.draftBatcher.cancel();
      this.syncFreehandDraft();
    }
    return this.getSelectedColor();
  }
  isTouchFreehandActive(): boolean {
    return this.freehand.touchFreehandActive;
  }

  setTouchFreehandActive(active: boolean): void {
    if (active === this.freehand.touchFreehandActive) return;
    if (active) {
      if (!this.options.isEnabled()) return;
      this.touchWheelPreviewActive = false;
      this.freehand.touchFreehandActive = true;
      this.options.onSuppressMouseAttack(true);
      this.syncFreehandDraft();
      this.touchBus.emitState(true);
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
    this.touchBus.emitState(false);
  }

  previewTouchWheelPreset(preset: TouchWheelPresetInput): ActiveGamepadWheelDraft | null {
    if (!this.options.isEnabled()) return null;
    this.touchWheelPreviewActive = true;
    return activateTouchWheelPreview({
      preset,
      swatchIndex: this.swatchIndex,
      localPlayer: this.options.getLocalPlayer(),
      platforms: this.options.getStagePlatforms(),
      blastZone: this.options.getBlastZone?.() ?? null,
      anchorScratch: this.anchorScratch,
    });
  }
  clearTouchWheelPreview(): void {
    if (!this.touchWheelPreviewActive) return;
    this.touchWheelPreviewActive = false;
    setActiveSketchDraft(null);
  }
  submitTouchWheelPreset(preset: TouchWheelPresetInput): boolean {
    if (!this.options.isEnabled()) return false;
    this.cancelDraft(false);
    this.options.onCommitSketch(buildSanitizedTouchWheelCommit(preset, this.getSelectedColor()));
    return true;
  }
  commitTouchFreehandNow(): boolean {
    if (!this.freehand.drawing && this.freehand.completedStrokes.length === 0) return false;
    this.commitCurrentFreehand();
    return true;
  }
  getSecondStrokeCountdown(nowMs = Date.now()): SecondStrokeCountdown {
    return {
      awaiting: this.secondStrokeWindow.isArmed(),
      timeLeftRatio: this.secondStrokeWindow.getTimeLeftRatio(nowMs),
      remainingMs: this.secondStrokeWindow.getRemainingMs(nowMs),
      windowMs: this.secondStrokeWindow.getWindowMs(),
    };
  }
  cancelTouchSketch(playEraseSfx = false): void {
    this.cancelDraft(playEraseSfx);
  }
  interruptTouchSketch(): void {
    if (
      this.freehand.touchFreehandActive ||
      this.touchWheelPreviewActive ||
      this.freehand.drawing ||
      this.freehand.completedStrokes.length > 0
    ) {
      this.cancelTouchSketch(false);
    }
    this.touchBus.emitInterrupt();
  }
  subscribeTouchState(listener: (freehandActive: boolean) => void): () => void {
    return this.touchBus.subscribeState(listener);
  }
  subscribeTouchInterrupt(listener: () => void): () => void {
    return this.touchBus.subscribeInterrupt(listener);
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
  private resumeOrCommitPendingStrokes(): void {
    if (this.freehand.completedStrokes.length === 0) {
      this.secondStrokeWindow.clear();
      this.syncFreehandDraft();
      return;
    }
    if (this.secondStrokeWindow.resume()) {
      this.syncFreehandDraft();
      return;
    }
    this.commitCurrentFreehand();
  }
  private syncFreehandDraft(): void {
    syncFreehandOverlayDraft({
      freehand: this.freehand,
      isFreehandDrawArmed: this.isFreehandDrawArmed(),
      swatchIndex: this.swatchIndex,
      localPlayer: this.options.getLocalPlayer(),
      platforms: this.options.getStagePlatforms(),
      blastZone: this.options.getBlastZone?.() ?? null,
      secondStrokeWindow: this.secondStrokeWindow,
      anchorScratch: this.anchorScratch,
    });
  }
  private commitCurrentFreehand(): void {
    this.secondStrokeWindow.clear();
    this.draftBatcher.cancel();
    commitCollectedFreehandStrokes({
      freehand: this.freehand,
      color: this.getSelectedColor(),
      localPlayer: this.options.getLocalPlayer(),
      blastZone: this.options.getBlastZone?.() ?? null,
      onCommitSketch: this.options.onCommitSketch,
      ...(this.options.onPlaySfx
        ? { onPlayEraseSfx: () => this.options.onPlaySfx?.('chalk_erase') }
        : {}),
    });
    this.syncFreehandDraft();
  }

  cancelDraft(playEraseSfx = true): void {
    const wasWheelOpen = this.wheelState.open;
    const wasTouchFreehand = this.freehand.touchFreehandActive;
    const hadAnything =
      this.hasActiveFreehandState() ||
      this.freehand.activeStroke.length > 0 ||
      wasWheelOpen ||
      this.touchWheelPreviewActive;
    this.secondStrokeWindow.clear();
    this.draftBatcher.cancel();
    this.heldTriggerCodes.clear();
    this.touchWheelPreviewActive = false;
    resetSketchFreehandState(this.freehand);
    resetSketchGamepadWheelState(this.wheelState);
    this.options.onSuppressMouseAttack(false);
    if (wasWheelOpen) this.options.onSuppressGamepadWheel?.(false);
    setActiveSketchDraft(null);
    if (wasTouchFreehand) this.touchBus.emitState(false);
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
    if (this.wheelState.open) this.touchWheelPreviewActive = false;
    if (usePresenceGate) this.hasConnectedGamepad = foundPad;
  }
}
