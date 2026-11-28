import { Fragment, cloneElement, createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GamePhase, PackedPlayer, PackedPveState } from '@monkeys-law/shared';

interface HookEffectSlot {
  deps: readonly unknown[] | undefined;
  cleanup: (() => void) | undefined;
}

interface ComponentInstance {
  readonly states: unknown[];
  readonly refs: Array<{ current: unknown }>;
  readonly effects: HookEffectSlot[];
  stateCursor: number;
  refCursor: number;
  effectCursor: number;
}

const hookRuntime = vi.hoisted(() => {
  const instances = new Map<string, ComponentInstance>();
  const pathStack: string[] = [];
  const visitedPaths = new Set<string>();
  const pendingEffects: Array<{
    readonly path: string;
    readonly index: number;
    readonly effect: () => void | (() => void);
    readonly deps: readonly unknown[] | undefined;
  }> = [];
  let active = false;

  function depsChanged(
    prev: readonly unknown[] | undefined,
    next: readonly unknown[] | undefined,
  ): boolean {
    if (!prev || !next || prev.length !== next.length) return true;
    for (let i = 0; i < next.length; i++) {
      if (!Object.is(prev[i], next[i])) return true;
    }
    return false;
  }

  function currentInstance(): ComponentInstance | null {
    if (!active || pathStack.length === 0) return null;
    const path = pathStack[pathStack.length - 1]!;
    let inst = instances.get(path);
    if (!inst) {
      inst = { states: [], refs: [], effects: [], stateCursor: 0, refCursor: 0, effectCursor: 0 };
      instances.set(path, inst);
    }
    return inst;
  }

  return {
    beginSession() {
      this.unmountAll();
      active = true;
    },
    beginRender() {
      visitedPaths.clear();
      pendingEffects.length = 0;
      pathStack.length = 0;
    },
    enterPath(path: string) {
      pathStack.push(path);
      visitedPaths.add(path);
      const inst = currentInstance();
      if (inst) {
        inst.stateCursor = 0;
        inst.refCursor = 0;
        inst.effectCursor = 0;
      }
    },
    exitPath() {
      pathStack.pop();
    },
    commit() {
      for (const [path, inst] of Array.from(instances.entries())) {
        if (!visitedPaths.has(path)) {
          for (const slot of inst.effects) slot.cleanup?.();
          instances.delete(path);
        }
      }
      const batch = pendingEffects.splice(0, pendingEffects.length);
      for (const item of batch) {
        const inst = instances.get(item.path);
        if (!inst) continue;
        inst.effects[item.index]?.cleanup?.();
        const cleanup = item.effect();
        inst.effects[item.index] = {
          deps: item.deps,
          cleanup: typeof cleanup === 'function' ? cleanup : undefined,
        };
      }
    },
    unmountAll() {
      for (const inst of instances.values()) {
        for (const slot of inst.effects) slot.cleanup?.();
      }
      instances.clear();
      visitedPaths.clear();
      pendingEffects.length = 0;
      pathStack.length = 0;
      active = false;
    },
    useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] | null {
      const inst = currentInstance();
      if (!inst) return null;
      const idx = inst.stateCursor++;
      if (!(idx in inst.states)) {
        inst.states[idx] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        inst.states[idx] =
          typeof next === 'function' ? (next as (prev: T) => T)(inst.states[idx] as T) : next;
      };
      return [inst.states[idx] as T, setState];
    },
    useRef<T>(initial: T): { current: T } | null {
      const inst = currentInstance();
      if (!inst) return null;
      const idx = inst.refCursor++;
      if (!(idx in inst.refs)) {
        inst.refs[idx] = { current: initial };
      }
      return inst.refs[idx] as { current: T };
    },
    useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): boolean {
      const inst = currentInstance();
      if (!inst) return false;
      const path = pathStack[pathStack.length - 1]!;
      const index = inst.effectCursor++;
      const prev = inst.effects[index];
      if (!prev || deps === undefined || depsChanged(prev.deps, deps)) {
        pendingEffects.push({ path, index, effect, deps });
      }
      return true;
    },
    useSyncExternalStore<T>(
      subscribe: (onStoreChange: () => void) => () => void,
      getSnapshot: () => T,
    ): { readonly handled: boolean; readonly value?: T } {
      const inst = currentInstance();
      if (!inst) return { handled: false };
      this.useEffect(() => subscribe(() => {}), [subscribe]);
      return { handled: true, value: getSnapshot() };
    },
  };
});

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: <T>(initial: T | (() => T)) => {
      const mocked = hookRuntime.useState(initial);
      return mocked ?? actual.useState(initial);
    },
    useRef: <T>(initial: T) => {
      const mocked = hookRuntime.useRef(initial);
      return mocked ?? actual.useRef(initial);
    },
    useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => {
      if (hookRuntime.useEffect(effect, deps)) return;
      return actual.useEffect(effect, deps);
    },
    useSyncExternalStore: <T>(
      subscribe: (onStoreChange: () => void) => () => void,
      getSnapshot: () => T,
      getServerSnapshot?: () => T,
    ) => {
      const mocked = hookRuntime.useSyncExternalStore(subscribe, getSnapshot);
      if (mocked.handled) return mocked.value as T;
      return actual.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
    },
  };
});

import { I18nProvider } from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';
import {
  TOUCH_HAPTIC_PATTERNS,
  supportsTouchHaptics,
  triggerTouchHaptic,
} from '../input/haptics.js';
import { InputController } from '../input/inputController.js';
import {
  DEFAULT_TOUCH_CONTROLS_SETTINGS,
  TOUCH_BUTTON_SCALE_MAX,
  TOUCH_BUTTON_SCALE_MIN,
  TOUCH_OPACITY_MAX,
  TOUCH_OPACITY_MIN,
  TOUCH_SETTINGS_CHANGE_EVENT,
  TOUCH_SETTINGS_STORAGE_KEY,
  normalizeTouchControlsSettings,
  readTouchControlsSettings,
  writeTouchControlsSettings,
} from '../input/touchSettings.js';
import {
  CombatActionPad,
  SPECIAL_SWIPE_THRESHOLD_PX,
  isTouchItemButtonVisible,
  resolveSpecialSwipeDirY,
} from '../ui/touch/CombatActionPad.js';
import {
  TouchControlsOverlay,
  isPlayableTouchPhase,
  shouldShowTouchControlsOverlay,
} from '../ui/touch/TouchControlsOverlay.js';
import { TouchControlsSettingsSection } from '../ui/touch/TouchControlsSettingsSection.js';
import {
  JOYSTICK_DEADZONE,
  PLATFORM_DROP_THROUGH_THRESHOLD,
  VirtualJoystick,
  clampFloatingStickOrigin,
  computeTouchStickVector,
} from '../ui/touch/VirtualJoystick.js';
import { makePlayer } from './helpers/snapshotFixtures.js';
import { MemoryStorage, extractNodeText, findElements } from './uiTestUtils.js';

interface CaptureSlot {
  node: CapturedTree;
}
type CapturedTree =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly CapturedTree[]
  | { readonly __slot: CaptureSlot }
  | { readonly __el: ReactElement<Record<string, unknown>>; readonly __children: CapturedTree };

function wrapWithPaths(
  node: ReactNode,
  parentPath: string,
): {
  readonly renderable: ReactNode;
  readonly captured: CapturedTree;
} {
  if (
    node == null ||
    typeof node === 'boolean' ||
    typeof node === 'string' ||
    typeof node === 'number'
  ) {
    return { renderable: node, captured: node };
  }
  if (Array.isArray(node)) {
    const renderables: ReactNode[] = [];
    const capturedItems: CapturedTree[] = [];
    node.forEach((child, idx) => {
      const wrapped = wrapWithPaths(child, `${parentPath}[${idx}]`);
      renderables.push(wrapped.renderable);
      capturedItems.push(wrapped.captured);
    });
    return { renderable: renderables, captured: capturedItems };
  }
  if (!isValidElement<Record<string, unknown>>(node)) {
    return { renderable: node, captured: null };
  }
  if (node.type === Fragment) {
    const wrapped = wrapWithPaths(node.props['children'] as ReactNode, `${parentPath}/F`);
    const renderable = Array.isArray(wrapped.renderable)
      ? createElement(Fragment, { key: node.key }, ...wrapped.renderable)
      : createElement(Fragment, { key: node.key }, wrapped.renderable);
    return { renderable, captured: wrapped.captured };
  }
  if (typeof node.type === 'function') {
    const fn = node.type as ((props: Record<string, unknown>) => ReactNode) & { name?: string };
    const slot: CaptureSlot = { node: null };
    const seg = `${fn.name || 'Anon'}${node.key != null ? `#${String(node.key)}` : ''}`;
    const nextPath = `${parentPath}/${seg}`;
    return {
      renderable: createElement(StatefulProxy, {
        key: node.key,
        component: fn,
        componentProps: node.props,
        path: nextPath,
        slot,
      }),
      captured: { __slot: slot },
    };
  }
  if ('children' in node.props) {
    const wrapped = wrapWithPaths(
      node.props['children'] as ReactNode,
      `${parentPath}/${String(node.type)}`,
    );
    const renderable = Array.isArray(wrapped.renderable)
      ? cloneElement(node, undefined, ...wrapped.renderable)
      : cloneElement(node, undefined, wrapped.renderable);
    return { renderable, captured: { __el: node, __children: wrapped.captured } };
  }
  return { renderable: node, captured: { __el: node, __children: undefined } };
}

function StatefulProxy({
  component,
  componentProps,
  path,
  slot,
}: {
  readonly component: (props: Record<string, unknown>) => ReactNode;
  readonly componentProps: Record<string, unknown>;
  readonly path: string;
  readonly slot: CaptureSlot;
}): ReactNode {
  hookRuntime.enterPath(path);
  try {
    const rendered = component(componentProps);
    const wrapped = wrapWithPaths(rendered, path);
    slot.node = wrapped.captured;
    return wrapped.renderable;
  } finally {
    hookRuntime.exitPath();
  }
}

function materialize(tree: CapturedTree): ReactNode {
  if (
    tree == null ||
    typeof tree === 'boolean' ||
    typeof tree === 'string' ||
    typeof tree === 'number'
  ) {
    return tree;
  }
  if (Array.isArray(tree)) return tree.map(materialize);
  if ('__slot' in tree) return materialize(tree.__slot.node);
  if ('__el' in tree) {
    if (tree.__children === undefined) return tree.__el;
    return cloneElement(tree.__el, undefined, materialize(tree.__children));
  }
  return null;
}

function createMountedSession(locale: Locale = 'en') {
  hookRuntime.beginSession();
  return {
    render(element: ReactElement): ReactNode {
      hookRuntime.beginRender();
      const rootSlot: CaptureSlot = { node: null };
      function RootHost() {
        const wrapped = wrapWithPaths(element, 'root');
        rootSlot.node = wrapped.captured;
        return wrapped.renderable;
      }
      renderToStaticMarkup(
        createElement(I18nProvider, { initialLocale: locale }, createElement(RootHost)),
      );
      hookRuntime.commit();
      return materialize(rootSlot.node);
    },
    unmount() {
      hookRuntime.unmountAll();
    },
  };
}

function byTestId(tree: ReactNode, testId: string): ReactElement<Record<string, unknown>> {
  const found = findElements(tree, (el) => el.props['data-testid'] === testId);
  expect(found.length, `expected element with data-testid="${testId}"`).toBeGreaterThan(0);
  return found[0]!;
}

function queryByTestId(
  tree: ReactNode,
  testId: string,
): ReactElement<Record<string, unknown>> | null {
  return findElements(tree, (el) => el.props['data-testid'] === testId)[0] ?? null;
}

function makePointerEvent(
  overrides: {
    readonly pointerId?: number;
    readonly clientX?: number;
    readonly clientY?: number;
    readonly pointerType?: string;
    readonly button?: number;
    readonly rect?: { left: number; top: number; width: number; height: number };
  } = {},
) {
  const rect = overrides.rect ?? { left: 0, top: 0, width: 240, height: 220 };
  return {
    pointerId: overrides.pointerId ?? 1,
    clientX: overrides.clientX ?? 100,
    clientY: overrides.clientY ?? 100,
    pointerType: overrides.pointerType ?? 'touch',
    button: overrides.button ?? 0,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    currentTarget: {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
      getBoundingClientRect: () => rect,
    },
  };
}

function stubTouchBrowserWindow(options?: {
  readonly coarse?: boolean;
  readonly maxTouchPoints?: number;
  readonly storage?: MemoryStorage;
  readonly width?: number;
  readonly height?: number;
}) {
  const listeners = new Map<string, Set<(ev: Event) => void>>();
  const storage = options?.storage ?? new MemoryStorage();
  const coarse = options?.coarse ?? true;
  const maxTouchPoints = options?.maxTouchPoints ?? (coarse ? 5 : 0);
  const win = {
    innerWidth: options?.width ?? 844,
    innerHeight: options?.height ?? 390,
    localStorage: storage,
    visualViewport: {
      width: options?.width ?? 844,
      height: options?.height ?? 390,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
    matchMedia: vi.fn((query: string) => ({
      matches:
        query === '(pointer: coarse)' ? coarse : query === '(pointer: fine)' ? !coarse : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
    addEventListener: vi.fn((type: string, fn: (ev: Event) => void) => {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: (ev: Event) => void) => {
      listeners.get(type)?.delete(fn);
    }),
    dispatchEvent: vi.fn((ev: Event) => {
      for (const fn of listeners.get(ev.type) ?? []) fn(ev);
      return true;
    }),
  };
  vi.stubGlobal('window', win);
  vi.stubGlobal('navigator', { maxTouchPoints });
  return { win, storage, listeners };
}

function makeMockGamepad(
  overrides: {
    readonly id?: string;
    readonly index?: number;
    readonly axes?: readonly number[];
    readonly pressedButtons?: readonly number[];
  } = {},
): Gamepad {
  const pressedSet = new Set(overrides.pressedButtons ?? []);
  return {
    id: overrides.id ?? 'BT Pad',
    index: overrides.index ?? 0,
    connected: true,
    mapping: 'standard',
    timestamp: 0,
    vibrationActuator: null,
    hapticActuators: [],
    axes: overrides.axes ?? [0, 0, -1, -1],
    buttons: Array.from({ length: 16 }, (_, idx) => ({
      pressed: pressedSet.has(idx),
      touched: pressedSet.has(idx),
      value: pressedSet.has(idx) ? 1 : 0,
    })),
  } as unknown as Gamepad;
}

afterEach(() => {
  hookRuntime.unmountAll();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('haptics.ts', () => {
  it('triggers navigator.vibrate safely when supported and enabled, and no-ops on iOS/disabled/throws', () => {
    const vibrate = vi.fn(() => true);
    expect(supportsTouchHaptics({ vibrate })).toBe(true);
    expect(supportsTouchHaptics({})).toBe(false);

    expect(triggerTouchHaptic('ultimate', true, { vibrate })).toBe(true);
    expect(vibrate).toHaveBeenCalledWith([
      ...(TOUCH_HAPTIC_PATTERNS.ultimate as readonly number[]),
    ]);

    vibrate.mockClear();
    expect(triggerTouchHaptic('medium', false, { vibrate })).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();

    // iOS Safari (no vibrate API)
    expect(triggerTouchHaptic('tap', true, {})).toBe(false);

    // Throwing browser guard
    const throwingNav = {
      vibrate: () => {
        throw new Error('blocked');
      },
    };
    expect(() => triggerTouchHaptic('heavy', true, throwingNav)).not.toThrow();
    expect(triggerTouchHaptic('heavy', true, throwingNav)).toBe(false);
  });
});

describe('touchSettings.ts & TouchControlsSettingsSection', () => {
  it('persists va_touch_settings_v1 with clamped scale/opacity and syncs live to TouchControlsOverlay', () => {
    const { win, storage } = stubTouchBrowserWindow({ coarse: true });

    expect(readTouchControlsSettings(storage)).toEqual(DEFAULT_TOUCH_CONTROLS_SETTINGS);

    const clamped = writeTouchControlsSettings(
      {
        floatingJoystick: false,
        leftHandedMirror: true,
        buttonScale: 4.5,
        opacity: 0.05,
        hapticsEnabled: false,
      },
      storage,
    );
    expect(clamped).toEqual({
      floatingJoystick: false,
      leftHandedMirror: true,
      buttonScale: TOUCH_BUTTON_SCALE_MAX,
      opacity: TOUCH_OPACITY_MIN,
      hapticsEnabled: false,
    });
    expect(storage.getItem(TOUCH_SETTINGS_STORAGE_KEY)).toBe(JSON.stringify(clamped));
    expect(normalizeTouchControlsSettings({ buttonScale: 0.1, opacity: 2.5 })).toEqual({
      ...DEFAULT_TOUCH_CONTROLS_SETTINGS,
      buttonScale: TOUCH_BUTTON_SCALE_MIN,
      opacity: TOUCH_OPACITY_MAX,
    });

    // Reset to defaults in window.localStorage and mount BOTH SettingsSection and Overlay
    storage.clear();
    const controller = new InputController({ onInputFrame: vi.fn() });
    const player = makePlayer({ id: 'p1', lifecycle: 'ALIVE' });
    const session = createMountedSession('en');

    const renderBoth = () =>
      session.render(
        createElement(
          Fragment,
          null,
          createElement(TouchControlsSettingsSection, {}),
          createElement(TouchControlsOverlay, {
            inputController: controller,
            phase: 'ROUND_ACTIVE',
            modalBlocking: false,
            localPlayer: player,
            isBeltScroll: false,
          }),
        ),
      );

    let tree = renderBoth();
    expect(byTestId(tree, 'touch-controls-overlay').props['data-mirror']).toBe('false');
    expect(byTestId(tree, 'touch-virtual-joystick-zone').props['data-floating']).toBe('true');

    // Verify 120Hz toggle is NEVER present in TouchControlsSettingsSection
    const settingsText = extractNodeText(byTestId(tree, 'touch-controls-settings-section'));
    expect(settingsText).not.toMatch(/120\s*hz|high\s*refresh|高刷/i);

    // Toggle Left-Handed Mirror inside TouchControlsSettingsSection -> Overlay updates live!
    const leftHandedSwitch = findElements(
      byTestId(tree, 'touch-controls-settings-section'),
      (el) => el.props['id'] === 'touch-setting-left-handed',
    )[0]!;
    (leftHandedSwitch.props['onClick'] as (ev: { currentTarget: { blur: () => void } }) => void)({
      currentTarget: { blur: vi.fn() },
    });

    expect(win.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: TOUCH_SETTINGS_CHANGE_EVENT }),
    );
    tree = renderBoth();
    expect(byTestId(tree, 'touch-controls-overlay').props['data-mirror']).toBe('true');
    expect(byTestId(tree, 'touch-virtual-joystick-zone').props['data-mirror']).toBe('true');
    expect(byTestId(tree, 'touch-combat-action-pad').props['data-mirror']).toBe('true');

    // Adjust scale and opacity sliders
    const scaleSlider = byTestId(tree, 'touch-setting-scale-slider');
    (scaleSlider.props['onChange'] as (ev: { target: { value: string } }) => void)({
      target: { value: '1.2' },
    });
    const opacitySlider = byTestId(tree, 'touch-setting-opacity-slider');
    (opacitySlider.props['onChange'] as (ev: { target: { value: string } }) => void)({
      target: { value: '0.55' },
    });
    tree = renderBoth();
    expect(extractNodeText(byTestId(tree, 'touch-setting-scale-value'))).toBe('120%');
    expect(extractNodeText(byTestId(tree, 'touch-setting-opacity-value'))).toBe('55%');
    expect(
      (byTestId(tree, 'touch-combat-action-pad').props['style'] as Record<string, unknown>)[
        'opacity'
      ],
    ).toBe(0.55);

    session.unmount();
  });

  it('renders bilingual zh-CN labels cleanly in TouchControlsSettingsSection', () => {
    stubTouchBrowserWindow({ coarse: true });
    const session = createMountedSession('zh-CN');
    const tree = session.render(createElement(TouchControlsSettingsSection, {}));
    const text = extractNodeText(byTestId(tree, 'touch-controls-settings-section'));
    expect(text).toContain('触控设置');
    expect(text).toContain('浮动左摇杆');
    expect(text).toContain('左手镜像布局');
    expect(text).toContain('按键缩放');
    expect(text).toContain('按键透明度');
    expect(text).toContain('触控震动反馈');
    expect(text).not.toMatch(/120\s*hz|高刷/i);
    session.unmount();
  });
});

describe('VirtualJoystick', () => {
  it('applies symmetric ±22° cardinal snap & drop-through cue in 2D Platform vs 360° analog in Belt-Scroll', () => {
    const maxR = 50;
    // Deadzone
    expect(
      computeTouchStickVector(maxR * (JOYSTICK_DEADZONE - 0.02), 0, maxR, false),
    ).toMatchObject({
      moveX: 0,
      moveY: 0,
      dropThroughCue: false,
    });

    // Platform ±20° snaps strictly to pure horizontal (+X / -X) and vertical (+Y / -Y)
    const rad = (deg: number) => (deg * Math.PI) / 180;
    for (const deg of [-20, 20]) {
      const vec = computeTouchStickVector(
        Math.cos(rad(deg)) * maxR,
        Math.sin(rad(deg)) * maxR,
        maxR,
        false,
      );
      expect(vec.moveX).toBeCloseTo(1, 5);
      expect(vec.moveY).toBe(0);
      expect(vec.dropThroughCue).toBe(false);
    }
    for (const deg of [160, -160]) {
      const vec = computeTouchStickVector(
        Math.cos(rad(deg)) * maxR,
        Math.sin(rad(deg)) * maxR,
        maxR,
        false,
      );
      expect(vec.moveX).toBeCloseTo(-1, 5);
      expect(vec.moveY).toBe(0);
    }
    for (const deg of [70, 110]) {
      const vec = computeTouchStickVector(
        Math.cos(rad(deg)) * maxR,
        Math.sin(rad(deg)) * maxR,
        maxR,
        false,
      );
      expect(vec.moveX).toBe(0);
      expect(vec.moveY).toBeCloseTo(1, 5);
      expect(vec.dropThroughCue).toBe(true);
    }
    for (const deg of [-70, -110]) {
      const vec = computeTouchStickVector(
        Math.cos(rad(deg)) * maxR,
        Math.sin(rad(deg)) * maxR,
        maxR,
        false,
      );
      expect(vec.moveX).toBe(0);
      expect(vec.moveY).toBeCloseTo(-1, 5);
      expect(vec.dropThroughCue).toBe(false);
    }

    // Platform 45° diagonal stays analog (outside ±22°)
    const diag = computeTouchStickVector(
      Math.cos(rad(45)) * maxR,
      Math.sin(rad(45)) * maxR,
      maxR,
      false,
    );
    expect(diag.moveX).toBeCloseTo(Math.SQRT1_2, 4);
    expect(diag.moveY).toBeCloseTo(Math.SQRT1_2, 4);
    expect(diag.dropThroughCue).toBe(diag.moveY > PLATFORM_DROP_THROUGH_THRESHOLD);

    // Subtle downward pull below 0.65 does NOT show drop-through cue
    const halfDown = computeTouchStickVector(0, maxR * 0.5, maxR, false);
    expect(halfDown.moveY).toBeGreaterThan(0);
    expect(halfDown.moveY).toBeLessThan(PLATFORM_DROP_THROUGH_THRESHOLD);
    expect(halfDown.dropThroughCue).toBe(false);

    // 2.5D Belt-Scroll keeps smooth 360° analog at +20° (no cardinal snap) and never flags drop-through
    const belt20 = computeTouchStickVector(
      Math.cos(rad(20)) * maxR,
      Math.sin(rad(20)) * maxR,
      maxR,
      true,
    );
    expect(belt20.moveX).toBeCloseTo(Math.cos(rad(20)), 4);
    expect(belt20.moveY).toBeCloseTo(Math.sin(rad(20)), 4);
    expect(belt20.dropThroughCue).toBe(false);

    const beltDown = computeTouchStickVector(0, maxR, maxR, true);
    expect(beltDown.moveY).toBeCloseTo(1, 5);
    expect(beltDown.dropThroughCue).toBe(false);

    // Floating origin clamping keeps cel ring inside zone bounds
    expect(clampFloatingStickOrigin(5, 10, 260, 220, 61)).toEqual({ x: 61, y: 61 });
    expect(clampFloatingStickOrigin(255, 215, 260, 220, 61)).toEqual({ x: 199, y: 159 });
  });

  it('tracks strict per-pointerId isolation, floating/fixed modes, mirror guard, invertControls cue, and unmount release', () => {
    stubTouchBrowserWindow({ coarse: true });
    const controller = new InputController({ onInputFrame: vi.fn() });
    const setStickSpy = vi.spyOn(controller, 'setTouchStick');
    const releaseStickSpy = vi.spyOn(controller, 'releaseTouchStick');
    const session = createMountedSession('en');

    // Floating + left-handed mirror + invertControls badge
    let tree = session.render(
      createElement(VirtualJoystick, {
        inputController: controller,
        isBeltScroll: false,
        invertControls: true,
        floating: true,
        leftHandedMirror: true,
        scale: 1,
        opacity: 0.72,
        hapticsEnabled: false,
      }),
    );
    const zone = byTestId(tree, 'touch-virtual-joystick-zone');
    expect(zone.props['data-floating']).toBe('true');
    expect(zone.props['data-mirror']).toBe('true');
    expect(zone.props['data-inverted']).toBe('true');
    expect((zone.props['style'] as Record<string, unknown>)['right']).toContain('max(20px');
    expect(extractNodeText(byTestId(tree, 'touch-joystick-inverted-badge'))).toBe('INVERTED');

    // Primary finger pointerId=10 touches down at (120, 120) -> neutral re-center
    (zone.props['onPointerDown'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 10, clientX: 120, clientY: 120 }),
    );
    expect(setStickSpy).toHaveBeenLastCalledWith(0, 0, 10);

    // Stray second finger pointerId=99 is completely ignored on down/move/up/cancel
    (zone.props['onPointerDown'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 99, clientX: 40, clientY: 40 }),
    );
    (zone.props['onPointerMove'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 99, clientX: 20, clientY: 20 }),
    );
    (zone.props['onPointerUp'] as (ev: unknown) => void)(makePointerEvent({ pointerId: 99 }));
    expect(releaseStickSpy).not.toHaveBeenCalled();

    // Primary finger pulls down -> drop-through cue + moveY = 1
    (zone.props['onPointerMove'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 10, clientX: 120, clientY: 185 }),
    );
    expect(setStickSpy).toHaveBeenLastCalledWith(0, 1, 10);
    expect(controller.sampleFrame().moveY).toBe(1);

    // Unmount while finger 10 is still held -> mandatory cleanup calls releaseTouchStick(10)
    session.unmount();
    expect(releaseStickSpy).toHaveBeenCalledWith(10);
    expect(controller.sampleFrame().moveY).toBe(0);

    // Fixed corner mode (floating=false) on left side preserves iOS left-edge guard & computes immediate deflection
    const fixedSession = createMountedSession('en');
    tree = fixedSession.render(
      createElement(VirtualJoystick, {
        inputController: controller,
        isBeltScroll: true,
        invertControls: false,
        floating: false,
        leftHandedMirror: false,
        scale: 1,
        opacity: 0.72,
        hapticsEnabled: false,
      }),
    );
    const fixedZone = byTestId(tree, 'touch-virtual-joystick-zone');
    expect(fixedZone.props['data-floating']).toBe('false');
    expect((fixedZone.props['style'] as Record<string, unknown>)['left']).toContain('max(20px');
    expect(queryByTestId(tree, 'touch-joystick-inverted-badge')).toBeNull();
    (fixedZone.props['onPointerDown'] as (ev: unknown) => void)(
      makePointerEvent({
        pointerId: 11,
        clientX: 110,
        clientY: 61,
        rect: { left: 0, top: 0, width: 122, height: 122 },
      }),
    );
    expect(controller.sampleFrame().moveX).toBeGreaterThan(0.8);
    fixedSession.unmount();
  });
});

describe('CombatActionPad', () => {
  it('keeps 5-button arc independent (Shield works while Ultimate=100%) and renders ammo dots & cooldown rings', () => {
    stubTouchBrowserWindow({ coarse: true });
    const controller = new InputController({ onInputFrame: vi.fn() });
    const pressSpy = vi.spyOn(controller, 'pressTouchAction');
    const releaseSpy = vi.spyOn(controller, 'releaseTouchAction');
    const player = makePlayer({
      id: 'p1',
      ultimateCharge: 100,
      heldItem: 'bomb',
      heldItemUses: 2,
      heldItemMaxUses: 3,
      abilityCooldownRatio: 0.5,
      downSpecialCooldownRatio: 0.25,
    });

    const session = createMountedSession('en');
    const tree = session.render(
      createElement(CombatActionPad, {
        inputController: controller,
        localPlayer: player,
        isBeltScroll: false,
        leftHandedMirror: false,
        scale: 1,
        opacity: 0.72,
        hapticsEnabled: false,
      }),
    );

    const shieldBtn = byTestId(tree, 'touch-btn-shield');
    const ultBtn = byTestId(tree, 'touch-btn-ultimate');
    const attackBtn = byTestId(tree, 'touch-btn-attack');
    const jumpBtn = byTestId(tree, 'touch-btn-jump');
    const downBtn = byTestId(tree, 'touch-btn-down-skill');

    expect(ultBtn.props['disabled']).toBe(false);
    expect(byTestId(tree, 'touch-weapon-ammo-dots')).toBeTruthy();
    const dots = findElements(
      byTestId(tree, 'touch-weapon-ammo-dots'),
      (el) => el.props['data-filled'] !== undefined,
    );
    expect(dots.map((d) => d.props['data-filled'])).toEqual(['true', 'true', 'false']);

    // Pressing Shield at 100% Ultimate MUST fire Shield (4-tick parry preserved!) and NEVER Ultimate
    (shieldBtn.props['onPointerDown'] as (ev: unknown) => void)(makePointerEvent({ pointerId: 3 }));
    const frameShield = controller.sampleFrame();
    expect(frameShield.shield).toBe(true);
    expect(frameShield.ultimate).toBe(false);
    expect(pressSpy).toHaveBeenCalledWith('shield', { pointerId: 3 });

    // Simultaneously hold Attack (pointer 4) and tap Jump (pointer 5) & DownSkill (pointer 6)
    (attackBtn.props['onPointerDown'] as (ev: unknown) => void)(makePointerEvent({ pointerId: 4 }));
    (jumpBtn.props['onPointerDown'] as (ev: unknown) => void)(makePointerEvent({ pointerId: 5 }));
    (downBtn.props['onPointerDown'] as (ev: unknown) => void)(makePointerEvent({ pointerId: 6 }));

    // Releasing Shield (pointer 3) MUST NOT release Attack (pointer 4)
    (shieldBtn.props['onPointerUp'] as (ev: unknown) => void)(makePointerEvent({ pointerId: 3 }));
    expect(releaseSpy).toHaveBeenCalledWith('shield', 3);
    const frameHeldAttack = controller.sampleFrame();
    expect(frameHeldAttack.shield).toBe(false);
    expect(frameHeldAttack.attack).toBe(true);
    expect(frameHeldAttack.jump).toBe(true);
    expect(frameHeldAttack.downSkill).toBe(true);

    // Ultimate activates independently on its own button
    (ultBtn.props['onPointerDown'] as (ev: unknown) => void)(makePointerEvent({ pointerId: 7 }));
    const frameUlt = controller.sampleFrame();
    expect(frameUlt.ultimate).toBe(true);
    expect(frameUlt.shield).toBe(false);

    session.unmount();
  });

  it('routes PvP Special up/down swipes symmetrically (overrideDirY -1/+1) and disables swipe in 2.5D Belt-Scroll', () => {
    expect(resolveSpecialSwipeDirY(-SPECIAL_SWIPE_THRESHOLD_PX, false)).toBe(-1);
    expect(resolveSpecialSwipeDirY(SPECIAL_SWIPE_THRESHOLD_PX, false)).toBe(1);
    expect(resolveSpecialSwipeDirY(-10, false)).toBe(0);
    expect(resolveSpecialSwipeDirY(-40, true)).toBe(0);
    expect(resolveSpecialSwipeDirY(40, true)).toBe(0);

    stubTouchBrowserWindow({ coarse: true });
    const pvpController = new InputController({ onInputFrame: vi.fn() });
    const pvpPress = vi.spyOn(pvpController, 'pressTouchAction');
    const pvpSession = createMountedSession('en');
    const pvpTree = pvpSession.render(
      createElement(CombatActionPad, {
        inputController: pvpController,
        localPlayer: makePlayer({ id: 'p1' }),
        isBeltScroll: false,
        leftHandedMirror: false,
        scale: 1,
        opacity: 0.72,
        hapticsEnabled: false,
      }),
    );
    const pvpSpecial = byTestId(pvpTree, 'touch-btn-special');
    expect(pvpSpecial.props['data-swipe-enabled']).toBe('true');

    // 1) Swipe Up (dy = -24 <= -18) -> overrideDirY: -1
    (pvpSpecial.props['onPointerDown'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 20, clientY: 200 }),
    );
    expect(pvpPress).not.toHaveBeenCalled();
    (pvpSpecial.props['onPointerMove'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 20, clientY: 176 }),
    );
    expect(pvpPress).toHaveBeenCalledTimes(1);
    expect(pvpPress).toHaveBeenCalledWith('special', { overrideDirY: -1, pointerId: 20 });
    const upFrame = pvpController.sampleFrame();
    expect(upFrame.special).toBe(true);
    expect(upFrame.moveY).toBe(-1);
    // Pointer up after swipe must NOT double-dispatch special
    (pvpSpecial.props['onPointerUp'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 20, clientY: 176 }),
    );
    expect(pvpPress).toHaveBeenCalledTimes(1);
    pvpController.sampleFrame(); // valley frame

    // 2) Swipe Down (dy = +24 >= +18) -> overrideDirY: 1
    pvpPress.mockClear();
    (pvpSpecial.props['onPointerDown'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 21, clientY: 200 }),
    );
    (pvpSpecial.props['onPointerMove'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 21, clientY: 224 }),
    );
    expect(pvpPress).toHaveBeenCalledWith('special', { overrideDirY: 1, pointerId: 21 });
    const downFrame = pvpController.sampleFrame();
    expect(downFrame.special).toBe(true);
    expect(downFrame.moveY).toBe(1);
    (pvpSpecial.props['onPointerUp'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 21, clientY: 224 }),
    );
    pvpController.sampleFrame(); // valley frame

    // 3) Neutral tap (dy = 0) -> no overrideDirY
    pvpPress.mockClear();
    (pvpSpecial.props['onPointerDown'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 22, clientY: 200 }),
    );
    (pvpSpecial.props['onPointerUp'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 22, clientY: 198 }),
    );
    expect(pvpPress).toHaveBeenCalledWith('special', { pointerId: 22 });
    const neutralFrame = pvpController.sampleFrame();
    expect(neutralFrame.special).toBe(true);
    expect(neutralFrame.moveY).toBe(0);
    pvpSession.unmount();

    // 4) 2.5D Belt-Scroll disables vertical swipe routing (zero Z-axis drift!)
    const beltController = new InputController({ onInputFrame: vi.fn() });
    beltController.setBeltScrollMode(true);
    const beltPress = vi.spyOn(beltController, 'pressTouchAction');
    const beltSession = createMountedSession('en');
    const beltTree = beltSession.render(
      createElement(CombatActionPad, {
        inputController: beltController,
        localPlayer: makePlayer({ id: 'p1' }),
        isBeltScroll: true,
        leftHandedMirror: false,
        scale: 1,
        opacity: 0.72,
        hapticsEnabled: false,
      }),
    );
    const beltSpecial = byTestId(beltTree, 'touch-btn-special');
    expect(beltSpecial.props['data-swipe-enabled']).toBe('false');
    (beltSpecial.props['onPointerDown'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 30, clientY: 200 }),
    );
    (beltSpecial.props['onPointerMove'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 30, clientY: 140 }),
    );
    expect(beltPress).toHaveBeenCalledTimes(1);
    expect(beltPress).toHaveBeenCalledWith('special', { pointerId: 30 });
    const beltFrame = beltController.sampleFrame();
    expect(beltFrame.special).toBe(true);
    expect(beltFrame.moveY).toBe(0);
    beltSession.unmount();
  });

  it('controls throwItem visibility for held item/weapon, heal potions, and Titan Tonics (titanTicks <= 0) and releases on mid-press unmount', () => {
    const emptyPlayer = makePlayer({
      id: 'p1',
      heldItem: null,
      potions: 0,
      tonics: 0,
      titanTicks: 0,
    });
    expect(isTouchItemButtonVisible(emptyPlayer)).toBe(false);
    expect(isTouchItemButtonVisible(makePlayer({ id: 'p1', heldItem: 'bomb' }))).toBe(true);
    expect(
      isTouchItemButtonVisible({ ...emptyPlayer, heldWeapon: 'greatsword' } as PackedPlayer),
    ).toBe(true);
    expect(isTouchItemButtonVisible(makePlayer({ id: 'p1', potions: 1 }))).toBe(true);
    expect(isTouchItemButtonVisible(makePlayer({ id: 'p1', tonics: 1, titanTicks: 0 }))).toBe(true);
    // Titan tonic hidden while Titan Mode is already active!
    expect(isTouchItemButtonVisible(makePlayer({ id: 'p1', tonics: 1, titanTicks: 180 }))).toBe(
      false,
    );
    // Falls back to pveState.heroProgress when player fields omitted
    const pveWithPotion = {
      heroProgress: { p1: { potions: 2, tonics: 0 } },
    } as unknown as PackedPveState;
    expect(isTouchItemButtonVisible(makePlayer({ id: 'p1' }), pveWithPotion)).toBe(true);

    // Mid-press cleanup: Ultimate drops 100 -> 0 AND potion drops 1 -> 0 while fingers are STILL down!
    stubTouchBrowserWindow({ coarse: true });
    const controller = new InputController({ onInputFrame: vi.fn() });
    const releaseSpy = vi.spyOn(controller, 'releaseTouchAction');
    const session = createMountedSession('en');

    const treeBefore = session.render(
      createElement(CombatActionPad, {
        inputController: controller,
        localPlayer: makePlayer({ id: 'p1', ultimateCharge: 100, potions: 1 }),
        isBeltScroll: false,
        leftHandedMirror: false,
        scale: 1,
        opacity: 0.72,
        hapticsEnabled: false,
      }),
    );

    const ultBtn = byTestId(treeBefore, 'touch-btn-ultimate');
    const itemBtn = byTestId(treeBefore, 'touch-btn-item');
    (ultBtn.props['onPointerDown'] as (ev: unknown) => void)(makePointerEvent({ pointerId: 41 }));
    (itemBtn.props['onPointerDown'] as (ev: unknown) => void)(makePointerEvent({ pointerId: 42 }));

    // Re-render with ultimateCharge=0 and potions=0 WITHOUT lifting fingers
    const treeAfter = session.render(
      createElement(CombatActionPad, {
        inputController: controller,
        localPlayer: makePlayer({ id: 'p1', ultimateCharge: 0, potions: 0 }),
        isBeltScroll: false,
        leftHandedMirror: false,
        scale: 1,
        opacity: 0.72,
        hapticsEnabled: false,
      }),
    );

    expect(releaseSpy).toHaveBeenCalledWith('ultimate', 41);
    expect(releaseSpy).toHaveBeenCalledWith('throwItem', 42);
    expect(byTestId(treeAfter, 'touch-btn-ultimate').props['disabled']).toBe(true);
    expect(extractNodeText(byTestId(treeAfter, 'touch-btn-ultimate'))).toContain('0%');
    expect(queryByTestId(treeAfter, 'touch-btn-item')).toBeNull();
    session.unmount();
  });
});

describe('TouchControlsOverlay lifecycle, audio unlock, Bluetooth hysteresis, and Sketch slot', () => {
  it('gates visibility across phases, modals, spectators, lobby drawer, and input modes', () => {
    const playable: readonly GamePhase[] = [
      'ROUND_INTRO',
      'ROUND_ACTIVE',
      'WAVE_CLEAR',
      'ROUND_END',
    ];
    for (const phase of playable) {
      expect(isPlayableTouchPhase(phase, false)).toBe(true);
      expect(
        shouldShowTouchControlsOverlay({
          phase,
          modalBlocking: false,
          inputMode: 'touch',
          isTouchPrimary: true,
        }),
      ).toBe(true);
    }
    expect(isPlayableTouchPhase('LOBBY_WARMUP', false)).toBe(false);
    expect(isPlayableTouchPhase('LOBBY_WARMUP', true)).toBe(false);
    expect(
      isPlayableTouchPhase('ROUND_ACTIVE', false, {
        activeCutscene: {
          scriptId: 'beat_ch18_intro',
          mode: 'non_blocking_overlay',
          elapsedTicks: 5,
          skippable: true,
        },
      }),
    ).toBe(false);
    expect(
      isPlayableTouchPhase('ROUND_ACTIVE', false, {
        activeCutscene: {
          scriptId: 'beat_ch18_intro',
          mode: 'micro_cutscene',
          elapsedTicks: 5,
          skippable: true,
        },
      }),
    ).toBe(false);
    expect(
      isPlayableTouchPhase('CHAPTER_COMPLETE', false, {
        activeCutscene: {
          scriptId: 'beat_setpiece',
          mode: 'playable_setpiece',
          elapsedTicks: 5,
          skippable: true,
        },
      }),
    ).toBe(true);

    const nonPlayable: readonly GamePhase[] = [
      'WISH_PHASE',
      'COMPILING',
      'CARD_REVEAL',
      'MATCH_AWARDS',
      'WORLD_MAP',
      'PVE_TOWN',
      'PVE_CROSSROADS',
      'STORY_BRIEFING',
    ];
    for (const phase of nonPlayable) {
      expect(isPlayableTouchPhase(phase, false)).toBe(false);
    }

    expect(
      shouldShowTouchControlsOverlay({
        phase: 'ROUND_ACTIVE',
        modalBlocking: true,
        inputMode: 'touch',
        isTouchPrimary: true,
      }),
    ).toBe(false);
    expect(
      shouldShowTouchControlsOverlay({
        phase: 'ROUND_ACTIVE',
        modalBlocking: false,
        isSpectator: true,
        inputMode: 'touch',
        isTouchPrimary: true,
      }),
    ).toBe(false);
    expect(
      shouldShowTouchControlsOverlay({
        phase: 'ROUND_ACTIVE',
        modalBlocking: false,
        localPlayer: makePlayer({ id: 'p1', lifecycle: 'SPECTATOR_QUEUED' }),
        inputMode: 'touch',
        isTouchPrimary: true,
      }),
    ).toBe(false);
    expect(
      shouldShowTouchControlsOverlay({
        phase: 'ROUND_ACTIVE',
        modalBlocking: false,
        inputMode: 'gamepad',
        isTouchPrimary: true,
      }),
    ).toBe(false);
    expect(
      shouldShowTouchControlsOverlay({
        phase: 'ROUND_ACTIVE',
        modalBlocking: false,
        inputMode: 'keyboard',
        isTouchPrimary: false,
      }),
    ).toBe(false);
  });

  it('unlocks audio, clears touch state on modal/spectator/unmount, respects Bluetooth gamepad hysteresis, and supports Sketch slot', () => {
    stubTouchBrowserWindow({ coarse: true, maxTouchPoints: 5 });
    let nowMs = 1_000;
    vi.spyOn(Date, 'now').mockImplementation(() => nowMs);

    const controller = new InputController({ onInputFrame: vi.fn() });
    const clearSpy = vi.spyOn(controller, 'clearTouchState');
    const sfx = { unlock: vi.fn() };
    const alivePlayer = makePlayer({ id: 'p1', lifecycle: 'ALIVE' });
    const session = createMountedSession('en');

    // 1) Mount during ROUND_ACTIVE -> visible, pointerdown unlocks SFX
    let tree = session.render(
      createElement(TouchControlsOverlay, {
        inputController: controller,
        phase: 'ROUND_ACTIVE',
        modalBlocking: false,
        localPlayer: alivePlayer,
        isBeltScroll: false,
        sfx,
        sketchControlsSlot: createElement('div', { 'data-testid': 'mock-sketch-slot' }, 'Sketch'),
      }),
    );
    expect(byTestId(tree, 'touch-controls-overlay')).toBeTruthy();
    expect(byTestId(tree, 'mock-sketch-slot')).toBeTruthy();

    const stickZone = byTestId(tree, 'touch-virtual-joystick-zone');
    const attackBtn = byTestId(tree, 'touch-btn-attack');
    (stickZone.props['onPointerDown'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 1, clientX: 100, clientY: 100 }),
    );
    (stickZone.props['onPointerMove'] as (ev: unknown) => void)(
      makePointerEvent({ pointerId: 1, clientX: 160, clientY: 100 }),
    );
    (attackBtn.props['onPointerDown'] as (ev: unknown) => void)(makePointerEvent({ pointerId: 2 }));
    expect(sfx.unlock).toHaveBeenCalled();
    expect(controller.sampleFrame()).toMatchObject({ moveX: 1, attack: true });

    // 2) hideCombatPad=true (Sketch freehand active): hides CombatActionPad (releasing Attack!) while keeping VirtualJoystick & sketchControlsSlot live!
    tree = session.render(
      createElement(TouchControlsOverlay, {
        inputController: controller,
        phase: 'ROUND_ACTIVE',
        modalBlocking: false,
        localPlayer: alivePlayer,
        isBeltScroll: false,
        sfx,
        hideCombatPad: true,
        sketchControlsSlot: createElement('div', { 'data-testid': 'mock-sketch-slot' }, 'Sketch'),
      }),
    );
    expect(byTestId(tree, 'touch-virtual-joystick-zone')).toBeTruthy();
    expect(queryByTestId(tree, 'touch-combat-action-pad')).toBeNull();
    expect(byTestId(tree, 'mock-sketch-slot')).toBeTruthy();
    const freehandFrame = controller.sampleFrame();
    expect(freehandFrame.attack).toBe(false);
    expect(freehandFrame.moveX).toBe(1);

    // 3) Opening a modal (modalBlocking=true) hides overlay AND calls clearTouchState()!
    clearSpy.mockClear();
    tree = session.render(
      createElement(TouchControlsOverlay, {
        inputController: controller,
        phase: 'ROUND_ACTIVE',
        modalBlocking: true,
        localPlayer: alivePlayer,
        isBeltScroll: false,
        sfx,
      }),
    );
    expect(queryByTestId(tree, 'touch-controls-overlay')).toBeNull();
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(controller.sampleFrame()).toMatchObject({ moveX: 0, attack: false });

    // 4) Re-show overlay, then trigger Bluetooth gamepad after >=400ms quiet hysteresis -> hides overlay!
    tree = session.render(
      createElement(TouchControlsOverlay, {
        inputController: controller,
        phase: 'ROUND_ACTIVE',
        modalBlocking: false,
        localPlayer: alivePlayer,
        isBeltScroll: false,
        sfx,
      }),
    );
    expect(byTestId(tree, 'touch-controls-overlay')).toBeTruthy();

    let activePad: Gamepad | null = makeMockGamepad({ axes: [0, 0, -1, -1], pressedButtons: [] });
    vi.stubGlobal('navigator', {
      maxTouchPoints: 5,
      getGamepads: () => [activePad],
    });
    // Baseline capture + resting -1.0 triggers at t+100ms -> still touch mode!
    nowMs += 100;
    controller.sampleFrame();
    expect(controller.getInputMode()).toBe('touch');

    // Intentional button press after >=400ms quiet -> transitions to 'gamepad' & hides overlay!
    nowMs += 500;
    activePad = makeMockGamepad({ axes: [0, 0, -1, -1], pressedButtons: [0] });
    controller.sampleFrame();
    expect(controller.getInputMode()).toBe('gamepad');

    clearSpy.mockClear();
    tree = session.render(
      createElement(TouchControlsOverlay, {
        inputController: controller,
        phase: 'ROUND_ACTIVE',
        modalBlocking: false,
        localPlayer: alivePlayer,
        isBeltScroll: false,
        sfx,
      }),
    );
    expect(queryByTestId(tree, 'touch-controls-overlay')).toBeNull();
    expect(clearSpy).toHaveBeenCalledTimes(1);

    // 5) Touching screen switches back to 'touch' and unmount cleans up
    controller.setTouchStick(0.8, 0, 55);
    tree = session.render(
      createElement(TouchControlsOverlay, {
        inputController: controller,
        phase: 'ROUND_ACTIVE',
        modalBlocking: false,
        localPlayer: alivePlayer,
        isBeltScroll: false,
        sfx,
      }),
    );
    expect(byTestId(tree, 'touch-controls-overlay')).toBeTruthy();

    clearSpy.mockClear();
    session.unmount();
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(controller.sampleFrame().moveX).toBe(0);
  });
});
