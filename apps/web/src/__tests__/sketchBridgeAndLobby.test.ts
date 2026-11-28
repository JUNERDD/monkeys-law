import { SKETCH_CHALK_INITIAL } from '@monkeys-law/shared';
import type {
  PackedPlatform,
  PackedPlayer,
  RoomConfigPatch,
  ServerSnapshot,
  SketchCommitPayload,
} from '@monkeys-law/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const hookHarness = vi.hoisted(() => {
  interface EffectSlot {
    deps: readonly unknown[] | undefined;
    cleanup: (() => void) | undefined;
  }
  const refSlots: Array<{ current: unknown }> = [];
  const effectSlots: EffectSlot[] = [];
  const pending: Array<{
    readonly index: number;
    readonly effect: () => void | (() => void);
    readonly deps: readonly unknown[] | undefined;
  }> = [];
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
    isActive() {
      return active;
    },
    beginSession() {
      refSlots.length = 0;
      effectSlots.length = 0;
      pending.length = 0;
      refCursor = 0;
      effectCursor = 0;
      active = true;
    },
    beginRender() {
      refCursor = 0;
      effectCursor = 0;
    },
    useRefSlot<T>(initialValue: T): { current: T } {
      const index = refCursor++;
      if (index >= refSlots.length) {
        refSlots[index] = { current: initialValue };
      }
      return refSlots[index] as { current: T };
    },
    recordEffect(effect: () => void | (() => void), deps?: readonly unknown[]) {
      if (!active) return;
      const index = effectCursor++;
      const prev = effectSlots[index];
      if (!prev || deps === undefined || depsChanged(prev.deps, deps)) {
        pending.push({ index, effect, deps });
      }
    },
    flushCommit() {
      const batch = pending.splice(0, pending.length);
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
      for (const slot of effectSlots) slot?.cleanup?.();
      refSlots.length = 0;
      effectSlots.length = 0;
      pending.length = 0;
      refCursor = 0;
      effectCursor = 0;
      active = false;
    },
  };
});

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useRef: <T>(initialValue: T) => {
      if (hookHarness.isActive()) {
        return hookHarness.useRefSlot(initialValue);
      }
      return actual.useRef(initialValue);
    },
    useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => {
      hookHarness.recordEffect(effect, deps);
      return actual.useEffect(effect, deps);
    },
  };
});

import type { SfxEngine } from '../audio/sfxEngine.js';
import { getMessages } from '../i18n/index.js';
import type { InputController } from '../input/inputController.js';
import type { ArenaRenderer } from '../render/arenaRenderer.js';
import { clearSketchRenderStore, getActiveSketchDraft } from '../render/sketch/sketchStore.js';
import type { GameTransport } from '../transport/GameTransport.js';
import { reconcileHudSnapshotWithRoomState } from '../ui/app/roomSnapshotReconciler.js';
import {
  reconcileSketchHudArena,
  reconcileSketchHudPlayers,
} from '../ui/app/sketchHudReconcile.js';
import {
  handleIncomingSnapshot,
  hasLobbyWarmupArenaChanged,
  hasLobbyWarmupCombatHudChanged,
} from '../ui/app/snapshotEventHandler.js';
import type { ArenaSessionRefs, TransportCallbackDeps } from '../ui/app/transportCallbacks.js';
import {
  resolveSketchBridgeEnabled,
  useSketchInputBridge,
} from '../ui/app/useSketchInputBridge.js';
import type { SketchBridgeSessionLike } from '../ui/app/useSketchInputBridge.js';
import { HeroChalkMeter } from '../ui/banners/HeroChalkMeter.js';
import { HeroDockCard, areHeroDockCardPropsEqual } from '../ui/banners/HeroDockCard.js';
import type { HeroDockCardProps } from '../ui/banners/HeroDockCard.js';
import { LobbyMatchSettings } from '../ui/lobby/LobbyMatchSettings.js';
import { deriveLobbyRoomView } from '../ui/lobby/lobbyRoomView.js';
import { useLobbyController } from '../ui/lobby/useLobbyController.js';
import { makePlayer, makeSnapshot } from './helpers/snapshotFixtures.js';
import { captureElementTree, makeRoomState, renderWithLocale } from './uiTestUtils.js';

afterEach(() => {
  hookHarness.endSession();
  clearSketchRenderStore();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

interface MockDomListenerRecord {
  readonly fn: EventListener;
  readonly capture: boolean;
}

function createBridgeDomTarget() {
  const listeners = new Map<string, MockDomListenerRecord[]>();
  const toCapture = (opt?: boolean | AddEventListenerOptions | EventListenerOptions): boolean =>
    typeof opt === 'boolean' ? opt : Boolean(opt?.capture);
  return {
    addEventListener: vi.fn(
      (type: string, fn: EventListener, opt?: boolean | AddEventListenerOptions) => {
        const list = listeners.get(type) ?? [];
        list.push({ fn, capture: toCapture(opt) });
        listeners.set(type, list);
      },
    ),
    removeEventListener: vi.fn(
      (type: string, fn: EventListener, opt?: boolean | EventListenerOptions) => {
        const list = listeners.get(type);
        if (!list) return;
        const capture = toCapture(opt);
        const idx = list.findIndex((item) => item.fn === fn && item.capture === capture);
        if (idx >= 0) list.splice(idx, 1);
      },
    ),
    dispatch(type: string, event: Record<string, unknown> = {}) {
      const ev: Record<string, unknown> = {
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
        stopImmediatePropagation: vi.fn(),
        ...event,
      };
      const list = [...(listeners.get(type) ?? [])];
      for (const capturePhase of [true, false]) {
        for (const item of list) {
          if (item.capture === capturePhase) item.fn(ev as unknown as Event);
        }
      }
      return ev;
    },
    listenerCount(type?: string): number {
      if (type) return listeners.get(type)?.length ?? 0;
      let total = 0;
      for (const list of listeners.values()) total += list.length;
      return total;
    },
  };
}

function createBridgeWindowHarness() {
  const docTarget = createBridgeDomTarget();
  const winTarget = createBridgeDomTarget();
  const canvasTarget = createBridgeDomTarget();
  let nextRafId = 1;
  const rafQueue = new Map<number, FrameRequestCallback>();

  const doc = {
    addEventListener: docTarget.addEventListener,
    removeEventListener: docTarget.removeEventListener,
    dispatch: docTarget.dispatch,
    listenerCount: docTarget.listenerCount,
    hidden: false,
    visibilityState: 'visible',
  };

  const win = {
    addEventListener: winTarget.addEventListener,
    removeEventListener: winTarget.removeEventListener,
    dispatch: winTarget.dispatch,
    listenerCount: winTarget.listenerCount,
    document: doc,
    requestAnimationFrame: vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    }),
    cancelAnimationFrame: vi.fn((id: number) => {
      rafQueue.delete(id);
    }),
    flushNextRaf(timestamp = 16) {
      const entries = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of entries) cb(timestamp);
    },
    pendingRafIds(): number[] {
      return Array.from(rafQueue.keys());
    },
  };

  return { win, doc, canvas: canvasTarget };
}

function createBridgeMockGamepad() {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 }));
  const axes = [0, 0, 0, 0];
  const pad = { connected: true, axes, buttons } as unknown as Gamepad;
  return {
    pad,
    setButton(idx: number, pressed: boolean) {
      buttons[idx]!.pressed = pressed;
      buttons[idx]!.value = pressed ? 1 : 0;
    },
    setRightStick(x: number, y: number) {
      axes[2] = x;
      axes[3] = y;
    },
  };
}

function createSnapshotHandlerHarness(initialHud: ServerSnapshot | null) {
  let hudSnapshot = initialHud;
  const refs: ArenaSessionRefs = {
    localPlayerIdRef: { current: 'p1' },
    latestLocalPlayerRef: { current: null },
    sampledLocalPlayerRef: { current: null },
    lastProcessedEventTickRef: { current: -1 },
    lastCountdownSecRef: { current: null },
    pendingDeckConfigRef: { current: null },
    lastNarrationKeyRef: { current: null },
    currentPhaseRef: { current: initialHud?.phase ?? 'LOBBY_WARMUP' },
    isPveModeRef: { current: false },
    rendererRef: { current: null },
    localeRef: { current: 'en' },
    messagesRef: { current: getMessages('en') },
  };
  const deps = {
    refs,
    transport: { updateRoomConfig: vi.fn() },
    sfx: {
      play: vi.fn(),
      playAnnouncer: vi.fn(),
      stopStoryNarration: vi.fn(),
      setBgmForPhase: vi.fn(),
      clearListenerPosition: vi.fn(),
    },
    interpolator: { push: vi.fn(), reset: vi.fn() },
    mergeServerPveProgress: vi.fn(),
    pushToast: vi.fn(),
    setLocalPlayerId: vi.fn(),
    setRoomState: vi.fn(),
    setHudSnapshot: vi.fn(
      (updater: ServerSnapshot | null | ((p: ServerSnapshot | null) => ServerSnapshot | null)) => {
        hudSnapshot = typeof updater === 'function' ? updater(hudSnapshot) : updater;
      },
    ),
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
  } as unknown as TransportCallbackDeps;

  return {
    deps,
    getHud: () => hudSnapshot,
  };
}

describe('B14: Sketch input bridge ALIVE lifecycle and phase/mode gating', () => {
  it('enables sketching ONLY for ALIVE combatants in unblocked Sketch Brawl LOBBY_WARMUP / ROUND_ACTIVE', () => {
    expect(
      resolveSketchBridgeEnabled({
        modalBlocking: false,
        matchMode: 'sketch_brawl',
        activePhase: 'ROUND_ACTIVE',
        localPlayer: { lifecycle: 'ALIVE' },
      }),
    ).toBe(true);
    expect(
      resolveSketchBridgeEnabled({
        modalBlocking: false,
        matchMode: 'sketch_brawl',
        activePhase: 'LOBBY_WARMUP',
        localPlayer: { lifecycle: 'ALIVE' },
      }),
    ).toBe(true);

    // B14: FALLING, ELIMINATED, SPECTATOR_QUEUED, and absent local players must all disable sketching
    for (const lifecycle of ['FALLING', 'ELIMINATED', 'SPECTATOR_QUEUED'] as const) {
      expect(
        resolveSketchBridgeEnabled({
          modalBlocking: false,
          matchMode: 'sketch_brawl',
          activePhase: 'ROUND_ACTIVE',
          localPlayer: { lifecycle },
        }),
      ).toBe(false);
    }
    expect(
      resolveSketchBridgeEnabled({
        modalBlocking: false,
        matchMode: 'sketch_brawl',
        activePhase: 'ROUND_ACTIVE',
        localPlayer: null,
      }),
    ).toBe(false);

    // Modals, non-interactive phases, and non-Sketch modes disable sketching (also preventing idle rAF)
    expect(
      resolveSketchBridgeEnabled({
        modalBlocking: true,
        matchMode: 'sketch_brawl',
        activePhase: 'ROUND_ACTIVE',
        localPlayer: { lifecycle: 'ALIVE' },
      }),
    ).toBe(false);
    expect(
      resolveSketchBridgeEnabled({
        modalBlocking: false,
        matchMode: 'sketch_brawl',
        activePhase: 'ROUND_INTRO',
        localPlayer: { lifecycle: 'ALIVE' },
      }),
    ).toBe(false);
    expect(
      resolveSketchBridgeEnabled({
        modalBlocking: false,
        matchMode: 'standard',
        activePhase: 'ROUND_ACTIVE',
        localPlayer: { lifecycle: 'ALIVE' },
      }),
    ).toBe(false);
    expect(
      resolveSketchBridgeEnabled({
        modalBlocking: false,
        matchMode: 'pve_campaign',
        activePhase: 'ROUND_ACTIVE',
        localPlayer: { lifecycle: 'ALIVE' },
      }),
    ).toBe(false);
  });
});

describe('B15 + PM-5: Lobby HUD chalk/platform updates, mode reconciliation, and HeroChalkMeter', () => {
  it('detects chalk, heldSketchId, mapId, and sketch platform changes in LOBBY_WARMUP while staying 0Hz when idle', () => {
    const pStandard = makePlayer({ id: 'p1' });
    const pSketch65 = makePlayer({ id: 'p1', chalk: 65 });
    const pSketch40 = makePlayer({ id: 'p1', chalk: 40 });
    const pSketchHeld = makePlayer({ id: 'p1', chalk: 40, heldSketchId: 'sk_1' });
    const pSketchFull = makePlayer({ id: 'p1', chalk: 100 });

    expect(hasLobbyWarmupCombatHudChanged([pStandard], [pSketch65], false)).toBe(true);
    expect(hasLobbyWarmupCombatHudChanged([pSketch65], [pSketch40], false)).toBe(true);
    expect(hasLobbyWarmupCombatHudChanged([pSketch40], [pSketchHeld], false)).toBe(true);
    expect(hasLobbyWarmupCombatHudChanged([pSketch65], [pStandard], false)).toBe(true);
    // Idle at full chalk with identical state returns false (0Hz idle throttle preserved)
    expect(hasLobbyWarmupCombatHudChanged([pSketchFull], [{ ...pSketchFull, x: 90 }], true)).toBe(
      false,
    );

    const baseSnap = makeSnapshot({ phase: 'LOBBY_WARMUP', players: [pStandard] });
    const inkPlat: PackedPlatform = {
      id: 'skp_sk_1',
      x: 120,
      y: 60,
      w: 140,
      h: 18,
      kind: 'passthrough',
      passThrough: true,
      vx: 0,
      vy: 0,
      state: 'intact',
      styleTag: 'ink_platform',
      hp: 36,
      maxHp: 36,
    };

    expect(
      hasLobbyWarmupArenaChanged(baseSnap.arena, {
        ...baseSnap.arena,
        mapId: 'magma_foundry',
      }),
    ).toBe(true);
    expect(
      hasLobbyWarmupArenaChanged(baseSnap.arena, {
        ...baseSnap.arena,
        platforms: [...baseSnap.arena.platforms, inkPlat],
      }),
    ).toBe(true);
    expect(
      hasLobbyWarmupArenaChanged(
        { ...baseSnap.arena, platforms: [...baseSnap.arena.platforms, inkPlat] },
        {
          ...baseSnap.arena,
          platforms: [...baseSnap.arena.platforms, { ...inkPlat, hp: 18 }],
        },
      ),
    ).toBe(true);
    // Moving platform x/y motion alone does not defeat idle throttle
    expect(
      hasLobbyWarmupArenaChanged(baseSnap.arena, {
        ...baseSnap.arena,
        platforms: [{ ...baseSnap.arena.platforms[0]!, x: 80 }],
      }),
    ).toBe(false);

    // End-to-end handleIncomingSnapshot in LOBBY_WARMUP propagates chalk & platform snapshots
    const harness = createSnapshotHandlerHarness(baseSnap);
    const snapWithChalk = makeSnapshot({
      tick: 13,
      phase: 'LOBBY_WARMUP',
      players: [pSketch65],
      arena: { ...baseSnap.arena, platforms: [...baseSnap.arena.platforms, inkPlat] },
    });
    handleIncomingSnapshot(harness.deps, snapWithChalk);
    expect(harness.getHud()).toBe(snapWithChalk);

    // Idle repeat tick keeps exact reference
    const snapIdle = makeSnapshot({
      tick: 14,
      phase: 'LOBBY_WARMUP',
      players: [{ ...pSketch65, x: 40 }],
      arena: snapWithChalk.arena,
    });
    handleIncomingSnapshot(harness.deps, snapIdle);
    expect(harness.getHud()).toBe(snapWithChalk);
  });

  it('reconciles LOBBY_WARMUP standard <-> sketch_brawl transitions without stale chalk, heldSketchId, or ink_* platforms', () => {
    const baseSnap = makeSnapshot({
      phase: 'LOBBY_WARMUP',
      players: [
        makePlayer({ id: 'p1', lifecycle: 'ALIVE' }),
        makePlayer({ id: 'p2', name: 'Spec', isHost: false, lifecycle: 'SPECTATOR_QUEUED' }),
      ],
    });

    // 1. Entering sketch_brawl seeds SKETCH_CHALK_INITIAL on ALIVE combatants only
    const sketchRoom = makeRoomState({
      phase: 'LOBBY_WARMUP',
      config: { ...makeRoomState().config, mapId: 'crownhold_keep', matchMode: 'sketch_brawl' },
      players: [
        {
          id: 'p1',
          name: 'Bramble',
          color: '#FF595E',
          fighterId: 'bramble',
          isBot: false,
          isHost: true,
          connected: true,
          score: 0,
          lifecycle: 'ALIVE',
        },
        {
          id: 'p2',
          name: 'Spec',
          color: '#FF595E',
          fighterId: 'bramble',
          isBot: false,
          isHost: false,
          connected: true,
          score: 0,
          lifecycle: 'SPECTATOR_QUEUED',
        },
      ],
    });
    const entered = reconcileHudSnapshotWithRoomState(baseSnap, sketchRoom);
    expect(entered).not.toBe(baseSnap);
    expect(entered?.players[0]?.chalk).toBe(SKETCH_CHALK_INITIAL);
    expect(entered?.players[1]?.chalk).toBeUndefined();

    // No-op repeat in sketch_brawl preserves exact reference
    expect(reconcileHudSnapshotWithRoomState(entered, sketchRoom)).toBe(entered);

    // 2. Leaving sketch_brawl -> standard strips chalk, heldSketchId, and skp_/ink_* platforms
    const withInkState: ServerSnapshot = {
      ...entered!,
      arena: {
        ...entered!.arena,
        platforms: [
          ...entered!.arena.platforms,
          {
            id: 'skp_sk_7',
            x: 90,
            y: 40,
            w: 24,
            h: 120,
            kind: 'breakable_wall',
            passThrough: false,
            vx: 0,
            vy: 0,
            state: 'intact',
            styleTag: 'ink_wall',
          },
        ],
      },
      players: [{ ...entered!.players[0]!, chalk: 88, heldSketchId: 'sk_7' }, entered!.players[1]!],
    };
    const standardRoom = makeRoomState({
      ...sketchRoom,
      config: { ...sketchRoom.config, matchMode: 'standard' },
    });
    const exited = reconcileHudSnapshotWithRoomState(withInkState, standardRoom);
    expect(exited).not.toBe(withInkState);
    expect(exited?.players[0]?.chalk).toBeUndefined();
    expect(exited?.players[0]?.heldSketchId).toBeUndefined();
    expect(exited?.arena.platforms.some((p) => p.id === 'skp_sk_7')).toBe(false);
    expect(exited?.arena.platforms).toHaveLength(1);
  });

  it('PM-5: renders memoized HeroChalkMeter with exact data-testid/copy and detects chalk/heldSketchId in areHeroDockCardPropsEqual', () => {
    const aliveWithChalk = makePlayer({ id: 'p1', chalk: 65 });
    const htmlLocal = renderWithLocale(
      'en',
      createElement(HeroDockCard, {
        player: aliveWithChalk,
        resolvedLocalId: 'p1',
        isPveActive: false,
        topScore: 0,
        maxStocks: 3,
      }),
    );
    expect(htmlLocal).toContain('data-testid="pvp-chalk-meter-p1"');
    expect(htmlLocal).toContain('65/100');
    expect(htmlLocal).toContain(getMessages('en').phaseBanners.chalkDrawHint);

    const htmlRemote = renderWithLocale(
      'en',
      createElement(HeroDockCard, {
        player: aliveWithChalk,
        resolvedLocalId: 'other',
        isPveActive: false,
        topScore: 0,
        maxStocks: 3,
      }),
    );
    expect(htmlRemote).toContain('data-testid="pvp-chalk-meter-p1"');
    expect(htmlRemote).not.toContain(getMessages('en').phaseBanners.chalkDrawHint);

    const htmlElim = renderWithLocale(
      'en',
      createElement(HeroDockCard, {
        player: makePlayer({ id: 'p1', chalk: 65, lifecycle: 'ELIMINATED', stocks: 0 }),
        resolvedLocalId: 'p1',
        isPveActive: false,
        topScore: 0,
        maxStocks: 3,
      }),
    );
    expect(htmlElim).not.toContain('pvp-chalk-meter-p1');

    const baseProps: HeroDockCardProps = {
      player: aliveWithChalk,
      resolvedLocalId: 'p1',
      isPveActive: false,
      topScore: 0,
      maxStocks: 3,
    };
    expect(
      areHeroDockCardPropsEqual(baseProps, {
        ...baseProps,
        player: { ...aliveWithChalk, chalk: 64 },
      }),
    ).toBe(false);
    expect(
      areHeroDockCardPropsEqual(baseProps, {
        ...baseProps,
        player: { ...aliveWithChalk, heldSketchId: 'sk_2' },
      }),
    ).toBe(false);
  });
});

describe('B16: Lobby Sketch Brawl mode selection clears pureDeckReplay and hides Pure Deck Replay toggle', () => {
  it('clears pureDeckReplay: false when selecting sketch_brawl from a pure_deck_replay room', () => {
    const patches: RoomConfigPatch[] = [];
    const roomState = makeRoomState({
      loadedDeck: {
        schemaVersion: 1,
        deckId: 'deck_1',
        title: 'Chaos Deck',
        createdAt: '2026-11-28T00:00:00Z',
        rules: [],
      },
      config: {
        ...makeRoomState().config,
        deckId: 'deck_1',
        pureDeckReplay: true,
        matchMode: 'pure_deck_replay',
      },
    });
    const roomView = deriveLobbyRoomView(roomState, getMessages('en'));
    let capturedSelectMode: ((group: 'sketch_brawl') => void) | null = null;

    function HookProbe() {
      const ctrl = useLobbyController({
        roomState,
        roomView,
        isHost: true,
        defaultSetupOpen: false,
        onUpdateConfig: (patch) => patches.push(patch),
      });
      capturedSelectMode = ctrl.handleSelectModeGroup;
      return null;
    }

    captureElementTree('en', () => createElement(HookProbe));
    expect(capturedSelectMode).not.toBeNull();
    capturedSelectMode!('sketch_brawl');

    expect(patches).toEqual([{ matchMode: 'sketch_brawl', pureDeckReplay: false }]);
  });

  it('hides pureDeckReplay toggle in LobbyMatchSettings during sketch_brawl while preserving it in standard/deck PvP', () => {
    const deckRoom = makeRoomState({
      config: {
        ...makeRoomState().config,
        deckId: 'deck_1',
        pureDeckReplay: false,
        matchMode: 'deck',
      },
    });
    const deckHtmlEn = renderWithLocale(
      'en',
      createElement(LobbyMatchSettings, {
        roomState: deckRoom,
        isHost: true,
        isPve: false,
        hasDeck: true,
        onUpdateConfig: vi.fn(),
      }),
    );
    expect(deckHtmlEn).toContain(getMessages('en').lobby.pureDeckReplay);
    expect(deckHtmlEn).not.toContain(getMessages('en').lobby.sketchDisplayMode);

    const sketchDeckRoom = makeRoomState({
      config: {
        ...makeRoomState().config,
        deckId: 'deck_1',
        pureDeckReplay: false,
        matchMode: 'sketch_brawl',
      },
    });
    const sketchHtmlEn = renderWithLocale(
      'en',
      createElement(LobbyMatchSettings, {
        roomState: sketchDeckRoom,
        isHost: true,
        isPve: false,
        hasDeck: true,
        onUpdateConfig: vi.fn(),
      }),
    );
    expect(sketchHtmlEn).toContain(getMessages('en').lobby.sketchDisplayMode);
    expect(sketchHtmlEn).not.toContain(getMessages('en').lobby.pureDeckReplay);

    const sketchHtmlZh = renderWithLocale(
      'zh-CN',
      createElement(LobbyMatchSettings, {
        roomState: sketchDeckRoom,
        isHost: true,
        isPve: false,
        hasDeck: true,
        onUpdateConfig: vi.fn(),
      }),
    );
    expect(sketchHtmlZh).toContain(getMessages('zh-CN').lobby.sketchDisplayMode);
    expect(sketchHtmlZh).not.toContain(getMessages('zh-CN').lobby.pureDeckReplay);
  });
});

describe('Direct coverage: useSketchInputBridge lifecycle, rAF loop, commitSketch forwarding, and cleanup', () => {
  it('runs zero rAF when disabled, starts/cancels rAF on enable transitions, forwards commits, and cleans up on KO, modal, and unmount', () => {
    const { win, doc, canvas } = createBridgeWindowHarness();
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', doc);

    const commits: SketchCommitPayload[] = [];
    const transport = {
      commitSketch: vi.fn((payload: SketchCommitPayload) => {
        commits.push(payload);
      }),
    } as unknown as GameTransport;
    const sfx = { play: vi.fn() } as unknown as SfxEngine;
    const screenToWorld = vi.fn((sx: number, sy: number) => ({ x: sx, y: sy }));
    const rendererRef = {
      current: { screenToWorld } as unknown as ArenaRenderer,
    };
    const setSketchGamepadMode = vi.fn();
    const setSuppressMouseAttack = vi.fn();
    const setSuppressGamepadWheel = vi.fn();
    const inputRef = {
      current: {
        setSketchGamepadMode,
        setSuppressMouseAttack,
        setSuppressGamepadWheel,
      } as unknown as InputController,
    };
    const canvasRef = { current: canvas as unknown as HTMLCanvasElement };
    const latestLocalPlayerRef: { current: PackedPlayer | null } = { current: null };
    const sampledLocalPlayerRef: { current: PackedPlayer | null } = { current: null };

    let session: SketchBridgeSessionLike = {
      roomState: null,
      hudSnapshot: null,
      localPlayerId: null,
      activePhase: 'LOBBY_WARMUP',
      canvasRef,
      rendererRef,
      inputRef,
      latestLocalPlayerRef,
      sampledLocalPlayerRef,
      transport,
      sfx,
    };
    let modalBlocking = false;

    function BridgeProbe() {
      hookHarness.beginRender();
      useSketchInputBridge(session, modalBlocking);
      return null;
    }

    const renderAndCommit = () => {
      renderToStaticMarkup(createElement(BridgeProbe));
      hookHarness.flushCommit();
    };

    hookHarness.beginSession();
    try {
      // 1. Start Screen (enabled === false): controller attaches, 0 rAF scheduled
      renderAndCommit();
      expect(win.requestAnimationFrame).not.toHaveBeenCalled();
      expect(win.pendingRafIds()).toEqual([]);
      expect(setSketchGamepadMode).toHaveBeenLastCalledWith(false);
      expect(win.listenerCount()).toBeGreaterThan(0);
      expect(canvas.listenerCount('mousedown')).toBe(1);

      // 2. Standard PvP with ALIVE player (still enabled === false): STILL 0 rAF scheduled
      const alivePlayer = makePlayer({ id: 'p1', lifecycle: 'ALIVE', chalk: 85 });
      latestLocalPlayerRef.current = alivePlayer;
      sampledLocalPlayerRef.current = alivePlayer;
      session = {
        ...session,
        localPlayerId: 'p1',
        activePhase: 'ROUND_ACTIVE',
        roomState: makeRoomState({
          phase: 'ROUND_ACTIVE',
          config: { ...makeRoomState().config, matchMode: 'standard' },
        }),
        hudSnapshot: makeSnapshot({ phase: 'ROUND_ACTIVE', players: [alivePlayer] }),
      };
      renderAndCommit();
      expect(win.requestAnimationFrame).not.toHaveBeenCalled();
      expect(win.pendingRafIds()).toEqual([]);
      win.dispatch('keydown', {
        code: 'KeyV',
        repeat: false,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        target: null,
      });
      expect(getActiveSketchDraft()).toBeNull();

      // 3. Enter Sketch Brawl LOBBY_WARMUP (enabled flips false -> true): rAF starts!
      const sketchLobbyRoom = makeRoomState({
        phase: 'LOBBY_WARMUP',
        config: { ...makeRoomState().config, matchMode: 'sketch_brawl' },
      });
      const sketchLobbySnap = makeSnapshot({ phase: 'LOBBY_WARMUP', players: [alivePlayer] });
      session = {
        ...session,
        activePhase: 'LOBBY_WARMUP',
        roomState: sketchLobbyRoom,
        hudSnapshot: sketchLobbySnap,
      };
      renderAndCommit();
      expect(setSketchGamepadMode).toHaveBeenLastCalledWith(true);
      expect(win.requestAnimationFrame).toHaveBeenCalledTimes(1);
      expect(win.pendingRafIds()).toHaveLength(1);

      // Connect mock gamepad & verify rAF pollLoop ticks gamepad wheel + forwards commitSketch
      const gp = createBridgeMockGamepad();
      vi.stubGlobal('navigator', { getGamepads: vi.fn(() => [gp.pad]) });
      win.dispatch('gamepadconnected');
      gp.setButton(4, true); // LB opens wheel
      gp.setRightStick(0.9, 0);
      win.flushNextRaf(16);
      expect(getActiveSketchDraft()?.mode).toBe('wheel');
      expect(setSuppressGamepadWheel).toHaveBeenLastCalledWith(true, expect.any(Object));
      expect(win.requestAnimationFrame).toHaveBeenCalledTimes(2);
      expect(win.pendingRafIds()).toHaveLength(1);

      gp.setButton(4, false); // release LB commits via pollLoop -> transport.commitSketch
      gp.setRightStick(0, 0);
      win.flushNextRaf(32);
      expect(commits).toHaveLength(1);
      expect(commits[0]?.gamepadPreset).toBeDefined();
      expect(getActiveSketchDraft()).toBeNull();

      // 4. Phase transition LOBBY_WARMUP -> ROUND_ACTIVE cancels old rAF and schedules 1 fresh rAF
      const rafBeforePhaseSwitch = win.pendingRafIds()[0]!;
      session = {
        ...session,
        activePhase: 'ROUND_ACTIVE',
        roomState: { ...sketchLobbyRoom, phase: 'ROUND_ACTIVE' },
        hudSnapshot: { ...sketchLobbySnap, phase: 'ROUND_ACTIVE' },
      };
      renderAndCommit();
      expect(win.cancelAnimationFrame).toHaveBeenCalledWith(rafBeforePhaseSwitch);
      expect(win.pendingRafIds()).toHaveLength(1);

      // Freehand mouse draw using Tab in ROUND_ACTIVE forwards commitSketch & SFX ({ vol: 0.65 })
      win.dispatch('keydown', {
        code: 'Tab',
        repeat: false,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        target: null,
      });
      expect(setSuppressMouseAttack).toHaveBeenLastCalledWith(true);
      canvas.dispatch('mousedown', { button: 0, clientX: -80, clientY: 20 });
      expect(screenToWorld).toHaveBeenCalledWith(-80, 20);
      expect(sfx.play).toHaveBeenCalledWith('chalk_draw', { vol: 0.65 });
      win.dispatch('mousemove', { clientX: 80, clientY: 20 });
      win.dispatch('mouseup', { button: 0 });
      win.dispatch('keyup', { code: 'Tab' });
      expect(commits).toHaveLength(2);
      expect(commits[1]?.strokes?.[0]?.length).toBeGreaterThanOrEqual(2);
      expect(setSuppressMouseAttack).toHaveBeenLastCalledWith(false);

      // Live latestLocalPlayerRef non-ALIVE guard blocks KeyV before React re-renders
      latestLocalPlayerRef.current = makePlayer({ id: 'p1', lifecycle: 'FALLING', chalk: 85 });
      win.dispatch('keydown', {
        code: 'KeyV',
        repeat: false,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        target: null,
      });
      expect(getActiveSketchDraft()).toBeNull();
      latestLocalPlayerRef.current = alivePlayer;

      // 5. Local player KO (ALIVE -> ELIMINATED) while a draft is open:
      // cancels rAF, sets gamepad mode false, runs cancelDraft(false) with NO chalk_erase SFX
      win.dispatch('keydown', {
        code: 'KeyV',
        repeat: false,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        target: null,
      });
      canvas.dispatch('mousedown', { button: 0, clientX: -50, clientY: 10 });
      win.dispatch('mousemove', { clientX: 50, clientY: 10 });
      win.flushNextRaf(48);
      expect(getActiveSketchDraft()?.mode).toBe('freehand');
      const rafBeforeKo = win.pendingRafIds()[0]!;
      (sfx.play as ReturnType<typeof vi.fn>).mockClear();
      const rafCallsBeforeKo = win.requestAnimationFrame.mock.calls.length;

      const eliminatedPlayer = makePlayer({
        id: 'p1',
        lifecycle: 'ELIMINATED',
        stocks: 0,
        chalk: 85,
      });
      latestLocalPlayerRef.current = eliminatedPlayer;
      sampledLocalPlayerRef.current = eliminatedPlayer;
      session = {
        ...session,
        hudSnapshot: makeSnapshot({ phase: 'ROUND_ACTIVE', players: [eliminatedPlayer] }),
      };
      renderAndCommit();
      expect(win.cancelAnimationFrame).toHaveBeenCalledWith(rafBeforeKo);
      expect(win.pendingRafIds()).toEqual([]);
      expect(win.requestAnimationFrame).toHaveBeenCalledTimes(rafCallsBeforeKo);
      expect(setSketchGamepadMode).toHaveBeenLastCalledWith(false);
      expect(setSuppressGamepadWheel).toHaveBeenLastCalledWith(false);
      expect(setSuppressMouseAttack).toHaveBeenLastCalledWith(false);
      expect(getActiveSketchDraft()).toBeNull();
      expect(sfx.play).not.toHaveBeenCalledWith('chalk_erase', expect.anything());

      // 6. Re-enable (ALIVE), open wheel via rAF, then open a modal (modalBlocking: true)
      latestLocalPlayerRef.current = alivePlayer;
      sampledLocalPlayerRef.current = alivePlayer;
      session = {
        ...session,
        hudSnapshot: makeSnapshot({ phase: 'ROUND_ACTIVE', players: [alivePlayer] }),
      };
      renderAndCommit();
      expect(win.pendingRafIds()).toHaveLength(1);
      gp.setButton(4, true);
      gp.setRightStick(0.85, 0.1);
      win.flushNextRaf(64);
      expect(getActiveSketchDraft()?.mode).toBe('wheel');
      const rafBeforeModal = win.pendingRafIds()[0]!;
      (sfx.play as ReturnType<typeof vi.fn>).mockClear();

      modalBlocking = true;
      renderAndCommit();
      expect(win.cancelAnimationFrame).toHaveBeenCalledWith(rafBeforeModal);
      expect(win.pendingRafIds()).toEqual([]);
      expect(setSketchGamepadMode).toHaveBeenLastCalledWith(false);
      expect(setSuppressGamepadWheel).toHaveBeenLastCalledWith(false);
      expect(getActiveSketchDraft()).toBeNull();
      expect(sfx.play).not.toHaveBeenCalledWith('chalk_erase', expect.anything());
      gp.setButton(4, false);
      gp.setRightStick(0, 0);

      // 7. Re-enable before unmount, then unmount: cancels rAF, detaches listeners, resets input flags
      modalBlocking = false;
      renderAndCommit();
      const rafBeforeUnmount = win.pendingRafIds()[0]!;
      setSketchGamepadMode.mockClear();
      setSuppressGamepadWheel.mockClear();

      hookHarness.endSession();
      expect(win.cancelAnimationFrame).toHaveBeenCalledWith(rafBeforeUnmount);
      expect(win.pendingRafIds()).toEqual([]);
      expect(win.listenerCount()).toBe(0);
      expect(doc.listenerCount()).toBe(0);
      expect(canvas.listenerCount()).toBe(0);
      expect(setSketchGamepadMode).toHaveBeenLastCalledWith(false);
      expect(setSuppressGamepadWheel).toHaveBeenLastCalledWith(false);

      // Post-unmount events have zero effect
      win.dispatch('keydown', {
        code: 'KeyV',
        repeat: false,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        target: null,
      });
      expect(getActiveSketchDraft()).toBeNull();
      expect(commits).toHaveLength(2);
    } finally {
      hookHarness.endSession();
    }
  });

  it('skips rAF when canvasRef is null and falls back to roomState.players when hudSnapshot is null', () => {
    const { win, doc, canvas } = createBridgeWindowHarness();
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', doc);

    const setSketchGamepadMode = vi.fn();
    const inputRef = {
      current: {
        setSketchGamepadMode,
        setSuppressMouseAttack: vi.fn(),
        setSuppressGamepadWheel: vi.fn(),
      } as unknown as InputController,
    };
    const sketchRoom = makeRoomState({
      phase: 'LOBBY_WARMUP',
      config: { ...makeRoomState().config, matchMode: 'sketch_brawl' },
    });

    // Case A: null canvasRef.current -> zero rAF scheduled even when enabled === true
    let session: SketchBridgeSessionLike = {
      roomState: sketchRoom,
      hudSnapshot: null,
      localPlayerId: 'p1',
      activePhase: 'LOBBY_WARMUP',
      canvasRef: { current: null },
      rendererRef: { current: null },
      inputRef,
      latestLocalPlayerRef: { current: null },
      sampledLocalPlayerRef: { current: null },
      transport: { commitSketch: vi.fn() } as unknown as GameTransport,
      sfx: { play: vi.fn() } as unknown as SfxEngine,
    };

    function Probe() {
      hookHarness.beginRender();
      useSketchInputBridge(session, false);
      return null;
    }

    hookHarness.beginSession();
    try {
      renderToStaticMarkup(createElement(Probe));
      hookHarness.flushCommit();
      expect(win.requestAnimationFrame).not.toHaveBeenCalled();
      expect(setSketchGamepadMode).toHaveBeenLastCalledWith(true);
    } finally {
      hookHarness.endSession();
    }

    // Case B: valid canvasRef + hudSnapshot === null falls back to roomState.players ('p1' ALIVE) and starts rAF
    session = {
      ...session,
      canvasRef: { current: canvas as unknown as HTMLCanvasElement },
    };
    hookHarness.beginSession();
    try {
      renderToStaticMarkup(createElement(Probe));
      hookHarness.flushCommit();
      expect(win.requestAnimationFrame).toHaveBeenCalledTimes(1);
      expect(win.pendingRafIds()).toHaveLength(1);
    } finally {
      hookHarness.endSession();
    }
    expect(win.pendingRafIds()).toEqual([]);
  });
});

describe('Direct coverage: sketchHudReconcile players & arena identity and mode transitions', () => {
  it('reconcileSketchHudPlayers preserves exact array/element references on no-op, seeds SKETCH_CHALK_INITIAL on enter, and strips chalk/heldSketchId on exit', () => {
    const aliveSeeded = makePlayer({ id: 'p1', lifecycle: 'ALIVE', chalk: 42 });
    const aliveUnseeded = makePlayer({ id: 'p2', lifecycle: 'ALIVE' });
    const enemy = makePlayer({ id: 'e1', team: 'enemies', lifecycle: 'ALIVE' });
    const neutral = makePlayer({ id: 'n1', team: 'neutral', lifecycle: 'ALIVE' });
    const spectator = makePlayer({ id: 's1', lifecycle: 'SPECTATOR_QUEUED' });
    const eliminated = makePlayer({ id: 'k1', lifecycle: 'ELIMINATED', stocks: 0 });

    // Enter sketch_brawl: only aliveUnseeded gets SKETCH_CHALK_INITIAL; all unchanged elements keep exact ref
    const enteringInput = [aliveSeeded, aliveUnseeded, enemy, neutral, spectator, eliminated];
    const entered = reconcileSketchHudPlayers(enteringInput, 'sketch_brawl');
    expect(entered).not.toBe(enteringInput);
    expect(entered[0]).toBe(aliveSeeded);
    expect(entered[1]?.chalk).toBe(SKETCH_CHALK_INITIAL);
    expect(entered[2]).toBe(enemy);
    expect(entered[3]).toBe(neutral);
    expect(entered[4]).toBe(spectator);
    expect(entered[5]).toBe(eliminated);

    // No-op repeat in sketch_brawl preserves exact array reference
    expect(reconcileSketchHudPlayers(entered, 'sketch_brawl')).toBe(entered);

    // Exit sketch_brawl -> standard strips chalk and heldSketchId while keeping unchanged player refs
    const withHeld: PackedPlayer = { ...entered[1]!, heldSketchId: 'sk_9' };
    const exitingInput = [enemy, entered[0]!, withHeld, spectator];
    const exited = reconcileSketchHudPlayers(exitingInput, 'standard');
    expect(exited).not.toBe(exitingInput);
    expect(exited[0]).toBe(enemy);
    expect(exited[1]?.chalk).toBeUndefined();
    expect('chalk' in exited[1]!).toBe(false);
    expect(exited[2]?.chalk).toBeUndefined();
    expect(exited[2]?.heldSketchId).toBeUndefined();
    expect('heldSketchId' in exited[2]!).toBe(false);
    expect(exited[3]).toBe(spectator);

    // No-op repeat in standard preserves exact array reference
    expect(reconcileSketchHudPlayers(exited, 'standard')).toBe(exited);
  });

  it('reconcileSketchHudArena preserves exact reference on no-op, keeps ink platforms in sketch_brawl, and strips skp_/ink_* platforms on exit', () => {
    const baseArena = makeSnapshot({ phase: 'LOBBY_WARMUP' }).arena;
    const skpByIdOnly: PackedPlatform = {
      id: 'skp_sk_10',
      x: 50,
      y: 20,
      w: 100,
      h: 16,
      kind: 'passthrough',
      passThrough: true,
      vx: 0,
      vy: 0,
      state: 'intact',
    };
    const inkByStyleOnly: PackedPlatform = {
      id: 'custom_wall_1',
      x: 150,
      y: 20,
      w: 22,
      h: 100,
      kind: 'breakable_wall',
      passThrough: false,
      vx: 0,
      vy: 0,
      state: 'intact',
      styleTag: 'ink_wall',
    };
    const sketchArena = {
      ...baseArena,
      platforms: [...baseArena.platforms, skpByIdOnly, inkByStyleOnly],
    };

    // No-op in sketch_brawl returns exact reference
    expect(reconcileSketchHudArena(sketchArena, sketchArena.mapId, 'sketch_brawl')).toBe(
      sketchArena,
    );

    // Map change inside sketch_brawl updates mapId while preserving ink platforms
    const switchedSketchMap = reconcileSketchHudArena(sketchArena, 'magma_foundry', 'sketch_brawl');
    expect(switchedSketchMap).not.toBe(sketchArena);
    expect(switchedSketchMap.mapId).toBe('magma_foundry');
    expect(switchedSketchMap.platforms).toBe(sketchArena.platforms);

    // Exiting sketch_brawl -> standard strips both skp_* and ink_* platforms
    const stripped = reconcileSketchHudArena(sketchArena, sketchArena.mapId, 'standard');
    expect(stripped).not.toBe(sketchArena);
    expect(stripped.mapId).toBe(sketchArena.mapId);
    expect(stripped.platforms).toHaveLength(baseArena.platforms.length);
    expect(stripped.platforms.some((p) => p.id === 'skp_sk_10' || p.id === 'custom_wall_1')).toBe(
      false,
    );

    // No-op repeat in standard preserves exact reference
    expect(reconcileSketchHudArena(stripped, stripped.mapId, 'standard')).toBe(stripped);
  });
});

describe('Direct coverage: HeroChalkMeter rendering in en / zh-CN and value clamping', () => {
  it('renders data-testid, localized labels, draw hint gating, and clamped values for 0, 65, 100, >100, and <0', () => {
    const cases = [
      { input: 0, expectedPct: 0, expectedScale: 'scaleX(0)' },
      { input: 65, expectedPct: 65, expectedScale: 'scaleX(0.65)' },
      { input: 100, expectedPct: 100, expectedScale: 'scaleX(1)' },
      { input: 145, expectedPct: 100, expectedScale: 'scaleX(1)' },
      { input: -20, expectedPct: 0, expectedScale: 'scaleX(0)' },
    ] as const;

    for (const locale of ['en', 'zh-CN'] as const) {
      const msgs = getMessages(locale).phaseBanners;
      for (const tc of cases) {
        const localHtml = renderWithLocale(
          locale,
          createElement(HeroChalkMeter, {
            playerId: 'hero_1',
            chalkPct: tc.input,
            isLocal: true,
          }),
        );
        expect(localHtml).toContain('data-testid="pvp-chalk-meter-hero_1"');
        expect(localHtml).toContain(msgs.chalkShort);
        expect(localHtml).toContain(`${tc.expectedPct}/100`);
        expect(localHtml).toContain(tc.expectedScale);
        expect(localHtml).toContain(msgs.chalkDrawHint);

        const remoteHtml = renderWithLocale(
          locale,
          createElement(HeroChalkMeter, {
            playerId: 'hero_2',
            chalkPct: tc.input,
            isLocal: false,
          }),
        );
        expect(remoteHtml).toContain('data-testid="pvp-chalk-meter-hero_2"');
        expect(remoteHtml).toContain(msgs.chalkShort);
        expect(remoteHtml).toContain(`${tc.expectedPct}/100`);
        expect(remoteHtml).not.toContain(msgs.chalkDrawHint);
      }
    }
  });
});
