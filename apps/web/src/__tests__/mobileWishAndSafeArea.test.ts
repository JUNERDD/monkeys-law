import { createElement } from 'react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import indexHtml from '../../index.html?raw';
import appSrc from '../ui/App.tsx?raw';

const testHarness = vi.hoisted(() => {
  interface EffectSlot {
    deps: readonly unknown[] | undefined;
    cleanup: (() => void) | undefined;
  }
  const stateSlots: unknown[] = [];
  let stateCursor = 0;
  let stateActive = false;

  const effectSlots: EffectSlot[] = [];
  const pendingEffects: Array<{
    readonly index: number;
    readonly effect: () => void | (() => void);
    readonly deps: readonly unknown[] | undefined;
  }> = [];
  let effectCursor = 0;
  let effectActive = false;

  const portalCalls: Array<{ readonly children: ReactNode; readonly container: unknown }> = [];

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

  return {
    portalCalls,
    beginSession() {
      stateSlots.length = 0;
      stateCursor = 0;
      stateActive = true;
      effectSlots.length = 0;
      pendingEffects.length = 0;
      effectCursor = 0;
      effectActive = true;
      portalCalls.length = 0;
    },
    beginRender() {
      stateCursor = 0;
      effectCursor = 0;
      portalCalls.length = 0;
    },
    flushCommit() {
      const batch = pendingEffects.splice(0, pendingEffects.length);
      for (const item of batch) {
        effectSlots[item.index]?.cleanup?.();
        const cleanup = item.effect();
        effectSlots[item.index] = {
          deps: item.deps,
          cleanup: typeof cleanup === 'function' ? cleanup : undefined,
        };
      }
    },
    unmountSession() {
      for (const slot of effectSlots) {
        slot.cleanup?.();
      }
      effectSlots.length = 0;
      pendingEffects.length = 0;
      effectCursor = 0;
      effectActive = false;
      stateSlots.length = 0;
      stateCursor = 0;
      stateActive = false;
      portalCalls.length = 0;
    },
    useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] | null {
      if (!stateActive) return null;
      const idx = stateCursor++;
      if (!(idx in stateSlots)) {
        stateSlots[idx] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        stateSlots[idx] =
          typeof next === 'function' ? (next as (prev: T) => T)(stateSlots[idx] as T) : next;
      };
      return [stateSlots[idx] as T, setState];
    },
    recordEffect(effect: () => void | (() => void), deps?: readonly unknown[]) {
      if (!effectActive) return;
      const index = effectCursor++;
      const prev = effectSlots[index];
      if (!prev || deps === undefined || depsChanged(prev.deps, deps)) {
        pendingEffects.push({ index, effect, deps });
      }
    },
  };
});

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: <T>(initial: T | (() => T)) => {
      const mocked = testHarness.useState(initial);
      return mocked ?? actual.useState(initial);
    },
    useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => {
      testHarness.recordEffect(effect, deps);
      return actual.useEffect(effect, deps);
    },
  };
});

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>();
  return {
    ...actual,
    createPortal: (children: ReactNode, container: Element | DocumentFragment) => {
      testHarness.portalCalls.push({ children, container });
      return children as unknown as ReturnType<typeof actual.createPortal>;
    },
  };
});

import { EN_MESSAGES, ZH_CN_MESSAGES, getMessages } from '../i18n/index.js';
import { DEFAULT_GRAPHICS_SETTINGS } from '../render/graphicsSettings.js';
import { MatchMenuOverlay } from '../ui/app/MatchMenuOverlay.js';
import { BottomUtilityRail } from '../ui/banners/BottomUtilityRail.js';
import {
  MobileWishComposer,
  dismissMobileWishKeyboard,
  shouldRenderPinnedImeBar,
} from '../ui/mobile/MobileWishComposer.js';
import {
  SOFT_KEYBOARD_DELTA_PX,
  readVisualViewportSnapshot,
  subscribeVisualViewport,
  useVisualViewport,
} from '../ui/mobile/useVisualViewport.js';
import type {
  VisualViewportLike,
  VisualViewportWindowLike,
} from '../ui/mobile/useVisualViewport.js';
import { TopRuleBar } from '../ui/TopRuleBar.js';
import { WishModal } from '../ui/WishModal.js';
import {
  captureElementTree,
  extractNodeText,
  findElements,
  renderWithLocale,
} from './uiTestUtils.js';

function readWebSourceFile(relativePath: string): string {
  const proc = (
    globalThis as {
      readonly process?: {
        readonly getBuiltinModule?: (id: string) => unknown;
      };
    }
  ).process;
  const fsMod = proc?.getBuiltinModule?.('node:fs') as
    | { readonly readFileSync: (file: URL, encoding: 'utf8') => string }
    | undefined;
  if (!fsMod) {
    throw new Error('Expected Node >= 24 process.getBuiltinModule("node:fs") in Vitest runner');
  }
  return fsMod.readFileSync(new URL(relativePath, import.meta.url), 'utf8');
}

function createFakeVisualViewportWindow(init: {
  innerWidth: number;
  innerHeight: number;
  vv?: {
    width: number;
    height: number;
    offsetTop: number;
    offsetLeft: number;
    scale: number;
  } | null;
}) {
  const winListeners = new Map<string, Set<() => void>>();
  const vvListeners = new Map<string, Set<() => void>>();

  const vvState = init.vv ? { ...init.vv } : null;
  const visualViewport: VisualViewportLike | null = vvState
    ? {
        get width() {
          return vvState.width;
        },
        get height() {
          return vvState.height;
        },
        get offsetTop() {
          return vvState.offsetTop;
        },
        get offsetLeft() {
          return vvState.offsetLeft;
        },
        get scale() {
          return vvState.scale;
        },
        addEventListener(type, fn) {
          let set = vvListeners.get(type);
          if (!set) {
            set = new Set();
            vvListeners.set(type, set);
          }
          set.add(fn);
        },
        removeEventListener(type, fn) {
          vvListeners.get(type)?.delete(fn);
        },
      }
    : null;

  const winState = {
    innerWidth: init.innerWidth,
    innerHeight: init.innerHeight,
  };

  const win: VisualViewportWindowLike = {
    get innerWidth() {
      return winState.innerWidth;
    },
    get innerHeight() {
      return winState.innerHeight;
    },
    visualViewport,
    document: {
      documentElement: {
        get clientWidth() {
          return winState.innerWidth;
        },
        get clientHeight() {
          return winState.innerHeight;
        },
      },
    },
    addEventListener(type, fn) {
      let set = winListeners.get(type);
      if (!set) {
        set = new Set();
        winListeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
  };

  return {
    win,
    winState,
    vvState,
    winListeners,
    vvListeners,
    emitVv(type: 'resize' | 'scroll') {
      for (const fn of vvListeners.get(type) ?? []) fn();
    },
    emitWinResize() {
      for (const fn of winListeners.get('resize') ?? []) fn();
    },
  };
}

describe('PR3 T4.2 safe-area CSS foundation, 16px coarse anti-zoom, useVisualViewport, and portal Wish IME composer', () => {
  afterEach(() => {
    testHarness.unmountSession();
    vi.unstubAllGlobals();
  });

  it('enables viewport-fit=cover in index.html and configures safe-area tokens, scoped touch-action, hover guards, and unlayered EOF 16px anti-zoom in index.css', () => {
    const indexCss = readWebSourceFile('../index.css');
    expect(indexHtml).toMatch(
      /<meta\s+name="viewport"\s+content="width=device-width,\s*initial-scale=1\.0,\s*viewport-fit=cover"\s*\/>/,
    );

    // Safe-area tokens in :root
    expect(indexCss).toContain('--sat: env(safe-area-inset-top, 0px);');
    expect(indexCss).toContain('--sar: env(safe-area-inset-right, 0px);');
    expect(indexCss).toContain('--sab: env(safe-area-inset-bottom, 0px);');
    expect(indexCss).toContain('--sal: env(safe-area-inset-left, 0px);');

    // 100dvh with 100vh fallback, overscroll-behavior, text-size-adjust, touch-callout on html/body/#root
    const baseBlockMatch = indexCss.match(/html,\s*body,\s*#root\s*\{([\s\S]*?)\}/);
    expect(baseBlockMatch).not.toBeNull();
    const baseBlock = baseBlockMatch![1]!;
    expect(baseBlock).toContain('height: 100vh;');
    expect(baseBlock).toContain('height: 100dvh;');
    expect(baseBlock).toContain('overscroll-behavior: none;');
    expect(baseBlock).toContain('-webkit-text-size-adjust: 100%;');
    expect(baseBlock).toContain('-webkit-touch-callout: none;');
    // CRITICAL: NEVER put touch-action: none on html/body/#root!
    expect(baseBlock).not.toContain('touch-action');

    // touch-action: none strictly scoped to canvas and .va-touch-none
    expect(indexCss).toMatch(/canvas\s*\{\s*touch-action:\s*none;\s*\}/);
    expect(indexCss).toMatch(/\.va-touch-none\s*\{\s*touch-action:\s*none;\s*\}/);

    // Text selection restored for form inputs
    expect(indexCss).toMatch(
      /input,\s*textarea,\s*\[contenteditable='true'\]\s*\{[\s\S]*?user-select:\s*text;[\s\S]*?-webkit-user-select:\s*text;/,
    );

    // Reusable safe-area utility classes
    expect(indexCss).toContain('.va-safe-top');
    expect(indexCss).toContain('.va-safe-bottom');
    expect(indexCss).toContain('.va-safe-x');
    expect(indexCss).toContain('.va-safe-pad');

    // Unlayered >= 16px coarse-pointer anti-zoom rule at the very end of index.css outside any @layer
    const coarseIdx = indexCss.lastIndexOf('@media (pointer: coarse)');
    expect(coarseIdx).toBeGreaterThan(
      indexCss.lastIndexOf('@media (prefers-reduced-motion: reduce)'),
    );
    expect(coarseIdx).toBeGreaterThan(indexCss.lastIndexOf('@layer'));
    const coarseTail = indexCss.slice(coarseIdx);
    expect(coarseTail).toContain('input.va-text-body');
    expect(coarseTail).toContain('textarea.va-text-body');
    expect(coarseTail).toContain('select.va-text-body');
    expect(coarseTail).toContain('input.va-text-sm');
    expect(coarseTail).toContain('textarea.va-text-sm');
    expect(coarseTail).toContain('select.va-text-sm');
    expect(coarseTail).toContain('font-size: max(1rem, 16px) !important;');

    // All interactive hover rules (outside prefers-reduced-motion) are guarded by @media (hover: hover)
    const beforeReducedMotion = indexCss.slice(
      0,
      indexCss.indexOf('@media (prefers-reduced-motion: reduce)'),
    );
    expect(beforeReducedMotion).toContain('@media (hover: hover)');
    // Verify overworld-close-seal and stat-plus-stud hover rules are wrapped in @media (hover: hover)
    expect(beforeReducedMotion).toMatch(
      /@media \(hover: hover\)\s*\{\s*\.va-overworld-close-seal:hover:not\(:disabled\)/,
    );
    expect(beforeReducedMotion).toMatch(
      /@media \(hover: hover\)\s*\{\s*\.va-stat-plus-stud:hover:not\(:disabled\)/,
    );
    expect(beforeReducedMotion).toMatch(
      /@media \(hover: hover\)\s*\{\s*\.va-arcade-tile:hover:not\(:disabled\)/,
    );

    // App.tsx canvas applies touch-none
    expect(appSrc).toMatch(/<canvas[\s\S]*?touch-none/);
  });

  it('applies safe-area inset classes to TopRuleBar, BottomUtilityRail, and MatchMenuOverlay without breaking existing hooks', () => {
    const topPveClearHtml = renderWithLocale(
      'en',
      createElement(TopRuleBar, { activeRules: [], isPve: true }),
    );
    expect(topPveClearHtml).toContain('va-safe-top');
    expect(topPveClearHtml).toContain('var(--sal)');
    expect(topPveClearHtml).toContain('var(--sar)');

    const topPvpHtml = renderWithLocale(
      'en',
      createElement(TopRuleBar, { activeRules: [], isPve: false }),
    );
    expect(topPvpHtml).toContain('va-safe-top');
    expect(topPvpHtml).toContain('var(--sal)');

    const bottomRailHtml = renderWithLocale(
      'en',
      createElement(BottomUtilityRail, {
        isLobbyPhase: false,
        controlsOpen: false,
        onToggleControls: () => {},
        isSpectatorQueued: false,
        cameraMode: 'auto',
        muted: false,
        musicMuted: false,
        onToggleMute: () => {},
        onToggleMusic: () => {},
        onOpenMatchMenu: () => {},
      }),
    );
    expect(bottomRailHtml).toContain('var(--sab)');
    expect(bottomRailHtml).toContain('var(--sal)');

    const beltRailHtml = renderWithLocale(
      'en',
      createElement(BottomUtilityRail, {
        isLobbyPhase: false,
        isBeltScrollHud: true,
        controlsOpen: false,
        onToggleControls: () => {},
        isSpectatorQueued: false,
        cameraMode: 'auto',
        muted: false,
        musicMuted: false,
        onToggleMute: () => {},
        onToggleMusic: () => {},
        onOpenMatchMenu: () => {},
      }),
    );
    expect(beltRailHtml).toContain('var(--sab)');
    expect(beltRailHtml).toContain('var(--sal)');

    const matchMenuHtml = renderWithLocale(
      'en',
      createElement(MatchMenuOverlay, {
        roomCode: 'SAFE1',
        activePhase: 'WISH_PHASE',
        isHost: false,
        matchMenuOpen: false,
        onOpenMatchMenu: () => {},
        onCloseMatchMenu: () => {},
        onAbortMatch: () => {},
        onLeaveRoom: () => {},
        cameraMode: 'auto',
        onChangeCameraMode: () => {},
        muted: false,
        musicMuted: false,
        onToggleMute: () => {},
        onToggleMusic: () => {},
        graphicsSettings: { ...DEFAULT_GRAPHICS_SETTINGS },
        autoEffectiveTier: 'medium',
        detectedHardwareTier: 'medium',
        onChangeGraphicsSettings: () => {},
      }),
    );
    expect(matchMenuHtml).toContain('var(--sab)');
    expect(matchMenuHtml).toContain('var(--sal)');
    expect(matchMenuHtml).toContain('z-[48]');
  });

  it('useVisualViewport subscribes to both visualViewport resize & scroll + window resize, detects soft keyboard (>110px delta), and tears down cleanly', () => {
    const fake = createFakeVisualViewportWindow({
      innerWidth: 844,
      innerHeight: 390,
      vv: { width: 844, height: 390, offsetTop: 0, offsetLeft: 0, scale: 1 },
    });

    expect(SOFT_KEYBOARD_DELTA_PX).toBe(110);
    expect(readVisualViewportSnapshot(fake.win)).toEqual({
      width: 844,
      height: 390,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
      isKeyboardOpen: false,
    });

    // Exactly 110px delta is NOT open; 111px delta IS open
    fake.vvState!.height = 280;
    expect(readVisualViewportSnapshot(fake.win).isKeyboardOpen).toBe(false);
    fake.vvState!.height = 279;
    expect(readVisualViewportSnapshot(fake.win).isKeyboardOpen).toBe(true);

    // Subscription updates on both visualViewport resize AND scroll AND window resize
    const snapshots: ReturnType<typeof readVisualViewportSnapshot>[] = [];
    const unsubscribe = subscribeVisualViewport((snap) => snapshots.push(snap), fake.win);
    expect(fake.vvListeners.get('resize')?.size).toBe(1);
    expect(fake.vvListeners.get('scroll')?.size).toBe(1);
    expect(fake.winListeners.get('resize')?.size).toBe(1);

    fake.vvState!.height = 110;
    fake.vvState!.offsetTop = 28;
    fake.vvState!.offsetLeft = 14;
    fake.emitVv('resize');
    expect(snapshots.at(-1)).toEqual({
      width: 844,
      height: 110,
      offsetTop: 28,
      offsetLeft: 14,
      scale: 1,
      isKeyboardOpen: true,
    });

    fake.vvState!.offsetTop = 44;
    fake.emitVv('scroll');
    expect(snapshots.at(-1)?.offsetTop).toBe(44);

    fake.winState.innerWidth = 390;
    fake.winState.innerHeight = 844;
    fake.vvState!.width = 390;
    fake.vvState!.height = 844;
    fake.vvState!.offsetTop = 0;
    fake.vvState!.offsetLeft = 0;
    fake.emitWinResize();
    expect(snapshots.at(-1)).toEqual({
      width: 390,
      height: 844,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
      isKeyboardOpen: false,
    });

    unsubscribe();
    expect(fake.vvListeners.get('resize')?.size).toBe(0);
    expect(fake.vvListeners.get('scroll')?.size).toBe(0);
    expect(fake.winListeners.get('resize')?.size).toBe(0);

    // React hook lifecycle attaches on mount and cleans up on unmount
    let capturedHookState = readVisualViewportSnapshot(fake.win);
    function Probe() {
      capturedHookState = useVisualViewport(fake.win);
      return createElement('div', null, `${capturedHookState.height}`);
    }
    testHarness.beginSession();
    testHarness.beginRender();
    captureElementTree('en', () => createElement(Probe));
    testHarness.flushCommit();
    expect(fake.vvListeners.get('resize')?.size).toBe(1);
    expect(fake.vvListeners.get('scroll')?.size).toBe(1);
    expect(fake.winListeners.get('resize')?.size).toBe(1);

    testHarness.unmountSession();
    expect(fake.vvListeners.get('resize')?.size).toBe(0);
    expect(fake.vvListeners.get('scroll')?.size).toBe(0);
    expect(fake.winListeners.get('resize')?.size).toBe(0);

    // Graceful fallback when window.visualViewport is absent
    const noVv = createFakeVisualViewportWindow({
      innerWidth: 667,
      innerHeight: 375,
      vv: null,
    });
    expect(readVisualViewportSnapshot(noVv.win)).toEqual({
      width: 667,
      height: 375,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
      isKeyboardOpen: false,
    });
  });

  it('disables autoFocus on coarse-pointer touch devices, enables it on desktop, and supports both Fill-to-Edit and 1-tap direct onSubmitWish(idea, wishEpoch)', () => {
    // 1. Desktop (pointer: fine): autoFocus is enabled
    vi.stubGlobal('window', {
      innerWidth: 1280,
      innerHeight: 720,
      matchMedia: (q: string) => ({ matches: q === '(pointer: fine)' }),
      addEventListener: () => {},
      removeEventListener: () => {},
      scrollTo: vi.fn(),
    });
    vi.stubGlobal('navigator', { maxTouchPoints: 0 });

    const desktopTree = captureElementTree('en', () =>
      createElement(WishModal, {
        round: 1,
        matchId: 'match_desk',
        timeLeftSec: 15,
        localPlayerId: 'p1',
        wishSlots: [
          { playerId: 'p1', playerName: 'Hero', isBot: false, status: 'pending', submitted: false },
        ],
        activeRules: [],
        onSubmitWish: () => {},
        onVoteEvict: () => {},
        onVibeReact: () => {},
      }),
    );
    const desktopTextarea = findElements(
      desktopTree,
      (el) => el.props['data-testid'] === 'wish-composer-textarea',
    )[0];
    expect(desktopTextarea?.props['autoFocus']).toBe(true);

    // 2. Touch device (pointer: coarse): autoFocus is disabled, and 1-tap Lock immediately calls onSubmitWish(idea, wishEpoch) directly!
    const scrollToSpy = vi.fn();
    vi.stubGlobal('window', {
      innerWidth: 390,
      innerHeight: 844,
      matchMedia: (q: string) => ({ matches: q === '(pointer: coarse)' }),
      addEventListener: () => {},
      removeEventListener: () => {},
      scrollTo: scrollToSpy,
    });
    vi.stubGlobal('navigator', { maxTouchPoints: 5 });

    const onSubmitWish = vi.fn();
    testHarness.beginSession();
    testHarness.beginRender();
    const touchTree = captureElementTree('en', () =>
      createElement(WishModal, {
        round: 3,
        matchId: 'match_42',
        timeLeftSec: 14,
        localPlayerId: 'p1',
        wishSlots: [
          { playerId: 'p1', playerName: 'Hero', isBot: false, status: 'pending', submitted: false },
        ],
        activeRules: [],
        onSubmitWish,
        onVoteEvict: () => {},
        onVibeReact: () => {},
      }),
    );

    const touchTextarea = findElements(
      touchTree,
      (el) => el.props['data-testid'] === 'wish-composer-textarea',
    )[0];
    expect(touchTextarea?.props['autoFocus']).toBe(false);

    // Fill-to-edit button populates wishText without submitting
    const fillButtons = findElements(
      touchTree,
      (el) => el.props['data-testid'] === 'wish-idea-fill',
    );
    expect(fillButtons.length).toBe(3);
    (fillButtons[0]?.props['onClick'] as (() => void) | undefined)?.();
    expect(onSubmitWish).not.toHaveBeenCalled();

    // 1-tap Lock button on chip #2 calls onSubmitWish DIRECTLY with chip #2's idea & wishEpoch (never stale wishText!)
    const quickLockButtons = findElements(
      touchTree,
      (el) => el.props['data-testid'] === 'wish-idea-quick-lock',
    );
    expect(quickLockButtons.length).toBe(3);
    const secondChipLabel = extractNodeText(fillButtons[1]);
    const secondChipText = getMessages('en').wishModal.ideas.find((idea) =>
      secondChipLabel.includes(idea),
    );
    expect(secondChipText).toBeTruthy();

    (quickLockButtons[1]?.props['onClick'] as (() => void) | undefined)?.();
    expect(onSubmitWish).toHaveBeenCalledTimes(1);
    expect(onSubmitWish).toHaveBeenCalledWith(secondChipText, 'match_42:3');
    expect(scrollToSpy).toHaveBeenCalledWith(0, 0);
  });

  it('renders a 56px top-pinned createPortal(..., document.body) IME composer when focused and visualViewport.height = 110, and blurs + resets scroll on unmount', () => {
    const activeBlurSpy = vi.fn();
    const scrollToSpy = vi.fn();
    const fakeBody = { nodeName: 'BODY' } as unknown as HTMLElement;
    const fake = createFakeVisualViewportWindow({
      innerWidth: 844,
      innerHeight: 390,
      vv: { width: 844, height: 110, offsetTop: 22, offsetLeft: 10, scale: 1 },
    });

    vi.stubGlobal('window', {
      ...fake.win,
      matchMedia: (q: string) => ({ matches: q === '(pointer: coarse)' }),
      scrollTo: scrollToSpy,
    });
    vi.stubGlobal('navigator', { maxTouchPoints: 5 });
    vi.stubGlobal('document', {
      body: fakeBody,
      activeElement: { blur: activeBlurSpy },
      documentElement: { clientWidth: 844, clientHeight: 390 },
    });

    expect(shouldRenderPinnedImeBar(false, { isKeyboardOpen: true, height: 110 })).toBe(false);
    expect(shouldRenderPinnedImeBar(true, { isKeyboardOpen: false, height: 768 })).toBe(false);
    expect(shouldRenderPinnedImeBar(true, { isKeyboardOpen: true, height: 310 })).toBe(true);
    expect(shouldRenderPinnedImeBar(true, { isKeyboardOpen: false, height: 110 })).toBe(true);

    const onSubmitWishText = vi.fn();
    testHarness.beginSession();
    testHarness.beginRender();
    const tree = captureElementTree('zh-CN', () =>
      createElement(MobileWishComposer, {
        wishText: '全场低重力',
        ideas: ['双倍跳跃', '天降铁砧', '弹球护墙'],
        onChangeWishText: () => {},
        onShuffleIdeas: () => {},
        onSubmitWishText,
        onQuickLockIdea: () => {},
        initialInputFocused: true,
      }),
    );
    testHarness.flushCommit();

    // Portal called targeting document.body!
    expect(testHarness.portalCalls).toHaveLength(1);
    expect(testHarness.portalCalls[0]?.container).toBe(fakeBody);

    const portalForm = findElements(
      tree,
      (el) => el.props['data-testid'] === 'mobile-wish-ime-portal',
    )[0];
    expect(portalForm).toBeDefined();
    expect(String(portalForm?.props['className'])).toContain('h-[56px]');
    expect(portalForm?.props['style']).toEqual({
      position: 'fixed',
      top: '22px',
      left: '10px',
      width: '844px',
    });

    // Portal includes input, character counter, submit button, and collapse button
    const portalInput = findElements(
      tree,
      (el) => el.props['data-testid'] === 'wish-ime-portal-input',
    )[0];
    const portalCounter = findElements(
      tree,
      (el) => el.props['data-testid'] === 'wish-ime-char-count',
    )[0];
    const portalSubmit = findElements(
      tree,
      (el) => el.props['data-testid'] === 'wish-ime-submit-btn',
    )[0];
    const portalCollapse = findElements(
      tree,
      (el) => el.props['data-testid'] === 'wish-ime-collapse-btn',
    )[0];
    expect(portalInput?.props['value']).toBe('全场低重力');
    expect(portalCounter).toBeDefined();
    expect(portalSubmit?.props['disabled']).toBe(false);
    expect(portalCollapse?.props['aria-label']).toBe(ZH_CN_MESSAGES.mobile.wishCollapseKeyboard);

    // Submitting portal form invokes onSubmitWishText
    (portalForm?.props['onSubmit'] as ((ev: { preventDefault(): void }) => void) | undefined)?.({
      preventDefault: () => {},
    });
    expect(onSubmitWishText).toHaveBeenCalledWith('全场低重力');

    // Reset spies and verify unmount cleanup (e.g. timer expires into CARD_REVEAL) explicitly blurs & calls scrollTo(0, 0)
    activeBlurSpy.mockClear();
    scrollToSpy.mockClear();
    testHarness.unmountSession();
    expect(activeBlurSpy).toHaveBeenCalledTimes(1);
    expect(scrollToSpy).toHaveBeenCalledWith(0, 0);

    // dismissMobileWishKeyboard tolerates throwing scrollTo/blur safely
    vi.stubGlobal('window', {
      scrollTo: () => {
        throw new Error('blocked');
      },
    });
    expect(() =>
      dismissMobileWishKeyboard({
        blur: () => {
          throw new Error('detached');
        },
      }),
    ).not.toThrow();
  });

  it('provides paired en and zh-CN mobile i18n keys for both T4.2 and T4.3', () => {
    const requiredKeys = [
      'wishQuickFill',
      'wishQuickLock',
      'wishIdeasHeading',
      'wishCollapseKeyboard',
      'worldMapResetZoom',
      'worldMapZoomIn',
      'worldMapZoomOut',
      'worldMapPanHint',
      'worldMapCloseDrawer',
      'storyTapToContinue',
      'lobbyOpenSetup',
      'lobbyOpenFighters',
    ] as const;

    for (const key of requiredKeys) {
      expect(EN_MESSAGES.mobile[key].length).toBeGreaterThan(0);
      expect(ZH_CN_MESSAGES.mobile[key].length).toBeGreaterThan(0);
      expect(ZH_CN_MESSAGES.mobile[key]).toMatch(/[\u3400-\u9fff]/);
    }
  });
});
