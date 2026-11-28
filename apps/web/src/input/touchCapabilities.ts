export type InputMode = 'keyboard' | 'gamepad' | 'touch';

export type InputModeListener = (mode: InputMode) => void;

/** Minimum deflection from captured rest baseline required to wake `'gamepad'` input mode. */
export const GAMEPAD_WAKE_DEFLECTION_THRESHOLD = 0.35;

/** Minimum quiet interval after the most recent touch activity before `'gamepad'` may take over. */
export const GAMEPAD_SWITCH_HYSTERESIS_MS = 400;

export const GAMEPAD_BASELINE_AXIS_COUNT = 4;
export const GAMEPAD_WAKE_BUTTON_COUNT = 16;

export interface GamepadWakeBaselineState {
  baselineCaptured: boolean;
  baselinePadKey: string | null;
  readonly baselineAxes: number[];
  readonly prevRawButtons: boolean[];
}

export interface GamepadWakeSignal {
  readonly buttonRisingEdge: boolean;
  readonly stickDeflection: number;
}

export function createGamepadWakeBaselineState(): GamepadWakeBaselineState {
  return {
    baselineCaptured: false,
    baselinePadKey: null,
    baselineAxes: [0, 0, 0, 0],
    prevRawButtons: Array.from({ length: GAMEPAD_WAKE_BUTTON_COUNT }, () => false),
  };
}

export function resetGamepadWakeBaselineState(state: GamepadWakeBaselineState): void {
  state.baselineCaptured = false;
  state.baselinePadKey = null;
  state.baselineAxes.fill(0);
  state.prevRawButtons.fill(false);
}

/**
 * Captures per-controller rest axes on connect/switch and computes button rising edges
 * and max deflection from baseline. Secondary axes (`2..3`) capture unconditionally so
 * resting `-1.0` Bluetooth analog triggers never falsely wake gamepad mode.
 */
export function sampleGamepadWakeActivity(
  state: GamepadWakeBaselineState,
  pad: Gamepad,
): GamepadWakeSignal {
  const padKey = `${pad.id ?? ''}:${pad.index ?? 0}`;
  if (!state.baselineCaptured || state.baselinePadKey !== padKey) {
    state.baselineCaptured = true;
    state.baselinePadKey = padKey;
    for (let i = 0; i < GAMEPAD_BASELINE_AXIS_COUNT; i++) {
      const raw = pad.axes[i] ?? 0;
      const val = Number.isFinite(raw) ? raw : 0;
      state.baselineAxes[i] = i < 2 && Math.abs(val) >= GAMEPAD_WAKE_DEFLECTION_THRESHOLD ? 0 : val;
    }
    state.prevRawButtons.fill(false);
  }
  let stickDeflection = 0;
  for (let i = 0; i < GAMEPAD_BASELINE_AXIS_COUNT; i++) {
    const raw = pad.axes[i] ?? 0;
    const val = Number.isFinite(raw) ? raw : 0;
    const delta = Math.abs(val - (state.baselineAxes[i] ?? 0));
    if (delta > stickDeflection) stickDeflection = delta;
  }
  let buttonRisingEdge = false;
  for (let i = 0; i < GAMEPAD_WAKE_BUTTON_COUNT; i++) {
    const pressed = Boolean(pad.buttons[i]?.pressed);
    if (pressed && !state.prevRawButtons[i]) buttonRisingEdge = true;
    state.prevRawButtons[i] = pressed;
  }
  return { buttonRisingEdge, stickDeflection };
}

export interface TouchDeviceCapabilities {
  readonly hasTouch: boolean;
  readonly isCoarsePointer: boolean;
  readonly isTouchPrimary: boolean;
}

export interface GamepadModeSwitchParams {
  readonly nowMs: number;
  readonly activeTouchPointers: number;
  readonly buttonRisingEdge: boolean;
  readonly stickDeflection: number;
}

export interface InputModeControllerOptions {
  readonly initialMode?: InputMode;
  readonly onClearPointerAim?: () => void;
}

function safeMatchMedia(win: Partial<Window> | null | undefined, query: string): boolean {
  if (!win || typeof win.matchMedia !== 'function') {
    return false;
  }
  try {
    return Boolean(win.matchMedia(query)?.matches);
  } catch {
    return false;
  }
}

export function detectTouchCapabilities(
  win: Partial<Window> | null = typeof window !== 'undefined' ? window : null,
  nav: Partial<Navigator> | null = typeof navigator !== 'undefined' ? navigator : null,
): TouchDeviceCapabilities {
  const maxTouchPoints =
    nav && typeof nav.maxTouchPoints === 'number' && Number.isFinite(nav.maxTouchPoints)
      ? nav.maxTouchPoints
      : 0;
  const isCoarsePointer = safeMatchMedia(win, '(pointer: coarse)');
  const isFinePointer = safeMatchMedia(win, '(pointer: fine)');
  const hasTouch = maxTouchPoints > 0 || isCoarsePointer;
  const isTouchPrimary = isCoarsePointer || (hasTouch && !isFinePointer && maxTouchPoints > 0);
  return { hasTouch, isCoarsePointer, isTouchPrimary };
}

export function getInitialInputMode(
  win: Partial<Window> | null = typeof window !== 'undefined' ? window : null,
  nav: Partial<Navigator> | null = typeof navigator !== 'undefined' ? navigator : null,
): InputMode {
  return detectTouchCapabilities(win, nav).isTouchPrimary ? 'touch' : 'keyboard';
}

export function shouldSwitchToGamepadMode(
  params: GamepadModeSwitchParams,
  lastTouchActivityMs: number,
): boolean {
  if (params.activeTouchPointers > 0) {
    return false;
  }
  const hasIntentionalInput =
    params.buttonRisingEdge || params.stickDeflection >= GAMEPAD_WAKE_DEFLECTION_THRESHOLD;
  if (!hasIntentionalInput) {
    return false;
  }
  return params.nowMs - lastTouchActivityMs >= GAMEPAD_SWITCH_HYSTERESIS_MS;
}

/**
 * Tracks active input mode (`'keyboard' | 'gamepad' | 'touch'`), clears stale pointer aim
 * whenever entering `'touch'` or `'gamepad'`, and enforces 400ms touch-to-gamepad hysteresis.
 */
export class InputModeController {
  private mode: InputMode;
  private lastTouchActivityMs = Number.NEGATIVE_INFINITY;
  private readonly listeners = new Set<InputModeListener>();
  private readonly onClearPointerAim: (() => void) | undefined;

  constructor(options: InputModeControllerOptions = {}) {
    this.mode = options.initialMode ?? getInitialInputMode();
    this.onClearPointerAim = options.onClearPointerAim;
  }

  getMode(): InputMode {
    return this.mode;
  }

  getLastTouchActivityMs(): number {
    return this.lastTouchActivityMs;
  }

  subscribe(listener: InputModeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setMode(next: InputMode): boolean {
    if (next === 'touch' || next === 'gamepad') {
      this.onClearPointerAim?.();
    }
    if (this.mode === next) {
      return false;
    }
    this.mode = next;
    for (const listener of this.listeners) {
      listener(next);
    }
    return true;
  }

  recordKeyboardOrMouseActivity(): boolean {
    return this.setMode('keyboard');
  }

  recordTouchActivity(nowMs: number): boolean {
    if (Number.isFinite(nowMs) && nowMs > this.lastTouchActivityMs) {
      this.lastTouchActivityMs = nowMs;
    }
    return this.setMode('touch');
  }

  trySwitchToGamepad(params: GamepadModeSwitchParams): boolean {
    if (!shouldSwitchToGamepadMode(params, this.lastTouchActivityMs)) {
      return false;
    }
    return this.setMode('gamepad');
  }
}
