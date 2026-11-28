import {
  BLAST_ZONE_DEFAULT,
  CHALK_PALETTE,
  SKETCH_KINDS,
  SKETCH_KIND_LABELS,
  SKETCH_MAX_COMMIT_DISTANCE_PX,
  SketchCommitPayloadSchema,
  recognizeSketchStrokes,
} from '@monkeys-law/shared';
import type {
  GamePhase,
  PackedPlayer,
  ServerSnapshot,
  SketchCommitPayload,
  SketchKind,
} from '@monkeys-law/shared';
import { createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SfxEngine } from '../audio/sfxEngine.js';
import { I18nProvider, getMessages } from '../i18n/index.js';
import type { InputController } from '../input/inputController.js';
import { SketchInputController } from '../input/sketchInputController.js';
import {
  MIN_TOUCH_SKETCH_CHALK,
  TOUCH_SKETCH_DRAG_PX,
  TOUCH_SKETCH_HOLD_MS,
  TOUCH_WHEEL_DEADZONE_PX,
} from '../input/sketchWheelHelpers.js';
import type { ArenaRenderer } from '../render/arenaRenderer.js';
import type { SnapshotInterpolator } from '../render/interpolator.js';
import { WHEEL_RADIUS } from '../render/sketch/sketchOverlayCache.js';
import { drawSketchWorldOverlays } from '../render/sketch/sketchOverlayDraw.js';
import {
  clearSketchRenderStore,
  getActiveSketchDraft,
  setActiveSketchDraft,
} from '../render/sketch/sketchStore.js';
import type { GameTransport } from '../transport/GameTransport.js';
import { handleIncomingSnapshot } from '../ui/app/snapshotEventHandler.js';
import type { TransportCallbackDeps } from '../ui/app/transportCallbacks.js';
import {
  shouldAutoExitSketchForSnapshot,
  useSketchInputBridge,
} from '../ui/app/useSketchInputBridge.js';
import type {
  SketchBridgeSessionLike,
  SketchInputControllerRef,
} from '../ui/app/useSketchInputBridge.js';
import { SketchTouchControls, resolveSketchTouchText } from '../ui/touch/SketchTouchControls.js';
import type { SketchTouchControlsProps } from '../ui/touch/SketchTouchControls.js';
import { makeSnapshot as makeBaseSnapshot } from './helpers/snapshotFixtures.js';
import { makeRoomState as makeBaseRoomState } from './uiTestUtils.js';

const hookHarness = vi.hoisted(() => {
  interface EffectSlot {
    deps: readonly unknown[] | undefined;
    cleanup: (() => void) | undefined;
  }
  const stateSlots: unknown[] = [];
  const refSlots: Array<{ current: unknown }> = [];
  const effectSlots: EffectSlot[] = [];
  const pendingEffects: Array<{
    readonly index: number;
    readonly effect: () => void | (() => void);
    readonly deps: readonly unknown[] | undefined;
  }> = [];
  let stateCursor = 0;
  let refCursor = 0;
  let effectCursor = 0;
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

  return {
    beginSession() {
      stateSlots.length = 0;
      refSlots.length = 0;
      effectSlots.length = 0;
      pendingEffects.length = 0;
      stateCursor = 0;
      refCursor = 0;
      effectCursor = 0;
      active = true;
    },
    beginRender() {
      stateCursor = 0;
      refCursor = 0;
      effectCursor = 0;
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
    endSession() {
      for (const slot of effectSlots) slot.cleanup?.();
      stateSlots.length = 0;
      refSlots.length = 0;
      effectSlots.length = 0;
      pendingEffects.length = 0;
      stateCursor = 0;
      refCursor = 0;
      effectCursor = 0;
      active = false;
    },
    useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] | null {
      if (!active) return null;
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
    useRef<T>(initial: T): { current: T } | null {
      if (!active) return null;
      const idx = refCursor++;
      if (!(idx in refSlots)) {
        refSlots[idx] = { current: initial };
      }
      return refSlots[idx] as { current: T };
    },
    recordEffect(effect: () => void | (() => void), deps?: readonly unknown[]): boolean {
      if (!active) return false;
      const index = effectCursor++;
      const prev = effectSlots[index];
      if (!prev || deps === undefined || depsChanged(prev.deps, deps)) {
        pendingEffects.push({ index, effect, deps });
      }
      return true;
    },
  };
});

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: <T>(initial: T | (() => T)) =>
      hookHarness.useState(initial) ?? actual.useState(initial),
    useRef: <T>(initial: T) => hookHarness.useRef(initial) ?? actual.useRef(initial),
    useCallback: <T extends (...args: never[]) => unknown>(fn: T) => fn,
    useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => {
      if (hookHarness.recordEffect(effect, deps)) return;
      return actual.useEffect(effect, deps);
    },
  };
});

vi.mock('../i18n/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../i18n/index.js')>();
  return {
    ...actual,
    useI18n: () => ({
      locale: 'en' as const,
      messages: actual.getMessages('en'),
      setLocale: vi.fn(),
    }),
  };
});

class FakePointerEvent {
  readonly type: string;
  readonly pointerType: string;
  readonly pointerId: number;
  readonly button: number;
  readonly clientX: number;
  readonly clientY: number;
  constructor(type: string, init: Record<string, unknown> = {}) {
    this.type = type;
    this.pointerType = String(init['pointerType'] ?? 'touch');
    this.pointerId = Number(init['pointerId'] ?? 1);
    this.button = Number(init['button'] ?? 0);
    this.clientX = Number(init['clientX'] ?? 0);
    this.clientY = Number(init['clientY'] ?? 0);
  }
}

function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Inker',
    color: '#FDE047',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    aimX: 1,
    aimY: 0,
    radius: 20,
    scale: 1,
    dashing: false,
    dashCooldownRatio: 0,
    abilityCooldownRatio: 0,
    fallProgress: 0,
    score: 0,
    badgeEmoji: null,
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 0,
    stocks: 3,
    facing: 1,
    grounded: true,
    jumpsLeft: 2,
    actionState: 'idle',
    actionTick: 0,
    attackDir: null,
    shieldHp: 100,
    hitstunTicks: 0,
    invulnTicks: 0,
    chargeRatio: 0,
    heldItem: null,
    heldItemUses: 0,
    koType: null,
    chalk: 85,
    ...overrides,
  };
}

function makeRoomState(phase: GamePhase = 'ROUND_ACTIVE') {
  const base = makeBaseRoomState({ phase });
  return {
    ...base,
    config: { ...base.config, matchMode: 'sketch_brawl' as const },
  };
}

function makeSnapshot(tick: number, phase: GamePhase, players: PackedPlayer[]): ServerSnapshot {
  return makeBaseSnapshot({
    tick,
    roundTick: tick,
    phase,
    players,
    arena: {
      ...makeBaseSnapshot().arena,
      platforms: [],
      blastZone: BLAST_ZONE_DEFAULT,
    },
  });
}

function createDomTarget() {
  const listeners = new Map<string, Array<{ fn: EventListener; capture: boolean }>>();
  const toCapture = (opt?: boolean | AddEventListenerOptions | EventListenerOptions): boolean =>
    typeof opt === 'boolean' ? opt : Boolean(opt?.capture);
  return {
    addEventListener(type: string, fn: EventListener, opt?: boolean | AddEventListenerOptions) {
      const list = listeners.get(type) ?? [];
      list.push({ fn, capture: toCapture(opt) });
      listeners.set(type, list);
    },
    removeEventListener(type: string, fn: EventListener, opt?: boolean | EventListenerOptions) {
      const list = listeners.get(type);
      if (!list) return;
      const cap = toCapture(opt);
      const idx = list.findIndex((i) => i.fn === fn && i.capture === cap);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatch(type: string, event: Record<string, unknown> = {}) {
      const ev = {
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
        stopImmediatePropagation: vi.fn(),
        ...event,
      };
      for (const item of Array.from(listeners.get(type) ?? [])) {
        item.fn(ev as unknown as Event);
      }
      return ev;
    },
  };
}

function createMockDomEnv() {
  const docTarget = createDomTarget();
  const doc = {
    ...docTarget,
    hidden: false,
    visibilityState: 'visible',
  };
  let nextRafId = 1;
  const rafQueue = new Map<number, FrameRequestCallback>();
  const winTarget = createDomTarget();
  const win = {
    ...winTarget,
    document: doc,
    requestAnimationFrame: vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    }),
    cancelAnimationFrame: vi.fn((id: number) => {
      rafQueue.delete(id);
    }),
    flushRaf(ts = 16) {
      const entries = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of entries) cb(ts);
    },
  };
  const canvas = createDomTarget();
  return { win, doc, canvas };
}

function findElementByTestId(
  node: ReactNode,
  testId: string,
): ReactElement<Record<string, unknown>> | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findElementByTestId(child, testId);
      if (hit) return hit;
    }
    return null;
  }
  if (!isValidElement(node)) return null;
  const props = node.props as Record<string, unknown>;
  if (props['data-testid'] === testId) {
    return node as ReactElement<Record<string, unknown>>;
  }
  if (typeof node.type === 'function') {
    const rendered = (node.type as (p: Record<string, unknown>) => ReactNode)(props);
    return findElementByTestId(rendered, testId);
  }
  return findElementByTestId(props['children'] as ReactNode, testId);
}

function sectorDragDelta(kindIndex: number, dist = 64): { dx: number; dy: number } {
  const step = (Math.PI * 2) / SKETCH_KINDS.length;
  const midA = kindIndex * step - Math.PI * 0.5;
  return { dx: Math.cos(midA) * dist, dy: Math.sin(midA) * dist };
}

afterEach(() => {
  hookHarness.endSession();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearSketchRenderStore();
});

describe('PR4 T3.3: hideWorldWheel anti-double-render (sketchStore & sketchOverlayDraw)', () => {
  it('skips world-space radial wheel & labels when hideWorldWheel is true while keeping world construct ghost preview', () => {
    const makeSpyCtx = () => {
      const arcCalls: Array<{ x: number; y: number; r: number }> = [];
      const translateCalls: Array<{ x: number; y: number }> = [];
      const fillTextCalls: string[] = [];
      const stroke = vi.fn();
      const moveTo = vi.fn();
      const lineTo = vi.fn();
      const ctx = {
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn((x: number, y: number) => translateCalls.push({ x, y })),
        rotate: vi.fn(),
        scale: vi.fn(),
        transform: vi.fn(),
        beginPath: vi.fn(),
        moveTo,
        lineTo,
        closePath: vi.fn(),
        arc: vi.fn((x: number, y: number, r: number) => arcCalls.push({ x, y, r })),
        roundRect: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        fill: vi.fn(),
        stroke,
        setLineDash: vi.fn(),
        fillText: vi.fn((text: string) => fillTextCalls.push(text)),
        measureText: vi.fn(() => ({ width: 72 })),
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: 'round',
        lineJoin: 'round',
        globalAlpha: 1,
        font: '',
        textAlign: 'center',
        textBaseline: 'middle',
      } as unknown as CanvasRenderingContext2D;
      return { ctx, arcCalls, translateCalls, fillTextCalls, stroke, moveTo, lineTo };
    };

    const player = makePlayer({ x: 100, y: 50, chalk: 80 });
    const baseDraft = {
      mode: 'wheel' as const,
      selectedIndex: 0,
      kind: 'platform' as const,
      attachment: 'none' as const,
      sizeRatio: 0.6,
      angleRad: 0,
      offsetX: 120,
      offsetY: -40,
      color: '#67E8F9',
      accentColor: '#0EA5E9',
      chalkCost: 22,
      peeledFromWall: false,
      canAfford: true,
    };

    // 1. hideWorldWheel: true -> NO world wheel disc, NO sector labels, YES ghost preview at (220, 10)
    const hiddenSpy = makeSpyCtx();
    setActiveSketchDraft({ ...baseDraft, hideWorldWheel: true });
    drawSketchWorldOverlays(hiddenSpy.ctx, player, 1000, 'en');

    expect(hiddenSpy.arcCalls.some((c) => Math.abs(c.r - WHEEL_RADIUS) <= 4)).toBe(false);
    expect(hiddenSpy.fillTextCalls).toEqual([]);
    expect(hiddenSpy.translateCalls).toContainEqual({ x: 220, y: 10 });
    expect(hiddenSpy.moveTo).toHaveBeenCalled();
    expect(hiddenSpy.lineTo).toHaveBeenCalled();
    expect(hiddenSpy.stroke).toHaveBeenCalled();

    // 2. hideWorldWheel omitted / false -> world wheel disc + all 6 sector labels + ghost preview render
    const visibleSpy = makeSpyCtx();
    setActiveSketchDraft(baseDraft);
    drawSketchWorldOverlays(visibleSpy.ctx, player, 1000, 'en');

    expect(visibleSpy.arcCalls.some((c) => c.r === WHEEL_RADIUS)).toBe(true);
    for (const kind of SKETCH_KINDS) {
      expect(visibleSpy.fillTextCalls).toContain(SKETCH_KIND_LABELS[kind].en);
    }
    expect(visibleSpy.translateCalls).toContainEqual({ x: 220, y: 10 });
  });
});

describe('PR4 T3.3: First-stroke camera snapshot freeze & 440px commit clamp', () => {
  it('keeps a vertical wall stroke unskewed when camera & player move +320px mid-stroke and translates relative to player', () => {
    vi.stubGlobal('PointerEvent', FakePointerEvent);
    const { win, canvas } = createMockDomEnv();
    const commits: SketchCommitPayload[] = [];
    let camX = 0;
    let player = makePlayer({ x: 0, y: 0, chalk: 90 });

    const ctrl = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => player,
      getStagePlatforms: () => [],
      getBlastZone: () => BLAST_ZONE_DEFAULT,
      screenToWorld: (sx, sy) => ({ x: sx + camX, y: sy }),
      onCommitSketch: (p) => commits.push(p),
      onSuppressMouseAttack: vi.fn(),
    });
    ctrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);
    ctrl.setTouchFreehandActive(true);

    // Stroke 1 starts vertically at screen x=100 while camX=0, player.x=0
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 1,
      button: 0,
      clientX: 100,
      clientY: -60,
    });

    // Player walks right with left virtual joystick: camera & player move +320px mid-stroke!
    camX = 160;
    player = makePlayer({ x: 160, y: 0, chalk: 90 });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 0 });

    camX = 320;
    player = makePlayer({ x: 320, y: 0, chalk: 90 });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 60 });
    win.flushRaf();

    const liveDraft = getActiveSketchDraft();
    expect(liveDraft?.mode).toBe('freehand');
    if (liveDraft?.mode === 'freehand') {
      expect(liveDraft.recognition?.kind).toBe('wall');
      expect(liveDraft.recognition?.bounds.centerX).toBeCloseTo(420, 3);
    }

    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 1, button: 0 });
    expect(commits).toHaveLength(1);
    const committed = commits[0]!;
    expect(SketchCommitPayloadSchema.safeParse(committed).success).toBe(true);

    const rec = recognizeSketchStrokes(committed.strokes!);
    expect(rec?.kind).toBe('wall');
    expect(rec?.bounds.width).toBeLessThan(1);
    expect(rec?.bounds.height).toBeCloseTo(120, 3);
    expect(rec?.bounds.centerX).toBeCloseTo(420, 3);
    expect(Math.hypot(rec!.bounds.centerX - player.x, rec!.bounds.centerY - player.y)).toBeCloseTo(
      100,
      3,
    );

    // Cancelled 1st stroke MUST clear frozen camera snapshot so next draw captures fresh camera
    camX = 0;
    player = makePlayer({ x: 0, y: 0, chalk: 90 });
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 2,
      button: 0,
      clientX: 40,
      clientY: 0,
    });
    win.dispatch('pointercancel', { pointerType: 'touch', pointerId: 2 });

    camX = 200;
    player = makePlayer({ x: 200, y: 0, chalk: 90 });
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 3,
      button: 0,
      clientX: 0,
      clientY: 0,
    });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 3, clientX: 120, clientY: 0 });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 3, button: 0 });
    expect(commits).toHaveLength(2);
    expect(recognizeSketchStrokes(commits[1]!.strokes!)?.bounds.centerX).toBeCloseTo(260, 3);
    ctrl.detach();
  });

  it('keeps 2-stroke ranged + scope alignment intact across +320px camera movement and clamps far commits to 440px', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    vi.stubGlobal('PointerEvent', FakePointerEvent);
    const { win, canvas } = createMockDomEnv();
    const commits: SketchCommitPayload[] = [];
    let camX = 0;
    let player = makePlayer({ x: 0, y: 0, chalk: 95 });

    const ctrl = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => player,
      getStagePlatforms: () => [],
      getBlastZone: () => ({ left: -1200, right: 1200, top: -900, bottom: 900 }),
      screenToWorld: (sx, sy) => ({ x: sx + camX, y: sy }),
      onCommitSketch: (p) => commits.push(p),
      onSuppressMouseAttack: vi.fn(),
    });
    ctrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);
    ctrl.setTouchFreehandActive(true);

    // Stroke 1: L-shaped gun at screen (40,60)->(40,0)->(160,0) with camX=0
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 1,
      button: 0,
      clientX: 40,
      clientY: 60,
    });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 40, clientY: 0 });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 160, clientY: 0 });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 1, button: 0 });
    expect(commits).toHaveLength(0);

    // Move camera & player +320px during the 900ms second-stroke window
    vi.advanceTimersByTime(300);
    camX = 320;
    player = makePlayer({ x: 320, y: 0, chalk: 95 });

    // Stroke 2: scope bar drawn directly above the gun barrel on screen
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 2,
      button: 0,
      clientX: 76,
      clientY: -22,
    });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 2, clientX: 118, clientY: -22 });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 2, button: 0 });

    expect(commits).toHaveLength(1);
    const twoStroke = recognizeSketchStrokes(commits[0]!.strokes!);
    expect(twoStroke?.kind).toBe('ranged');
    expect(twoStroke?.attachment).toBe('scope');
    expect(twoStroke?.weaponKind).toBe('railgun');
    expect(twoStroke?.bounds.centerX).toBeCloseTo(420, 2);

    // Far draw (+760px right of player) MUST clamp strictly within SKETCH_MAX_COMMIT_DISTANCE_PX (440px)
    camX = 0;
    player = makePlayer({ x: 100, y: 0, chalk: 95 });
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 3,
      button: 0,
      clientX: 800,
      clientY: 0,
    });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 3, clientX: 920, clientY: 0 });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 3, button: 0 });

    expect(commits).toHaveLength(2);
    const clampedCommit = commits[1]!;
    expect(SketchCommitPayloadSchema.safeParse(clampedCommit).success).toBe(true);
    const clampedRec = recognizeSketchStrokes(clampedCommit.strokes!);
    expect(clampedRec?.kind).toBe('platform');
    const dist = Math.hypot(
      clampedRec!.bounds.centerX - player.x,
      clampedRec!.bounds.centerY - player.y,
    );
    expect(dist).toBeLessThanOrEqual(SKETCH_MAX_COMMIT_DISTANCE_PX + 1e-4);
    expect(clampedRec!.bounds.centerX).toBeCloseTo(100 + SKETCH_MAX_COMMIT_DISTANCE_PX, 3);
    ctrl.detach();
  });

  it('keeps 2-stroke ranged + scope aligned with 0px tear across auto-camera zoom changes and global-camera walks (camDelta !== playerDelta)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(15_000);
    vi.stubGlobal('PointerEvent', FakePointerEvent);
    const { win, canvas } = createMockDomEnv();
    const commits: SketchCommitPayload[] = [];

    let camWorldX = 200;
    let camWorldY = 0;
    let activeScale = 0.8;
    const centerX = 400;
    const centerY = 200;
    const screenToWorld = (sx: number, sy: number) => ({
      x: camWorldX + (sx - centerX) / activeScale,
      y: camWorldY + (sy - centerY) / activeScale,
    });
    const worldToScreen = (wx: number, wy: number) => ({
      x: centerX + (wx - camWorldX) * activeScale,
      y: centerY + (wy - camWorldY) * activeScale,
    });

    let player = makePlayer({ x: 0, y: 0, chalk: 95 });
    const ctrl = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => player,
      getStagePlatforms: () => [],
      getBlastZone: () => ({ left: -1200, right: 1200, top: -900, bottom: 900 }),
      screenToWorld,
      onCommitSketch: (p) => commits.push(p),
      onSuppressMouseAttack: vi.fn(),
    });
    ctrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);
    ctrl.setTouchFreehandActive(true);

    // Case A: 'auto' camera zooms 0.8 -> 1.0 and pans +150 while player walks +300
    const s1a = worldToScreen(40, 60);
    const s1b = worldToScreen(40, 0);
    const s1c = worldToScreen(160, 0);
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 41,
      button: 0,
      clientX: s1a.x,
      clientY: s1a.y,
    });
    win.dispatch('pointermove', {
      pointerType: 'touch',
      pointerId: 41,
      clientX: s1b.x,
      clientY: s1b.y,
    });
    win.dispatch('pointermove', {
      pointerType: 'touch',
      pointerId: 41,
      clientX: s1c.x,
      clientY: s1c.y,
    });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 41, button: 0 });
    expect(commits).toHaveLength(0);

    // Player walks +300; 'auto' camera pans only +150 and zooms 0.8 -> 1.0
    vi.advanceTimersByTime(250);
    player = makePlayer({ x: 300, y: 0, chalk: 95 });
    camWorldX = 350;
    activeScale = 1.0;

    // Draw Stroke 2 directly over rendered Stroke 1's shifted world position (+300) on screen
    const s2a = worldToScreen(76 + 300, -22);
    const s2b = worldToScreen(118 + 300, -22);
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 42,
      button: 0,
      clientX: s2a.x,
      clientY: s2a.y,
    });
    // Live camera moves further mid-Stroke-2; Stroke 2's own snapshot remains frozen!
    camWorldX = 480;
    activeScale = 1.2;
    win.dispatch('pointermove', {
      pointerType: 'touch',
      pointerId: 42,
      clientX: s2b.x,
      clientY: s2b.y,
    });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 42, button: 0 });

    expect(commits).toHaveLength(1);
    const autoRec = recognizeSketchStrokes(commits[0]!.strokes!);
    expect(autoRec?.kind).toBe('ranged');
    expect(autoRec?.attachment).toBe('scope');
    expect(autoRec?.weaponKind).toBe('railgun');
    expect(autoRec?.bounds.width).toBeCloseTo(120, 1);
    expect(autoRec?.bounds.centerX).toBeCloseTo(400, 1);

    // Case B: 'global' camera (camDelta === 0, scale fixed at 0.8) while player walks +300
    camWorldX = 200;
    camWorldY = 0;
    activeScale = 0.8;
    player = makePlayer({ x: 0, y: 0, chalk: 95 });
    ctrl.setTouchFreehandActive(true);

    const g1a = worldToScreen(40, 60);
    const g1b = worldToScreen(40, 0);
    const g1c = worldToScreen(160, 0);
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 51,
      button: 0,
      clientX: g1a.x,
      clientY: g1a.y,
    });
    win.dispatch('pointermove', {
      pointerType: 'touch',
      pointerId: 51,
      clientX: g1b.x,
      clientY: g1b.y,
    });
    win.dispatch('pointermove', {
      pointerType: 'touch',
      pointerId: 51,
      clientX: g1c.x,
      clientY: g1c.y,
    });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 51, button: 0 });
    expect(commits).toHaveLength(1);

    // Player walks +300 while global camera stays completely stationary (camDelta === 0)
    vi.advanceTimersByTime(250);
    player = makePlayer({ x: 300, y: 0, chalk: 95 });
    const g2a = worldToScreen(76 + 300, -22);
    const g2b = worldToScreen(118 + 300, -22);
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 52,
      button: 0,
      clientX: g2a.x,
      clientY: g2a.y,
    });
    win.dispatch('pointermove', {
      pointerType: 'touch',
      pointerId: 52,
      clientX: g2b.x,
      clientY: g2b.y,
    });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 52, button: 0 });

    expect(commits).toHaveLength(2);
    const globalRec = recognizeSketchStrokes(commits[1]!.strokes!);
    expect(globalRec?.kind).toBe('ranged');
    expect(globalRec?.attachment).toBe('scope');
    expect(globalRec?.weaponKind).toBe('railgun');
    expect(globalRec?.bounds.width).toBeCloseTo(120, 1);
    expect(globalRec?.bounds.centerX).toBeCloseTo(400, 1);

    ctrl.detach();
  });
});

describe('PR4 T3.3: SketchTouchControls 3-state gesture machine, attachments, color, and unmount cleanup', () => {
  function mountControls(initialProps: Partial<SketchTouchControlsProps> = {}) {
    const commits: SketchCommitPayload[] = [];
    const onFreehandActiveChange = vi.fn();
    const onHaptic = vi.fn();
    const sfxCalls: string[] = [];
    let livePlayer = initialProps.localPlayer ?? makePlayer({ chalk: 85 });

    const sketchController =
      initialProps.sketchController ??
      new SketchInputController({
        isEnabled: () => true,
        getActivePhase: () => 'ROUND_ACTIVE',
        getLocalPlayer: () => livePlayer,
        getStagePlatforms: () => [],
        getBlastZone: () => BLAST_ZONE_DEFAULT,
        screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
        onCommitSketch: (p) => commits.push(p),
        onSuppressMouseAttack: vi.fn(),
        onPlaySfx: (id) => sfxCalls.push(id),
      });

    let currentProps: SketchTouchControlsProps = {
      sketchController,
      localPlayer: livePlayer,
      enabled: true,
      onFreehandActiveChange,
      onHaptic,
      ...initialProps,
    };

    hookHarness.beginSession();
    const render = (override: Partial<SketchTouchControlsProps> = {}) => {
      currentProps = { ...currentProps, ...override };
      if (override.localPlayer !== undefined) {
        livePlayer = override.localPlayer ?? makePlayer({ chalk: 0 });
      }
      hookHarness.beginRender();
      const tree = SketchTouchControls(currentProps);
      hookHarness.flushCommit();
      return tree;
    };

    return {
      render,
      unmount: () => hookHarness.endSession(),
      sketchController,
      commits,
      onFreehandActiveChange,
      onHaptic,
      sfxCalls,
    };
  }

  it('blocks trigger when chalk < 12, on cooldown, or in hitstun; short tap enters freehand_active with color/commit/cancel toolbar', () => {
    vi.useFakeTimers();
    vi.setSystemTime(20_000);
    const { win, canvas } = createMockDomEnv();
    vi.stubGlobal('PointerEvent', FakePointerEvent);

    const lowChalk = mountControls({
      localPlayer: makePlayer({ chalk: MIN_TOUCH_SKETCH_CHALK - 1 }),
    });
    let tree = lowChalk.render();
    let trigger = findElementByTestId(tree, 'sketch-touch-trigger')!;
    expect(trigger.props['disabled']).toBe(true);
    (trigger.props['onPointerDown'] as (e: unknown) => void)({
      pointerId: 1,
      clientX: 200,
      clientY: 200,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    });
    tree = lowChalk.render();
    expect(findElementByTestId(tree, 'sketch-touch-controls')?.props['data-gesture-mode']).toBe(
      'idle',
    );
    lowChalk.unmount();

    const onCooldown = mountControls({ cooldownRemainingMs: 250 });
    tree = onCooldown.render();
    expect(findElementByTestId(tree, 'sketch-touch-trigger')?.props['disabled']).toBe(true);
    onCooldown.unmount();

    // Short tap (< 170ms & < 14px) enters freehand_active and notifies parent
    const ctx = mountControls();
    ctx.sketchController.attach(win as unknown as Window, canvas as unknown as HTMLElement);
    tree = ctx.render();
    trigger = findElementByTestId(tree, 'sketch-touch-trigger')!;
    (trigger.props['onPointerDown'] as (e: unknown) => void)({
      pointerId: 7,
      clientX: 200,
      clientY: 200,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    });
    tree = ctx.render();
    expect(findElementByTestId(tree, 'sketch-touch-controls')?.props['data-gesture-mode']).toBe(
      'pending_tap',
    );

    vi.advanceTimersByTime(60); // < 170ms
    trigger = findElementByTestId(tree, 'sketch-touch-trigger')!;
    (trigger.props['onPointerMove'] as (e: unknown) => void)({
      pointerId: 7,
      clientX: 205,
      clientY: 203,
    });
    (trigger.props['onPointerUp'] as (e: unknown) => void)({
      pointerId: 7,
      clientX: 205,
      clientY: 203,
    });
    tree = ctx.render();

    expect(findElementByTestId(tree, 'sketch-touch-controls')?.props['data-gesture-mode']).toBe(
      'freehand_active',
    );
    expect(ctx.sketchController.isTouchFreehandActive()).toBe(true);
    expect(ctx.onFreehandActiveChange).toHaveBeenCalledWith(true);
    expect(findElementByTestId(tree, 'sketch-touch-freehand-bar')).not.toBeNull();

    // Cycle chalk color from toolbar
    const beforeColor = ctx.sketchController.getSelectedColor();
    const colorBtn = findElementByTestId(tree, 'sketch-touch-color-btn')!;
    (colorBtn.props['onClick'] as (e: unknown) => void)({ stopPropagation: vi.fn() });
    expect(ctx.sketchController.getSelectedColor()).not.toBe(beforeColor);

    // Draw stroke 1 (L-shaped weapon) -> enters 900ms countdown window, Commit Now commits immediately!
    canvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 9,
      button: 0,
      clientX: 0,
      clientY: 60,
    });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 9, clientX: 0, clientY: 0 });
    win.dispatch('pointermove', { pointerType: 'touch', pointerId: 9, clientX: 120, clientY: 0 });
    win.dispatch('pointerup', { pointerType: 'touch', pointerId: 9, button: 0 });

    vi.advanceTimersByTime(100);
    tree = ctx.render();
    expect(findElementByTestId(tree, 'sketch-touch-countdown')).not.toBeNull();

    const commitBtn = findElementByTestId(tree, 'sketch-touch-commit-btn')!;
    (commitBtn.props['onClick'] as (e: unknown) => void)({ stopPropagation: vi.fn() });
    tree = ctx.render();
    expect(ctx.commits).toHaveLength(1);
    expect(ctx.sketchController.isTouchFreehandActive()).toBe(false);
    expect(ctx.onFreehandActiveChange).toHaveBeenLastCalledWith(false);
    expect(findElementByTestId(tree, 'sketch-touch-controls')?.props['data-gesture-mode']).toBe(
      'idle',
    );

    // Re-enter freehand and tap Cancel -> cancels with erase SFX and 0 commits
    trigger = findElementByTestId(tree, 'sketch-touch-trigger')!;
    (trigger.props['onPointerDown'] as (e: unknown) => void)({
      pointerId: 10,
      clientX: 200,
      clientY: 200,
    });
    vi.advanceTimersByTime(30);
    (trigger.props['onPointerUp'] as (e: unknown) => void)({
      pointerId: 10,
      clientX: 200,
      clientY: 200,
    });
    tree = ctx.render();
    const cancelBtn = findElementByTestId(tree, 'sketch-touch-cancel-btn')!;
    (cancelBtn.props['onClick'] as (e: unknown) => void)({ stopPropagation: vi.fn() });
    tree = ctx.render();
    expect(ctx.commits).toHaveLength(1);
    expect(ctx.sfxCalls.at(-1)).toBe('chalk_erase');
    expect(ctx.onFreehandActiveChange).toHaveBeenLastCalledWith(false);
    ctx.sketchController.detach();
    ctx.unmount();
  });

  it('transitions hold>=170ms and drag>=14px into wheel_active with hideWorldWheel:true, commits all 6 kinds with attachments & color, and cancels on center deadzone without entering freehand', () => {
    vi.useFakeTimers();
    vi.setSystemTime(30_000);
    const ctx = mountControls();
    let tree = ctx.render();

    // 1. Hold >= 170ms -> wheel_active with hideWorldWheel: true; commit each of the 6 SKETCH_KINDS
    const committedKinds: SketchKind[] = [];
    for (let i = 0; i < SKETCH_KINDS.length; i++) {
      const trigger = findElementByTestId(tree, 'sketch-touch-trigger')!;
      (trigger.props['onPointerDown'] as (e: unknown) => void)({
        pointerId: 100 + i,
        clientX: 200,
        clientY: 200,
      });
      vi.advanceTimersByTime(TOUCH_SKETCH_HOLD_MS);
      tree = ctx.render();

      expect(findElementByTestId(tree, 'sketch-touch-controls')?.props['data-gesture-mode']).toBe(
        'wheel_active',
      );
      const openedDraft = getActiveSketchDraft();
      expect(openedDraft?.mode).toBe('wheel');
      if (openedDraft?.mode === 'wheel') {
        expect(openedDraft.hideWorldWheel).toBe(true);
      }

      const { dx, dy } = sectorDragDelta(i, 64);
      const triggerHeld = findElementByTestId(tree, 'sketch-touch-trigger')!;
      (triggerHeld.props['onPointerMove'] as (e: unknown) => void)({
        pointerId: 100 + i,
        clientX: 200 + dx,
        clientY: 200 + dy,
      });
      tree = ctx.render();
      expect(
        findElementByTestId(tree, `sketch-wheel-sector-${SKETCH_KINDS[i]}`)?.props['data-selected'],
      ).toBe('true');

      (triggerHeld.props['onPointerUp'] as (e: unknown) => void)({
        pointerId: 100 + i,
        clientX: 200 + dx,
        clientY: 200 + dy,
      });
      tree = ctx.render();
      expect(findElementByTestId(tree, 'sketch-touch-controls')?.props['data-gesture-mode']).toBe(
        'idle',
      );
      committedKinds.push(ctx.commits.at(-1)!.gamepadPreset!.kind);
    }
    expect(committedKinds).toEqual([...SKETCH_KINDS]);

    // 2. Drag >= 14px (< 170ms) -> wheel_active with attachment pills (scope/heavy_head/fuse_mine) & color cycler
    const attachmentCases = [
      {
        kindIdx: SKETCH_KINDS.indexOf('ranged'),
        att: 'scope' as const,
        expected: 'scope' as const,
      },
      {
        kindIdx: SKETCH_KINDS.indexOf('melee'),
        att: 'heavy_head' as const,
        expected: 'heavy_head' as const,
      },
      {
        kindIdx: SKETCH_KINDS.indexOf('explosive'),
        att: 'fuse_mine' as const,
        expected: 'fuse_mine' as const,
      },
      {
        kindIdx: SKETCH_KINDS.indexOf('platform'),
        att: 'scope' as const,
        expected: 'none' as const,
      },
    ];
    for (let k = 0; k < attachmentCases.length; k++) {
      const tc = attachmentCases[k]!;
      const trigger = findElementByTestId(tree, 'sketch-touch-trigger')!;
      (trigger.props['onPointerDown'] as (e: unknown) => void)({
        pointerId: 200 + k,
        clientX: 200,
        clientY: 200,
      });
      vi.advanceTimersByTime(35); // < 170ms!
      const { dx, dy } = sectorDragDelta(tc.kindIdx, Math.max(TOUCH_SKETCH_DRAG_PX + 20, 56));
      (trigger.props['onPointerMove'] as (e: unknown) => void)({
        pointerId: 200 + k,
        clientX: 200 + dx,
        clientY: 200 + dy,
      });
      tree = ctx.render();
      expect(findElementByTestId(tree, 'sketch-touch-controls')?.props['data-gesture-mode']).toBe(
        'wheel_active',
      );

      const attPill = findElementByTestId(tree, `sketch-attach-${tc.att}`)!;
      (attPill.props['onClick'] as (e: unknown) => void)({ stopPropagation: vi.fn() });
      const wheelColorBtn = findElementByTestId(tree, 'sketch-wheel-color-btn')!;
      (wheelColorBtn.props['onClick'] as (e: unknown) => void)({ stopPropagation: vi.fn() });
      const expectedColor = ctx.sketchController.getSelectedColor();
      tree = ctx.render();

      const livePreview = getActiveSketchDraft();
      expect(livePreview?.mode).toBe('wheel');
      if (livePreview?.mode === 'wheel') {
        expect(livePreview.hideWorldWheel).toBe(true);
        expect(livePreview.attachment).toBe(tc.expected);
        expect(livePreview.color).toBe(expectedColor);
      }

      const triggerHeld = findElementByTestId(tree, 'sketch-touch-trigger')!;
      (triggerHeld.props['onPointerUp'] as (e: unknown) => void)({
        pointerId: 200 + k,
        clientX: 200 + dx,
        clientY: 200 + dy,
      });
      tree = ctx.render();
      const latestCommit = ctx.commits.at(-1)!;
      expect(latestCommit.gamepadPreset?.kind).toBe(SKETCH_KINDS[tc.kindIdx]);
      expect(latestCommit.gamepadPreset?.attachment).toBe(tc.expected);
      expect(latestCommit.color).toBe(expectedColor);
    }

    // 3. Drag out -> drag back into center deadzone (< 14px) -> release cancels cleanly to 'idle', NEVER freehand!
    const commitsBeforeCancel = ctx.commits.length;
    ctx.onFreehandActiveChange.mockClear();
    const triggerA = findElementByTestId(tree, 'sketch-touch-trigger')!;
    (triggerA.props['onPointerDown'] as (e: unknown) => void)({
      pointerId: 300,
      clientX: 200,
      clientY: 200,
    });
    const outDelta = sectorDragDelta(1, 60);
    (triggerA.props['onPointerMove'] as (e: unknown) => void)({
      pointerId: 300,
      clientX: 200 + outDelta.dx,
      clientY: 200 + outDelta.dy,
    });
    tree = ctx.render();
    expect(findElementByTestId(tree, 'sketch-touch-controls')?.props['data-gesture-mode']).toBe(
      'wheel_active',
    );

    // Drag back inside center deadzone (< TOUCH_WHEEL_DEADZONE_PX)
    const triggerB = findElementByTestId(tree, 'sketch-touch-trigger')!;
    (triggerB.props['onPointerMove'] as (e: unknown) => void)({
      pointerId: 300,
      clientX: 200 + TOUCH_WHEEL_DEADZONE_PX - 9,
      clientY: 202,
    });
    tree = ctx.render();
    expect(findElementByTestId(tree, 'sketch-touch-wheel')?.props['data-cancel-deadzone']).toBe(
      'true',
    );
    expect(getActiveSketchDraft()).toBeNull();

    (triggerB.props['onPointerUp'] as (e: unknown) => void)({
      pointerId: 300,
      clientX: 200 + TOUCH_WHEEL_DEADZONE_PX - 9,
      clientY: 202,
    });
    tree = ctx.render();

    expect(findElementByTestId(tree, 'sketch-touch-controls')?.props['data-gesture-mode']).toBe(
      'idle',
    );
    expect(ctx.commits).toHaveLength(commitsBeforeCancel);
    expect(ctx.sketchController.isTouchFreehandActive()).toBe(false);
    expect(ctx.onFreehandActiveChange).not.toHaveBeenCalledWith(true);

    // 4. Hold >= 170ms at center and release without dragging -> cancels cleanly to 'idle', NEVER freehand!
    const triggerC = findElementByTestId(tree, 'sketch-touch-trigger')!;
    (triggerC.props['onPointerDown'] as (e: unknown) => void)({
      pointerId: 301,
      clientX: 200,
      clientY: 200,
    });
    vi.advanceTimersByTime(TOUCH_SKETCH_HOLD_MS + 10);
    tree = ctx.render();
    (
      findElementByTestId(tree, 'sketch-touch-trigger')!.props['onPointerUp'] as (
        e: unknown,
      ) => void
    )({
      pointerId: 301,
      clientX: 200,
      clientY: 200,
    });
    tree = ctx.render();
    expect(findElementByTestId(tree, 'sketch-touch-controls')?.props['data-gesture-mode']).toBe(
      'idle',
    );
    expect(ctx.commits).toHaveLength(commitsBeforeCancel);
    expect(ctx.sketchController.isTouchFreehandActive()).toBe(false);
    expect(ctx.onFreehandActiveChange).not.toHaveBeenCalledWith(true);

    ctx.unmount();
  });

  it('runs mandatory unmount cleanup calling cancelTouchSketch() and onFreehandActiveChange(false), and supports bilingual i18n fallbacks', () => {
    vi.useFakeTimers();
    const ctx = mountControls();
    const cancelSpy = vi.spyOn(ctx.sketchController, 'cancelTouchSketch');

    const tree = ctx.render();
    const trigger = findElementByTestId(tree, 'sketch-touch-trigger')!;
    (trigger.props['onPointerDown'] as (e: unknown) => void)({
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    });
    vi.advanceTimersByTime(40);
    (trigger.props['onPointerUp'] as (e: unknown) => void)({
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    });
    ctx.render();
    expect(ctx.sketchController.isTouchFreehandActive()).toBe(true);
    expect(ctx.onFreehandActiveChange).toHaveBeenLastCalledWith(true);

    ctx.unmount();
    expect(cancelSpy).toHaveBeenCalled();
    expect(ctx.sketchController.isTouchFreehandActive()).toBe(false);
    expect(getActiveSketchDraft()).toBeNull();
    expect(ctx.onFreehandActiveChange).toHaveBeenLastCalledWith(false);

    // Bilingual canonical i18n + messages.mobile override check + cel-vector SSR smoke check
    const enText = resolveSketchTouchText(getMessages('en').mobile, 'en');
    const zhText = resolveSketchTouchText(getMessages('zh-CN').mobile, 'zh-CN');
    expect(enText.sketchBtnLabel).toBe(getMessages('en').mobile.sketchBtnLabel);
    expect(zhText.sketchBtnLabel).toBe(getMessages('zh-CN').mobile.sketchBtnLabel);
    const overridden = resolveSketchTouchText(
      { ...getMessages('en').mobile, sketchBtnLabel: 'Forge!' } as typeof getMessages extends (
        ...a: never[]
      ) => { mobile: infer M }
        ? M
        : never,
      'en',
    );
    expect(overridden.sketchBtnLabel).toBe('Forge!');

    const html = renderToStaticMarkup(
      createElement(
        I18nProvider,
        null,
        createElement(SketchTouchControls, {
          sketchController: null,
          localPlayer: makePlayer({ chalk: 72 }),
          enabled: true,
        }),
      ),
    );
    expect(html).toContain('sketch-touch-controls');
    expect(html).toContain('#181412');
    expect(CHALK_PALETTE.length).toBeGreaterThan(1);
  });
});

describe('PR4 T3.3: 30Hz snapshotEventHandler hitstun / KO / phase-exit auto-exit fast path', () => {
  it('cancels touch freehand & touch wheel immediately on non-mod-3 30Hz hitstun/KO/phase snapshots without waiting for 10Hz React HUD', () => {
    vi.useFakeTimers();
    const { win, doc, canvas } = createMockDomEnv();
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', doc);

    const alivePlayer = makePlayer({ id: 'p1', lifecycle: 'ALIVE', stocks: 3, hitstunTicks: 0 });
    const latestLocalPlayerRef: { current: PackedPlayer | null } = { current: alivePlayer };
    const sampledLocalPlayerRef: { current: PackedPlayer | null } = { current: alivePlayer };

    const session: SketchBridgeSessionLike = {
      roomState: makeRoomState('ROUND_ACTIVE'),
      hudSnapshot: makeSnapshot(3, 'ROUND_ACTIVE', [alivePlayer]),
      localPlayerId: 'p1',
      activePhase: 'ROUND_ACTIVE',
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
      latestLocalPlayerRef,
      sampledLocalPlayerRef,
      transport: { commitSketch: vi.fn() } as unknown as GameTransport,
      sfx: { play: vi.fn() } as unknown as SfxEngine,
    };

    let currentHudSnap: ServerSnapshot | null = session.hudSnapshot;
    const setHudSnapshot = vi.fn(
      (
        updater: ServerSnapshot | null | ((prev: ServerSnapshot | null) => ServerSnapshot | null),
      ) => {
        currentHudSnap = typeof updater === 'function' ? updater(currentHudSnap) : updater;
      },
    );

    const snapshotDeps: TransportCallbackDeps = {
      refs: {
        localPlayerIdRef: { current: 'p1' },
        latestLocalPlayerRef,
        sampledLocalPlayerRef,
        lastProcessedEventTickRef: { current: -1 },
        lastCountdownSecRef: { current: null },
        pendingDeckConfigRef: { current: null },
        lastNarrationKeyRef: { current: null },
        currentPhaseRef: { current: 'ROUND_ACTIVE' },
        isPveModeRef: { current: false },
        rendererRef: { current: null },
        localeRef: { current: 'en' },
        messagesRef: { current: getMessages('en') },
      },
      transport: { updateRoomConfig: vi.fn() },
      sfx: {
        play: vi.fn(),
        playAnnouncer: vi.fn(),
        stopStoryNarration: vi.fn(),
        setBgmForPhase: vi.fn(),
        clearListenerPosition: vi.fn(),
      },
      interpolator: { push: vi.fn(), reset: vi.fn() } as unknown as SnapshotInterpolator,
      mergeServerPveProgress: vi.fn(),
      pushToast: vi.fn(),
      setLocalPlayerId: vi.fn(),
      setRoomState: vi.fn(),
      setHudSnapshot,
      setWishSlotsOverride: vi.fn(),
      setRevealCards: vi.fn(),
      setEvictedRules: vi.fn(),
      setByokOpen: vi.fn(),
      setCodexOpen: vi.fn(),
      setLobbyDrawerOpen: vi.fn(),
      setConnectionState: vi.fn(),
      setConnectingAction: vi.fn(),
      setErrorBanner: vi.fn(),
      setSelectedFighterId: vi.fn(),
    };

    let bridgeRef: SketchInputControllerRef | null = null;
    hookHarness.beginSession();
    hookHarness.beginRender();
    bridgeRef = useSketchInputBridge(session, false);
    hookHarness.flushCommit();

    const ctrl = bridgeRef!.current!;
    expect(ctrl).toBeInstanceOf(SketchInputController);

    const touchStateCalls: boolean[] = [];
    const interruptCalls = vi.fn();
    ctrl.subscribeTouchState((active) => touchStateCalls.push(active));
    ctrl.subscribeTouchInterrupt(interruptCalls);

    // 1. Healthy non-mod-3 tick (tick=4, hitstunTicks=0) keeps touch freehand active
    ctrl.setTouchFreehandActive(true);
    expect(ctrl.isTouchFreehandActive()).toBe(true);
    handleIncomingSnapshot(snapshotDeps, makeSnapshot(4, 'ROUND_ACTIVE', [alivePlayer]));
    expect(currentHudSnap?.tick).toBe(3); // 10Hz HUD throttle kept tick 3
    expect(ctrl.isTouchFreehandActive()).toBe(true);

    // 2. Hitstun (hitstunTicks=6) on non-mod-3 tick=5 -> IMMEDIATELY cancels touch freehand while 10Hz HUD still stays on tick 3!
    const stunnedPlayer = makePlayer({ id: 'p1', lifecycle: 'ALIVE', stocks: 3, hitstunTicks: 6 });
    handleIncomingSnapshot(snapshotDeps, makeSnapshot(5, 'ROUND_ACTIVE', [stunnedPlayer]));
    expect(currentHudSnap?.tick).toBe(3); // Proves 30Hz fast path acted WITHOUT 10Hz React HUD update!
    expect(ctrl.isTouchFreehandActive()).toBe(false);
    expect(getActiveSketchDraft()).toBeNull();
    expect(touchStateCalls.at(-1)).toBe(false);
    expect(interruptCalls).toHaveBeenCalledTimes(1);

    // 3. Touch wheel preview open -> hitstun on tick=7 immediately cancels touch wheel
    latestLocalPlayerRef.current = alivePlayer;
    ctrl.previewTouchWheelPreset({ kind: 'ranged', attachment: 'scope', sizeRatio: 0.7 });
    expect(getActiveSketchDraft()?.mode).toBe('wheel');
    handleIncomingSnapshot(snapshotDeps, makeSnapshot(7, 'ROUND_ACTIVE', [stunnedPlayer]));
    expect(getActiveSketchDraft()).toBeNull();
    expect(interruptCalls).toHaveBeenCalledTimes(2);

    // 4. KO / stocks <= 0 on tick=8 immediately cancels touch freehand
    latestLocalPlayerRef.current = alivePlayer;
    ctrl.setTouchFreehandActive(true);
    expect(ctrl.isTouchFreehandActive()).toBe(true);
    const koPlayer = makePlayer({ id: 'p1', lifecycle: 'ELIMINATED', stocks: 0, hitstunTicks: 0 });
    handleIncomingSnapshot(snapshotDeps, makeSnapshot(8, 'ROUND_ACTIVE', [koPlayer]));
    expect(ctrl.isTouchFreehandActive()).toBe(false);
    expect(getActiveSketchDraft()).toBeNull();

    // 5. Phase exit (ROUND_ACTIVE -> WISH_PHASE) immediately cancels touch freehand
    latestLocalPlayerRef.current = alivePlayer;
    ctrl.setTouchFreehandActive(true);
    handleIncomingSnapshot(snapshotDeps, makeSnapshot(10, 'WISH_PHASE', [alivePlayer]));
    expect(ctrl.isTouchFreehandActive()).toBe(false);
    expect(getActiveSketchDraft()).toBeNull();

    // 6. While stunned (hitstunTicks > 0 on 30Hz latestLocalPlayerRef), attempting to enter
    //    touch freehand or touch wheel preview is blocked even before React HUD re-renders!
    handleIncomingSnapshot(snapshotDeps, makeSnapshot(11, 'ROUND_ACTIVE', [stunnedPlayer]));
    ctrl.setTouchFreehandActive(true);
    expect(ctrl.isTouchFreehandActive()).toBe(false);
    expect(ctrl.previewTouchWheelPreset({ kind: 'platform', sizeRatio: 0.5 })).toBeNull();
    expect(getActiveSketchDraft()).toBeNull();

    // Direct predicate assertions
    expect(shouldAutoExitSketchForSnapshot('ROUND_ACTIVE', alivePlayer)).toBe(false);
    expect(shouldAutoExitSketchForSnapshot('LOBBY_WARMUP', alivePlayer)).toBe(false);
    expect(shouldAutoExitSketchForSnapshot('ROUND_ACTIVE', stunnedPlayer)).toBe(true);
    expect(shouldAutoExitSketchForSnapshot('ROUND_ACTIVE', koPlayer)).toBe(true);
    expect(
      shouldAutoExitSketchForSnapshot(
        'ROUND_ACTIVE',
        makePlayer({ lifecycle: 'ALIVE', stocks: 0, hitstunTicks: 0 }),
      ),
    ).toBe(true);
    expect(shouldAutoExitSketchForSnapshot('WISH_PHASE', alivePlayer)).toBe(true);
    expect(shouldAutoExitSketchForSnapshot('ROUND_ACTIVE', null)).toBe(true);

    hookHarness.endSession();
  });
});
