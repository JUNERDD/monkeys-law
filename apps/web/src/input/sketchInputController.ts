import {
  CHALK_PALETTE,
  SKETCH_MIN_SPAN_PX,
  clamp,
  isSketchConstructKind,
  recognizeSketchStrokes,
  simplifyStrokeRdp,
  synthesizeSketchStats,
} from '@monkeys-law/shared';
import type {
  GamePhase,
  PackedPlatform,
  PackedPlayer,
  SketchCommitPayload,
  SketchPoint,
} from '@monkeys-law/shared';
import { setActiveSketchDraft } from '../render/sketch/sketchStore.js';
import { isEditableElement } from './keyBindings.js';
import {
  createSketchGamepadWheelState,
  isNearStageSurface,
  pollSketchGamepadWheel,
} from './sketchGamepadWheel.js';

const SECOND_STROKE_WINDOW_MS = 420;
const MIN_SAMPLE_DIST_PX = 8;
const MAX_RAW_POINTS = 64;

export interface SketchInputControllerOptions {
  readonly isEnabled: () => boolean;
  readonly getActivePhase: () => GamePhase;
  readonly getLocalPlayer: () => PackedPlayer | null;
  readonly getStagePlatforms: () => readonly PackedPlatform[];
  readonly screenToWorld: (screenX: number, screenY: number) => SketchPoint;
  readonly onCommitSketch: (payload: SketchCommitPayload) => void;
  readonly onSuppressMouseAttack: (suppressed: boolean) => void;
  readonly onPlaySfx?: (id: 'chalk_draw' | 'chalk_peel' | 'chalk_erase') => void;
  readonly getGamepads?: () => readonly (Gamepad | null)[];
}

export class SketchInputController {
  private readonly options: SketchInputControllerOptions;
  private readonly wheelState = createSketchGamepadWheelState();
  private targetWindow: Window | null = null;
  private canvasEl: HTMLElement | null = null;

  private swatchIndex = 0;
  private drawKeyHeld = false;
  private mouseDrawing = false;
  private completedStrokes: SketchPoint[][] = [];
  private activeStroke: SketchPoint[] = [];
  private secondStrokeTimer: ReturnType<typeof setTimeout> | null = null;
  private secondStrokeDeadlineMs = 0;

  constructor(options: SketchInputControllerOptions) {
    this.options = options;
  }

  getSelectedColor(): string {
    return (CHALK_PALETTE[this.swatchIndex] ?? CHALK_PALETTE[0]!).color;
  }

  attach(win: Window, canvas: HTMLElement | null): void {
    this.detach();
    this.targetWindow = win;
    this.canvasEl = canvas;
    win.addEventListener('keydown', this.handleKeyDown, true);
    win.addEventListener('keyup', this.handleKeyUp, true);
    win.addEventListener('mousemove', this.handleMouseMove);
    win.addEventListener('mouseup', this.handleMouseUp);
    win.addEventListener('blur', this.handleBlur);
    canvas?.addEventListener('mousedown', this.handleMouseDown, true);
  }

  detach(): void {
    this.cancelDraft(false);
    if (this.targetWindow) {
      this.targetWindow.removeEventListener('keydown', this.handleKeyDown, true);
      this.targetWindow.removeEventListener('keyup', this.handleKeyUp, true);
      this.targetWindow.removeEventListener('mousemove', this.handleMouseMove);
      this.targetWindow.removeEventListener('mouseup', this.handleMouseUp);
      this.targetWindow.removeEventListener('blur', this.handleBlur);
      this.targetWindow = null;
    }
    if (this.canvasEl) {
      this.canvasEl.removeEventListener('mousedown', this.handleMouseDown, true);
      this.canvasEl = null;
    }
  }

  private isDrawTriggerCode(code: string): boolean {
    if (code === 'KeyV') return true;
    return code === 'Tab' && this.options.getActivePhase() === 'ROUND_ACTIVE';
  }

  private clearSecondStrokeTimer(): void {
    if (this.secondStrokeTimer !== null) {
      clearTimeout(this.secondStrokeTimer);
      this.secondStrokeTimer = null;
    }
    this.secondStrokeDeadlineMs = 0;
  }

  private getCurrentStrokes(): SketchPoint[][] {
    if (this.activeStroke.length >= 2) {
      return [...this.completedStrokes, this.activeStroke];
    }
    return [...this.completedStrokes];
  }

  private syncFreehandDraft(): void {
    const strokes = this.getCurrentStrokes();
    const swatch = CHALK_PALETTE[this.swatchIndex] ?? CHALK_PALETTE[0]!;
    if (!this.drawKeyHeld && strokes.length === 0) {
      setActiveSketchDraft(null);
      return;
    }

    const local = this.options.getLocalPlayer();
    const chalk = local?.chalk ?? 0;
    const recognition = strokes.length > 0 ? recognizeSketchStrokes(strokes) : null;
    const platforms = this.options.getStagePlatforms();
    const nearSurface = recognition
      ? isNearStageSurface(recognition.bounds.centerX, recognition.bounds.centerY, platforms)
      : false;
    const previewStats = recognition ? synthesizeSketchStats(recognition, nearSurface) : null;
    const awaitingSecondStroke = this.secondStrokeTimer !== null;
    const timeLeftRatio = awaitingSecondStroke
      ? clamp((this.secondStrokeDeadlineMs - Date.now()) / SECOND_STROKE_WINDOW_MS, 0, 1)
      : 0;

    setActiveSketchDraft({
      mode: 'freehand',
      strokes,
      color: swatch.color,
      accentColor: swatch.accent,
      recognition,
      previewStats,
      awaitingSecondStroke,
      secondStrokeTimeLeftRatio: timeLeftRatio,
      canAfford: previewStats ? chalk >= previewStats.chalkCost : true,
    });
  }

  private commitCurrentFreehand(): void {
    this.clearSecondStrokeTimer();
    const strokes = this.getCurrentStrokes();
    this.completedStrokes = [];
    this.activeStroke = [];
    this.mouseDrawing = false;

    if (strokes.length === 0) {
      this.syncFreehandDraft();
      return;
    }

    const simplified = strokes.map((s) => simplifyStrokeRdp(s, 4, 24));
    const recognition = recognizeSketchStrokes(simplified);
    if (!recognition) {
      this.options.onPlaySfx?.('chalk_erase');
      this.syncFreehandDraft();
      return;
    }

    const span = Math.max(recognition.bounds.width, recognition.bounds.height);
    if (span < SKETCH_MIN_SPAN_PX) {
      this.options.onPlaySfx?.('chalk_erase');
      this.syncFreehandDraft();
      return;
    }

    this.options.onCommitSketch({
      strokes: simplified,
      color: this.getSelectedColor(),
    });
    this.syncFreehandDraft();
  }

  cancelDraft(playEraseSfx = true): void {
    const hadAnything =
      this.drawKeyHeld ||
      this.mouseDrawing ||
      this.completedStrokes.length > 0 ||
      this.activeStroke.length > 0 ||
      this.wheelState.open;
    this.clearSecondStrokeTimer();
    this.drawKeyHeld = false;
    this.mouseDrawing = false;
    this.completedStrokes = [];
    this.activeStroke = [];
    this.wheelState.open = false;
    this.options.onSuppressMouseAttack(false);
    setActiveSketchDraft(null);
    if (hadAnything && playEraseSfx) {
      this.options.onPlaySfx?.('chalk_erase');
    }
  }

  handleKeyDown = (ev: KeyboardEvent): void => {
    if (!this.options.isEnabled()) return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey || isEditableElement(ev.target)) return;

    if (ev.code === 'KeyB' && !ev.repeat) {
      this.swatchIndex = (this.swatchIndex + 1) % CHALK_PALETTE.length;
      this.options.onPlaySfx?.('chalk_draw');
      if (this.drawKeyHeld || this.completedStrokes.length > 0) {
        this.syncFreehandDraft();
      }
      return;
    }

    if (ev.code === 'Escape' && (this.drawKeyHeld || this.completedStrokes.length > 0)) {
      ev.preventDefault();
      this.cancelDraft(true);
      return;
    }

    if (this.isDrawTriggerCode(ev.code)) {
      ev.preventDefault();
      if (!this.drawKeyHeld) {
        this.drawKeyHeld = true;
        this.options.onSuppressMouseAttack(true);
        this.syncFreehandDraft();
      }
    }
  };

  handleKeyUp = (ev: KeyboardEvent): void => {
    if (!this.isDrawTriggerCode(ev.code)) return;
    if (!this.drawKeyHeld) return;
    this.drawKeyHeld = false;
    this.options.onSuppressMouseAttack(false);
    if (this.mouseDrawing || this.completedStrokes.length > 0) {
      this.commitCurrentFreehand();
    } else {
      setActiveSketchDraft(null);
    }
  };

  handleMouseDown = (ev: MouseEvent): void => {
    if (!this.options.isEnabled()) return;
    if (!this.drawKeyHeld && this.secondStrokeTimer === null) return;
    if (ev.button === 2) {
      ev.preventDefault();
      this.cancelDraft(true);
      return;
    }
    if (ev.button !== 0) return;

    ev.preventDefault();
    ev.stopImmediatePropagation?.();
    this.clearSecondStrokeTimer();
    const pt = this.options.screenToWorld(ev.clientX, ev.clientY);
    this.activeStroke = [pt];
    this.mouseDrawing = true;
    this.options.onPlaySfx?.('chalk_draw');
    this.syncFreehandDraft();
  };

  handleMouseMove = (ev: MouseEvent): void => {
    if (!this.mouseDrawing) return;
    const pt = this.options.screenToWorld(ev.clientX, ev.clientY);
    const prev = this.activeStroke[this.activeStroke.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= MIN_SAMPLE_DIST_PX) {
      if (this.activeStroke.length < MAX_RAW_POINTS) {
        this.activeStroke.push(pt);
      } else {
        this.activeStroke[this.activeStroke.length - 1] = pt;
      }
      this.syncFreehandDraft();
    }
  };

  handleMouseUp = (ev: MouseEvent): void => {
    if (ev.button !== 0 || !this.mouseDrawing) return;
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
      !this.drawKeyHeld
    ) {
      this.commitCurrentFreehand();
      return;
    }

    this.secondStrokeDeadlineMs = Date.now() + SECOND_STROKE_WINDOW_MS;
    this.secondStrokeTimer = setTimeout(() => {
      this.secondStrokeTimer = null;
      if (this.completedStrokes.length > 0 && !this.mouseDrawing) {
        this.commitCurrentFreehand();
      }
    }, SECOND_STROKE_WINDOW_MS);
    this.syncFreehandDraft();
  };

  handleBlur = (): void => {
    this.cancelDraft(false);
  };

  tickGamepad(): void {
    pollSketchGamepadWheel({
      enabled: this.options.isEnabled(),
      state: this.wheelState,
      getSwatchIndex: () => this.swatchIndex,
      advanceSwatch: () => {
        this.swatchIndex = (this.swatchIndex + 1) % CHALK_PALETTE.length;
      },
      getLocalPlayer: this.options.getLocalPlayer,
      getStagePlatforms: this.options.getStagePlatforms,
      onCommitSketch: this.options.onCommitSketch,
      ...(this.options.onPlaySfx ? { onPlaySfx: this.options.onPlaySfx } : {}),
      ...(this.options.getGamepads ? { getGamepads: this.options.getGamepads } : {}),
    });
  }
}
