import {
  DEFAULT_ROOM_CONFIG,
  PVE_WORLD_MAP_NODES,
  getInitialUnlockedMapNodeIds,
} from '@monkeys-law/shared';
import type {
  ActiveRuleSlot,
  HeroPveProgress,
  PackedPlayer,
  PackedPveState,
} from '@monkeys-law/shared';
import { createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardReveal } from '../ui/CardReveal.js';
import { LobbyOverlay } from '../ui/LobbyOverlay.js';
import { StartScreen } from '../ui/StartScreen.js';
import type { StartScreenProps } from '../ui/StartScreen.js';
import { StoryBriefingModal } from '../ui/StoryBriefingModal.js';
import { HeroFighterDock } from '../ui/banners/HeroFighterDock.js';
import { TopBroadcastRails } from '../ui/banners/TopBroadcastRails.js';
import { LobbyFighterPickerTray } from '../ui/lobby/LobbyFighterPickerTray.js';
import { LobbySetupDrawer } from '../ui/lobby/LobbySetupDrawer.js';
import {
  COMPACT_VIEWPORT_BREAKPOINT_PX,
  readDeviceCapabilities,
} from '../ui/mobile/useDeviceCapabilities.js';
import {
  TouchPanZoomController,
  WORLD_MAP_CLICK_SUPPRESS_MS,
  WORLD_MAP_MAX_SCALE,
  WORLD_MAP_MIN_SCALE,
  attachPanZoomWindowListeners,
} from '../ui/mobile/useTouchPanZoom.js';
import { MuteToggleButton } from '../ui/shared/MediaControlButtons.js';
import { CrossroadsBargainModal } from '../ui/worldMap/CrossroadsBargainModal.js';
import { HeroStatsPanel } from '../ui/worldMap/HeroStatsPanel.js';
import { WorldMapOverlay } from '../ui/worldMap/WorldMapOverlay.js';
import {
  computeCompactLabelPlacements,
  computeDesktopLabelPlacements,
} from '../ui/worldMap/worldMapGeometry.js';
import {
  captureElementTree,
  findElements,
  makeRoomState,
  renderWithLocale,
} from './uiTestUtils.js';

function stubViewport(options: {
  readonly width: number;
  readonly height: number;
  readonly coarsePointer?: boolean;
  readonly maxTouchPoints?: number;
}) {
  const coarse = options.coarsePointer ?? false;
  const maxTouchPoints = options.maxTouchPoints ?? (coarse ? 5 : 0);
  vi.stubGlobal('window', {
    location: { origin: 'https://test.local' },
    innerWidth: options.width,
    innerHeight: options.height,
    visualViewport: {
      width: options.width,
      height: options.height,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
    matchMedia: vi.fn((query: string) => ({
      matches: query === '(pointer: coarse)' ? coarse : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('navigator', { maxTouchPoints });
}

function makePackedHero(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'HostHero',
    color: '#FF595E',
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
    radius: 22,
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
    jumpsLeft: 1,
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
    ...overrides,
  };
}

function makeHeroProgress(overrides: Partial<HeroPveProgress> = {}): HeroPveProgress {
  return {
    level: 4,
    xp: 65,
    xpToNext: 180,
    statPoints: 2,
    stats: { str: 5, mag: 3, def: 4, agi: 2 },
    equippedWeaponId: 'iron_broadsword',
    equippedCompanionId: null,
    unlockedWeaponIds: ['rusty_cleaver', 'iron_broadsword'],
    unlockedCompanionIds: [],
    potions: 2,
    tonics: 1,
    ...overrides,
  };
}

function makePveState(overrides: Partial<PackedPveState> = {}): PackedPveState {
  return {
    missionId: 'ch2_emerald_canopy',
    isSideQuest: false,
    chapterNumber: 2,
    chapterTitle: 'The Tangled Crown',
    chapterTitleZh: '纠缠树冠',
    difficulty: 'normal',
    waveIndex: 0,
    totalWaves: 4,
    enemiesRemaining: 0,
    enemiesDefeatedTotal: 10,
    currentNodeId: 'node_ch1_keep',
    unlockedNodeIds: ['node_ch1_keep', 'node_shop_keep', 'node_ch1b_rapids'],
    completedNodeIds: ['node_ch1_keep'],
    partyGold: 185,
    heroProgress: { p1: makeHeroProgress() },
    dialogueLines: [
      {
        speaker: 'Matriarch Thornveil',
        speakerZh: '荆棘主母·索恩维尔',
        portraitId: 'thornveil',
        text: 'Step onto the great boughs if you dare!',
        textZh: '敢踏上巨树树冠，就接受荆棘的审判吧！',
      },
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'Hold together squad!',
        textZh: '小队齐心协力！',
      },
    ],
    dialogueIndex: 0,
    activeRelicIds: [],
    completedChapters: ['ch1_crownhold_keep'],
    completedSideQuests: [],
    discoveredSecrets: [],
    trueEndingUnlocked: false,
    campaignElapsedSec: 120,
    ...overrides,
  };
}

function makeStartScreenProps(overrides: Partial<StartScreenProps> = {}): StartScreenProps {
  return {
    playerName: 'Hero',
    onChangePlayerName: () => {},
    onRandomizePlayerName: () => {},
    selectedFighterId: 'bramble',
    onSelectFighter: () => {},
    joinCodeInput: '',
    onChangeJoinCode: () => {},
    onLaunchArena: () => {},
    onLaunchCoopStory: () => {},
    onJoinByCode: () => {},
    onOpenCodex: () => {},
    connectingAction: false,
    errorBanner: null,
    onDismissError: () => {},
    completedChaptersCount: 1,
    totalChaptersCount: 16,
    canOpenServerProviders: false,
    onOpenServerProviders: () => {},
    cameraMode: 'auto',
    onCycleCameraMode: () => {},
    muted: false,
    musicMuted: false,
    onToggleMute: () => {},
    onToggleMusic: () => {},
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Unified 960px / touch compact breakpoint across Lobby, rails, and mobileFab', () => {
  it('computes DeviceCapabilities accurately for 844x390, 915x412, touch tablet, portrait, and desktop', () => {
    expect(COMPACT_VIEWPORT_BREAKPOINT_PX).toBe(960);

    stubViewport({ width: 844, height: 390, coarsePointer: true });
    expect(readDeviceCapabilities()).toEqual({
      isTouchPrimary: true,
      hasTouch: true,
      viewportWidth: 844,
      viewportHeight: 390,
      isPortrait: false,
      isCompactViewport: true,
      isShortLandscape: true,
    });

    stubViewport({ width: 915, height: 412, coarsePointer: false });
    expect(readDeviceCapabilities()).toEqual({
      isTouchPrimary: false,
      hasTouch: false,
      viewportWidth: 915,
      viewportHeight: 412,
      isPortrait: false,
      isCompactViewport: true,
      isShortLandscape: true,
    });

    stubViewport({ width: 1024, height: 768, coarsePointer: true });
    expect(readDeviceCapabilities().isCompactViewport).toBe(true);
    expect(readDeviceCapabilities().isShortLandscape).toBe(false);

    stubViewport({ width: 1280, height: 720, coarsePointer: false });
    expect(readDeviceCapabilities()).toEqual({
      isTouchPrimary: false,
      hasTouch: false,
      viewportWidth: 1280,
      viewportHeight: 720,
      isPortrait: false,
      isCompactViewport: false,
      isShortLandscape: false,
    });

    stubViewport({ width: 375, height: 667, coarsePointer: true });
    expect(readDeviceCapabilities().isPortrait).toBe(true);
    expect(readDeviceCapabilities().isCompactViewport).toBe(true);
    expect(readDeviceCapabilities().isShortLandscape).toBe(false);
  });

  it('only offers shareable room invites for online sessions on desktop and mobile', () => {
    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 844, height: 390, coarsePointer: true },
    ]) {
      stubViewport(viewport);
      const roomState = makeRoomState({ roomCode: 'CROWN' });
      for (const isLocalSolo of [true, false]) {
        const html = renderWithLocale(
          'en',
          createElement(LobbyOverlay, {
            roomState,
            localPlayerId: 'p1',
            isHost: true,
            isLocalSolo,
            selectedFighterId: 'bramble',
            onSelectFighter: vi.fn(),
            onUpdateConfig: vi.fn(),
            onStartMatch: vi.fn(),
            onOpenByok: vi.fn(),
            onLeaveRoom: vi.fn(),
          }),
        );
        expect(html.includes('aria-label="Copy invite')).toBe(!isLocalSolo);
        expect(html.includes('CROWN')).toBe(!isLocalSolo);
      }
    }
  });

  it('shows LobbyMobileBars (>=40px tap targets) and hides LobbyDesktopBar/desktop rails on 844x390 and 915x412', () => {
    for (const [width, height] of [
      [844, 390],
      [915, 412],
    ] as const) {
      stubViewport({ width, height, coarsePointer: true });

      const lobbyHtml = renderWithLocale(
        'en',
        createElement(LobbyOverlay, {
          roomState: makeRoomState({
            config: { ...DEFAULT_ROOM_CONFIG, matchMode: 'pve_campaign' },
          }),
          localPlayerId: 'p1',
          isHost: true,
          selectedFighterId: 'bramble',
          onSelectFighter: () => {},
          onUpdateConfig: () => {},
          onStartMatch: () => {},
          onOpenByok: () => {},
          onLeaveRoom: () => {},
        }),
      );

      expect(lobbyHtml).toContain('data-testid="lobby-mobile-top-bar"');
      expect(lobbyHtml).toContain('data-testid="lobby-mobile-bottom-bar"');
      expect(lobbyHtml).not.toContain('data-testid="lobby-staging-banner"');
      expect(lobbyHtml).not.toContain('md:hidden');
      expect(lobbyHtml).not.toContain('h-7');
      expect(lobbyHtml).toContain('env(safe-area-inset-top');
      expect(lobbyHtml).toContain('env(safe-area-inset-bottom');

      const lobbyTree = captureElementTree('en', () =>
        createElement(LobbyOverlay, {
          roomState: makeRoomState({
            config: { ...DEFAULT_ROOM_CONFIG, matchMode: 'pve_campaign' },
          }),
          localPlayerId: 'p1',
          isHost: true,
          selectedFighterId: 'bramble',
          onSelectFighter: () => {},
          onUpdateConfig: () => {},
          onStartMatch: () => {},
          onOpenByok: () => {},
          onLeaveRoom: () => {},
        }),
      );

      for (const testId of [
        'lobby-mobile-copy-btn',
        'lobby-mobile-worldmap-btn',
        'lobby-mobile-fighter-btn',
        'lobby-mobile-setup-btn',
        'lobby-mobile-leave-btn',
      ]) {
        const btn = findElements(lobbyTree, (el) => el.props['data-testid'] === testId)[0];
        expect(btn, `${width}x${height} ${testId}`).toBeDefined();
        expect(String(btn?.props['className'] ?? '')).toContain('min-h-10');
      }
      const startBtn = findElements(
        lobbyTree,
        (el) => el.props['data-testid'] === 'lobby-mobile-start-btn',
      )[0];
      expect(String(startBtn?.props['className'] ?? '')).toContain('min-h-11');

      // HeroFighterDock hides lobby cards on 844x390 & 915x412 (zero overlap with mobile bars)
      const heroDockHtml = renderWithLocale(
        'en',
        createElement(HeroFighterDock, {
          heroDockPlayers: [makePackedHero()],
          resolvedLocalId: 'p1',
          isPveActive: false,
          isLobbyPhase: true,
          hasDownedAlly: false,
          topScore: 0,
          maxStocks: 3,
        }),
      );
      expect(heroDockHtml).not.toContain('data-testid="pvp-fighter-dock"');

      // TopBroadcastRails hides desktop lobby rail on 844x390 & 915x412
      const railsHtml = renderWithLocale(
        'en',
        createElement(TopBroadcastRails, {
          phase: 'LOBBY_WARMUP',
          phaseTimeLeftSec: 0,
          round: 1,
          totalRounds: 5,
          shrinkWarning: false,
          suddenDeath: false,
          isPveActive: false,
          isMatchActivePhase: false,
          isLobbyPhase: true,
          pveState: null,
          activeMapName: null,
          sortedPlayers: [],
          aliveCount: 1,
          topScore: 0,
          resolvedLocalId: 'p1',
          cameraMode: 'auto',
          muted: false,
          musicMuted: false,
          onToggleMute: () => {},
          onToggleMusic: () => {},
        }),
      );
      expect(railsHtml).not.toContain('data-testid="lobby-desktop-hardware-rail"');

      // MuteToggleButton mobileFab renders without md:hidden and with safe-area positioning
      const fabHtml = renderWithLocale(
        'en',
        createElement(MuteToggleButton, {
          muted: false,
          onToggleMute: () => {},
          variant: 'mobileFab',
        }),
      );
      expect(fabHtml).toContain('data-testid="mobile-mute-fab"');
      expect(fabHtml).not.toContain('md:hidden');
      expect(fabHtml).toContain('env(safe-area-inset-left');
      expect(fabHtml).toContain('env(safe-area-inset-bottom');
    }

    // Desktop 1280x720 hides mobileFab and mobile bars, shows desktop staging bar & hardware rail
    stubViewport({ width: 1280, height: 720, coarsePointer: false });
    const desktopFabHtml = renderWithLocale(
      'en',
      createElement(MuteToggleButton, {
        muted: false,
        onToggleMute: () => {},
        variant: 'mobileFab',
      }),
    );
    expect(desktopFabHtml).toBe('');

    const setupHtml = renderWithLocale(
      'en',
      createElement(LobbySetupDrawer, {
        roomState: makeRoomState(),
        localPlayerId: 'p1',
        isHost: true,
        clearedChaptersSet: new Set<never>(),
        clearedQuestsSet: new Set<never>(),
        discoveredSecretsCount: 0,
        cameraMode: 'auto',
        canManageServerProviders: false,
        onSelectModeGroup: () => {},
        onSelectDifficulty: () => {},
        onSelectMission: () => {},
        onSelectMap: () => {},
        onUpdateConfig: () => {},
        onOpenByok: () => {},
        onClose: () => {},
      }),
    );
    expect(setupHtml).toContain('env(safe-area-inset-top');

    const trayHtml = renderWithLocale(
      'en',
      createElement(LobbyFighterPickerTray, {
        activeFighterId: 'bramble',
        onSelectFighter: () => {},
        onClose: () => {},
      }),
    );
    expect(trayHtml).toContain('va-dialog-scrim');
    expect(trayHtml).toContain('min-h-10 min-w-10');
  });
});

describe('TouchPanZoomController (8px drag threshold, pinch zoom & clamp, double-tap reset, click suppression)', () => {
  it('lets <8px taps pass through without pointer capture or click suppression', () => {
    let clock = 1000;
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    const target = {
      setPointerCapture,
      releasePointerCapture,
      hasPointerCapture: () => false,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
    };

    const ctrl = new TouchPanZoomController({ now: () => clock });
    ctrl.handlePointerDown({ pointerId: 1, clientX: 200, clientY: 150, currentTarget: target });
    ctrl.handlePointerMove({ pointerId: 1, clientX: 205, clientY: 153, currentTarget: target });
    ctrl.handlePointerUp({ pointerId: 1, clientX: 205, clientY: 153, currentTarget: target });

    expect(setPointerCapture).not.toHaveBeenCalled();
    expect(ctrl.getTransform()).toEqual({ tx: 0, ty: 0, scale: 1 });
    expect(ctrl.shouldSuppressClick()).toBe(false);

    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    expect(ctrl.handleClickCapture({ preventDefault, stopPropagation })).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(stopPropagation).not.toHaveBeenCalled();
    clock += 10;
  });

  it('captures only after >=8px drag, pans clamped to stage bounds, and suppresses synthetic clicks for ~220ms', () => {
    let clock = 2000;
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    const target = {
      setPointerCapture,
      releasePointerCapture,
      hasPointerCapture: () => true,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
    };

    const ctrl = new TouchPanZoomController({ now: () => clock });
    ctrl.handlePointerDown({ pointerId: 1, clientX: 200, clientY: 150, currentTarget: target });
    ctrl.handlePointerMove({ pointerId: 1, clientX: 204, clientY: 152, currentTarget: target });
    expect(setPointerCapture).not.toHaveBeenCalled();

    // Crosses 8px threshold
    ctrl.handlePointerMove({ pointerId: 1, clientX: 230, clientY: 165, currentTarget: target });
    expect(setPointerCapture).toHaveBeenCalledWith(1);
    expect(ctrl.getTransform()).toEqual({ tx: 30, ty: 15, scale: 1 });

    // Overshoot drag clamps to stage bounds (20% of 400 = 80, 20% of 300 = 60 at scale 1)
    ctrl.handlePointerMove({ pointerId: 1, clientX: 600, clientY: 500, currentTarget: target });
    expect(ctrl.getTransform()).toEqual({ tx: 80, ty: 60, scale: 1 });

    ctrl.handlePointerUp({ pointerId: 1, clientX: 600, clientY: 500, currentTarget: target });
    expect(releasePointerCapture).toHaveBeenCalledWith(1);
    expect(ctrl.shouldSuppressClick()).toBe(true);

    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    expect(ctrl.handleClickCapture({ preventDefault, stopPropagation })).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(stopPropagation).toHaveBeenCalledTimes(1);

    clock += WORLD_MAP_CLICK_SUPPRESS_MS + 1;
    expect(ctrl.shouldSuppressClick()).toBe(false);
  });

  it('pinch-zooms around midpoint, clamps scale to [0.85, 2.6], and resets on double-tap with click suppression', () => {
    let clock = 5000;
    const setPointerCapture = vi.fn();
    const target = {
      setPointerCapture,
      releasePointerCapture: vi.fn(),
      hasPointerCapture: () => true,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
    };

    const ctrl = new TouchPanZoomController({
      now: () => clock,
      getStageRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
    });

    // Two-finger pinch expand: distance 100 -> 200 => scale 2.0
    ctrl.handlePointerDown({ pointerId: 1, clientX: 150, clientY: 150, currentTarget: target });
    ctrl.handlePointerDown({ pointerId: 2, clientX: 250, clientY: 150, currentTarget: target });
    expect(setPointerCapture).toHaveBeenCalledWith(1);
    expect(setPointerCapture).toHaveBeenCalledWith(2);

    ctrl.handlePointerMove({ pointerId: 1, clientX: 100, clientY: 150, currentTarget: target });
    ctrl.handlePointerMove({ pointerId: 2, clientX: 300, clientY: 150, currentTarget: target });
    expect(ctrl.getTransform().scale).toBeCloseTo(2, 2);

    // Extreme expand clamps to WORLD_MAP_MAX_SCALE (2.6)
    ctrl.handlePointerMove({ pointerId: 2, clientX: 700, clientY: 150, currentTarget: target });
    expect(ctrl.getTransform().scale).toBe(WORLD_MAP_MAX_SCALE);

    // Extreme pinch-in clamps to WORLD_MAP_MIN_SCALE (0.85)
    ctrl.handlePointerMove({ pointerId: 1, clientX: 195, clientY: 150, currentTarget: target });
    ctrl.handlePointerMove({ pointerId: 2, clientX: 205, clientY: 150, currentTarget: target });
    expect(ctrl.getTransform().scale).toBe(WORLD_MAP_MIN_SCALE);

    ctrl.handlePointerUp({ pointerId: 1, clientX: 195, clientY: 150, currentTarget: target });
    ctrl.handlePointerUp({ pointerId: 2, clientX: 205, clientY: 150, currentTarget: target });
    expect(ctrl.shouldSuppressClick()).toBe(true);

    // Programmatic zoomIn + double-tap reset
    clock += 500;
    ctrl.zoomIn();
    ctrl.zoomIn();
    expect(ctrl.getTransform().scale).toBeGreaterThan(1.2);

    ctrl.handlePointerDown({ pointerId: 3, clientX: 200, clientY: 150, currentTarget: target });
    ctrl.handlePointerUp({ pointerId: 3, clientX: 200, clientY: 150, currentTarget: target });
    clock += 140;
    ctrl.handlePointerDown({ pointerId: 4, clientX: 204, clientY: 152, currentTarget: target });
    ctrl.handlePointerUp({ pointerId: 4, clientX: 204, clientY: 152, currentTarget: target });

    expect(ctrl.getTransform()).toEqual({ tx: 0, ty: 0, scale: 1 });
    expect(ctrl.shouldSuppressClick()).toBe(true);
  });

  it('clears leaked uncaptured pointers on off-stage window pointerup, blur, and pagehide so subsequent node taps never wedge into pinch mode (#57 2A)', () => {
    let clock = 8000;
    const listeners = new Map<string, Set<EventListener>>();
    const mockWin = {
      addEventListener: vi.fn((type: string, fn: EventListener) => {
        const set = listeners.get(type) ?? new Set<EventListener>();
        set.add(fn);
        listeners.set(type, set);
      }),
      removeEventListener: vi.fn((type: string, fn: EventListener) => {
        listeners.get(type)?.delete(fn);
      }),
      dispatch(type: string, payload: Record<string, unknown> = {}) {
        for (const fn of Array.from(listeners.get(type) ?? [])) {
          fn(payload as unknown as Event);
        }
      },
    };
    const setPointerCapture = vi.fn();
    const target = {
      setPointerCapture,
      releasePointerCapture: vi.fn(),
      hasPointerCapture: () => false,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
    };

    const ctrl = new TouchPanZoomController({ now: () => clock });
    const detach = attachPanZoomWindowListeners(mockWin, () => ctrl);

    // 1. Uncaptured <8px pointerdown on stage released off-stage (only hits window pointerup)
    ctrl.handlePointerDown({ pointerId: 10, clientX: 200, clientY: 6, currentTarget: target });
    ctrl.handlePointerMove({ pointerId: 10, clientX: 200, clientY: 2, currentTarget: target });
    expect(setPointerCapture).not.toHaveBeenCalled();
    expect(ctrl.getActivePointerCount()).toBe(1);

    mockWin.dispatch('pointerup', { pointerId: 10, clientX: 200, clientY: -2 });
    expect(ctrl.getActivePointerCount()).toBe(0);
    expect(ctrl.isInteracting()).toBe(false);
    expect(ctrl.shouldSuppressClick()).toBe(false);

    // Next single-finger tap on a map node passes through without pinch or capture
    clock += 400;
    ctrl.handlePointerDown({ pointerId: 11, clientX: 180, clientY: 140, currentTarget: target });
    ctrl.handlePointerUp({ pointerId: 11, clientX: 181, clientY: 140, currentTarget: target });
    expect(setPointerCapture).not.toHaveBeenCalled();
    expect(ctrl.shouldSuppressClick()).toBe(false);
    expect(ctrl.handleClickCapture({ preventDefault: vi.fn(), stopPropagation: vi.fn() })).toBe(
      false,
    );

    // 2. Window blur & pagehide while pointer is down clear active pointers cleanly
    ctrl.handlePointerDown({ pointerId: 12, clientX: 100, clientY: 100, currentTarget: target });
    expect(ctrl.getActivePointerCount()).toBe(1);
    mockWin.dispatch('blur');
    expect(ctrl.getActivePointerCount()).toBe(0);
    expect(ctrl.isInteracting()).toBe(false);

    ctrl.handlePointerDown({ pointerId: 13, clientX: 120, clientY: 120, currentTarget: target });
    expect(ctrl.getActivePointerCount()).toBe(1);
    mockWin.dispatch('pagehide');
    expect(ctrl.getActivePointerCount()).toBe(0);

    // Next tap still works without wedging into pinch
    clock += 400;
    ctrl.handlePointerDown({ pointerId: 14, clientX: 200, clientY: 150, currentTarget: target });
    ctrl.handlePointerUp({ pointerId: 14, clientX: 200, clientY: 150, currentTarget: target });
    expect(setPointerCapture).not.toHaveBeenCalled();
    expect(ctrl.shouldSuppressClick()).toBe(false);

    // 3. Symmetric listener teardown on unmount
    detach();
    for (const type of ['pointerup', 'pointercancel', 'blur', 'pagehide']) {
      expect(listeners.get(type)?.size ?? 0).toBe(0);
    }
  });

  it('re-anchors pinchBaseline across 3 -> 2 pointer release so pinch continuation never jumps (#57 2B)', () => {
    const target = {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
      hasPointerCapture: () => true,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
    };

    const ctrl = new TouchPanZoomController({
      getStageRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
    });

    // Establish 2-finger pinch to scale 1.8
    ctrl.handlePointerDown({ pointerId: 1, clientX: 150, clientY: 150, currentTarget: target });
    ctrl.handlePointerDown({ pointerId: 2, clientX: 250, clientY: 150, currentTarget: target });
    ctrl.handlePointerMove({ pointerId: 1, clientX: 110, clientY: 150, currentTarget: target });
    ctrl.handlePointerMove({ pointerId: 2, clientX: 290, clientY: 150, currentTarget: target });
    expect(ctrl.getTransform().scale).toBeCloseTo(1.8, 2);

    // Third finger touches down, then pointer 1 lifts (3 -> 2 transition)
    ctrl.handlePointerDown({ pointerId: 3, clientX: 350, clientY: 230, currentTarget: target });
    expect(ctrl.getActivePointerCount()).toBe(3);

    const beforeLift = ctrl.getTransform();
    ctrl.handlePointerUp({ pointerId: 1, clientX: 110, clientY: 150, currentTarget: target });
    expect(ctrl.getActivePointerCount()).toBe(2);

    // Zero-delta move on remaining pointer 2 must produce ZERO jump in scale/tx/ty
    ctrl.handlePointerMove({ pointerId: 2, clientX: 290, clientY: 150, currentTarget: target });
    const afterZeroMove = ctrl.getTransform();
    expect(afterZeroMove.scale).toBeCloseTo(beforeLift.scale, 4);
    expect(afterZeroMove.tx).toBeCloseTo(beforeLift.tx, 4);
    expect(afterZeroMove.ty).toBeCloseTo(beforeLift.ty, 4);

    // Expanding remaining pair [p2, p3] continues zooming smoothly upward from 1.8
    ctrl.handlePointerMove({ pointerId: 3, clientX: 365, clientY: 250, currentTarget: target });
    expect(ctrl.getTransform().scale).toBeGreaterThan(beforeLift.scale);
    expect(ctrl.getTransform().scale).toBeLessThan(beforeLift.scale + 0.5);
  });
});

describe('WorldMap compact layout, >=40px tap targets, unscaled outer chrome, and non-hover labels', () => {
  it('skips locked map stops and enters the selected town with keyboard activation', () => {
    const pveState = makePveState({ currentNodeId: 'node_town_oakhaven' });
    const enter = vi.fn();
    const select = vi.fn();
    const tree = captureElementTree('en', () =>
      createElement(WorldMapOverlay, {
        pveState,
        isHost: true,
        onSelectNode: select,
        onEnterNode: enter,
      }),
    );
    const selected = findElements(
      tree,
      (el) => el.props['data-testid'] === 'map-node-node_town_oakhaven',
    )[0]!;
    const activate = selected.props['onClick'] as (ev: { detail: number }) => void;
    activate({ detail: 1 });
    expect(select).toHaveBeenCalledWith('node_town_oakhaven');
    expect(enter).not.toHaveBeenCalled();
    activate({ detail: 0 });
    expect(enter).toHaveBeenCalledWith('node_town_oakhaven');
    const locked = findElements(
      tree,
      (el) =>
        el.type === 'button' && String(el.props['aria-label']).toLowerCase().includes('locked'),
    );
    expect(locked.length).toBeGreaterThan(0);
    expect(locked.every((pin) => pin.props['tabIndex'] === -1)).toBe(true);
  });

  it('renders full-stage touch-none map plane, compact bottom drawer, >=40px buttons, and visible labels on available/current nodes', () => {
    stubViewport({ width: 375, height: 667, coarsePointer: true });
    const pveState = makePveState();
    const html = renderWithLocale(
      'en',
      createElement(WorldMapOverlay, {
        pveState,
        localPlayerId: 'p1',
        isHost: true,
        onSelectNode: () => {},
        onEnterNode: () => {},
        onAllocateStat: () => {},
      }),
    );

    expect(html).toContain('data-testid="pve-world-map-overlay"');
    expect(html).toContain('data-testid="world-map-plane"');
    expect(html).toContain('data-testid="world-map-zoom-controls"');
    expect(html).toContain('data-testid="world-map-bottom-drawer"');
    expect(html).toContain('touch-none');
    expect(html).toContain('min-h-0');
    expect(html).toContain('flex-1');

    // Outer overlay does NOT use overflow-y-auto (stage owns full viewport)
    const tree = captureElementTree('en', () =>
      createElement(WorldMapOverlay, {
        pveState,
        localPlayerId: 'p1',
        isHost: true,
        onSelectNode: () => {},
        onEnterNode: () => {},
        onAllocateStat: () => {},
      }),
    );

    const overlay = findElements(
      tree,
      (el) => el.props['data-testid'] === 'pve-world-map-overlay',
    )[0];
    expect(String(overlay?.props['className'] ?? '')).toContain('overflow-hidden');
    expect(String(overlay?.props['className'] ?? '')).not.toContain('overflow-y-auto');

    // Only inner world-map-plane carries transform; realm banners sit outside world-map-plane
    const mapPlane = findElements(tree, (el) => el.props['data-testid'] === 'world-map-plane')[0];
    expect(
      String((mapPlane?.props['style'] as { transform?: string } | undefined)?.transform ?? ''),
    ).toContain('translate3d(');
    expect(
      findElements(mapPlane, (el) => el.props['data-testid'] === 'world-map-realm-banners'),
    ).toHaveLength(0);

    // Zoom controls and Enter CTA have >=40px tap targets
    for (const testId of [
      'world-map-zoom-out-btn',
      'world-map-zoom-reset-btn',
      'world-map-zoom-in-btn',
      'world-map-enter-btn',
      'world-map-collapse-drawer-btn',
    ]) {
      const btn = findElements(tree, (el) => el.props['data-testid'] === testId)[0];
      expect(btn, testId).toBeDefined();
      expect(String(btn?.props['className'] ?? '')).toContain('min-h-10');
    }

    // Available (unlocked && !completed) node label is visible without :hover; locked node stays hover-only
    const availableLabel = findElements(
      tree,
      (el) => el.props['data-testid'] === 'map-node-label-node_ch1b_rapids',
    )[0];
    expect(String(availableLabel?.props['className'] ?? '')).toContain('opacity-100');

    const initialUnlocked = new Set<string>(getInitialUnlockedMapNodeIds());
    const lockedNode = PVE_WORLD_MAP_NODES.find(
      (n) => !initialUnlocked.has(n.id) && !(pveState.unlockedNodeIds ?? []).includes(n.id),
    )!;
    const lockedLabel = findElements(
      tree,
      (el) => el.props['data-testid'] === `map-node-label-${lockedNode.id}`,
    )[0];
    expect(String(lockedLabel?.props['className'] ?? '')).toContain('opacity-0');

    // HeroStatsPanel stat '+' buttons and armory button are >= 40x40px
    const statsTree = captureElementTree('en', () =>
      createElement(HeroStatsPanel, {
        heroProgress: makeHeroProgress(),
        partyGold: 185,
        canAllocate: true,
        onAllocateStat: () => {},
        onOpenArmory: () => {},
      }),
    );
    for (const statKey of ['str', 'mag', 'def', 'agi'] as const) {
      const btn = findElements(
        statsTree,
        (el) => el.props['data-testid'] === `alloc-stat-${statKey}`,
      )[0];
      const cls = String(btn?.props['className'] ?? '');
      expect(cls).toContain('min-h-10');
      expect(cls).toContain('min-w-10');
      expect(cls).not.toContain('h-[18px]');
    }
    const armoryBtn = findElements(
      statsTree,
      (el) => el.props['data-testid'] === 'open-armory-btn',
    )[0];
    expect(String(armoryBtn?.props['className'] ?? '')).toContain('min-h-10');

    // Desktop zoom controls sit clear of 6th realm scroll banner (bottom-right above HeroStatsPanel)
    expect(html).toContain('min-[1152px]:bottom-[138px]');
    expect(html).not.toContain('min-[1152px]:top-[66px]');

    // Mobile 844x390 landscape uses full-bleed canvas, exposes Lv.20 + SP button in collapsed bar, and clamps edge labels
    stubViewport({ width: 844, height: 390, coarsePointer: true });
    const landscapeMapHtml = renderWithLocale(
      'en',
      createElement(WorldMapOverlay, {
        pveState: {
          ...pveState,
          heroProgress: { p1: { ...makeHeroProgress(), level: 20, statPoints: 4 } },
        },
        localPlayerId: 'p1',
        isHost: true,
        onSelectNode: () => {},
        onEnterNode: () => {},
        onAllocateStat: () => {},
      }),
    );
    expect(landscapeMapHtml).toContain('data-full-bleed-landscape="true"');
    expect(landscapeMapHtml).toContain('data-testid="world-map-node-layer"');
    expect(landscapeMapHtml).toContain('bottom:calc(72px + env(safe-area-inset-bottom, 0px))');
    expect(landscapeMapHtml).toContain('data-testid="world-map-collapsed-stats-btn"');
    expect(landscapeMapHtml).toContain('Lv.20');
    expect(landscapeMapHtml).toContain('+4');
    // Pan hint tucks into bottom-left gutter rather than covering center Crucible Undercity labels
    expect(landscapeMapHtml).toContain('data-testid="world-map-pan-hint"');
    const panHintMatch = landscapeMapHtml.match(
      /data-testid="world-map-pan-hint"[^>]*class="([^"]*)"/,
    );
    expect(panHintMatch?.[1]).toContain('left-2');
    expect(panHintMatch?.[1]).not.toContain('left-1/2');

    const placements = computeCompactLabelPlacements(
      PVE_WORLD_MAP_NODES,
      new Set([
        'node_ch1_keep',
        'node_town_oakhaven',
        'node_shop_keep',
        'node_town_frosthearth',
        'node_ch18_six_bridges',
        'node_town_cloister',
        'node_ch8_colosseum',
      ]),
      'node_ch1_keep',
    );
    expect(placements.get('node_ch1_keep')?.horizontal).toBe('left');
    expect(placements.get('node_ch8_colosseum')?.horizontal).toBe('right');
    expect(placements.get('node_shop_keep')?.vertical).toBe('above');
    // Oakhaven shifts beside its pin instead of colliding with Keep Blacksmith above it
    expect(placements.get('node_town_oakhaven')?.side).toBe('right');
    // Frosthearth & Six Lantern Bridges flip above to avoid grazing completed neighbor pins below
    expect(placements.get('node_town_frosthearth')?.vertical).toBe('above');
    expect(placements.get('node_ch18_six_bridges')?.vertical).toBe('above');
    // Starlight Cloister moves to a clean side so it avoids Necromancer Crypt & Sunken Abyss pins
    expect(placements.get('node_town_cloister')?.side).toBeDefined();

    // Desktop lifts bottom-edge nodes via min-[1152px]:bottom-9 and keeps Keep Blacksmith cleanly above its shop icon
    const desktopPlacements = computeDesktopLabelPlacements(
      PVE_WORLD_MAP_NODES,
      new Set(['node_ch1_keep', 'node_town_oakhaven', 'node_shop_keep']),
      'node_ch1_keep',
    );
    expect(desktopPlacements.get('node_shop_keep')?.vertical).toBe('above');
    expect(desktopPlacements.get('node_town_oakhaven')?.vertical).toBe('below');
    expect(html).toContain('data-testid="world-map-node-layer"');
  });
});

describe('Short-screen modals (CardReveal, CrossroadsBargainModal, StoryBriefingModal, StartScreen)', () => {
  it('uses my-auto instead of outer justify-center in CardReveal and CrossroadsBargainModal to prevent top clipping', () => {
    stubViewport({ width: 844, height: 390, coarsePointer: true });

    const cards: readonly ActiveRuleSlot[] = [
      {
        slotIndex: 0,
        status: 'ACTIVE',
        activatedAtRound: 1,
        evictVotes: 0,
        rule: {
          id: 'r1',
          title: 'Low Gravity',
          monkeyPawNote: 'Float away!',
          category: 'physics',
          iconEmoji: '🌙',
          fairnessMode: 'symmetric',
        },
      },
    ];
    const cardTree = captureElementTree('en', () =>
      createElement(CardReveal, { round: 2, cards, evictedRules: [] }),
    );
    const cardOverlay = findElements(
      cardTree,
      (el) => el.props['data-testid'] === 'card-reveal-overlay',
    )[0];
    const cardContent = findElements(
      cardTree,
      (el) => el.props['data-testid'] === 'card-reveal-content',
    )[0];
    expect(String(cardOverlay?.props['className'] ?? '')).toContain('overflow-y-auto');
    expect(String(cardOverlay?.props['className'] ?? '')).not.toContain('justify-center');
    expect(String(cardContent?.props['className'] ?? '')).toContain('my-auto');

    const crossroadsTree = captureElementTree('en', () =>
      createElement(CrossroadsBargainModal, {
        pveState: makePveState({
          crossroads: {
            nodeId: 'node_crossroads_1',
            encounterId: 'goblin_blacksmith',
            npcName: 'Grub',
            npcNameZh: '格鲁布',
            npcEmoji: '👺',
            prompt: 'Trade gold?',
            promptZh: '交换金币？',
            wishHint: 'Wish!',
            wishHintZh: '许愿！',
            choices: [
              {
                id: 'c1',
                label: 'Safe Deal',
                labelZh: '稳妥交易',
                description: 'Mild twist',
                descriptionZh: '轻微代价',
              },
            ],
            status: 'choosing',
          },
        }),
        timeLeftSec: 20,
        isHost: true,
        onSubmitBargain: () => {},
        onContinueFromCrossroads: () => {},
      }),
    );
    const crossroadsOverlay = findElements(
      crossroadsTree,
      (el) => el.props['data-testid'] === 'crossroads-bargain-overlay',
    )[0];
    const crossroadsCard = findElements(
      crossroadsTree,
      (el) => el.props['data-testid'] === 'crossroads-bargain-card',
    )[0];
    expect(String(crossroadsOverlay?.props['className'] ?? '')).toContain('overflow-y-auto');
    expect(String(crossroadsOverlay?.props['className'] ?? '')).not.toContain('justify-center');
    expect(String(crossroadsCard?.props['className'] ?? '')).toContain('my-auto');
  });

  it('adapts StoryBriefingModal portrait height on short viewports and allows tapping dialogue body to advance', () => {
    stubViewport({ width: 844, height: 390, coarsePointer: true });
    const onAdvanceStory = vi.fn();

    const hostTree = captureElementTree('en', () =>
      createElement(StoryBriefingModal, {
        pveState: makePveState(),
        timeLeftSec: 25,
        isHost: true,
        onAdvanceStory,
        onSkipStory: () => {},
      }),
    );
    const portraitBox = findElements(
      hostTree,
      (el) => el.props['data-testid'] === 'story-cg-portrait',
    )[0];
    const portraitImg = findElements(portraitBox, (el) => el.type === 'img')[0];
    expect(String(portraitImg?.props['className'] ?? '')).toContain('h-28');
    expect(String(portraitImg?.props['className'] ?? '')).not.toContain('h-52');

    const dialogueBox = findElements(
      hostTree,
      (el) => el.props['data-testid'] === 'story-dialogue-box',
    )[0];
    expect(dialogueBox?.props['role']).toBe('button');
    (dialogueBox?.props['onClick'] as (() => void) | undefined)?.();
    expect(onAdvanceStory).toHaveBeenCalledTimes(1);

    // Non-host guest tapping dialogue box does NOT advance
    const guestAdvance = vi.fn();
    const guestTree = captureElementTree('en', () =>
      createElement(StoryBriefingModal, {
        pveState: makePveState(),
        timeLeftSec: 25,
        isHost: false,
        onAdvanceStory: guestAdvance,
        onSkipStory: () => {},
      }),
    );
    const guestDialogueBox = findElements(
      guestTree,
      (el) => el.props['data-testid'] === 'story-dialogue-box',
    )[0];
    expect(guestDialogueBox?.props['onClick']).toBeUndefined();
    expect(guestAdvance).not.toHaveBeenCalled();
  });

  it('adapts StartScreen to a scrollable 2-column short-landscape layout with safe-area padding, touch-pan-y scroll, and stable input mount path across isShortLandscape flips (#57 3A/3B)', () => {
    function findReconciliationPath(
      node: ReactNode,
      targetId: string,
      trail: readonly string[] = [],
    ): readonly string[] | null {
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i += 1) {
          const found = findReconciliationPath(node[i], targetId, [...trail, `[${i}]`]);
          if (found) return found;
        }
        return null;
      }
      if (!isValidElement<Record<string, unknown>>(node)) return null;
      const el = node as ReactElement<Record<string, unknown>>;
      const step = `${String(el.type)}#${String(el.key ?? '')}`;
      const nextTrail = [...trail, step];
      if (el.props['id'] === targetId) return nextTrail;
      return findReconciliationPath(el.props['children'] as ReactNode, targetId, nextTrail);
    }

    // 1. Short-landscape 844x390: main has pointer-events-auto + touch-pan-y (never pointer-events-none)
    stubViewport({ width: 844, height: 390, coarsePointer: true });
    const shortHtml = renderWithLocale(
      'en',
      createElement(StartScreen, makeStartScreenProps({ joinCodeInput: 'AB12' })),
    );

    expect(shortHtml).toContain('data-testid="start-screen-main"');
    expect(shortHtml).toContain('data-testid="start-screen-layout"');
    expect(shortHtml).toContain('env(safe-area-inset-left');
    expect(shortHtml).toContain('env(safe-area-inset-bottom');
    expect(shortHtml).toContain('grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]');
    expect(shortHtml).not.toContain('min-h-[84px]');
    expect(shortHtml).not.toContain('lg:overflow-hidden');

    const shortTree = captureElementTree('en', () =>
      createElement(StartScreen, makeStartScreenProps({ joinCodeInput: 'AB12' })),
    );
    const shortMain = findElements(
      shortTree,
      (el) => el.props['data-testid'] === 'start-screen-main',
    )[0];
    expect(String(shortMain?.props['className'] ?? '')).toContain('pointer-events-auto');
    expect(String(shortMain?.props['className'] ?? '')).toContain('touch-pan-y');
    expect(String(shortMain?.props['className'] ?? '')).not.toContain('pointer-events-none');

    // 2. Portrait 390x844 vs Android adjustResize IME 390x360: identical React parent/key/slot path
    //    for #player-name-input and #room-code-input proves zero unmount / focus loss on resize
    stubViewport({ width: 390, height: 844, coarsePointer: true });
    const portraitTree = captureElementTree('en', () =>
      createElement(StartScreen, makeStartScreenProps({ joinCodeInput: 'AB12' })),
    );
    const portraitMain = findElements(
      portraitTree,
      (el) => el.props['data-testid'] === 'start-screen-main',
    )[0];
    expect(String(portraitMain?.props['className'] ?? '')).toContain('pointer-events-auto');
    expect(String(portraitMain?.props['className'] ?? '')).toContain('touch-pan-y');

    stubViewport({ width: 390, height: 360, coarsePointer: true });
    const imeShrunkTree = captureElementTree('en', () =>
      createElement(StartScreen, makeStartScreenProps({ joinCodeInput: 'AB12' })),
    );

    const portraitNamePath = findReconciliationPath(portraitTree, 'player-name-input');
    const imeNamePath = findReconciliationPath(imeShrunkTree, 'player-name-input');
    const shortNamePath = findReconciliationPath(shortTree, 'player-name-input');
    expect(portraitNamePath).not.toBeNull();
    expect(imeNamePath).toEqual(portraitNamePath);
    expect(shortNamePath).toEqual(portraitNamePath);

    const portraitRoomPath = findReconciliationPath(portraitTree, 'room-code-input');
    const imeRoomPath = findReconciliationPath(imeShrunkTree, 'room-code-input');
    const shortRoomPath = findReconciliationPath(shortTree, 'room-code-input');
    expect(portraitRoomPath).not.toBeNull();
    expect(imeRoomPath).toEqual(portraitRoomPath);
    expect(shortRoomPath).toEqual(portraitRoomPath);
  });
});
