import { BLAST_ZONE_DEFAULT } from '@monkeys-law/shared';
import type { ActiveRuleSlot, GamePhase, MatchMode, PackedPlayer } from '@monkeys-law/shared';
import { Fragment, cloneElement, createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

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
      if (!inst || pathStack.length === 0) return false;
      const idx = inst.effectCursor++;
      const prev = inst.effects[idx];
      if (!prev || deps === undefined || depsChanged(prev.deps, deps)) {
        pendingEffects.push({
          path: pathStack[pathStack.length - 1]!,
          index: idx,
          effect,
          deps,
        });
      }
      return true;
    },
    useSyncExternalStore<T>(
      subscribe: (onStoreChange: () => void) => () => void,
      getSnapshot: () => T,
    ): { readonly value: T } | null {
      const inst = currentInstance();
      if (!inst) return null;
      this.useEffect(() => subscribe(() => {}), [subscribe]);
      return { value: getSnapshot() };
    },
  };
});

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: <T>(initial: T | (() => T)) =>
      hookRuntime.useState(initial) ?? actual.useState(initial),
    useRef: <T>(initial: T) => hookRuntime.useRef(initial) ?? actual.useRef(initial),
    useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => {
      if (hookRuntime.useEffect(effect, deps)) return;
      actual.useEffect(effect, deps);
    },
    useCallback: <T extends (...args: never[]) => unknown>(fn: T) => fn,
    useMemo: <T>(factory: () => T) => factory(),
    useId: () => 'pr4-wiring-id',
    useSyncExternalStore: <T>(
      subscribe: (onStoreChange: () => void) => () => void,
      getSnapshot: () => T,
      getServerSnapshot?: () => T,
    ) => {
      const hit = hookRuntime.useSyncExternalStore(subscribe, getSnapshot);
      return hit !== null
        ? hit.value
        : actual.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot ?? getSnapshot);
    },
  };
});

let mockLocale: 'en' | 'zh-CN' = 'en';

vi.mock('../i18n/index.js', async () => {
  const actual = await vi.importActual<typeof import('../i18n/index.js')>('../i18n/index.js');
  return {
    ...actual,
    useI18n: () => ({
      locale: mockLocale,
      messages: actual.getMessages(mockLocale),
      setLocale: vi.fn(),
      supportedLocales: actual.SUPPORTED_LOCALES,
    }),
  };
});

import { getMessages } from '../i18n/index.js';
import { InputController } from '../input/inputController.js';
import { SketchInputController } from '../input/sketchInputController.js';
import { TOUCH_SKETCH_HOLD_MS } from '../input/sketchWheelHelpers.js';
import {
  DEFAULT_TOUCH_CONTROLS_SETTINGS,
  writeTouchControlsSettings,
} from '../input/touchSettings.js';
import { canRenderStageMinimap } from '../render/arena/minimapLayout.js';
import { resolveOffscreenMagnifierOptions } from '../render/arena/offscreenMagnifiers.js';
import { DEFAULT_GRAPHICS_SETTINGS } from '../render/graphicsSettings.js';
import { clearSketchRenderStore } from '../render/sketch/sketchStore.js';
import { ArenaModalsAndHud } from '../ui/app/ArenaModalsAndHud.js';
import { shouldHideMinimapForViewport } from '../ui/app/arenaLoopHelpers.js';
import { computeArenaSafeInsets } from '../ui/app/arenaSafeInsets.js';
import { globalModalEscapeStack } from '../ui/shared/modalStack.js';
import { CutsceneSkipOverlay } from '../ui/banners/CutsceneSkipOverlay.js';
import { LobbyClientPrefsCard } from '../ui/lobby/LobbyClientPrefsCard.js';
import {
  OrientationGuardOverlay,
  canRequestFullscreen,
  isIosSafariEnvironment,
  shouldShowOrientationGuard,
} from '../ui/mobile/OrientationGuardOverlay.js';
import { publishActiveInputMode, resetTouchHudBridgeForTests } from '../ui/mobile/touchHudMode.js';
import { DisplaySettingsModal } from '../ui/start/DisplaySettingsModal.js';
import {
  ArenaTouchOverlayBridge,
  publishArenaInputController,
  publishArenaSketchController,
  resetArenaControllerStoreForTests,
} from '../ui/touch/ArenaTouchOverlayBridge.js';
import { SketchTouchGestureMachine } from '../ui/touch/sketchTouchGestureMachine.js';
import {
  ATTACH_BAR_EST_WIDTH_PX,
  SKETCH_WHEEL_SIZE_PX,
  computeClampedSketchWheelLayout,
} from '../ui/touch/sketchWheelLayout.js';
import { TouchControlsSettingsSection } from '../ui/touch/TouchControlsSettingsSection.js';
import { WorldMapOverlay } from '../ui/worldMap/WorldMapOverlay.js';
import { makePlayer, makeSnapshot } from './helpers/snapshotFixtures.js';
import { findElements, makeRoomState, renderWithLocale } from './uiTestUtils.js';

function expandNode(node: ReactNode, path: string): ReactNode {
  if (
    node == null ||
    typeof node === 'boolean' ||
    typeof node === 'string' ||
    typeof node === 'number'
  ) {
    return node;
  }
  if (Array.isArray(node)) {
    return node.map((child, i) => expandNode(child, `${path}[${i}]`));
  }
  if (!isValidElement(node)) {
    return node;
  }
  const el = node as ReactElement<Record<string, unknown>>;
  if (el.type === Fragment) {
    return createElement(
      Fragment,
      null,
      expandNode(el.props['children'] as ReactNode, `${path}.f`),
    );
  }
  const resolvedFn =
    typeof el.type === 'function'
      ? (el.type as ((props: Record<string, unknown>) => ReactNode) & { name?: string })
      : typeof el.type === 'object' &&
          el.type !== null &&
          'type' in el.type &&
          typeof (el.type as { readonly type?: unknown }).type === 'function'
        ? (
            el.type as {
              readonly type: ((props: Record<string, unknown>) => ReactNode) & { name?: string };
            }
          ).type
        : null;
  if (resolvedFn) {
    const keyPart = el.key != null ? `#${String(el.key)}` : '';
    const nextPath = `${path}/${resolvedFn.name || 'Comp'}${keyPart}`;
    hookRuntime.enterPath(nextPath);
    let rendered: ReactNode;
    try {
      rendered = resolvedFn(el.props);
    } finally {
      hookRuntime.exitPath();
    }
    return expandNode(rendered, nextPath);
  }
  const kids = el.props['children'] as ReactNode | undefined;
  return kids !== undefined ? cloneElement(el, undefined, expandNode(kids, `${path}.c`)) : el;
}

function createMountedSession(locale: 'en' | 'zh-CN' = 'en') {
  mockLocale = locale;
  hookRuntime.beginSession();
  return {
    render(element: ReactElement): ReactNode {
      hookRuntime.beginRender();
      const tree = expandNode(element, 'root');
      hookRuntime.commit();
      return tree;
    },
    unmount(): void {
      hookRuntime.unmountAll();
    },
  };
}

function byTestId(tree: ReactNode, testId: string): ReactElement<Record<string, unknown>> {
  const hit = findElements(tree, (el) => el.props['data-testid'] === testId)[0];
  if (!hit) {
    throw new Error(`Expected element with data-testid="${testId}"`);
  }
  return hit;
}

function queryByTestId(
  tree: ReactNode,
  testId: string,
): ReactElement<Record<string, unknown>> | undefined {
  return findElements(tree, (el) => el.props['data-testid'] === testId)[0];
}

function stubTouchViewport(width = 844, height = 390): void {
  const store = new Map<string, string>();
  const listeners = new Map<string, Set<EventListener>>();
  const fakeWindow = {
    innerWidth: width,
    innerHeight: height,
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
    matchMedia: (query: string) => ({
      matches: query.includes('pointer: coarse') || query.includes('hover: none'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
    addEventListener: (type: string, fn: EventListener) => {
      const set = listeners.get(type) ?? new Set<EventListener>();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener: (type: string, fn: EventListener) => {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent: (ev: Event) => {
      for (const fn of listeners.get(ev.type) ?? []) fn(ev);
      return true;
    },
    requestAnimationFrame: vi.fn(() => 1),
    cancelAnimationFrame: vi.fn(),
  };
  vi.stubGlobal('window', fakeWindow);
  vi.stubGlobal('navigator', { maxTouchPoints: 5, vibrate: vi.fn(() => true) });
}

function makeSketchController(localPlayerRef: { current: PackedPlayer | null }) {
  return new SketchInputController({
    isEnabled: () => {
      const p = localPlayerRef.current;
      return Boolean(p && p.lifecycle === 'ALIVE' && p.stocks > 0 && p.hitstunTicks === 0);
    },
    getActivePhase: () => 'ROUND_ACTIVE',
    getLocalPlayer: () => localPlayerRef.current,
    getStagePlatforms: () => [],
    getBlastZone: () => BLAST_ZONE_DEFAULT,
    screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
    onCommitSketch: vi.fn(),
    onSuppressMouseAttack: vi.fn(),
    onSuppressGamepadWheel: vi.fn(),
    onPlaySfx: vi.fn(),
  });
}

afterEach(() => {
  hookRuntime.unmountAll();
  clearSketchRenderStore();
  resetTouchHudBridgeForTests();
  resetArenaControllerStoreForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('PR4 Shell Wiring: ArenaTouchOverlayBridge + SketchTouchControls + Touch Settings', () => {
  it('mounts TouchControlsOverlay + SketchTouchControls via published controllers, hides CombatActionPad during freehand while keeping VirtualJoystick live, restores on hitstun, and cleans up on unmount', () => {
    stubTouchViewport(844, 390);
    const inputController = new InputController({ onInputFrame: vi.fn() });
    inputController.setTouchStick(0, 0, 1); // enters 'touch' inputMode
    inputController.releaseTouchStick(1);

    const clearTouchSpy = vi.spyOn(inputController, 'clearTouchState');
    const setStickSpy = vi.spyOn(inputController, 'setTouchStick');

    const localPlayerRef = {
      current: makePlayer({ id: 'p1', lifecycle: 'ALIVE', stocks: 3, chalk: 85, hitstunTicks: 0 }),
    };
    const sketchController = makeSketchController(localPlayerRef);

    const session = createMountedSession('en');
    const renderBridge = (overrides?: {
      readonly localPlayer?: PackedPlayer | null;
      readonly modalBlocking?: boolean;
      readonly activePhase?: GamePhase;
      readonly matchMode?: MatchMode;
    }) =>
      session.render(
        createElement(ArenaTouchOverlayBridge, {
          localPlayer: overrides?.localPlayer ?? localPlayerRef.current,
          pveState: null,
          activePhase: overrides?.activePhase ?? 'ROUND_ACTIVE',
          matchMode: overrides?.matchMode ?? 'sketch_brawl',
          isBeltScroll: false,
          modalBlocking: overrides?.modalBlocking ?? false,
          lobbyDrawerOpen: false,
          isTouchPrimaryOverride: true,
        }),
      );

    // Before useArenaCanvasLoop / useSketchInputBridge publish controllers, bridge stays cleanly empty
    expect(renderBridge()).toBeNull();
    publishArenaInputController(inputController);
    publishArenaSketchController(sketchController);

    let tree = renderBridge();
    const overlay = byTestId(tree, 'touch-controls-overlay');
    expect(String(overlay.props['className'])).toContain('z-40');
    expect(overlay.props['data-combat-pad-hidden']).toBe('false');
    expect(queryByTestId(tree, 'touch-virtual-joystick-zone')).toBeDefined();
    expect(queryByTestId(tree, 'touch-combat-action-pad')).toBeDefined();
    expect(queryByTestId(tree, 'sketch-touch-controls')).toBeDefined();

    // Short-tap Ink Forge trigger -> freehand hides CombatActionPad while keeping VirtualJoystick live
    const trigger = byTestId(tree, 'sketch-touch-trigger');
    (trigger.props['onPointerDown'] as (ev: unknown) => void)({
      pointerId: 7,
      pointerType: 'touch',
      button: 0,
      clientX: 760,
      clientY: 160,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      currentTarget: { setPointerCapture: vi.fn() },
    });
    (trigger.props['onPointerUp'] as (ev: unknown) => void)({
      pointerId: 7,
      pointerType: 'touch',
      button: 0,
      clientX: 761,
      clientY: 160,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    });

    tree = renderBridge();
    expect(sketchController.isTouchFreehandActive()).toBe(true);
    expect(byTestId(tree, 'touch-controls-overlay').props['data-combat-pad-hidden']).toBe('true');
    expect(queryByTestId(tree, 'touch-combat-action-pad')).toBeUndefined();
    expect(queryByTestId(tree, 'sketch-touch-freehand-bar')).toBeDefined();

    // VirtualJoystick remains live while CombatActionPad is hidden during freehand
    const joystickZone = byTestId(tree, 'touch-virtual-joystick-zone');
    (joystickZone.props['onPointerDown'] as (ev: unknown) => void)({
      pointerId: 12,
      pointerType: 'touch',
      button: 0,
      clientX: 100,
      clientY: 280,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      currentTarget: {
        setPointerCapture: vi.fn(),
        getBoundingClientRect: () => ({ left: 20, top: 180, width: 220, height: 180 }),
      },
    });
    (joystickZone.props['onPointerMove'] as (ev: unknown) => void)({
      pointerId: 12,
      pointerType: 'touch',
      clientX: 160,
      clientY: 280,
      preventDefault: vi.fn(),
    });
    expect(setStickSpy).toHaveBeenCalledWith(1, 0, 12);

    // 30Hz hitstun interrupt immediately restores CombatActionPad & exits freehand
    localPlayerRef.current = makePlayer({
      ...localPlayerRef.current,
      hitstunTicks: 8,
    });
    sketchController.interruptTouchSketch();
    tree = renderBridge({ localPlayer: localPlayerRef.current });
    expect(sketchController.isTouchFreehandActive()).toBe(false);
    expect(byTestId(tree, 'touch-controls-overlay').props['data-combat-pad-hidden']).toBe('false');
    expect(queryByTestId(tree, 'touch-combat-action-pad')).toBeDefined();

    // Recover from hitstun, re-enter freehand, then verify unmount clears both sketch & touch state
    localPlayerRef.current = makePlayer({ ...localPlayerRef.current, hitstunTicks: 0 });
    tree = renderBridge({ localPlayer: localPlayerRef.current });
    const trigger2 = byTestId(tree, 'sketch-touch-trigger');
    (trigger2.props['onPointerDown'] as (ev: unknown) => void)({
      pointerId: 8,
      pointerType: 'touch',
      button: 0,
      clientX: 760,
      clientY: 160,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      currentTarget: { setPointerCapture: vi.fn() },
    });
    (trigger2.props['onPointerUp'] as (ev: unknown) => void)({
      pointerId: 8,
      pointerType: 'touch',
      button: 0,
      clientX: 760,
      clientY: 160,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    });
    tree = renderBridge({ localPlayer: localPlayerRef.current });
    expect(sketchController.isTouchFreehandActive()).toBe(true);

    clearTouchSpy.mockClear();
    session.unmount();
    expect(sketchController.isTouchFreehandActive()).toBe(false);
    expect(clearTouchSpy).toHaveBeenCalled();
  });

  it('propagates live TouchControlsSettings to both TouchControlsOverlay and SketchTouchControls', () => {
    stubTouchViewport(844, 390);
    const inputController = new InputController({ onInputFrame: vi.fn() });
    const localPlayer = makePlayer({ id: 'p1', lifecycle: 'ALIVE', stocks: 3, chalk: 90 });
    const sketchController = makeSketchController({ current: localPlayer });

    const session = createMountedSession('en');
    const renderBridge = () =>
      session.render(
        createElement(ArenaTouchOverlayBridge, {
          inputController,
          sketchController,
          localPlayer,
          pveState: null,
          activePhase: 'ROUND_ACTIVE',
          matchMode: 'sketch_brawl',
          isBeltScroll: false,
          modalBlocking: false,
          lobbyDrawerOpen: false,
          isTouchPrimaryOverride: true,
        }),
      );

    let tree = renderBridge();
    expect(byTestId(tree, 'touch-controls-overlay').props['data-mirror']).toBe('false');
    expect(
      (byTestId(tree, 'sketch-touch-controls').props['style'] as Record<string, unknown>)[
        'transformOrigin'
      ],
    ).toBe('bottom right');

    writeTouchControlsSettings({
      ...DEFAULT_TOUCH_CONTROLS_SETTINGS,
      leftHandedMirror: true,
      buttonScale: 1.15,
      opacity: 0.6,
    });
    tree = renderBridge();
    expect(byTestId(tree, 'touch-controls-overlay').props['data-mirror']).toBe('true');
    const sketchStyle = byTestId(tree, 'sketch-touch-controls').props['style'] as Record<
      string,
      unknown
    >;
    expect(sketchStyle['transformOrigin']).toBe('bottom left');
    expect(sketchStyle['transform']).toBe('scale(1.15)');
    expect(sketchStyle['opacity']).toBe(0.6);

    session.unmount();
  });

  it('wires TouchControlsSettingsSection into MatchMenuModal via ArenaModalsAndHud touchSettingsSlot and into DisplaySettingsModal, plus forwards rules/sketch/inputMode to TouchHudHeader', () => {
    stubTouchViewport(844, 390);
    const enMsg = getMessages('en');
    const ruleSlot: ActiveRuleSlot = {
      slotIndex: 0,
      status: 'ACTIVE',
      activatedAtRound: 1,
      evictVotes: 0,
      rule: {
        id: 'rule_1',
        title: 'Moon Gravity',
        titleZh: '月球重力',
        monkeyPawNote: 'Low gravity leaps.',
        monkeyPawNoteZh: '低重力跳跃。',
        category: 'physics',
        iconEmoji: '🌙',
        fairnessMode: 'symmetric',
        authorName: 'p1',
      },
    };
    const baseRoom = makeRoomState();
    const roomState = makeRoomState({
      phase: 'ROUND_ACTIVE',
      activeRules: [ruleSlot],
      config: { ...baseRoom.config, matchMode: 'sketch_brawl' },
    });
    const localPlayer = makePlayer({ id: 'p1', chalk: 64, lifecycle: 'ALIVE', stocks: 3 });

    const hudHtml = renderWithLocale(
      'en',
      createElement(ArenaModalsAndHud, {
        transport: { isLocalSolo: () => false } as never,
        sfx: { unlock: () => {} } as never,
        roomState,
        hudSnapshot: null,
        activePhase: 'ROUND_ACTIVE',
        activePveState: null,
        localPlayerId: 'p1',
        localPackedPlayer: localPlayer,
        isHost: true,
        canControlPve: true,
        selectedFighterId: 'bramble',
        campaignProgress: {
          completedChapters: [],
          completedSideQuests: [],
          discoveredSecrets: [],
        },
        displayedRevealCards: [],
        evictedRules: [],
        effectiveWishSlots: [],
        effectiveTimeLeft: 45,
        toasts: [],
        connectionState: 'connected',
        errorBanner: null,
        muted: false,
        musicMuted: false,
        cameraMode: 'auto',
        matchMenuOpen: true,
        graphicsSettings: { ...DEFAULT_GRAPHICS_SETTINGS },
        autoEffectiveTier: 'medium',
        detectedHardwareTier: 'medium',
        canOpenServerProviders: false,
        onSelectFighter: () => {},
        onUpdateConfig: () => {},
        onChangeCameraMode: () => {},
        onChangeGraphicsSettings: () => {},
        onToggleMute: () => {},
        onToggleMusic: () => {},
        onDismissError: () => {},
        onLeaveRoom: () => {},
        onSetLobbyDrawerOpen: () => {},
        onSetMatchMenuOpen: () => {},
        onSetByokOpen: () => {},
        onSetCodexOpen: () => {},
        onSetServerProvidersOpen: () => {},
        onCardFlipSfx: () => {},
        onEvictShredSfx: () => {},
        onPlayStoryNarration: () => {},
        onStopStoryNarration: () => {},
        inputMode: 'touch',
        touchSettingsSlot: createElement(TouchControlsSettingsSection, { compact: true }),
      }),
    );

    // MatchMenuModal renders TouchControlsSettingsSection with all 5 fields and z-50 top modal layer
    expect(hudHtml).toContain('data-modal-layer="top"');
    expect(hudHtml).toContain('z-50');
    expect(hudHtml).toContain('data-testid="match-menu-touch-settings"');
    expect(hudHtml).toContain('data-testid="touch-controls-settings-section"');
    expect(hudHtml).toContain(enMsg.mobile.touchSettingsTitle);
    expect(hudHtml).toContain(enMsg.mobile.touchFloatingStick);
    expect(hudHtml).toContain(enMsg.mobile.touchLeftHanded);
    expect(hudHtml).toContain(enMsg.mobile.touchButtonScale);
    expect(hudHtml).toContain(enMsg.mobile.touchButtonOpacity);
    expect(hudHtml).toContain(enMsg.mobile.touchHaptics);

    // ArenaModalsAndHud forwards activeRules, sketchEnabled, and inputMode into PhaseBanners -> TouchHudHeader (z-35)
    expect(hudHtml).toContain('data-testid="touch-hud-header"');
    expect(hudHtml).toContain('z-35');
    expect(hudHtml).toContain('data-testid="touch-hud-chalk-meter"');
    expect(hudHtml).toContain(`${enMsg.mobile.hudRulesBadge} 1`);

    // DisplaySettingsModal also exposes TouchControlsSettingsSection cleanly
    const displayModalHtml = renderWithLocale(
      'en',
      createElement(DisplaySettingsModal, {
        settings: { ...DEFAULT_GRAPHICS_SETTINGS },
        autoEffectiveTier: 'medium',
        detectedHardwareTier: 'medium',
        onChangeSettings: () => {},
        onClose: () => {},
      }),
    );
    expect(displayModalHtml).toContain('data-testid="touch-controls-settings-section"');
    expect(displayModalHtml).toContain(enMsg.mobile.touchSettingsTitle);
  });

  it('coordinates OrientationGuardOverlay Continue-in-Portrait dismissal with TouchControlsOverlay and portrait-escape safe insets', () => {
    stubTouchViewport(375, 667);
    const inputController = new InputController({ onInputFrame: vi.fn() });
    const clearTouchSpy = vi.spyOn(inputController, 'clearTouchState');
    const localPlayer = makePlayer({ id: 'p1', lifecycle: 'ALIVE', stocks: 3 });

    let portraitDismissed = false;
    const isGuardActive = () =>
      shouldShowOrientationGuard({
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        isTouchPrimary: true,
        isPortrait: true,
        dismissed: portraitDismissed,
      });

    const session = createMountedSession('en');
    const renderPortraitShell = () =>
      session.render(
        createElement(
          Fragment,
          null,
          createElement(ArenaTouchOverlayBridge, {
            inputController,
            sketchController: null,
            localPlayer,
            pveState: null,
            activePhase: 'ROUND_ACTIVE',
            matchMode: 'standard',
            isBeltScroll: false,
            modalBlocking: isGuardActive(),
            lobbyDrawerOpen: false,
            isTouchPrimaryOverride: true,
          }),
          createElement(OrientationGuardOverlay, {
            isInRoom: true,
            activePhase: 'ROUND_ACTIVE',
            isTouchPrimary: true,
            isPortrait: true,
            dismissed: portraitDismissed,
            onContinuePortrait: () => {
              portraitDismissed = true;
            },
          }),
        ),
      );

    // Before clicking "Continue in Portrait": OrientationGuardOverlay sits at z-50 and blocks touch controls
    let tree = renderPortraitShell();
    const guard = byTestId(tree, 'orientation-guard-overlay');
    expect(String(guard.props['className'])).toContain('z-50');
    expect(queryByTestId(tree, 'touch-controls-overlay')).toBeUndefined();

    // Click "Continue in Portrait": OrientationGuardOverlay hides and TouchControlsOverlay mounts cleanly at z-40
    const continueBtn = byTestId(tree, 'orientation-continue-portrait');
    (continueBtn.props['onClick'] as () => void)();
    tree = renderPortraitShell();
    expect(queryByTestId(tree, 'orientation-guard-overlay')).toBeUndefined();
    const touchOverlay = byTestId(tree, 'touch-controls-overlay');
    expect(String(touchOverlay.props['className'])).toContain('z-40');
    expect(queryByTestId(tree, 'touch-virtual-joystick-zone')).toBeDefined();
    expect(queryByTestId(tree, 'touch-combat-action-pad')).toBeDefined();

    // Portrait-escape safe insets reserve only slim header without subtracting virtual touch controls
    const portraitInsets = computeArenaSafeInsets({
      isInRoom: true,
      activePhase: 'ROUND_ACTIVE',
      hasBossBar: false,
      isBeltScrollCombat: false,
      viewportWidth: 375,
      viewportHeight: 667,
      isTouchHud: true,
    });
    expect(portraitInsets).toEqual({ top: 46, bottom: 12, left: 8, right: 8 });

    // Unmount cleans up touch state
    clearTouchSpy.mockClear();
    session.unmount();
    expect(clearTouchSpy).toHaveBeenCalled();
  });

  it('clamps SketchTouchWheelOverlay strictly below TouchHudHeader and clear of side bezels across 844x390 landscape, 375x667 portrait, and leftHandedMirror', () => {
    const scenarios = [
      {
        name: '844x390 right-handed near top/right edge (buttonScale=1.25 worst case)',
        params: {
          anchorX: 810,
          anchorY: 70,
          viewportWidth: 844,
          viewportHeight: 390,
          leftHandedMirror: false,
          safeTop: 0,
          safeBottom: 21,
          safeLeft: 0,
          safeRight: 0,
        },
      },
      {
        name: '844x390 left-handed mirror near left bezel',
        params: {
          anchorX: 30,
          anchorY: 148,
          viewportWidth: 844,
          viewportHeight: 390,
          leftHandedMirror: true,
          safeTop: 0,
          safeBottom: 21,
          safeLeft: 20,
          safeRight: 0,
        },
      },
      {
        name: '375x667 portrait with notch & home indicator',
        params: {
          anchorX: 340,
          anchorY: 425,
          viewportWidth: 375,
          viewportHeight: 667,
          leftHandedMirror: false,
          safeTop: 47,
          safeBottom: 34,
          safeLeft: 0,
          safeRight: 0,
        },
      },
    ];

    for (const { name, params } of scenarios) {
      const layout = computeClampedSketchWheelLayout(params);
      expect(layout.wheelTop, `${name}: wheelTop below header`).toBeGreaterThanOrEqual(
        params.safeTop + 52,
      );
      expect(
        layout.attachTop + 42,
        `${name}: attach bar inside bottom safe area`,
      ).toBeLessThanOrEqual(params.viewportHeight - params.safeBottom - 12);
      expect(layout.wheelCenterX, `${name}: left bezel drag clearance`).toBeGreaterThanOrEqual(
        params.safeLeft + 108,
      );
      expect(layout.wheelCenterX, `${name}: right bezel drag clearance`).toBeLessThanOrEqual(
        params.viewportWidth - params.safeRight - 108,
      );
      expect(layout.wheelLeft, `${name}: wheel left visible`).toBeGreaterThanOrEqual(
        params.safeLeft,
      );
      expect(
        layout.wheelLeft + SKETCH_WHEEL_SIZE_PX,
        `${name}: wheel right visible`,
      ).toBeLessThanOrEqual(params.viewportWidth - params.safeRight);
      expect(layout.attachLeft, `${name}: attach bar left visible`).toBeGreaterThanOrEqual(
        params.safeLeft + 12,
      );
      expect(
        layout.attachLeft + layout.attachMaxWidth,
        `${name}: attach bar right inside safeRight`,
      ).toBeLessThanOrEqual(params.viewportWidth - params.safeRight - 12);
    }

    // Landscape notch safeRight=47 + safeBottom=21 keeps 5-pill bar strictly clear of notch & symmetric
    const notchLayout = computeClampedSketchWheelLayout({
      anchorX: 740,
      anchorY: 148,
      viewportWidth: 844,
      viewportHeight: 390,
      leftHandedMirror: false,
      safeTop: 0,
      safeBottom: 21,
      safeLeft: 0,
      safeRight: 47,
    });
    expect(notchLayout.attachMaxWidth).toBe(ATTACH_BAR_EST_WIDTH_PX);
    expect(notchLayout.attachLeft + ATTACH_BAR_EST_WIDTH_PX).toBeLessThanOrEqual(844 - 47 - 12);
    expect(notchLayout.attachTop + 42).toBeLessThanOrEqual(390 - 21 - 12);
  });

  it('aligns SketchTouchGestureMachine radial center 1:1 with clamped wheelCenterX/Y across buttonScale 1.0 and 1.25 (#85 #1)', () => {
    vi.useFakeTimers();
    try {
      const commits: Array<{ kind: string }> = [];
      const localPlayer = makePlayer({ id: 'p1', lifecycle: 'ALIVE', stocks: 3, chalk: 90 });
      const sketchController = new SketchInputController({
        isEnabled: () => true,
        getActivePhase: () => 'ROUND_ACTIVE',
        getLocalPlayer: () => localPlayer,
        getStagePlatforms: () => [],
        getBlastZone: () => BLAST_ZONE_DEFAULT,
        screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
        onCommitSketch: (payload) => {
          if (payload.gamepadPreset) commits.push({ kind: payload.gamepadPreset.kind });
        },
        onSuppressMouseAttack: vi.fn(),
        onSuppressGamepadWheel: vi.fn(),
      });

      const onFreehandActiveChange = vi.fn();
      const machine = new SketchTouchGestureMachine({
        getController: () => sketchController,
        canTrigger: () => true,
        getWheelCenter: (ax, ay) => {
          const layout = computeClampedSketchWheelLayout({
            anchorX: ax,
            anchorY: ay,
            viewportWidth: 844,
            viewportHeight: 390,
            leftHandedMirror: false,
            safeTop: 0,
            safeBottom: 21,
          });
          return { x: layout.wheelCenterX, y: layout.wheelCenterY };
        },
        onStateChange: () => {},
        onHaptic: vi.fn(),
        onFreehandActiveChange,
      });

      // Counterexample A (scale=1.0, safeBottom=21): press (702, 108) -> wheelCenterY=144;
      // dragging onto rendered Cancel hub (702, 144) cancels cleanly instead of committing 'melee'
      machine.pointerDown({ pointerId: 1, clientX: 702, clientY: 108 });
      vi.advanceTimersByTime(TOUCH_SKETCH_HOLD_MS);
      machine.pointerMove({ pointerId: 1, clientX: 702, clientY: 144 });
      expect(machine.getState().inCancelDeadzone).toBe(true);
      machine.pointerUp({ pointerId: 1, clientX: 702, clientY: 144 });
      expect(commits).toHaveLength(0);
      expect(machine.getState().mode).toBe('idle');

      // Counterexample B (scale=1.25): press (702, 75) -> wheelCenterY=144;
      // dragging to rendered top 'platform' sector label (702, 89) selects & commits 'platform', NOT 'melee'
      machine.pointerDown({ pointerId: 2, clientX: 702, clientY: 75 });
      vi.advanceTimersByTime(TOUCH_SKETCH_HOLD_MS);
      machine.pointerMove({ pointerId: 2, clientX: 702, clientY: 89 });
      expect(machine.getState().inCancelDeadzone).toBe(false);
      expect(machine.getState().selectedIndex).toBe(0);
      machine.pointerUp({ pointerId: 2, clientX: 702, clientY: 89 });
      expect(commits).toEqual([{ kind: 'platform' }]);

      // Counterexample C: stationary hold >= 170ms at (702, 75) + release cancels cleanly (0 commits, no freehand)
      onFreehandActiveChange.mockClear();
      machine.pointerDown({ pointerId: 3, clientX: 702, clientY: 75 });
      vi.advanceTimersByTime(TOUCH_SKETCH_HOLD_MS + 20);
      machine.pointerUp({ pointerId: 3, clientX: 702, clientY: 75 });
      expect(commits).toHaveLength(1);
      expect(machine.getState().mode).toBe('idle');
      expect(onFreehandActiveChange).not.toHaveBeenCalledWith(true);

      machine.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('floats collapsed WorldMapBottomDrawer on 844x390 short landscape, offsets zoom controls for safeBottom, hides zoom controls when expanded, and keeps realm banners non-wrapping', () => {
    stubTouchViewport(844, 390);
    const html = renderWithLocale(
      'en',
      createElement(WorldMapOverlay, {
        isHost: true,
        variant: 'drawer',
        onSelectNode: () => {},
        onEnterNode: () => {},
      }),
    );

    expect(html).toContain('data-testid="world-map-bottom-drawer"');
    expect(html).toContain('data-floating="true"');
    expect(html).toContain('data-testid="world-map-expand-drawer-btn"');
    expect(html).not.toContain('data-testid="world-map-collapse-drawer-btn"');
    expect(html).toContain('calc(58px + max(8px, var(--sab, env(safe-area-inset-bottom, 0px))))');
    expect(html).toContain('flex-nowrap');

    // Expanding floating drawer hides world-map-zoom-controls & world-map-pan-hint so HeroStatsPanel AGI+ is never covered
    const session = createMountedSession('en');
    const renderMap = () =>
      session.render(
        createElement(WorldMapOverlay, {
          isHost: true,
          variant: 'drawer',
          onSelectNode: () => {},
          onEnterNode: () => {},
        }),
      );
    let tree = renderMap();
    expect(queryByTestId(tree, 'world-map-zoom-controls')).toBeDefined();
    const expandBtn = byTestId(tree, 'world-map-expand-drawer-btn');
    (expandBtn.props['onClick'] as () => void)();
    tree = renderMap();
    expect(queryByTestId(tree, 'world-map-collapse-drawer-btn')).toBeDefined();
    expect(queryByTestId(tree, 'world-map-zoom-controls')).toBeUndefined();
    expect(queryByTestId(tree, 'world-map-pan-hint')).toBeUndefined();
    session.unmount();
  });

  it('resolves explicit OffscreenMagnifierOptions across iPad 1024x768, 375x667 portrait minimap gate, desktop showMinimap:false, and mobile showMinimap:true', () => {
    // 1024x768 iPad landscape (touch-primary, minimap off) -> both !showMinimap cues & touchSafeZones ON
    stubTouchViewport(1024, 768);
    publishActiveInputMode('touch');
    expect(resolveOffscreenMagnifierOptions({ showMinimap: false }, false)).toEqual({
      showMinimap: false,
      touchSafeZones: true,
    });

    // 375x667 portrait with showMinimap: true -> drawStageMinimap skips (< 560px), so fallback cues MUST activate!
    stubTouchViewport(375, 667);
    const sampleArena = makeSnapshot().arena;
    expect(canRenderStageMinimap({ width: 375, height: 667 }, sampleArena, 'ROUND_ACTIVE')).toBe(
      false,
    );
    expect(
      resolveOffscreenMagnifierOptions(
        { showMinimap: true },
        false,
        sampleArena,
        'p1',
        { width: 375, height: 667 },
        'ROUND_ACTIVE',
      ).showMinimap,
    ).toBe(false);

    // 844x390 mobile with minimap explicitly enabled -> minimap fits (>= 560x360), no duplicate cues
    stubTouchViewport(844, 390);
    expect(canRenderStageMinimap({ width: 844, height: 390 }, sampleArena, 'ROUND_ACTIVE')).toBe(
      true,
    );
    expect(
      resolveOffscreenMagnifierOptions(
        { showMinimap: true },
        false,
        sampleArena,
        'p1',
        { width: 844, height: 390 },
        'ROUND_ACTIVE',
      ).showMinimap,
    ).toBe(true);
    // Belt-scroll always hides minimap regardless of profile
    expect(resolveOffscreenMagnifierOptions({ showMinimap: true }, true)).toEqual({
      showMinimap: false,
      touchSafeZones: true,
    });

    // 1280x720 desktop with showMinimap: false -> showMinimap: false, touchSafeZones: false
    vi.stubGlobal('window', {
      innerWidth: 1280,
      innerHeight: 720,
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal('navigator', { maxTouchPoints: 0 });
    publishActiveInputMode('keyboard');
    expect(resolveOffscreenMagnifierOptions({ showMinimap: false }, false)).toEqual({
      showMinimap: false,
      touchSafeZones: false,
    });
  });

  it('exposes TouchControlsSettingsSection in LobbyClientPrefsCard on touch devices and excludes macOS Chromium from isIosSafariEnvironment', () => {
    stubTouchViewport(844, 390);
    const touchLobbyHtml = renderWithLocale(
      'en',
      createElement(LobbyClientPrefsCard, {
        cameraMode: 'auto',
      }),
    );
    expect(touchLobbyHtml).toContain('data-testid="lobby-touch-settings"');
    expect(touchLobbyHtml).toContain('data-testid="touch-controls-settings-section"');

    // Emulated / touch-capable macOS Chromium MUST NOT be misclassified as iOS Safari
    const macChromiumEnv = {
      navigator: {
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        platform: 'MacIntel',
        maxTouchPoints: 5,
      },
      document: {
        fullscreenElement: null,
        documentElement: { requestFullscreen: vi.fn() },
      },
    };
    expect(isIosSafariEnvironment(macChromiumEnv)).toBe(false);
    expect(canRequestFullscreen(macChromiumEnv)).toBe(true);

    // Real iPadOS Safari (MacIntel + maxTouchPoints > 1 without Chrome/Edge/Firefox) STILL matches
    const realIpadSafariEnv = {
      navigator: {
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 5,
      },
    };
    expect(isIosSafariEnvironment(realIpadSafariEnv)).toBe(true);
  });

  it('binds capture-phase Space only on paused micro_cutscene (blocked by open modal/top dialogs & editable inputs), preserves Space for Jump on live non_blocking_overlay/playable_setpiece where Esc skips cleanly, and hides minimap in mobile lobby', () => {
    const captureKeyListeners = new Set<(ev: KeyboardEvent) => void>();
    const bubbleKeyListeners = new Set<(ev: KeyboardEvent) => void>();
    const isCapture = (opts?: boolean | AddEventListenerOptions): boolean =>
      typeof opts === 'boolean' ? opts : Boolean(opts?.capture);

    vi.stubGlobal('window', {
      innerWidth: 1280,
      innerHeight: 720,
      matchMedia: () => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
      addEventListener: vi.fn(
        (
          type: string,
          fn: (ev: KeyboardEvent) => void,
          opts?: boolean | AddEventListenerOptions,
        ) => {
          if (type !== 'keydown') return;
          if (isCapture(opts)) captureKeyListeners.add(fn);
          else bubbleKeyListeners.add(fn);
        },
      ),
      removeEventListener: vi.fn(
        (
          type: string,
          fn: (ev: KeyboardEvent) => void,
          opts?: boolean | AddEventListenerOptions,
        ) => {
          if (type !== 'keydown') return;
          if (isCapture(opts)) captureKeyListeners.delete(fn);
          else bubbleKeyListeners.delete(fn);
        },
      ),
    });

    const dispatchKey = (
      code: string,
      key: string,
      opts?: { readonly target?: unknown; readonly competingCapturePreventsDefault?: boolean },
    ) => {
      let defaultPrevented = false;
      let immediateStopped = false;
      const ev = {
        code,
        key,
        repeat: false,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        isComposing: false,
        get defaultPrevented() {
          return defaultPrevented;
        },
        target: opts?.target ?? null,
        preventDefault: vi.fn(() => {
          defaultPrevented = true;
        }),
        stopPropagation: vi.fn(),
        stopImmediatePropagation: vi.fn(() => {
          immediateStopped = true;
        }),
      } as unknown as KeyboardEvent;

      // Simulate an earlier capture-phase InputController listener calling preventDefault() on Space
      if (opts?.competingCapturePreventsDefault) {
        ev.preventDefault();
      }
      for (const fn of Array.from(captureKeyListeners)) {
        if (immediateStopped) break;
        fn(ev);
      }
      if (!immediateStopped) {
        for (const fn of Array.from(bubbleKeyListeners)) {
          fn(ev);
        }
      }
      return ev;
    };

    globalModalEscapeStack.clear();

    // 1. Paused micro_cutscene: capture-phase Space skips even when competing listener calls preventDefault()
    const onSkipMicro = vi.fn();
    const microSession = createMountedSession('en');
    microSession.render(
      createElement(CutsceneSkipOverlay, {
        cutscene: {
          scriptId: 'beat_ch1_intro',
          mode: 'micro_cutscene',
          elapsedTicks: 10,
          skippable: true,
        },
        inputMode: 'keyboard',
        onSkipCutscene: onSkipMicro,
      }),
    );
    expect(captureKeyListeners.size).toBe(1);

    dispatchKey('Space', ' ', { competingCapturePreventsDefault: true });
    expect(onSkipMicro).toHaveBeenCalledTimes(1);
    expect(onSkipMicro).toHaveBeenCalledWith('beat_ch1_intro');

    // Editable input blocks Space skipping
    dispatchKey('Space', ' ', { target: { tagName: 'INPUT', isContentEditable: false } });
    expect(onSkipMicro).toHaveBeenCalledTimes(1);

    // Open 'modal' layer dialog on globalModalEscapeStack blocks Space skipping
    const unregisterModal = globalModalEscapeStack.register('modal', vi.fn());
    dispatchKey('Space', ' ');
    expect(onSkipMicro).toHaveBeenCalledTimes(1);
    unregisterModal();

    // Open 'top' layer dialog also blocks Space skipping
    const unregisterTop = globalModalEscapeStack.register('top', vi.fn());
    dispatchKey('Space', ' ');
    expect(onSkipMicro).toHaveBeenCalledTimes(1);
    unregisterTop();

    // Closing modal/top dialogs restores Space & Escape skipping
    dispatchKey('Space', ' ');
    dispatchKey('Escape', 'Escape');
    expect(onSkipMicro).toHaveBeenCalledTimes(3);
    microSession.unmount();

    // 2. Live non_blocking_overlay & playable_setpiece: Space MUST NOT hijack Jump; Escape skips cleanly
    for (const liveMode of ['non_blocking_overlay', 'playable_setpiece'] as const) {
      const onSkipLive = vi.fn();
      const liveSession = createMountedSession('en');
      liveSession.render(
        createElement(CutsceneSkipOverlay, {
          cutscene: {
            scriptId: `beat_${liveMode}`,
            mode: liveMode,
            elapsedTicks: 12,
            skippable: true,
          },
          inputMode: 'keyboard',
          onSkipCutscene: onSkipLive,
        }),
      );
      expect(captureKeyListeners.size).toBe(0);

      const spaceEv = dispatchKey('Space', ' ');
      expect(onSkipLive).not.toHaveBeenCalled();
      expect(spaceEv.preventDefault).not.toHaveBeenCalled();

      dispatchKey('Escape', 'Escape');
      expect(onSkipLive).toHaveBeenCalledTimes(1);
      expect(onSkipLive).toHaveBeenCalledWith(`beat_${liveMode}`);
      liveSession.unmount();
    }
    globalModalEscapeStack.clear();

    // Minimap hidden in compact/mobile LOBBY_WARMUP, kept on desktop 1280x720 lobby
    expect(
      shouldHideMinimapForViewport('LOBBY_WARMUP', false, true, {
        clientWidth: 844,
        clientHeight: 390,
      }),
    ).toBe(true);
    expect(
      shouldHideMinimapForViewport('LOBBY_WARMUP', false, false, {
        clientWidth: 844,
        clientHeight: 390,
      }),
    ).toBe(true);
    expect(
      shouldHideMinimapForViewport('LOBBY_WARMUP', false, false, {
        clientWidth: 1280,
        clientHeight: 720,
      }),
    ).toBe(false);
  });
});
