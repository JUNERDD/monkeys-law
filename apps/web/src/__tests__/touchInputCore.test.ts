import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SketchCommitPayloadSchema } from '@monkeys-law/shared';
import type { GamePhase, PackedPlayer, SketchCommitPayload } from '@monkeys-law/shared';
import type { SfxEngine } from '../audio/sfxEngine.js';
import { createActionLatchState } from '../input/actionLatch.js';
import { createGamepadState } from '../input/gamepad.js';
import { IdleInputGate, hasActiveTouchInput } from '../input/idleThrottle.js';
import { InputController } from '../input/inputController.js';
import type { InputFramePayload, InputMode } from '../input/inputController.js';
import { supportsPointerEvents } from '../input/pointerMouseBridge.js';
import { SketchInputController } from '../input/sketchInputController.js';
import {
  MAX_RAW_POINTS,
  SecondStrokeWindowTimer,
  appendSampledStrokePoint,
} from '../input/sketchInputHelpers.js';
import {
  DESKTOP_SECOND_STROKE_WINDOW_MS,
  TOUCH_SECOND_STROKE_WINDOW_MS,
  createSketchFreehandState,
  handleSketchPointerCancel,
  handleSketchPointerDown,
  handleSketchPointerUp,
} from '../input/sketchTouchBridge.js';
import {
  GAMEPAD_SWITCH_HYSTERESIS_MS,
  GAMEPAD_WAKE_DEFLECTION_THRESHOLD,
  detectTouchCapabilities,
} from '../input/touchCapabilities.js';
import {
  createTouchInputState,
  recordTouchActionPress,
  setTouchStickState,
} from '../input/touchState.js';
import type { ArenaRenderer } from '../render/arenaRenderer.js';
import { clearSketchRenderStore, getActiveSketchDraft } from '../render/sketch/sketchStore.js';
import type { GameTransport } from '../transport/GameTransport.js';
import {
  useSketchInputBridge,
  type SketchBridgeSessionLike,
  type SketchInputControllerRef,
} from '../ui/app/useSketchInputBridge.js';
import { makePlayer } from './helpers/snapshotFixtures.js';
import { makeRoomState } from './uiTestUtils.js';

interface ListenerRecord {
  readonly fn: EventListener;
  readonly capture: boolean;
}

interface MockDomTarget {
  addEventListener: (
    type: string,
    fn: EventListener,
    capture?: boolean | AddEventListenerOptions,
  ) => void;
  removeEventListener: (
    type: string,
    fn: EventListener,
    capture?: boolean | AddEventListenerOptions,
  ) => void;
  dispatch: (type: string, event?: Record<string, unknown>) => Record<string, unknown>;
  listenerCount: (type?: string) => number;
}

function createMockTarget(): MockDomTarget {
  const listeners = new Map<string, ListenerRecord[]>();
  const toCapture = (opt?: boolean | AddEventListenerOptions | EventListenerOptions): boolean =>
    typeof opt === 'boolean' ? opt : Boolean(opt?.capture);

  return {
    addEventListener(type, fn, opt) {
      const list = listeners.get(type) ?? [];
      list.push({ fn, capture: toCapture(opt) });
      listeners.set(type, list);
    },
    removeEventListener(type, fn, opt) {
      const list = listeners.get(type);
      if (!list) return;
      const capture = toCapture(opt);
      const idx = list.findIndex((item) => item.fn === fn && item.capture === capture);
      if (idx >= 0) list.splice(idx, 1);
      if (list.length === 0) listeners.delete(type);
    },
    dispatch(type, event = {}) {
      let stopped = false;
      const ev: Record<string, unknown> = {
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
        stopImmediatePropagation: vi.fn(() => {
          stopped = true;
        }),
        ...event,
      };
      const list = [...(listeners.get(type) ?? [])];
      for (const capture of [true, false]) {
        for (const item of list) {
          if (item.capture !== capture) continue;
          if (stopped) return ev;
          item.fn(ev as unknown as Event);
        }
      }
      return ev;
    },
    listenerCount(type?: string) {
      if (type !== undefined) return listeners.get(type)?.length ?? 0;
      let total = 0;
      for (const list of listeners.values()) total += list.length;
      return total;
    },
  };
}

function createMockDomEnv() {
  let hidden = false;
  const docTarget = createMockTarget();
  const doc = {
    addEventListener: docTarget.addEventListener,
    removeEventListener: docTarget.removeEventListener,
    dispatch: docTarget.dispatch,
    listenerCount: docTarget.listenerCount,
    get hidden() {
      return hidden;
    },
    get visibilityState() {
      return hidden ? 'hidden' : 'visible';
    },
    setHidden(next: boolean) {
      hidden = next;
    },
  };
  const winTarget = createMockTarget();
  const win = {
    addEventListener: winTarget.addEventListener,
    removeEventListener: winTarget.removeEventListener,
    dispatch: winTarget.dispatch,
    listenerCount: winTarget.listenerCount,
    document: doc,
    requestAnimationFrame: vi.fn(() => 1),
    cancelAnimationFrame: vi.fn(),
  };
  const canvas = createMockTarget();
  return { win, doc, canvas };
}

class FakePointerEvent {}

function createMockGamepad(axes: number[] = [0, 0, 0, 0], id = 'bt-pad-1', index = 0) {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = { connected: true, id, index, axes, buttons } as unknown as Gamepad;
  return {
    pad,
    axes,
    buttons,
    setButton(idx: number, pressed: boolean, value = pressed ? 1 : 0) {
      buttons[idx]!.pressed = pressed;
      buttons[idx]!.value = value;
    },
  };
}

/** Minimal React hook harness for testing `useSketchInputBridge` return ref stability in Node SSR. */
const hookHarness = vi.hoisted(() => {
  type CleanupFn = () => void;
  type EffectFn = () => void | CleanupFn;
  interface EffectSlot {
    deps: readonly unknown[] | undefined;
    cleanup: CleanupFn | undefined;
    pending: EffectFn | null;
  }
  let refIdx = 0;
  let effectIdx = 0;
  const refs: Array<{ current: unknown }> = [];
  const effects: EffectSlot[] = [];

  const depsChanged = (
    prev: readonly unknown[] | undefined,
    next: readonly unknown[] | undefined,
  ): boolean => {
    if (!prev || !next || prev.length !== next.length) return true;
    for (let i = 0; i < next.length; i++) {
      if (!Object.is(prev[i], next[i])) return true;
    }
    return false;
  };

  return {
    beginSession() {
      refs.length = 0;
      effects.length = 0;
      refIdx = 0;
      effectIdx = 0;
    },
    beginRender() {
      refIdx = 0;
      effectIdx = 0;
    },
    useRef<T>(initial: T): { current: T } {
      const idx = refIdx++;
      if (!refs[idx]) refs[idx] = { current: initial };
      return refs[idx] as { current: T };
    },
    useEffect(fn: EffectFn, deps?: readonly unknown[]) {
      const idx = effectIdx++;
      const slot = effects[idx];
      if (!slot) {
        effects[idx] = { deps, cleanup: undefined, pending: fn };
      } else if (depsChanged(slot.deps, deps)) {
        slot.deps = deps;
        slot.pending = fn;
      }
    },
    flushCommit() {
      for (const slot of effects) {
        if (!slot.pending) continue;
        const fn = slot.pending;
        slot.pending = null;
        slot.cleanup?.();
        slot.cleanup = fn() || undefined;
      }
    },
    endSession() {
      for (const slot of effects) {
        slot.cleanup?.();
        slot.cleanup = undefined;
      }
      refs.length = 0;
      effects.length = 0;
    },
  };
});

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useRef: <T>(initial: T) => hookHarness.useRef(initial),
    useEffect: (fn: () => void | (() => void), deps?: readonly unknown[]) =>
      hookHarness.useEffect(fn, deps),
  };
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearSketchRenderStore();
});

describe('PointerEvent migration, touch isolation, and lifecycle teardown', () => {
  it('binds PointerEvent for mouse & pen, blocks touch on bare canvas from firing attack or locking aim.hasAim, and cleans up symmetrically', () => {
    vi.stubGlobal('PointerEvent', FakePointerEvent);
    const { win, doc, canvas } = createMockDomEnv();
    const onLocalAttack = vi.fn();
    const onLocalSpecial = vi.fn();
    const modes: InputMode[] = [];

    const controller = new InputController({
      onInputFrame: vi.fn(),
      getLocalPlayerScreenPos: () => ({ x: 400, y: 300 }),
      onLocalAttack,
      onLocalSpecial,
    });
    const unsub = controller.subscribeInputMode((m) => modes.push(m));
    controller.attach(win as unknown as Window, canvas as unknown as HTMLElement);

    // PointerEvent listeners registered instead of MouseEvent listeners
    expect(canvas.listenerCount('pointerdown')).toBe(1);
    expect(canvas.listenerCount('mousedown')).toBe(0);
    expect(win.listenerCount('pointermove')).toBe(1);
    expect(win.listenerCount('pointerup')).toBe(1);
    expect(win.listenerCount('pointercancel')).toBe(1);
    expect(win.listenerCount('mousemove')).toBe(0);
    expect(win.listenerCount('pagehide')).toBe(1);
    expect(win.listenerCount('orientationchange')).toBe(1);

    // Mouse pointermove sets aim.hasAim = true; mouse pointerdown triggers attack
    win.dispatch('pointermove', { pointerType: 'mouse', pointerId: 1, clientX: 400, clientY: 200 });
    expect(controller.getLocalAim()).toEqual({ aimX: 0, aimY: -1, hasAim: true });
    canvas.dispatch('pointerdown', {
      pointerType: 'mouse',
      pointerId: 1,
      button: 0,
      clientX: 400,
      clientY: 200,
    });
    expect(onLocalAttack).toHaveBeenCalledTimes(1);
    expect(controller.sampleFrame().attack).toBe(true);
    win.dispatch('pointerup', { pointerType: 'mouse', pointerId: 1, button: 0 });
    expect(controller.sampleFrame().attack).toBe(false);

    // Pen pointerdown (stylus) is accepted for desktop/stylus aiming & special
    canvas.dispatch('pointerdown', {
      pointerType: 'pen',
      pointerId: 2,
      button: 2,
      clientX: 500,
      clientY: 300,
    });
    expect(onLocalSpecial).toHaveBeenCalledTimes(1);
    expect(controller.getLocalAim()).toEqual({ aimX: 1, aimY: 0, hasAim: true });
    expect(controller.sampleFrame().special).toBe(true);

    // Touch pointerdown & pointermove on bare canvas MUST NOT fire attack or lock aim.hasAim,
    // and MUST immediately switch mode to 'touch' and clear aim.hasAim = false!
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 10,
      button: 0,
      clientX: 600,
      clientY: 100,
    });
    win.dispatch('pointermove', {
      pointerType: 'touch',
      pointerId: 10,
      clientX: 650,
      clientY: 120,
    });
    expect(onLocalAttack).toHaveBeenCalledTimes(1);
    expect(controller.getInputMode()).toBe('touch');
    expect(modes).toEqual(['touch']);
    expect(controller.getLocalAim().hasAim).toBe(false);
    const frameAfterTouch = controller.sampleFrame();
    expect(frameAfterTouch.attack).toBe(false);
    expect(controller.getLocalAim().hasAim).toBe(false);

    // Even if PointerEvent global disappears before dispose(), teardown removes exact listeners
    vi.unstubAllGlobals();
    unsub();
    controller.dispose();
    expect(win.listenerCount()).toBe(0);
    expect(doc.listenerCount()).toBe(0);
    expect(canvas.listenerCount()).toBe(0);
  });

  it('isolates pointercancel strictly by pointerId without wiping sibling active touch pointers', () => {
    vi.useFakeTimers();
    vi.stubGlobal('PointerEvent', FakePointerEvent);
    const { win, canvas } = createMockDomEnv();
    const emitted: InputFramePayload[] = [];

    const controller = new InputController({
      onInputFrame: (frame) => emitted.push(frame),
      canEmitInput: () => true,
      tickMs: 33,
    });
    controller.attach(win as unknown as Window, canvas as unknown as HTMLElement);

    // Three simultaneous fingers: stick (id=10), attack hold (id=11), shield hold (id=12)
    controller.setTouchStick(0.9, 0, 10);
    controller.pressTouchAction('attack', { pointerId: 11 });
    vi.advanceTimersByTime(10);
    controller.pressTouchAction('shield', { pointerId: 12 });

    const active = controller.sampleFrame();
    expect(active.moveX).toBeCloseTo(0.9, 5);
    expect(active.attack).toBe(true);
    expect(active.shield).toBe(true);

    // Cancel unrelated pointerId 99 -> nothing changes
    win.dispatch('pointercancel', { pointerType: 'touch', pointerId: 99 });
    const afterUnrelated = controller.sampleFrame();
    expect(afterUnrelated.moveX).toBeCloseTo(0.9, 5);
    expect(afterUnrelated.attack).toBe(true);
    expect(afterUnrelated.shield).toBe(true);

    // Cancel attack pointerId 11 -> ONLY attack releases (and flushes!), stick (10) & shield (12) remain!
    vi.advanceTimersByTime(10);
    const countBeforeCancel = emitted.length;
    win.dispatch('pointercancel', { pointerType: 'touch', pointerId: 11 });
    expect(emitted.length).toBeGreaterThan(countBeforeCancel);
    const latestAfterAttackCancel = emitted[emitted.length - 1]!;
    expect(latestAfterAttackCancel.attack).toBe(false);
    expect(latestAfterAttackCancel.moveX).toBeCloseTo(0.9, 5);
    expect(latestAfterAttackCancel.shield).toBe(true);

    // Cancel stick pointerId 10 -> ONLY stick releases, shield (12) stays held!
    win.dispatch('pointercancel', { pointerType: 'touch', pointerId: 10 });
    const afterStickCancel = controller.sampleFrame();
    expect(afterStickCancel.moveX).toBe(0);
    expect(afterStickCancel.shield).toBe(true);

    controller.detach();
  });

  it('clears touch and transient state and flushes stop frames on pagehide, orientationchange, pause, and clearTouchState', () => {
    vi.useFakeTimers();
    vi.stubGlobal('PointerEvent', FakePointerEvent);
    const { win, canvas } = createMockDomEnv();
    const emitted: InputFramePayload[] = [];

    const controller = new InputController({
      onInputFrame: (frame) => emitted.push(frame),
      canEmitInput: () => true,
      tickMs: 33,
    });
    controller.attach(win as unknown as Window, canvas as unknown as HTMLElement);

    // 1. pagehide clears touch stick + attack and flushes stop frame
    controller.setTouchStick(1, 0, 1);
    controller.pressTouchAction('attack', { pointerId: 2 });
    expect(emitted[emitted.length - 1]?.attack).toBe(true);
    expect(emitted[emitted.length - 1]?.moveX).toBe(1);

    win.dispatch('pagehide');
    expect(emitted[emitted.length - 1]?.moveX).toBe(0);
    expect(emitted[emitted.length - 1]?.attack).toBe(false);

    // 2. orientationchange clears touch stick + shield and flushes stop frame
    vi.advanceTimersByTime(10);
    controller.setTouchStick(-1, 0, 3);
    controller.pressTouchAction('shield', { pointerId: 4 });
    expect(emitted[emitted.length - 1]?.shield).toBe(true);

    win.dispatch('orientationchange');
    expect(emitted[emitted.length - 1]?.moveX).toBe(0);
    expect(emitted[emitted.length - 1]?.shield).toBe(false);

    // 3. Standalone clearTouchState() clears touch holds and flushes immediately
    vi.advanceTimersByTime(10);
    controller.setTouchStick(0.75, 0, 5);
    controller.pressTouchAction('attack', { pointerId: 6 });
    vi.advanceTimersByTime(10);
    const beforeClear = emitted.length;
    controller.clearTouchState();
    expect(emitted.length).toBe(beforeClear + 1);
    expect(emitted[emitted.length - 1]?.moveX).toBe(0);
    expect(emitted[emitted.length - 1]?.attack).toBe(false);

    controller.detach();
  });
});

describe('Touch special overrideDirY latch, 30Hz stick pacing, release flush, and idleThrottle', () => {
  it('binds special overrideDirY (±1) across valley frames even when rawY !== 0 with zero bleed into attack, shield, or ledge drop', () => {
    const controller = new InputController({ onInputFrame: vi.fn() });

    // Hold left touch stick DOWN (+0.8) and RIGHT (+0.6), swipe UP (-1) on special
    controller.setTouchStick(0.6, 0.8, 1);
    controller.pressTouchAction('special', { overrideDirY: -1, pointerId: 2 });
    const fUp = controller.sampleFrame();
    expect(fUp.special).toBe(true);
    expect(fUp.moveX).toBeCloseTo(0.6, 5);
    expect(fUp.moveY).toBe(-1);

    // Next frame has no bleed — rawY immediately returns to +0.8
    const fAfterUp = controller.sampleFrame();
    expect(fAfterUp.special).toBe(false);
    expect(fAfterUp.moveY).toBeCloseTo(0.8, 5);

    // Hold left stick UP (-0.8), swipe DOWN (+1) on special
    controller.setTouchStick(0, -0.8, 1);
    controller.pressTouchAction('special', { overrideDirY: 1, pointerId: 3 });
    const fDown = controller.sampleFrame();
    expect(fDown.special).toBe(true);
    expect(fDown.moveY).toBe(1);
    expect(controller.sampleFrame().moveY).toBeCloseTo(-0.8, 5);

    // Valley-frame survival + zero bleed into attack/shield:
    // Frame 1 emits neutral special (lastSent.special = true)
    controller.releaseTouchStick(1);
    controller.pressTouchAction('special', { pointerId: 4 });
    const fNeutral = controller.sampleFrame();
    expect(fNeutral.special).toBe(true);
    expect(fNeutral.moveY).toBe(0);

    // Immediate next tick: swipe DOWN (+1) on special AND press attack simultaneously
    // Valley frame MUST emit special=false with moveY=0 (attack gets ZERO +1 bleed!),
    // then rising-edge frame emits special=true with moveY=+1!
    controller.pressTouchAction('special', { overrideDirY: 1, pointerId: 5 });
    controller.pressTouchAction('attack', { pointerId: 6 });
    const fValley = controller.sampleFrame();
    expect(fValley.special).toBe(false);
    expect(fValley.attack).toBe(true);
    expect(fValley.moveY).toBe(0);

    controller.releaseTouchAction('attack', 6);
    const fRising = controller.sampleFrame();
    expect(fRising.special).toBe(true);
    expect(fRising.attack).toBe(false);
    expect(fRising.moveY).toBe(1);

    // Subsequent shield/ledge-neutral frame has ZERO bleed
    controller.pressTouchAction('shield', { pointerId: 7 });
    const fShield = controller.sampleFrame();
    expect(fShield.shield).toBe(true);
    expect(fShield.special).toBe(false);
    expect(fShield.moveY).toBe(0);
    controller.releaseTouchAction('shield', 7);

    // Non-special actions ignore overrideDirY completely
    controller.pressTouchAction('attack', { overrideDirY: 1, pointerId: 8 });
    const fAttackNoOverride = controller.sampleFrame();
    expect(fAttackNoOverride.attack).toBe(true);
    expect(fAttackNoOverride.moveY).toBe(0);
    controller.releaseTouchAction('attack', 8);

    // overrideDirY: 0 does not override stick rawY
    controller.setTouchStick(0, -0.75, 1);
    controller.pressTouchAction('special', { overrideDirY: 0, pointerId: 9 });
    const fZeroOpt = controller.sampleFrame();
    expect(fZeroOpt.special).toBe(true);
    expect(fZeroOpt.moveY).toBeCloseTo(-0.75, 5);

    // 2.5D belt-scroll mode suppresses special overrideDirY to avoid Z-axis drift
    controller.setBeltScrollMode(true);
    controller.setTouchStick(0, 0.5, 1);
    controller.sampleFrame();
    controller.pressTouchAction('special', { overrideDirY: -1, pointerId: 10 });
    const fBelt = controller.sampleFrame();
    expect(fBelt.special).toBe(true);
    expect(fBelt.moveY).toBeCloseTo(0.5, 5);
  });

  it('samples setTouchStick at 30Hz without immediate flush flood, flushes releaseTouchAction(attack) immediately, and keeps idleThrottle at 30Hz', () => {
    vi.useFakeTimers();
    const { win } = createMockDomEnv();
    const emitted: InputFramePayload[] = [];
    const controller = new InputController({
      onInputFrame: (frame) => emitted.push(frame),
      canEmitInput: () => true,
      tickMs: 33,
    });
    controller.attach(win as unknown as Window, null);

    // 10 rapid stick pointermoves within 15ms MUST NOT trigger immediate flush storms
    for (let i = 1; i <= 10; i++) {
      vi.advanceTimersByTime(1);
      controller.setTouchStick(i / 10, 0, 1);
    }
    expect(emitted).toHaveLength(0);

    // Normal 33ms scheduled tick emits 1 frame with latest stick vector
    vi.advanceTimersByTime(23);
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.moveX).toBeCloseTo(1, 5);

    // Continuous stick hold stays at full 30Hz (not throttled to 4Hz!)
    const beforeStickHold = emitted.length;
    vi.advanceTimersByTime(330);
    expect(emitted.length - beforeStickHold).toBeGreaterThanOrEqual(9);

    // Release stick -> next 30Hz tick emits stop frame, then returns to 4Hz idle
    controller.releaseTouchStick(1);
    vi.advanceTimersByTime(33);
    expect(emitted[emitted.length - 1]?.moveX).toBe(0);
    const afterStickStop = emitted.length;
    vi.advanceTimersByTime(1000);
    expect(emitted.length - afterStickStop).toBeLessThanOrEqual(4);

    // Hold attack (Smash Charge) stays at full 30Hz, and releaseTouchAction('attack') flushes immediately!
    vi.advanceTimersByTime(10);
    controller.pressTouchAction('attack', { pointerId: 2 });
    const afterPressCount = emitted.length;
    expect(emitted[afterPressCount - 1]?.attack).toBe(true);

    vi.advanceTimersByTime(330);
    expect(emitted.length - afterPressCount).toBeGreaterThanOrEqual(9);

    // Advance 12ms (>= 8ms coalesce window, < 33ms tick) and release attack -> flushes IMMEDIATELY (0ms delay)
    vi.advanceTimersByTime(12);
    const beforeRelease = emitted.length;
    controller.releaseTouchAction('attack', 2);
    expect(emitted.length).toBe(beforeRelease + 1);
    expect(emitted[emitted.length - 1]?.attack).toBe(false);

    // Fast consecutive touch attack taps produce clean true -> false -> true without stuck hold
    vi.advanceTimersByTime(10);
    controller.pressTouchAction('attack', { pointerId: 3 });
    expect(emitted[emitted.length - 1]?.attack).toBe(true);
    vi.advanceTimersByTime(10);
    controller.releaseTouchAction('attack', 3);
    expect(emitted[emitted.length - 1]?.attack).toBe(false);
    vi.advanceTimersByTime(10);
    controller.pressTouchAction('attack', { pointerId: 4 });
    expect(emitted[emitted.length - 1]?.attack).toBe(true);

    // Direct unit check on hasActiveTouchInput & IdleInputGate
    const ts = createTouchInputState();
    expect(hasActiveTouchInput(ts)).toBe(false);
    setTouchStickState(ts, 0, 0, 1);
    expect(hasActiveTouchInput(ts)).toBe(false);
    setTouchStickState(ts, 0.4, 0, 1);
    expect(hasActiveTouchInput(ts)).toBe(true);

    const gate = new IdleInputGate(250);
    const idleFrame: InputFramePayload = {
      seq: 1,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
      aimX: 1,
      aimY: 0,
    };
    gate.recordEmitted(idleFrame, 100);
    const opts = { onInputFrame: vi.fn() };
    const aim = { pointerX: null, pointerY: null, aimX: 1, aimY: 0, hasAim: false };
    expect(
      gate.shouldSuppress(
        150,
        new Set(),
        false,
        createActionLatchState(),
        createGamepadState(),
        aim,
        opts,
        false,
        ts,
      ),
    ).toBe(false);
    setTouchStickState(ts, 0, 0, 1);
    recordTouchActionPress(ts, 'attack', 2);
    expect(hasActiveTouchInput(ts)).toBe(true);

    controller.detach();
  });
});

describe('Bluetooth gamepad rest-baseline, 0.35 deflection, -1.0 trigger ignore, and 400ms hysteresis', () => {
  it('requires activeTouchPointers === 0, button rising edge or >=0.35 baseline deflection, and >=400ms hysteresis; touch switches back immediately and clears aim.hasAim', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    vi.stubGlobal('PointerEvent', FakePointerEvent);

    const modeEvents: InputMode[] = [];
    const controller = new InputController({
      onInputFrame: vi.fn(),
      getLocalPlayerScreenPos: () => ({ x: 400, y: 300 }),
    });
    controller.subscribeInputMode((m) => modeEvents.push(m));

    // Seed mouse aim so we verify switching to touch/gamepad clears aim.hasAim = false
    controller.handlePointerMove({
      pointerType: 'mouse',
      pointerId: 1,
      clientX: 400,
      clientY: 150,
    });
    expect(controller.getLocalAim().hasAim).toBe(true);
    expect(controller.getInputMode()).toBe('keyboard');

    // Touch activity switches immediately to 'touch' and clears aim.hasAim
    controller.pressTouchAction('jump', { pointerId: 7 });
    controller.releaseTouchAction('jump', 7);
    expect(controller.getInputMode()).toBe('touch');
    expect(controller.getLocalAim().hasAim).toBe(false);

    // Connect Bluetooth gamepad with resting drift [0.08, -0.06] and -1.0 resting analog triggers
    const gp = createMockGamepad([0.08, -0.06, -1.0, -1.0, -1.0, -1.0]);
    gp.setButton(6, false, -1); // LT resting -1.0 value, pressed=false
    gp.setButton(7, false, -1); // RT resting -1.0 value, pressed=false
    vi.stubGlobal('navigator', { getGamepads: () => [gp.pad] });

    // Even 500ms later, resting -1.0 triggers and baseline drift MUST NOT switch to gamepad
    vi.advanceTimersByTime(500);
    controller.sampleFrame();
    expect(controller.getInputMode()).toBe('touch');

    // Small drift from 0.08 -> 0.40 (delta 0.32 < 0.35) MUST NOT switch
    gp.axes[0] = 0.4;
    gp.axes[2] = -0.94; // tiny trigger jitter (delta 0.06 < 0.35)
    controller.sampleFrame();
    expect(controller.getInputMode()).toBe('touch');

    // Deflection >= 0.35 from baseline (0.08 -> 0.45, delta 0.37 >= 0.35) switches to 'gamepad'!
    expect(GAMEPAD_WAKE_DEFLECTION_THRESHOLD).toBe(0.35);
    expect(GAMEPAD_SWITCH_HYSTERESIS_MS).toBe(400);
    gp.axes[0] = 0.45;
    controller.sampleFrame();
    expect(controller.getInputMode()).toBe('gamepad');
    expect(controller.getLocalAim().hasAim).toBe(false);

    // Return stick to rest, then touch screen -> immediately returns to 'touch' & clears aim
    gp.axes[0] = 0.08;
    controller.sampleFrame();
    controller.handlePointerMove({
      pointerType: 'mouse',
      pointerId: 1,
      clientX: 500,
      clientY: 300,
    });
    expect(controller.getInputMode()).toBe('keyboard');
    expect(controller.getLocalAim().hasAim).toBe(true);

    // Touch canvas -> immediate switch to 'touch' with activeTouchPointers = 1
    controller.handlePointerDown({
      pointerType: 'touch',
      pointerId: 20,
      button: 0,
      clientX: 100,
      clientY: 100,
    });
    expect(controller.getInputMode()).toBe('touch');
    expect(controller.getLocalAim().hasAim).toBe(false);

    // Even after 600ms, activeTouchPointers === 1 blocks gamepad button rising edge!
    vi.advanceTimersByTime(600);
    gp.setButton(0, true);
    controller.sampleFrame();
    expect(controller.getInputMode()).toBe('touch');

    // Release touch pointer at t=11100; button 0 is still held (no rising edge!)
    controller.handlePointerUp({ pointerType: 'touch', pointerId: 20, button: 0 });
    vi.advanceTimersByTime(500);
    controller.sampleFrame(); // held button without rising edge must NOT wake
    expect(controller.getInputMode()).toBe('touch');

    // Touch tap resets 400ms hysteresis timer
    gp.setButton(0, false);
    controller.sampleFrame();
    controller.pressTouchAction('jump', { pointerId: 21 });
    controller.releaseTouchAction('jump', 21);

    // 399ms after touch release: button rising edge STILL blocked by 400ms hysteresis!
    vi.advanceTimersByTime(399);
    gp.setButton(0, true);
    controller.sampleFrame();
    expect(controller.getInputMode()).toBe('touch');

    // 1ms later (400ms total): fresh button rising edge switches cleanly to 'gamepad'!
    vi.advanceTimersByTime(1);
    gp.setButton(1, true);
    controller.sampleFrame();
    expect(controller.getInputMode()).toBe('gamepad');
    expect(controller.getLocalAim().hasAim).toBe(false);

    expect(modeEvents).toEqual(['touch', 'gamepad', 'keyboard', 'touch', 'gamepad']);

    // Capability helper sanity check
    expect(
      detectTouchCapabilities(
        { matchMedia: (q: string) => ({ matches: q.includes('coarse') }) as MediaQueryList },
        { maxTouchPoints: 5 },
      ),
    ).toEqual({ hasTouch: true, isCoarsePointer: true, isTouchPrimary: true });
    expect(detectTouchCapabilities(null, { maxTouchPoints: 0 })).toEqual({
      hasTouch: false,
      isCoarsePointer: false,
      isTouchPrimary: false,
    });
  });
});

describe('Ink Forge touch foundation: PointerEvent, MAX_RAW_POINTS=192, 900ms window, touchFreehandActive, preset, and bridge ref', () => {
  it('enforces MAX_RAW_POINTS=192, gates touch pointers to touchFreehandActive with pointerId isolation, and uses 900ms touch vs 420ms desktop multi-stroke window', () => {
    vi.useFakeTimers();
    vi.setSystemTime(20_000);
    vi.stubGlobal('PointerEvent', FakePointerEvent);

    expect(MAX_RAW_POINTS).toBe(192);
    expect(DESKTOP_SECOND_STROKE_WINDOW_MS).toBe(420);
    expect(TOUCH_SECOND_STROKE_WINDOW_MS).toBe(900);
    const strokeBuf: { x: number; y: number }[] = [];
    for (let i = 0; i < 200; i++) appendSampledStrokePoint(strokeBuf, i * 12, 0);
    expect(strokeBuf).toHaveLength(192);

    const { win, doc, canvas } = createMockDomEnv();
    const commits: SketchCommitPayload[] = [];
    const suppressMouseAttack = vi.fn();
    const playSfx = vi.fn();

    const sketchCtrl = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => makePlayer({ x: 0, y: 0, chalk: 90 }),
      getStagePlatforms: () => [],
      screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
      onCommitSketch: (payload) => commits.push(payload),
      onSuppressMouseAttack: suppressMouseAttack,
      onPlaySfx: playSfx,
    });
    sketchCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);

    expect(canvas.listenerCount('pointerdown')).toBe(1);
    expect(canvas.listenerCount('mousedown')).toBe(0);
    expect(win.listenerCount('pointercancel')).toBe(1);
    expect(win.listenerCount('pagehide')).toBe(1);
    expect(win.listenerCount('orientationchange')).toBe(1);

    // 1. Touch pointer on canvas is IGNORED when touchFreehandActive === false (even if KeyV held!)
    win.dispatch('keydown', { code: 'KeyV', repeat: false, target: null });
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 1,
      button: 0,
      clientX: 0,
      clientY: 0,
    });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 120, clientY: 0 });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 1, button: 0 });
    expect(commits).toHaveLength(0);

    // 2. Desktop pen stroke (L-shaped ranged gun) uses 420ms multi-stroke window
    canvas.dispatch('pointerdown', {
      pointerType: 'pen',
      pointerId: 2,
      button: 0,
      clientX: 0,
      clientY: 60,
    });
    win.dispatch('pointermove', { pointerType: 'pen', pointerId: 2, clientX: 0, clientY: 0 });
    win.dispatch('pointermove', { pointerType: 'pen', pointerId: 2, clientX: 120, clientY: 0 });
    win.dispatch('pointerup', { pointerType: 'pen', pointerId: 2, button: 0 });
    expect(commits).toHaveLength(0); // awaiting 2nd stroke
    vi.advanceTimersByTime(419);
    expect(commits).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(commits).toHaveLength(1);
    win.dispatch('keyup', { code: 'KeyV' });

    // 3. Touch freehand mode: accepts touch strokes, isolates by activeStrokePointerId, uses 900ms window!
    sketchCtrl.setTouchFreehandActive(true);
    expect(sketchCtrl.isTouchFreehandActive()).toBe(true);
    expect(suppressMouseAttack).toHaveBeenLastCalledWith(true);

    // Start stroke with pointerId=10; sibling pointerId=11 down/move/cancel MUST NOT disrupt stroke 10!
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 10,
      button: 0,
      clientX: 0,
      clientY: 60,
    });
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 11,
      button: 0,
      clientX: 500,
      clientY: 500,
    });
    win.dispatch('pointermove', {
      pointerType: 'touch',
      pointerId: 11,
      clientX: 600,
      clientY: 500,
    });
    win.dispatch('pointercancel', { pointerType: 'touch', pointerId: 11 });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 10, clientX: 0, clientY: 0 });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 10, clientX: 120, clientY: 0 });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 10, button: 0 });

    // At 500ms (> 420ms desktop window, < 900ms touch window), MUST still await 2nd stroke!
    vi.advanceTimersByTime(500);
    expect(commits).toHaveLength(1);
    const awaitingDraft = getActiveSketchDraft();
    expect(awaitingDraft?.mode).toBe('freehand');
    if (awaitingDraft?.mode === 'freehand') {
      expect(awaitingDraft.awaitingSecondStroke).toBe(true);
    }

    // At 899ms still awaiting; at 900ms auto-commits cleanly!
    vi.advanceTimersByTime(399);
    expect(commits).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(commits).toHaveLength(2);

    // 3b. Drawing a 2nd touch stroke at t=650ms (past 420ms desktop window, inside 900ms touch window)
    //     commits both strokes together immediately!
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 12,
      button: 0,
      clientX: 0,
      clientY: 60,
    });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 12, clientX: 0, clientY: 0 });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 12, clientX: 120, clientY: 0 });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 12, button: 0 });
    vi.advanceTimersByTime(650);
    expect(commits).toHaveLength(2);
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 13,
      button: 0,
      clientX: 40,
      clientY: -20,
    });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 13, clientX: 80, clientY: -20 });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 13, button: 0 });
    expect(commits).toHaveLength(3);
    expect(commits[2]?.strokes).toHaveLength(2);

    // 4. pointercancel on activeStrokePointerId aborts ONLY the active stroke without exiting touchFreehandActive
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 15,
      button: 0,
      clientX: 0,
      clientY: 0,
    });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 15, clientX: 120, clientY: 0 });
    win.dispatch('pointercancel', { pointerType: 'touch', pointerId: 15 });
    expect(sketchCtrl.isTouchFreehandActive()).toBe(true);
    expect(commits).toHaveLength(3);

    // 5. submitTouchWheelPreset emits wire-valid clamped preset & exits prior freehand draft
    const submitted = sketchCtrl.submitTouchWheelPreset({
      kind: 'ranged',
      sizeRatio: 1.5,
      angleRad: Math.PI * 3,
      attachment: 'scope',
      offsetX: 9999,
      offsetY: -9999,
    });
    expect(submitted).toBe(true);
    expect(sketchCtrl.isTouchFreehandActive()).toBe(false);
    expect(commits).toHaveLength(4);
    expect(SketchCommitPayloadSchema.safeParse(commits[3]).success).toBe(true);
    expect(commits[3]?.gamepadPreset?.attachment).toBe('scope');
    expect(commits[3]?.gamepadPreset?.sizeRatio).toBe(1);

    // 6. cancelTouchSketch exits freehand silently by default and restores mouse attack
    sketchCtrl.setTouchFreehandActive(true);
    playSfx.mockClear();
    sketchCtrl.cancelTouchSketch();
    expect(sketchCtrl.isTouchFreehandActive()).toBe(false);
    expect(suppressMouseAttack).toHaveBeenLastCalledWith(false);
    expect(getActiveSketchDraft()).toBeNull();
    expect(playSfx).not.toHaveBeenCalledWith('chalk_erase');

    sketchCtrl.detach();
    expect(win.listenerCount()).toBe(0);
    expect(doc.listenerCount()).toBe(0);
    expect(canvas.listenerCount()).toBe(0);
  });

  it('returns a referentially stable SketchInputController ref from useSketchInputBridge across re-renders and clears on unmount', () => {
    const { win, doc, canvas } = createMockDomEnv();
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', doc);

    const alivePlayer = makePlayer({ id: 'p1', lifecycle: 'ALIVE', chalk: 80 });
    const roomState = makeRoomState({
      phase: 'ROUND_ACTIVE',
      config: { ...makeRoomState().config, matchMode: 'sketch_brawl' },
    });

    const commits: SketchCommitPayload[] = [];
    const session: SketchBridgeSessionLike = {
      roomState,
      hudSnapshot: null,
      localPlayerId: 'p1',
      activePhase: 'ROUND_ACTIVE' as GamePhase,
      canvasRef: { current: canvas as unknown as HTMLCanvasElement },
      rendererRef: {
        current: {
          screenToWorld: (sx: number, sy: number) => ({ x: sx, y: sy }),
        } as unknown as ArenaRenderer,
      },
      inputRef: {
        current: {
          setSketchGamepadMode: vi.fn(),
          setSuppressMouseAttack: vi.fn(),
          setSuppressGamepadWheel: vi.fn(),
        } as unknown as InputController,
      },
      latestLocalPlayerRef: { current: alivePlayer as PackedPlayer },
      sampledLocalPlayerRef: { current: alivePlayer as PackedPlayer },
      transport: {
        commitSketch: vi.fn((p: SketchCommitPayload) => commits.push(p)),
      } as unknown as GameTransport,
      sfx: { play: vi.fn() } as unknown as SfxEngine,
    };

    const capturedRefs: SketchInputControllerRef[] = [];
    function BridgeProbe({ blocked }: { readonly blocked: boolean }) {
      hookHarness.beginRender();
      capturedRefs.push(useSketchInputBridge(session, blocked));
      return null;
    }

    hookHarness.beginSession();
    try {
      renderToStaticMarkup(createElement(BridgeProbe, { blocked: false }));
      hookHarness.flushCommit();
      renderToStaticMarkup(createElement(BridgeProbe, { blocked: false }));
      hookHarness.flushCommit();

      expect(capturedRefs).toHaveLength(2);
      expect(capturedRefs[0]).toBe(capturedRefs[1]);
      expect(capturedRefs[0]!.current).toBeInstanceOf(SketchInputController);

      const ctrl = capturedRefs[0]!.current!;
      expect(ctrl.submitTouchWheelPreset({ kind: 'platform', sizeRatio: 0.6, angleRad: 0 })).toBe(
        true,
      );
      expect(commits).toHaveLength(1);

      hookHarness.endSession();
      expect(capturedRefs[0]!.current).toBeNull();
    } finally {
      hookHarness.endSession();
    }
  });

  it('Finding 1A & 1B: resumes remaining 2nd-stroke window or auto-commits on pointercancel and <8px taps (touch + unarmed desktop)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(30_000);
    vi.stubGlobal('PointerEvent', FakePointerEvent);

    const { win, canvas } = createMockDomEnv();
    const commits: SketchCommitPayload[] = [];
    const sketchCtrl = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => makePlayer({ x: 0, y: 0, chalk: 90 }),
      getStagePlatforms: () => [],
      screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
      onCommitSketch: (payload) => commits.push(payload),
      onSuppressMouseAttack: vi.fn(),
    });
    sketchCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);
    sketchCtrl.setTouchFreehandActive(true);

    const drawTouchWeaponStroke1 = (pointerId: number) => {
      canvas.dispatch('pointerdown', {
        pointerType: 'touch',
        pointerId,
        button: 0,
        clientX: 0,
        clientY: 60,
      });
      win.dispatch('pointermove', { pointerType: 'touch', pointerId, clientX: 0, clientY: 0 });
      win.dispatch('pointermove', { pointerType: 'touch', pointerId, clientX: 120, clientY: 0 });
      win.dispatch('pointerup', { pointerType: 'touch', pointerId, button: 0 });
    };

    // Counterexample 1A (touch): palm graze pointercancel at t=200ms of 900ms window
    // MUST resume timer for remaining 700ms and auto-commit Stroke 1 at t=900ms!
    drawTouchWeaponStroke1(1);
    vi.advanceTimersByTime(200);
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 2,
      button: 0,
      clientX: 300,
      clientY: 300,
    });
    win.dispatch('pointercancel', { pointerType: 'touch', pointerId: 2 });
    const draftAfterCancel = getActiveSketchDraft();
    expect(draftAfterCancel?.mode).toBe('freehand');
    if (draftAfterCancel?.mode === 'freehand') {
      expect(draftAfterCancel.awaitingSecondStroke).toBe(true);
    }
    vi.advanceTimersByTime(699);
    expect(commits).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(commits).toHaveLength(1);

    // Counterexample 1A (held past deadline): pointercancel at t=950ms immediately auto-commits Stroke 1
    drawTouchWeaponStroke1(3);
    vi.advanceTimersByTime(200);
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 4,
      button: 0,
      clientX: 300,
      clientY: 300,
    });
    vi.advanceTimersByTime(750); // t=950ms > 900ms deadline
    win.dispatch('pointercancel', { pointerType: 'touch', pointerId: 4 });
    expect(commits).toHaveLength(2);

    // Counterexample 1B (touch): <8px tap (<2 sampled points) at t=300ms resumes remaining 600ms & auto-commits
    drawTouchWeaponStroke1(5);
    vi.advanceTimersByTime(300);
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 6,
      button: 0,
      clientX: 50,
      clientY: 50,
    });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 6, clientX: 53, clientY: 53 });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 6, button: 0 });
    const draftAfterTap = getActiveSketchDraft();
    expect(draftAfterTap?.mode).toBe('freehand');
    if (draftAfterTap?.mode === 'freehand') {
      expect(draftAfterTap.awaitingSecondStroke).toBe(true);
    }
    vi.advanceTimersByTime(599);
    expect(commits).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(commits).toHaveLength(3);

    // Counterexample 1B (touch): <8px tap held past 900ms deadline immediately auto-commits on pointerup
    drawTouchWeaponStroke1(7);
    vi.advanceTimersByTime(200);
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 8,
      button: 0,
      clientX: 50,
      clientY: 50,
    });
    vi.advanceTimersByTime(760);
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 8, button: 0 });
    expect(commits).toHaveLength(4);

    // Counterexample 1B (desktop): <8px tap during 420ms window resumes remaining time & commits
    sketchCtrl.setTouchFreehandActive(false);
    win.dispatch('keydown', { code: 'KeyV', repeat: false, target: null });
    canvas.dispatch('pointerdown', {
      pointerType: 'mouse',
      pointerId: 9,
      button: 0,
      clientX: 0,
      clientY: 60,
    });
    win.dispatch('pointermove', { pointerType: 'mouse', pointerId: 9, clientX: 0, clientY: 0 });
    win.dispatch('pointermove', { pointerType: 'mouse', pointerId: 9, clientX: 120, clientY: 0 });
    win.dispatch('pointerup', { pointerType: 'mouse', pointerId: 9, button: 0 });
    vi.advanceTimersByTime(150);
    canvas.dispatch('pointerdown', {
      pointerType: 'mouse',
      pointerId: 9,
      button: 0,
      clientX: 10,
      clientY: 10,
    });
    win.dispatch('pointerup', { pointerType: 'mouse', pointerId: 9, button: 0 });
    vi.advanceTimersByTime(269);
    expect(commits).toHaveLength(4);
    vi.advanceTimersByTime(1);
    expect(commits).toHaveLength(5);
    win.dispatch('keyup', { code: 'KeyV' });
    sketchCtrl.detach();

    // Counterexample 1B (desktop unarmed after KeyV release during 2nd-stroke window):
    // direct sketchTouchBridge + SecondStrokeWindowTimer test proves Stroke 1 is NEVER stranded as a ghost draft
    const freehand = createSketchFreehandState();
    freehand.completedStrokes.push([
      { x: 0, y: 60 },
      { x: 0, y: 0 },
      { x: 120, y: 0 },
    ]);
    const directCommits = vi.fn(() => {
      freehand.completedStrokes = [];
    });
    const syncSpy = vi.fn();
    const timer = new SecondStrokeWindowTimer(() => {
      if (freehand.completedStrokes.length > 0 && !freehand.drawing) directCommits();
    });
    const cb = {
      isEnabled: () => true,
      isFreehandDrawArmed: () => false, // KeyV already released!
      hasSecondStrokeTimer: () => timer.isArmed(),
      pauseSecondStrokeTimer: () => timer.pause(),
      startSecondStrokeTimer: (ms: number) => timer.start(ms),
      resumeOrCommitPendingStrokes: () => {
        if (freehand.completedStrokes.length === 0) {
          timer.clear();
          syncSpy();
          return;
        }
        if (timer.resume()) {
          syncSpy();
          return;
        }
        directCommits();
      },
      screenToWorld: (sx: number, sy: number) => ({ x: sx, y: sy }),
      scheduleDraftSync: vi.fn(),
      flushDraftSyncNow: vi.fn(),
      cancelDraftBatcher: vi.fn(),
      syncFreehandDraft: syncSpy,
      commitCurrentFreehand: directCommits,
      cancelDraft: vi.fn(),
    };

    // Case i: <8px tap at t=100ms while KeyV unarmed -> re-arms for remaining 320ms, commits at t=420ms!
    timer.start(DESKTOP_SECOND_STROKE_WINDOW_MS);
    vi.advanceTimersByTime(100);
    handleSketchPointerDown(
      freehand,
      { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 20, clientY: 20 },
      cb,
    );
    handleSketchPointerUp(
      freehand,
      { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 22, clientY: 22 },
      cb,
    );
    expect(timer.isArmed()).toBe(true);
    expect(directCommits).toHaveBeenCalledTimes(0);
    vi.advanceTimersByTime(320);
    expect(directCommits).toHaveBeenCalledTimes(1);

    // Case ii: pointercancel after deadline elapsed while KeyV unarmed -> immediately commits!
    freehand.completedStrokes.push([
      { x: 0, y: 60 },
      { x: 0, y: 0 },
      { x: 120, y: 0 },
    ]);
    timer.start(DESKTOP_SECOND_STROKE_WINDOW_MS);
    vi.advanceTimersByTime(100);
    handleSketchPointerDown(
      freehand,
      { pointerType: 'mouse', pointerId: 2, button: 0, clientX: 20, clientY: 20 },
      cb,
    );
    vi.advanceTimersByTime(350); // past 420ms deadline
    handleSketchPointerCancel(
      freehand,
      { pointerType: 'mouse', pointerId: 2, clientX: 20, clientY: 20 },
      cb,
    );
    expect(timer.isArmed()).toBe(false);
    expect(directCommits).toHaveBeenCalledTimes(2);
  });

  it('MouseEvent fallback when PointerEvent is undefined works cleanly on both pointerMouseBridge and sketchTouchBridge', () => {
    vi.useFakeTimers();
    vi.stubGlobal('PointerEvent', undefined);
    expect(supportsPointerEvents()).toBe(false);

    const { win, doc, canvas } = createMockDomEnv();
    const onLocalAttack = vi.fn();
    const onLocalSpecial = vi.fn();
    const commits: SketchCommitPayload[] = [];

    const inputCtrl = new InputController({
      onInputFrame: vi.fn(),
      getLocalPlayerScreenPos: () => ({ x: 200, y: 200 }),
      onLocalAttack,
      onLocalSpecial,
    });
    const sketchCtrl = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => makePlayer({ x: 0, y: 0, chalk: 90 }),
      getStagePlatforms: () => [],
      screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
      onCommitSketch: (payload) => commits.push(payload),
      onSuppressMouseAttack: (s) => inputCtrl.setSuppressMouseAttack(s),
    });

    sketchCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);
    inputCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);

    // MouseEvent listeners bound (0 PointerEvent listeners)
    expect(canvas.listenerCount('mousedown')).toBe(2);
    expect(canvas.listenerCount('pointerdown')).toBe(0);
    expect(win.listenerCount('mousemove')).toBe(2);
    expect(win.listenerCount('mouseup')).toBe(2);
    expect(win.listenerCount('pointermove')).toBe(0);
    expect(win.listenerCount('pointercancel')).toBe(0);

    // InputController MouseEvent aim, LMB attack, and RMB special
    win.dispatch('mousemove', { clientX: 200, clientY: 100 });
    expect(inputCtrl.getLocalAim()).toEqual({ aimX: 0, aimY: -1, hasAim: true });
    canvas.dispatch('mousedown', { button: 0, clientX: 200, clientY: 100 });
    expect(onLocalAttack).toHaveBeenCalledTimes(1);
    expect(inputCtrl.sampleFrame().attack).toBe(true);
    win.dispatch('mouseup', { button: 0 });
    expect(inputCtrl.sampleFrame().attack).toBe(false);
    canvas.dispatch('mousedown', { button: 2, clientX: 200, clientY: 100 });
    expect(onLocalSpecial).toHaveBeenCalledTimes(1);

    // SketchInputController MouseEvent capture-phase draw suppresses InputController LMB attack
    win.dispatch('keydown', { code: 'KeyV', repeat: false, target: null });
    canvas.dispatch('mousedown', { button: 0, clientX: 0, clientY: 0 });
    win.dispatch('mousemove', { clientX: 160, clientY: 0 });
    win.dispatch('mouseup', { button: 0 });
    win.dispatch('keyup', { code: 'KeyV' });
    expect(onLocalAttack).toHaveBeenCalledTimes(1);
    expect(commits).toHaveLength(1);

    // Symmetric teardown removes every listener
    sketchCtrl.detach();
    inputCtrl.detach();
    expect(win.listenerCount()).toBe(0);
    expect(doc.listenerCount()).toBe(0);
    expect(canvas.listenerCount()).toBe(0);
  });
});
