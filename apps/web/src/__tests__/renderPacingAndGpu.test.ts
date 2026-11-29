import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EN_MESSAGES, I18nProvider, ZH_CN_MESSAGES, getMessages } from '../i18n/index.js';
import { CanvasArenaRenderer } from '../render/arenaRenderer.js';
import { FpsGovernor } from '../render/fpsMonitor.js';
import { MobileRafPacer, PACED_TARGET_60FPS_MS } from '../render/framePacing.js';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  GRAPHICS_SETTINGS_STORAGE_KEY,
  detectHardwareQualityTier,
  isMobileAppleGpu,
  isMobileGraphicsDevice,
  resolveGraphicsProfile,
} from '../render/graphicsSettings.js';
import type { GraphicsSettings } from '../render/graphicsSettings.js';
import {
  HIT_FLASH_SCRATCH_SIZE,
  clearHitFlashScratch,
  drawExactSilhouetteHitFlash,
} from '../render/mascot/hitFlashScratch.js';
import {
  createCanvasResizeGuard,
  readCanvasLayoutSize,
  shouldAllowGovernorUpgrade,
  syncCanvasBackingSizeIfChanged,
} from '../ui/app/arenaLoopHelpers.js';
import { useArenaCanvasLoop } from '../ui/app/useArenaCanvasLoop.js';
import { resolveGovernorMaxTier, useGraphicsSettings } from '../ui/app/useGraphicsSettings.js';
import { GraphicsSettingsPanel } from '../ui/shared/GraphicsSettingsPanel.js';
import { captureElementTree, findElements } from './uiTestUtils.js';

const effectHarness = vi.hoisted(() => {
  type EffectFn = () => void | (() => void);
  interface EffectSlot {
    deps: readonly unknown[] | undefined;
    cleanup?: () => void;
    pending?: EffectFn;
  }
  let active = false;
  let stateful = false;
  let effectCursor = 0;
  let refCursor = 0;
  let stateCursor = 0;
  let slots: EffectSlot[] = [];
  let refs: Array<{ current: unknown }> = [];
  let states: unknown[] = [];

  const depsChanged = (
    prev: readonly unknown[] | undefined,
    next: readonly unknown[] | undefined,
  ) =>
    prev === undefined ||
    next === undefined ||
    prev.length !== next.length ||
    prev.some((v, idx) => !Object.is(v, next[idx]));

  return {
    beginSession(enableState = false) {
      active = true;
      stateful = enableState;
      effectCursor = 0;
      refCursor = 0;
      stateCursor = 0;
      slots = [];
      refs = [];
      states = [];
    },
    beginRender() {
      effectCursor = 0;
      refCursor = 0;
      stateCursor = 0;
    },
    isStateful() {
      return active && stateful;
    },
    useStateImpl<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
      const idx = stateCursor++;
      if (!(idx in states)) {
        states[idx] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        const prev = states[idx] as T;
        states[idx] = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
      };
      return [states[idx] as T, setState];
    },
    useRefImpl<T>(initialValue: T): { current: T } {
      if (!active) return { current: initialValue };
      const idx = refCursor++;
      let slot = refs[idx];
      if (!slot) {
        slot = { current: initialValue };
        refs[idx] = slot;
      }
      return slot as { current: T };
    },
    useEffectImpl(fn: EffectFn, deps?: readonly unknown[]) {
      if (!active) return;
      const idx = effectCursor++;
      const prev = slots[idx];
      if (!prev) {
        slots[idx] = { deps, pending: fn };
      } else if (depsChanged(prev.deps, deps)) {
        prev.deps = deps;
        prev.pending = fn;
      }
    },
    flushCommit() {
      for (const slot of slots) {
        if (!slot.pending) continue;
        const run = slot.pending;
        slot.pending = undefined;
        slot.cleanup?.();
        slot.cleanup = run() ?? undefined;
      }
    },
    endSession() {
      for (const slot of slots) {
        slot.cleanup?.();
      }
      active = false;
      stateful = false;
      effectCursor = 0;
      refCursor = 0;
      stateCursor = 0;
      slots = [];
      refs = [];
      states = [];
    },
  };
});

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: <T>(initial: T | (() => T)) =>
      effectHarness.isStateful() ? effectHarness.useStateImpl(initial) : actual.useState(initial),
    useRef: <T>(initialValue: T) => effectHarness.useRefImpl(initialValue),
    useEffect: (fn: () => void | (() => void), deps?: readonly unknown[]) =>
      effectHarness.useEffectImpl(fn, deps),
  };
});

function createMock2dCtx(): CanvasRenderingContext2D {
  const grad = { addColorStop: vi.fn() };
  return {
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    createLinearGradient: vi.fn(() => grad),
    createRadialGradient: vi.fn(() => grad),
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    lineDashOffset: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D;
}

describe('Mobile GPU tiering, 120Hz 2:1 rAF pacing, layout resize & scratch disposal', () => {
  afterEach(() => {
    effectHarness.endSession();
    clearHitFlashScratch();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('distinguishes macOS Safari Apple GPU (high) from iPhone/iPad Apple GPU (medium) and caps governorMaxTier on mobile', () => {
    const macM3 = {
      webglRenderer: 'Apple GPU',
      maxTouchPoints: 0,
      hardwareConcurrency: 12,
      deviceMemory: 16,
      devicePixelRatio: 2,
    };
    const ipadPro = {
      webglRenderer: 'Apple GPU',
      maxTouchPoints: 5,
      coarsePointer: false,
      viewportWidth: 1366,
      viewportHeight: 1024,
      hardwareConcurrency: 8,
      deviceMemory: 8,
      devicePixelRatio: 2,
    };
    expect(isMobileAppleGpu(macM3)).toBe(false);
    expect(detectHardwareQualityTier(macM3)).toBe('high');
    expect(resolveGovernorMaxTier('high', isMobileGraphicsDevice(macM3))).toBe('high');

    expect(isMobileAppleGpu(ipadPro)).toBe(true);
    expect(detectHardwareQualityTier(ipadPro)).toBe('medium');
    expect(resolveGovernorMaxTier('medium', isMobileGraphicsDevice(ipadPro))).toBe('medium');
    expect(resolveGovernorMaxTier('low', true)).toBe('medium');
    expect(resolveGovernorMaxTier('high', true)).toBe('medium');
    expect(resolveGovernorMaxTier('medium', false)).toBe('high');
    expect(resolveGovernorMaxTier('low', false)).toBe('medium');
  });

  it('applies 2:1 integer rAF skipping strictly on >=110Hz displays and never skips 90Hz or 60Hz', () => {
    // 1. 120Hz (8.333ms) -> skips alternate frames after detection, preserving ~16.67ms rendered deltas
    const pacer120 = new MobileRafPacer();
    let now = 0;
    let lastRenderNow = 0;
    let skipped = 0;
    const renderedDeltas: number[] = [];
    for (let i = 0; i < 64; i++) {
      now = i * (1000 / 120);
      const decision = pacer120.evaluateFrame(now, true);
      if (decision.shouldSkip) {
        skipped += 1;
      } else {
        if (i > 0) renderedDeltas.push(now - lastRenderNow);
        lastRenderNow = now;
      }
    }
    expect(pacer120.isHighRefreshDisplay()).toBe(true);
    expect(skipped).toBeGreaterThanOrEqual(28);
    expect(skipped).toBeLessThanOrEqual(31);
    // Steady-state rendered deltas after lock are strictly 2 * 8.333ms = 16.67ms
    const steadyDeltas = renderedDeltas.slice(-20);
    for (const d of steadyDeltas) {
      expect(d).toBeCloseTo(PACED_TARGET_60FPS_MS, 2);
    }

    // 2. 90Hz Android (11.111ms) -> ZERO frames skipped (never drops to 45fps!)
    const pacer90 = new MobileRafPacer();
    let skipped90 = 0;
    for (let i = 0; i < 60; i++) {
      const decision = pacer90.evaluateFrame(i * (1000 / 90), true);
      if (decision.shouldSkip) skipped90 += 1;
    }
    expect(pacer90.isHighRefreshDisplay()).toBe(false);
    expect(skipped90).toBe(0);

    // 3. 60Hz (16.667ms) -> ZERO frames skipped
    const pacer60 = new MobileRafPacer();
    let skipped60 = 0;
    for (let i = 0; i < 60; i++) {
      const decision = pacer60.evaluateFrame(i * (1000 / 60), true);
      if (decision.shouldSkip) skipped60 += 1;
    }
    expect(pacer60.isHighRefreshDisplay()).toBe(false);
    expect(skipped60).toBe(0);

    // 4. 120Hz with highRefreshMode enabled (pacingEnabled=false) -> ZERO frames skipped
    const pacerUnlocked = new MobileRafPacer();
    let skippedUnlocked = 0;
    for (let i = 0; i < 40; i++) {
      const decision = pacerUnlocked.evaluateFrame(i * (1000 / 120), false);
      if (decision.shouldSkip) skippedUnlocked += 1;
    }
    expect(pacerUnlocked.isHighRefreshDisplay()).toBe(true);
    expect(skippedUnlocked).toBe(0);

    // 5. 120Hz alternate frame delayed >= 14.5ms renders immediately instead of compounding stutter
    const pacerHitch = new MobileRafPacer();
    for (let i = 0; i < 10; i++) {
      pacerHitch.evaluateFrame(i * (1000 / 120), true);
    }
    // Render frame at t=100, then hitch 15ms to t=115 -> must NOT skip
    const renderDecision = pacerHitch.evaluateFrame(100, true);
    expect(renderDecision.shouldSkip).toBe(false);
    const hitchedDecision = pacerHitch.evaluateFrame(115, true);
    expect(hitchedDecision.shouldSkip).toBe(false);

    // 6. reset() clears lock cleanly (e.g. on visibilitychange resume)
    pacer120.reset();
    expect(pacer120.isHighRefreshDisplay()).toBe(false);
    expect(pacer120.getEstimatedDisplayIntervalMs()).toBeNull();
  });

  it('decouples 120Hz 2:1 paced 60fps frames from FpsGovernor false downgrades', () => {
    const pacer = new MobileRafPacer();
    const gov = new FpsGovernor('medium', { maxTier: 'medium' });
    let lastNow = 0;

    for (let i = 1; i <= 360; i++) {
      const now = i * (1000 / 120);
      const decision = pacer.evaluateFrame(now, true);
      if (decision.shouldSkip) {
        // Intentional: do NOT advance lastNow or feed skipped frame to FpsGovernor
        continue;
      }
      const rawDtMs = now - lastNow;
      lastNow = now;
      const snap = gov.recordFrame(rawDtMs, now, false, {
        allowUpgrade: true,
        pacedTargetFrameMs: decision.pacedTargetFrameMs,
      });
      expect(snap.effectiveTier).toBe('medium');
      expect(snap.tierChanged).toBe(false);
    }
    expect(gov.getSnapshot().fps).toBe(60);
  });

  it('resizes canvas strictly from layout clientWidth/clientHeight with dimension-change guard (ignoring visualViewport IME shrink)', () => {
    vi.stubGlobal('window', {
      innerWidth: 844,
      innerHeight: 390,
      devicePixelRatio: 2,
      visualViewport: { width: 844, height: 110, offsetTop: 0, scale: 1 },
    });

    const canvas = { clientWidth: 844, clientHeight: 390 };
    const resize = vi.fn();
    const guard = createCanvasResizeGuard();

    expect(readCanvasLayoutSize(canvas)).toEqual({ width: 844, height: 390 });
    expect(syncCanvasBackingSizeIfChanged(canvas, { resize }, guard)).toBe(true);
    expect(resize).toHaveBeenCalledTimes(1);
    expect(resize).toHaveBeenLastCalledWith(844, 390, 2);

    // Repeated rAF checks at unchanged layout dimensions do zero resizes (even as visualViewport shrinks)
    (window as unknown as { visualViewport: { height: number } }).visualViewport.height = 95;
    expect(syncCanvasBackingSizeIfChanged(canvas, { resize }, guard)).toBe(false);
    expect(syncCanvasBackingSizeIfChanged(canvas, { resize }, guard)).toBe(false);
    expect(resize).toHaveBeenCalledTimes(1);

    // Orientation / layout change triggers exactly one resize
    canvas.clientWidth = 390;
    canvas.clientHeight = 844;
    expect(syncCanvasBackingSizeIfChanged(canvas, { resize }, guard)).toBe(true);
    expect(resize).toHaveBeenCalledTimes(2);
    expect(resize).toHaveBeenLastCalledWith(390, 844, 2);
    expect(syncCanvasBackingSizeIfChanged(canvas, { resize }, guard)).toBe(false);
  });

  it('stops rAF while document.hidden, resets timers on visibilitychange, paces mobile 120Hz, and gates FpsGovernor upgrades by activePhaseRef', () => {
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    const visibilityListeners = new Set<() => void>();
    let hidden = false;
    let fakePerfNow = 0;

    const fakeWindow = {
      innerWidth: 844,
      innerHeight: 390,
      devicePixelRatio: 2,
      visualViewport: { width: 844, height: 110 },
      requestAnimationFrame: vi.fn((cb: FrameRequestCallback) => {
        const id = nextRafId++;
        rafQueue.set(id, cb);
        return id;
      }),
      cancelAnimationFrame: vi.fn((id: number) => {
        rafQueue.delete(id);
      }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      matchMedia: vi.fn((q: string) => ({ matches: q.includes('coarse') })),
    };
    const fakeDocument = {
      get hidden() {
        return hidden;
      },
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') visibilityListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') visibilityListeners.delete(fn);
      }),
    };
    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('document', fakeDocument);
    vi.stubGlobal('navigator', {
      maxTouchPoints: 5,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    });
    vi.spyOn(performance, 'now').mockImplementation(() => fakePerfNow);

    const ctx2d = createMock2dCtx();
    let notifyCanvasResize: (() => void) | undefined;
    const disconnectSizeObserver = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notifyCanvasResize = callback;
        }
        observe() {}
        disconnect = disconnectSizeObserver;
      },
    );
    let canvasWidth = 844;
    const readCanvasWidth = vi.fn(() => canvasWidth);
    const mockCanvas = {
      width: 0,
      height: 0,
      get clientWidth() {
        return readCanvasWidth();
      },
      clientHeight: 390,
      getContext: vi.fn((kind: string) => (kind === '2d' ? ctx2d : null)),
      getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 844, height: 390 })),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as HTMLCanvasElement;

    const graphicsSettings: GraphicsSettings = {
      ...DEFAULT_GRAPHICS_SETTINGS,
      preset: 'auto',
      highRefreshMode: false,
    };
    const initialProfile = resolveGraphicsProfile(graphicsSettings, 'low', { isMobile: true });
    const graphicsSettingsRef = { current: graphicsSettings };
    const resolvedGraphicsProfileRef = { current: initialProfile };
    const fpsGovernor = new FpsGovernor('low', { maxTier: 'medium' });
    const resetTimersSpy = vi.spyOn(fpsGovernor, 'resetFrameTimers');
    const onAutoTierChanged = vi.fn();

    const rendererRef = { current: null as CanvasArenaRenderer | null };
    const inputRef = { current: null };
    const canvasRef = { current: mockCanvas };
    const localeRef = { current: 'en' as const };
    const cameraModeRef = { current: 'auto' as const };
    const localPlayerIdRef = { current: null };
    const latestLocalPlayerRef = { current: null };
    const sampledLocalPlayerRef = { current: null };
    const interpolator = {
      attachLocalPredictor: vi.fn(),
      sample: vi.fn(() => null),
    };
    const sfx = {
      unlock: vi.fn(),
      play: vi.fn(),
      setListenerPosition: vi.fn(),
    };
    const transport = {
      isJoined: vi.fn(() => false),
      sendInput: vi.fn(),
      getPacketLossPct: vi.fn(() => 0),
    };

    let activePhase: 'LOBBY_WARMUP' | 'ROUND_ACTIVE' = 'LOBBY_WARMUP';
    let isInRoom = false;
    let pauseCanvasRender = true;
    const flushOneRaf = (nowMs: number) => {
      fakePerfNow = nowMs;
      const entries = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of entries) {
        cb(nowMs);
      }
    };

    effectHarness.beginSession();
    function LoopHarness() {
      effectHarness.beginRender();
      useArenaCanvasLoop({
        canvasRef,
        rendererRef: rendererRef as unknown as Parameters<
          typeof useArenaCanvasLoop
        >[0]['rendererRef'],
        inputRef: inputRef as unknown as Parameters<typeof useArenaCanvasLoop>[0]['inputRef'],
        localeRef,
        cameraModeRef,
        graphicsSettingsRef,
        resolvedGraphicsProfileRef,
        fpsGovernor,
        onAutoTierChanged,
        localPlayerIdRef,
        latestLocalPlayerRef,
        sampledLocalPlayerRef,
        interpolator: interpolator as unknown as Parameters<
          typeof useArenaCanvasLoop
        >[0]['interpolator'],
        sfx: sfx as unknown as Parameters<typeof useArenaCanvasLoop>[0]['sfx'],
        transport: transport as unknown as Parameters<typeof useArenaCanvasLoop>[0]['transport'],
        isInRoom,
        activePhase,
        hasBossBar: false,
        modalBlocking: false,
        pauseCanvasRender,
      });
      return null;
    }

    const updateLoop = () => {
      renderToStaticMarkup(createElement(LoopHarness));
      effectHarness.flushCommit();
    };
    updateLoop();
    expect(rendererRef.current).toBeInstanceOf(CanvasArenaRenderer);
    expect(rafQueue.size).toBe(0);
    isInRoom = true;
    pauseCanvasRender = false;
    updateLoop();
    expect(rafQueue.size).toBe(1);

    const renderSpy = vi.spyOn(rendererRef.current!, 'render').mockImplementation(() => {});
    const resizeSpy = vi.spyOn(rendererRef.current!, 'resize');
    readCanvasWidth.mockClear();

    // Run 30 frames at 120Hz (8.333ms) -> skips alternate frames & passes ~16.67ms dtSec to rendered frames
    for (let i = 1; i <= 30; i++) {
      flushOneRaf(i * (1000 / 120));
    }
    expect(renderSpy.mock.calls.length).toBeLessThan(20);
    const lastRenderedDtSec = renderSpy.mock.calls[renderSpy.mock.calls.length - 1]?.[2] ?? 0;
    expect(lastRenderedDtSec).toBeCloseTo(1 / 60, 3);
    // Dimension guard prevented redundant resizes while layout stayed 844x390
    expect(resizeSpy).not.toHaveBeenCalled();
    expect(readCanvasWidth).not.toHaveBeenCalled();
    canvasWidth = 848;
    notifyCanvasResize?.();
    expect(resizeSpy).toHaveBeenLastCalledWith(848, 390, 2);

    // Hide document -> rAF stops completely (queue empty, cancelAnimationFrame called)
    hidden = true;
    for (const fn of visibilityListeners) fn();
    expect(rafQueue.size).toBe(0);
    expect(fakeWindow.cancelAnimationFrame).toHaveBeenCalled();
    expect(resetTimersSpy).toHaveBeenCalled();

    // Return to visible after 20s background -> timers reset and rAF resumes cleanly
    hidden = false;
    fakePerfNow = 25_000;
    resetTimersSpy.mockClear();
    for (const fn of visibilityListeners) fn();
    expect(resetTimersSpy).toHaveBeenCalledTimes(1);
    expect(rafQueue.size).toBe(1);

    // Enable highRefreshMode so 8ms frames feed directly into governor:
    // While in LOBBY_WARMUP, 10s of 8ms frames must NOT upgrade tier (phase gate!)
    graphicsSettingsRef.current = { ...graphicsSettings, highRefreshMode: true };
    let t = 25_000;
    for (let i = 0; i < 1200; i++) {
      t += 8;
      flushOneRaf(t);
    }
    expect(fpsGovernor.getSnapshot().effectiveTier).toBe('low');
    expect(onAutoTierChanged).not.toHaveBeenCalled();

    // Transition into ROUND_ACTIVE -> sustaining 8s of 8ms frames promotes 'low' -> 'medium' (capped at medium on mobile!)
    activePhase = 'ROUND_ACTIVE';
    renderToStaticMarkup(createElement(LoopHarness));
    effectHarness.flushCommit();
    expect(shouldAllowGovernorUpgrade(true, activePhase)).toBe(true);
    expect(shouldAllowGovernorUpgrade(true, 'LOBBY_WARMUP')).toBe(false);
    expect(shouldAllowGovernorUpgrade(false, 'ROUND_ACTIVE')).toBe(false);

    for (let i = 0; i < 1100; i++) {
      t += 8;
      flushOneRaf(t);
    }
    expect(fpsGovernor.getSnapshot().effectiveTier).toBe('medium');
    expect(onAutoTierChanged).toHaveBeenCalledWith('medium');

    // Leaving for the opaque title screen cancels rendering until a visible backdrop is needed.
    isInRoom = false;
    pauseCanvasRender = true;
    updateLoop();
    expect(rafQueue.size).toBe(0);
    fakePerfNow = t + 90_000;
    fakeWindow.devicePixelRatio = 1.5;
    hidden = true;
    for (const fn of visibilityListeners) fn();
    pauseCanvasRender = false;
    updateLoop();
    expect(rafQueue.size).toBe(0);
    hidden = false;
    for (const fn of visibilityListeners) fn();
    isInRoom = true;
    updateLoop();
    expect(rafQueue.size).toBe(1);
    flushOneRaf(fakePerfNow + 16);
    expect(renderSpy.mock.lastCall?.[2]).toBeCloseTo(0.016);
    expect(resizeSpy).toHaveBeenLastCalledWith(848, 390, 1.5);

    effectHarness.endSession();
    expect(disconnectSizeObserver).toHaveBeenCalled();
    expect(rafQueue.size).toBe(0);
  });

  it('exposes the single 120Hz toggle in GraphicsSettingsPanel on mobile with EN & zh-CN i18n parity', () => {
    // Parity check in i18n mobile.graphics
    expect(Object.keys(ZH_CN_MESSAGES.mobile.graphics).sort()).toEqual(
      Object.keys(EN_MESSAGES.mobile.graphics).sort(),
    );
    expect(EN_MESSAGES.mobile.graphics.highRefreshLabel).toContain('120Hz');
    expect(ZH_CN_MESSAGES.mobile.graphics.highRefreshLabel).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.graphics.highRefreshDesc).toMatch(/[\u3400-\u9fff]/);

    // Desktop default renders 6 switches (no 120Hz mobile toggle)
    const desktopTree = captureElementTree('en', () =>
      createElement(GraphicsSettingsPanel, {
        settings: DEFAULT_GRAPHICS_SETTINGS,
        autoEffectiveTier: 'high',
        detectedHardwareTier: 'high',
        onChangeSettings: () => {},
      }),
    );
    expect(findElements(desktopTree, (el) => el.props['role'] === 'switch')).toHaveLength(6);

    // Mobile renders the 7th 120Hz toggle and toggles highRefreshMode cleanly
    const onChangeSettings = vi.fn();
    const mobileTree = captureElementTree('en', () =>
      createElement(GraphicsSettingsPanel, {
        settings: DEFAULT_GRAPHICS_SETTINGS,
        autoEffectiveTier: 'medium',
        detectedHardwareTier: 'medium',
        onChangeSettings,
        showHighRefreshToggle: true,
      }),
    );
    const mobileSwitches = findElements(mobileTree, (el) => el.props['role'] === 'switch');
    expect(mobileSwitches).toHaveLength(7);
    const highRefreshSwitch = mobileSwitches[6]!;
    expect(highRefreshSwitch.props['aria-checked']).toBe(false);
    (
      highRefreshSwitch.props['onClick'] as
        | ((ev: { currentTarget: { blur(): void } }) => void)
        | undefined
    )?.({ currentTarget: { blur: () => {} } });
    expect(onChangeSettings).toHaveBeenCalledWith({
      ...DEFAULT_GRAPHICS_SETTINGS,
      highRefreshMode: true,
    });

    // Both EN and zh-CN render localized labels & descriptions
    const zhHtml = renderToStaticMarkup(
      createElement(
        I18nProvider,
        { initialLocale: 'zh-CN' },
        createElement(GraphicsSettingsPanel, {
          settings: { ...DEFAULT_GRAPHICS_SETTINGS, highRefreshMode: true },
          autoEffectiveTier: 'medium',
          detectedHardwareTier: 'medium',
          onChangeSettings: () => {},
          showHighRefreshToggle: true,
        }),
      ),
    );
    const zhMsg = getMessages('zh-CN');
    expect(zhHtml).toContain(zhMsg.mobile.graphics.highRefreshLabel);
    expect(zhHtml).toContain(zhMsg.mobile.graphics.highRefreshDesc);
  });

  it('calls clearHitFlashScratch() inside CanvasArenaRenderer.dispose() to zero scratch OffscreenCanvas', () => {
    const createdSurfaces: Array<{ width: number; height: number }> = [];
    class FakeOffscreenCanvas {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        createdSurfaces.push(this);
      }
      getContext() {
        return createMock2dCtx();
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);

    const ctx = createMock2dCtx();
    const canvas = {
      width: 1280,
      height: 720,
      clientWidth: 1280,
      clientHeight: 720,
      getContext: vi.fn(() => ctx),
      getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 1280, height: 720 })),
    } as unknown as HTMLCanvasElement;

    const renderer = new CanvasArenaRenderer(canvas);
    const beforeCount = createdSurfaces.length;
    const drew = drawExactSilhouetteHitFlash(ctx, 24, 0.9, (sctx) => {
      sctx.beginPath();
      sctx.arc(0, 0, 20, 0, Math.PI * 2);
      sctx.fill();
    });
    expect(drew).toBe(true);
    const scratchSurface = createdSurfaces[beforeCount]!;
    expect(scratchSurface.width).toBe(HIT_FLASH_SCRATCH_SIZE);
    expect(scratchSurface.height).toBe(HIT_FLASH_SCRATCH_SIZE);

    renderer.dispose();
    expect(scratchSurface.width).toBe(0);
    expect(scratchSurface.height).toBe(0);
  });

  it('mounts useGraphicsSettings directly, applies mobile defaults without v2 storage, persists edits, syncs rendererRef, and resets governor on auto', () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: vi.fn((k: string) => store.get(k) ?? null),
      setItem: vi.fn((k: string, v: string) => {
        store.set(k, v);
      }),
      removeItem: vi.fn((k: string) => {
        store.delete(k);
      }),
    };
    vi.stubGlobal('localStorage', fakeStorage);
    vi.stubGlobal('navigator', {
      hardwareConcurrency: 8,
      deviceMemory: 8,
      maxTouchPoints: 5,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    });
    vi.stubGlobal('window', {
      innerWidth: 390,
      innerHeight: 844,
      devicePixelRatio: 3,
      localStorage: fakeStorage,
      matchMedia: vi.fn((q: string) => ({ matches: q === '(pointer: coarse)' })),
    });

    const mockRenderer = {
      setGraphicsProfile: vi.fn(),
      setCurrentFps: vi.fn(),
      setPacketLossPct: vi.fn(),
    };
    const rendererRef = {
      current: mockRenderer as unknown as CanvasArenaRenderer,
    };

    let latestHook!: ReturnType<typeof useGraphicsSettings>;
    effectHarness.beginSession(true);
    function SettingsHarness() {
      effectHarness.beginRender();
      latestHook = useGraphicsSettings(rendererRef);
      return null;
    }

    // 1) Initial mount on mobile with empty v2 storage -> defaults showMinimap/showFps=false, maxDpr<=1.5, medium tier
    renderToStaticMarkup(createElement(SettingsHarness));
    effectHarness.flushCommit();
    expect(latestHook.isMobileDevice).toBe(true);
    expect(latestHook.detectedHardwareTier).toBe('medium');
    expect(latestHook.graphicsSettings.showMinimap).toBe(false);
    expect(latestHook.graphicsSettings.showFps).toBe(false);
    expect(latestHook.resolvedGraphicsProfile.tier).toBe('medium');
    expect(latestHook.resolvedGraphicsProfile.maxDpr).toBeLessThanOrEqual(1.5);
    expect(mockRenderer.setGraphicsProfile).toHaveBeenCalledWith(
      latestHook.resolvedGraphicsProfile,
    );
    expect(mockRenderer.setCurrentFps).toHaveBeenCalledWith(null);

    // 2) User changes settings to 'low' + highRefreshMode=true + showPacketLoss=false -> persists to localStorage & syncs renderer
    const nextSettings: GraphicsSettings = {
      ...latestHook.graphicsSettings,
      preset: 'low',
      highRefreshMode: true,
      showFps: false,
      showPacketLoss: false,
    };
    mockRenderer.setGraphicsProfile.mockClear();
    mockRenderer.setPacketLossPct.mockClear();
    latestHook.handleChangeGraphicsSettings(nextSettings);

    expect(fakeStorage.setItem).toHaveBeenCalledWith(
      GRAPHICS_SETTINGS_STORAGE_KEY,
      expect.stringContaining('"preset":"low"'),
    );
    expect(store.get(GRAPHICS_SETTINGS_STORAGE_KEY)).toContain('"highRefreshMode":true');
    expect(mockRenderer.setGraphicsProfile).toHaveBeenCalledWith(
      expect.objectContaining({ tier: 'low', showPacketLoss: false }),
    );
    expect(mockRenderer.setPacketLossPct).toHaveBeenCalledWith(null);

    // Re-render reflects persisted hook state
    renderToStaticMarkup(createElement(SettingsHarness));
    effectHarness.flushCommit();
    expect(latestHook.graphicsSettings.preset).toBe('low');
    expect(latestHook.graphicsSettings.highRefreshMode).toBe(true);
    expect(latestHook.resolvedGraphicsProfile.tier).toBe('low');

    // 3) Auto-tier downgrade + switching back to 'auto' resets fpsGovernor to detectedHardwareTier ('medium')
    const govResetSpy = vi.spyOn(latestHook.fpsGovernor, 'reset');
    latestHook.handleAutoTierChanged('low');
    renderToStaticMarkup(createElement(SettingsHarness));
    effectHarness.flushCommit();
    expect(latestHook.autoEffectiveTier).toBe('low');

    latestHook.handleChangeGraphicsSettings({ ...latestHook.graphicsSettings, preset: 'auto' });
    renderToStaticMarkup(createElement(SettingsHarness));
    effectHarness.flushCommit();
    expect(govResetSpy).toHaveBeenCalledWith('medium', 'medium');
    expect(latestHook.autoEffectiveTier).toBe('medium');
    expect(latestHook.resolvedGraphicsProfile.tier).toBe('medium');

    effectHarness.endSession();
  });
});
