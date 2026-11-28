import {
  CHALK_PALETTE,
  clamp,
  isSketchConstructKind,
  recognizeSketchStrokes,
} from '@monkeys-law/shared';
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
import { META_KEY_CODES, isEditableElement } from './keyBindings.js';
import {
  createSketchGamepadWheelState,
  pollSketchGamepadWheel,
  resetSketchGamepadWheelState,
} from './sketchGamepadWheel.js';
import type { PollSketchWheelDeps } from './sketchGamepadWheel.js';
import {
  SketchDraftRafBatcher,
  appendSampledStrokePoint,
  bindSketchDomListeners,
  buildFreehandSketchDraft,
  clampSketchPoint,
  prepareFreehandCommitStrokes,
  resolveWindowDocument,
} from './sketchInputHelpers.js';

const SECOND_STROKE_WINDOW_MS = 420;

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

  private targetWindow: Window | null = null;
  private targetDocument: Document | null = null;
  private canvasEl: HTMLElement | null = null;

  private swatchIndex = 0;
  private mouseDrawing = false;
  private completedStrokes: SketchPoint[][] = [];
  private activeStroke: SketchPoint[] = [];
  private secondStrokeTimer: ReturnType<typeof setTimeout> | null = null;
  private secondStrokeDeadlineMs = 0;
  private hasConnectedGamepad: boolean | null = null;

  constructor(options: SketchInputControllerOptions) {
    this.options = options;
    this.draftBatcher = new SketchDraftRafBatcher(() => this.syncFreehandDraft());
    this.wheelDeps = {
      isEnabled: options.isEnabled,
      state: this.wheelState,
      getSwatchIndex: () => this.swatchIndex,
      advanceSwatch: () => {
        this.swatchIndex = (this.swatchIndex + 1) % CHALK_PALETTE.length;
      },
      getLocalPlayer: options.getLocalPlayer,
      getStagePlatforms: options.getStagePlatforms,
      onCommitSketch: options.onCommitSketch,
      ...(options.getBlastZone ? { getBlastZone: options.getBlastZone } : {}),
      ...(options.onSuppressGamepadWheel
        ? { onSuppressGamepadWheel: options.onSuppressGamepadWheel }
        : {}),
      ...(options.onPlaySfx ? { onPlaySfx: options.onPlaySfx } : {}),
      ...(options.getGamepads ? { getGamepads: options.getGamepads } : {}),
    };
  }

  getSelectedColor(): string {
    return (CHALK_PALETTE[this.swatchIndex] ?? CHALK_PALETTE[0]!).color;
  }

  attach(win: Window, canvas: HTMLElement | null): void {
    this.detach();
    this.targetWindow = win;
    this.targetDocument = resolveWindowDocument(win);
    this.canvasEl = canvas;
    this.hasConnectedGamepad = null;
    this.draftBatcher.setWindow(win);
    bindSketchDomListeners(win, this.targetDocument, canvas, this, true);
  }

  detach(): void {
    this.cancelDraft(false);
    if (this.targetWindow) {
      bindSketchDomListeners(this.targetWindow, this.targetDocument, this.canvasEl, this, false);
      this.targetWindow = null;
      this.targetDocument = null;
      this.canvasEl = null;
    }
    this.draftBatcher.setWindow(null);
    this.hasConnectedGamepad = null;
  }

  private isDrawTriggerCode(code: string): boolean {
    return code === 'KeyV' || (code === 'Tab' && this.options.getActivePhase() === 'ROUND_ACTIVE');
  }

  private hasActiveFreehandState(): boolean {
    return this.heldTriggerCodes.size > 0 || this.mouseDrawing || this.completedStrokes.length > 0;
  }

  private clearSecondStrokeTimer(): void {
    if (this.secondStrokeTimer !== null) clearTimeout(this.secondStrokeTimer);
    this.secondStrokeTimer = null;
    this.secondStrokeDeadlineMs = 0;
  }

  private getCurrentStrokes(): SketchPoint[][] {
    return this.activeStroke.length >= 2
      ? [...this.completedStrokes, this.activeStroke]
      : [...this.completedStrokes];
  }

  private syncFreehandDraft(): void {
    const strokes = this.getCurrentStrokes();
    if (this.heldTriggerCodes.size === 0 && strokes.length === 0) {
      setActiveSketchDraft(null);
      return;
    }
    const awaitingSecondStroke = this.secondStrokeTimer !== null;
    const secondStrokeTimeLeftRatio = awaitingSecondStroke
      ? clamp((this.secondStrokeDeadlineMs - Date.now()) / SECOND_STROKE_WINDOW_MS, 0, 1)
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
    this.completedStrokes = [];
    this.activeStroke = [];
    this.mouseDrawing = false;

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
      this.hasActiveFreehandState() || this.activeStroke.length > 0 || wasWheelOpen;
    this.clearSecondStrokeTimer();
    this.draftBatcher.cancel();
    this.heldTriggerCodes.clear();
    this.mouseDrawing = false;
    this.completedStrokes = [];
    this.activeStroke = [];
    resetSketchGamepadWheelState(this.wheelState);
    this.options.onSuppressMouseAttack(false);
    if (wasWheelOpen) this.options.onSuppressGamepadWheel?.(false);
    setActiveSketchDraft(null);
    if (hadAnything && playEraseSfx) this.options.onPlaySfx?.('chalk_erase');
  }

  handleKeyDown = (ev: KeyboardEvent): void => {
    if (META_KEY_CODES.has(ev.code)) {
      if (this.hasActiveFreehandState()) this.cancelDraft(false);
      return;
    }
    if (!this.options.isEnabled()) return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey || isEditableElement(ev.target)) return;
    if (ev.repeat) {
      if (this.isDrawTriggerCode(ev.code)) ev.preventDefault();
      return;
    }
    if (ev.code === 'KeyB') {
      this.swatchIndex = (this.swatchIndex + 1) % CHALK_PALETTE.length;
      this.options.onPlaySfx?.('chalk_draw');
      if (this.heldTriggerCodes.size > 0 || this.completedStrokes.length > 0) {
        this.draftBatcher.cancel();
        this.syncFreehandDraft();
      }
      return;
    }
    if (
      ev.code === 'Escape' &&
      (this.heldTriggerCodes.size > 0 || this.completedStrokes.length > 0)
    ) {
      ev.preventDefault();
      this.cancelDraft(true);
      return;
    }
    if (this.isDrawTriggerCode(ev.code)) {
      ev.preventDefault();
      const wasHeld = this.heldTriggerCodes.size > 0;
      this.heldTriggerCodes.add(ev.code);
      if (!wasHeld) {
        this.options.onSuppressMouseAttack(true);
        this.syncFreehandDraft();
      }
    }
  };

  handleKeyUp = (ev: KeyboardEvent): void => {
    if (META_KEY_CODES.has(ev.code)) {
      if (this.hasActiveFreehandState()) this.cancelDraft(false);
      return;
    }
    if (!this.heldTriggerCodes.delete(ev.code) || this.heldTriggerCodes.size > 0) return;
    this.options.onSuppressMouseAttack(false);
    if (this.mouseDrawing || this.completedStrokes.length > 0) {
      this.commitCurrentFreehand();
    } else {
      this.draftBatcher.cancel();
      setActiveSketchDraft(null);
    }
  };

  handleMouseDown = (ev: MouseEvent): void => {
    if (!this.options.isEnabled()) return;
    if (this.heldTriggerCodes.size === 0 && this.secondStrokeTimer === null) return;
    if (ev.button === 2) {
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      ev.stopPropagation?.();
      this.cancelDraft(true);
      return;
    }
    if (ev.button !== 0) return;

    ev.preventDefault();
    ev.stopImmediatePropagation?.();
    this.clearSecondStrokeTimer();
    this.activeStroke = [clampSketchPoint(this.options.screenToWorld(ev.clientX, ev.clientY))];
    this.mouseDrawing = true;
    this.options.onPlaySfx?.('chalk_draw');
    this.draftBatcher.cancel();
    this.syncFreehandDraft();
  };

  handleMouseMove = (ev: MouseEvent): void => {
    if (!this.mouseDrawing) return;
    const raw = this.options.screenToWorld(ev.clientX, ev.clientY);
    if (appendSampledStrokePoint(this.activeStroke, raw.x, raw.y)) {
      this.draftBatcher.schedule();
    }
  };

  handleMouseUp = (ev: MouseEvent): void => {
    if (ev.button !== 0 || !this.mouseDrawing) return;
    this.draftBatcher.flushNow();
    this.mouseDrawing = false;
    if (this.activeStroke.length < 2) {
      this.activeStroke = [];
      this.syncFreehandDraft();
      return;
    }
    this.completedStrokes.push(this.activeStroke);
    this.activeStroke = [];
    const recognition = recognizeSketchStrokes(this.completedStrokes);
    if (!recognition) {
      this.completedStrokes = [];
      this.options.onPlaySfx?.('chalk_erase');
      this.syncFreehandDraft();
      return;
    }
    if (
      this.completedStrokes.length >= 2 ||
      isSketchConstructKind(recognition.kind) ||
      this.heldTriggerCodes.size === 0
    ) {
      this.commitCurrentFreehand();
      return;
    }
    this.secondStrokeDeadlineMs = Date.now() + SECOND_STROKE_WINDOW_MS;
    this.secondStrokeTimer = setTimeout(() => {
      this.secondStrokeTimer = null;
      if (this.completedStrokes.length > 0 && !this.mouseDrawing) this.commitCurrentFreehand();
    }, SECOND_STROKE_WINDOW_MS);
    this.syncFreehandDraft();
  };

  handleBlur = (): void => {
    this.cancelDraft(false);
  };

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
