import type { GamePhase, ServerSnapshot } from '@monkeys-law/shared';
import { cloneElement, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const effectHarness = vi.hoisted(() => {
  interface EffectSlot {
    deps: readonly unknown[] | undefined;
    cleanup: (() => void) | undefined;
  }
  const slots: EffectSlot[] = [];
  const pending: Array<{
    readonly index: number;
    readonly effect: () => void | (() => void);
    readonly deps: readonly unknown[] | undefined;
  }> = [];
  let cursor = 0;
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
      slots.length = 0;
      pending.length = 0;
      cursor = 0;
      active = true;
    },
    beginRender() {
      cursor = 0;
    },
    recordEffect(effect: () => void | (() => void), deps?: readonly unknown[]) {
      if (!active) return;
      const index = cursor++;
      const prev = slots[index];
      if (!prev || deps === undefined || depsChanged(prev.deps, deps)) {
        pending.push({ index, effect, deps });
      }
    },
    flushCommit() {
      const batch = pending.splice(0, pending.length);
      for (const item of batch) {
        slots[item.index]?.cleanup?.();
        const cleanup = item.effect();
        slots[item.index] = {
          deps: item.deps,
          cleanup: typeof cleanup === 'function' ? cleanup : undefined,
        };
      }
    },
    endSession() {
      for (const slot of slots) slot.cleanup?.();
      slots.length = 0;
      pending.length = 0;
      cursor = 0;
      active = false;
    },
  };
});

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => {
      effectHarness.recordEffect(effect, deps);
      return actual.useEffect(effect, deps);
    },
  };
});

import { getMessages } from '../i18n/index.js';
import type { ArenaRenderer } from '../render/arenaRenderer.js';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  GRAPHICS_SETTINGS_STORAGE_KEY,
  readStoredGraphicsSettings,
  writeStoredGraphicsSettings,
} from '../render/graphicsSettings.js';
import {
  GameTransport,
  getStoredReconnectToken,
  setStoredReconnectToken,
} from '../transport/GameTransport.js';
import type { WebSocketLike } from '../transport/GameTransport.js';
import { CampaignOutcomeModal } from '../ui/CampaignOutcomeModal.js';
import { LobbyOverlay } from '../ui/LobbyOverlay.js';
import { MatchAwardsModal } from '../ui/MatchAwardsModal.js';
import { MatchMenuModal, requiresLeaveConfirmation } from '../ui/MatchMenuModal.js';
import { PhaseBanners } from '../ui/PhaseBanners.js';
import { StartScreen } from '../ui/StartScreen.js';
import { MatchMenuOverlay, isBlockingMatchModalPhase } from '../ui/app/MatchMenuOverlay.js';
import { handleIncomingSnapshot } from '../ui/app/snapshotEventHandler.js';
import { resetRoomSessionState } from '../ui/app/transportCallbacks.js';
import type { RoomSessionResetDeps, TransportCallbackDeps } from '../ui/app/transportCallbacks.js';
import { useGraphicsSettings } from '../ui/app/useGraphicsSettings.js';
import { shouldOpenMatchMenuOnEscape, useMatchMenuEscape } from '../ui/app/useMatchMenuEscape.js';
import {
  SOLO_BACKGROUND_AUTO_PAUSE_MS,
  computeSoloMenuPaused,
  shouldAutoOpenSoloMatchMenuOnReturn,
  useSoloPauseSync,
} from '../ui/app/useSoloPauseSync.js';
import { BossHealthBar } from '../ui/banners/BossHealthBar.js';
import { BottomUtilityRail } from '../ui/banners/BottomUtilityRail.js';
import { CombatAlertOverlays } from '../ui/banners/CombatAlertOverlays.js';
import { HeroDockCard } from '../ui/banners/HeroDockCard.js';
import { PhaseTransitionOverlays } from '../ui/banners/PhaseTransitionOverlays.js';
import { PveObjectiveHud } from '../ui/banners/PveObjectiveHud.js';
import { GraphicsSettingsPanel } from '../ui/shared/GraphicsSettingsPanel.js';
import {
  LazyModalErrorCard,
  LazyModalLoadingFallback,
} from '../ui/shared/LazyModalErrorBoundary.js';
import { ModalEscapeStack, globalModalEscapeStack } from '../ui/shared/modalStack.js';
import { makePlayer, makeSnapshot } from './helpers/snapshotFixtures.js';
import {
  MemoryStorage,
  captureElementTree,
  findElements,
  makeRoomState,
  renderWithLocale,
} from './uiTestUtils.js';

const ALL_NON_LOBBY_PHASES: readonly GamePhase[] = [
  'STORY_BRIEFING',
  'ROUND_INTRO',
  'ROUND_ACTIVE',
  'ROUND_END',
  'WAVE_CLEAR',
  'CHAPTER_COMPLETE',
  'WISH_PHASE',
  'COMPILING',
  'CARD_REVEAL',
  'MATCH_AWARDS',
  'CAMPAIGN_VICTORY',
  'CAMPAIGN_DEFEAT',
];

class FakeSocket implements WebSocketLike {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  readonly sent: string[] = [];

  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(code = 1000, reason = ''): void {
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }

  emitClose(code: number, reason: string): void {
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }
}

describe('Match exit menu, Escape coordination, graphics settings UI, and HUD memoization', () => {
  afterEach(() => {
    effectHarness.endSession();
    globalModalEscapeStack.clear();
    vi.unstubAllGlobals();
  });

  it('GameTransport.abortMatch sends ABORT_MATCH and terminal disconnects clear stored reconnect tokens', () => {
    const storage = new MemoryStorage();
    setStoredReconnectToken('ROOM9', 'tok_stale_9', storage);
    const sockets: FakeSocket[] = [];
    const onTerminalDisconnect = vi.fn();
    const transport = new GameTransport(
      { onTerminalDisconnect },
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage,
        createWebSocket: () => {
          const ws = new FakeSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'HostHero', roomCode: 'ROOM9' });
    sockets[0]!.open();
    sockets[0]!.sent.length = 0;

    expect(transport.abortMatch()).toBe(true);
    expect(sockets[0]!.sent.map((raw) => JSON.parse(raw) as unknown)).toEqual([
      { type: 'ABORT_MATCH' },
    ]);

    // Terminal disconnect (4001 room_closed / replaced) must wipe stored reconnect token
    expect(getStoredReconnectToken('ROOM9', storage)).toBe('tok_stale_9');
    sockets[0]!.emitClose(4001, 'replaced');
    expect(onTerminalDisconnect).toHaveBeenCalledTimes(1);
    expect(getStoredReconnectToken('ROOM9', storage)).toBeNull();
    expect(transport.getSessionInfo().reconnectToken).toBeNull();
  });

  it('Escape opens MatchMenuModal in every non-lobby phase without colliding with Codex or other top modals', () => {
    for (const phase of ALL_NON_LOBBY_PHASES) {
      expect(
        shouldOpenMatchMenuOnEscape(
          { key: 'Escape', defaultPrevented: false, repeat: false },
          {
            isInRoom: true,
            activePhase: phase,
            matchMenuOpen: false,
            hasOpenEscapeModal: false,
          },
        ),
      ).toBe(true);
    }

    // Blocked in lobby, outside room, when already open, when repeat/defaultPrevented, or when sub-modal is open
    expect(
      shouldOpenMatchMenuOnEscape(
        { key: 'Escape' },
        {
          isInRoom: true,
          activePhase: 'LOBBY_WARMUP',
          matchMenuOpen: false,
          hasOpenEscapeModal: false,
        },
      ),
    ).toBe(false);
    expect(
      shouldOpenMatchMenuOnEscape(
        { key: 'Escape' },
        {
          isInRoom: false,
          activePhase: 'ROUND_ACTIVE',
          matchMenuOpen: false,
          hasOpenEscapeModal: false,
        },
      ),
    ).toBe(false);
    expect(
      shouldOpenMatchMenuOnEscape(
        { key: 'Escape', defaultPrevented: true },
        {
          isInRoom: true,
          activePhase: 'ROUND_ACTIVE',
          matchMenuOpen: false,
          hasOpenEscapeModal: false,
        },
      ),
    ).toBe(false);
    expect(
      shouldOpenMatchMenuOnEscape(
        { key: 'Escape' },
        {
          isInRoom: true,
          activePhase: 'ROUND_ACTIVE',
          matchMenuOpen: false,
          hasOpenEscapeModal: true,
        },
      ),
    ).toBe(false);

    // Coordinate with ModalEscapeStack: pressing Escape while Codex is open closes Codex only
    const stack = new ModalEscapeStack();
    let codexOpen = true;
    let matchMenuOpen = false;
    const unregCodex = stack.register('top', () => {
      codexOpen = false;
    });

    const firstShouldOpenMenu = shouldOpenMatchMenuOnEscape(
      { key: 'Escape' },
      {
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        matchMenuOpen,
        hasOpenEscapeModal: stack.hasAny(),
      },
    );
    expect(firstShouldOpenMenu).toBe(false);
    expect(stack.handleEscape()).toBe(true);
    expect(codexOpen).toBe(false);
    expect(matchMenuOpen).toBe(false);
    unregCodex();

    // Next Escape with empty stack opens MatchMenuModal
    expect(
      shouldOpenMatchMenuOnEscape(
        { key: 'Escape' },
        {
          isInRoom: true,
          activePhase: 'ROUND_ACTIVE',
          matchMenuOpen,
          hasOpenEscapeModal: stack.hasAny(),
        },
      ),
    ).toBe(true);
    matchMenuOpen = true;
    const unregMenu = stack.register('top', () => {
      matchMenuOpen = false;
    });

    // Subsequent Escape closes MatchMenuModal
    expect(stack.handleEscape()).toBe(true);
    expect(matchMenuOpen).toBe(false);
    unregMenu();
  });

  it('MatchMenuModal separates Host ABORT_MATCH from Guest/Spectator LEAVE_ROOM and enforces 2-click mid-fight leave confirm', () => {
    const onClose = vi.fn();
    const onAbortMatch = vi.fn();
    const onLeaveRoom = vi.fn();
    const baseProps = {
      roomCode: 'EXIT1',
      activePhase: 'ROUND_ACTIVE' as GamePhase,
      onClose,
      onAbortMatch,
      onLeaveRoom,
      cameraMode: 'auto' as const,
      onChangeCameraMode: () => {},
      muted: false,
      musicMuted: false,
      onToggleMute: () => {},
      onToggleMusic: () => {},
      graphicsSettings: { ...DEFAULT_GRAPHICS_SETTINGS },
      autoEffectiveTier: 'medium' as const,
      detectedHardwareTier: 'high' as const,
      onChangeGraphicsSettings: () => {},
    };

    // Host sees Return to Lobby + Leave Match + Resume
    const hostTree = captureElementTree('en', () =>
      createElement(MatchMenuModal, { ...baseProps, isHost: true }),
    );
    const returnLobbyBtn = findElements(
      hostTree,
      (el) => el.props['data-testid'] === 'match-menu-return-lobby',
    )[0];
    expect(returnLobbyBtn).toBeDefined();
    (returnLobbyBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onAbortMatch).toHaveBeenCalledTimes(1);

    // Guest / Spectator does NOT see Return to Lobby, but DOES see Leave Match
    const guestHtml = renderWithLocale(
      'zh-CN',
      createElement(MatchMenuModal, { ...baseProps, isHost: false }),
    );
    expect(guestHtml).not.toContain('data-testid="match-menu-return-lobby"');
    expect(guestHtml).toContain('data-testid="match-menu-leave"');
    expect(guestHtml).toContain(getMessages('zh-CN').matchMenu.title);
    expect(guestHtml).toContain(getMessages('zh-CN').graphics.sectionTitle);

    // Mid-fight phases require 2-click confirmation; end-of-match phases exit directly
    expect(requiresLeaveConfirmation('ROUND_ACTIVE')).toBe(true);
    expect(requiresLeaveConfirmation('ROUND_INTRO')).toBe(true);
    expect(requiresLeaveConfirmation('MATCH_AWARDS')).toBe(false);
    expect(requiresLeaveConfirmation('CAMPAIGN_VICTORY')).toBe(false);

    const awardsMenuTree = captureElementTree('en', () =>
      createElement(MatchMenuModal, {
        ...baseProps,
        activePhase: 'MATCH_AWARDS',
        isHost: false,
      }),
    );
    const directLeaveBtn = findElements(
      awardsMenuTree,
      (el) => el.props['data-testid'] === 'match-menu-leave',
    )[0];
    (directLeaveBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onLeaveRoom).toHaveBeenCalledTimes(1);
  });

  it('renders persistent z-[48] menu trigger over blocking modals and direct Leave Room button for guests on Awards & Outcome modals', () => {
    const onOpenMatchMenu = vi.fn();
    const blockingPhases: readonly GamePhase[] = [
      'STORY_BRIEFING',
      'CHAPTER_COMPLETE',
      'WISH_PHASE',
      'COMPILING',
      'CARD_REVEAL',
      'MATCH_AWARDS',
      'CAMPAIGN_VICTORY',
      'CAMPAIGN_DEFEAT',
    ];
    for (const phase of blockingPhases) {
      expect(isBlockingMatchModalPhase(phase)).toBe(true);
    }
    expect(isBlockingMatchModalPhase('LOBBY_WARMUP')).toBe(false);
    expect(isBlockingMatchModalPhase('ROUND_ACTIVE')).toBe(false);

    const wishOverlayHtml = renderWithLocale(
      'en',
      createElement(MatchMenuOverlay, {
        roomCode: 'WISH1',
        activePhase: 'WISH_PHASE',
        isHost: false,
        matchMenuOpen: false,
        onOpenMatchMenu,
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
        autoEffectiveTier: 'high',
        detectedHardwareTier: 'high',
        onChangeGraphicsSettings: () => {},
      }),
    );
    expect(wishOverlayHtml).toContain('data-testid="floating-match-menu-trigger"');
    expect(wishOverlayHtml).toContain('z-[48]');

    const railTree = captureElementTree('en', () =>
      createElement(BottomUtilityRail, {
        isLobbyPhase: false,
        controlsOpen: false,
        onToggleControls: () => {},
        isSpectatorQueued: true,
        cameraMode: 'auto',
        muted: false,
        musicMuted: false,
        onToggleMute: () => {},
        onToggleMusic: () => {},
        onOpenMatchMenu,
      }),
    );
    const hudMenuBtn = findElements(
      railTree,
      (el) => el.props['data-testid'] === 'hud-match-menu-btn',
    )[0];
    expect(hudMenuBtn).toBeDefined();
    (
      hudMenuBtn?.props['onClick'] as
        | ((ev: { currentTarget: { blur(): void } }) => void)
        | undefined
    )?.({ currentTarget: { blur: () => {} } });
    expect(onOpenMatchMenu).toHaveBeenCalledTimes(1);

    // Non-host guest sees direct Leave Room button on MatchAwardsModal & CampaignOutcomeModal
    const onGuestLeaveAwards = vi.fn();
    const room = makeRoomState({ phase: 'MATCH_AWARDS' });
    const awardsTree = captureElementTree('en', () =>
      createElement(MatchAwardsModal, {
        roomId: room.roomId,
        matchId: room.matchId,
        timeLeftSec: 12,
        players: room.players,
        awards: [],
        activeRules: [],
        isHost: false,
        onSaveDeck: async () => ({
          deckId: 'd1',
          sharePath: '/?deck=d1',
          preview: {
            schemaVersion: 1 as const,
            deckId: 'd1',
            createdAt: '2026-11-27T00:00:00.000Z',
            rules: [],
          },
        }),
        onPlayAgain: () => {},
        onLeaveRoom: onGuestLeaveAwards,
      }),
    );
    const awardsLeaveBtn = findElements(
      awardsTree,
      (el) => el.props['data-testid'] === 'awards-leave-room',
    )[0];
    expect(awardsLeaveBtn).toBeDefined();
    (awardsLeaveBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onGuestLeaveAwards).toHaveBeenCalledTimes(1);

    const onGuestLeaveOutcome = vi.fn();
    const outcomeTree = captureElementTree('en', () =>
      createElement(CampaignOutcomeModal, {
        phase: 'CAMPAIGN_VICTORY',
        timeLeftSec: 15,
        players: room.players,
        awards: [],
        isHost: false,
        canRetryChapter: false,
        onPlayAgain: () => {},
        onLeaveRoom: onGuestLeaveOutcome,
      }),
    );
    const outcomeLeaveBtn = findElements(
      outcomeTree,
      (el) => el.props['data-testid'] === 'outcome-leave-room',
    )[0];
    expect(outcomeLeaveBtn).toBeDefined();
    (outcomeLeaveBtn?.props['onClick'] as (() => void) | undefined)?.();
    expect(onGuestLeaveOutcome).toHaveBeenCalledTimes(1);
  });

  it('persists graphics settings presets & toggles cleanly and exposes StartScreen toolbar trigger', () => {
    const storage = new MemoryStorage();
    let current = readStoredGraphicsSettings(storage);
    expect(current).toEqual(DEFAULT_GRAPHICS_SETTINGS);

    const handleChange = (next: typeof DEFAULT_GRAPHICS_SETTINGS) => {
      current = next;
      writeStoredGraphicsSettings(next, storage);
    };

    const panelTree = captureElementTree('en', () =>
      createElement(GraphicsSettingsPanel, {
        settings: current,
        autoEffectiveTier: 'medium',
        detectedHardwareTier: 'medium',
        onChangeSettings: handleChange,
      }),
    );
    const medBtn = findElements(
      panelTree,
      (el) => el.props['data-graphics-preset'] === 'medium',
    )[0];
    expect(medBtn).toBeDefined();
    (medBtn?.props['onClick'] as ((ev: { currentTarget: { blur(): void } }) => void) | undefined)?.(
      { currentTarget: { blur: () => {} } },
    );
    expect(current.preset).toBe('medium');

    const switches = findElements(panelTree, (el) => el.props['role'] === 'switch');
    expect(switches).toHaveLength(6);
    const fpsSwitch = switches[4];
    (
      fpsSwitch?.props['onClick'] as ((ev: { currentTarget: { blur(): void } }) => void) | undefined
    )?.({ currentTarget: { blur: () => {} } });
    expect(storage.getItem(GRAPHICS_SETTINGS_STORAGE_KEY)).toBeTruthy();
    const reloaded = readStoredGraphicsSettings(storage);
    expect(reloaded.showFps).toBe(true);
    expect(reloaded.showPacketLoss).toBe(true);

    const lossSwitch = switches[5];
    (
      lossSwitch?.props['onClick'] as
        | ((ev: { currentTarget: { blur(): void } }) => void)
        | undefined
    )?.({ currentTarget: { blur: () => {} } });
    expect(readStoredGraphicsSettings(storage).showPacketLoss).toBe(false);

    const startHtml = renderWithLocale(
      'en',
      createElement(StartScreen, {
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
        completedChaptersCount: 0,
        totalChaptersCount: 8,
        canOpenServerProviders: false,
        onOpenServerProviders: () => {},
        cameraMode: 'auto',
        onCycleCameraMode: () => {},
        muted: false,
        musicMuted: false,
        onToggleMute: () => {},
        onToggleMusic: () => {},
        graphicsSettings: reloaded,
        autoEffectiveTier: 'medium',
        detectedHardwareTier: 'medium',
        onChangeGraphicsSettings: handleChange,
      }),
    );
    expect(startHtml).toContain('data-testid="start-display-settings-btn"');
  });

  it('suppresses 10Hz LOBBY_WARMUP snapshot updates, wraps HUD components in React.memo, and keeps HeroDockCard damage key stable', () => {
    // 1. Snapshot handler skips 10Hz LOBBY_WARMUP churn after initial snapshot
    let currentHud: ServerSnapshot | null = null;
    const setHudSnapshot = vi.fn(
      (updater: (prev: ServerSnapshot | null) => ServerSnapshot | null) => {
        currentHud = updater(currentHud);
      },
    );
    const deps = {
      refs: {
        localPlayerIdRef: { current: 'p1' },
        latestLocalPlayerRef: { current: null },
        sampledLocalPlayerRef: { current: null },
        lastSensoryFrameRef: { current: null },
        lastCountdownSecRef: { current: null },
        pendingDeckConfigRef: { current: null },
        lastNarrationKeyRef: { current: null },
        currentPhaseRef: { current: 'LOBBY_WARMUP' as const },
        isPveModeRef: { current: false },
        rendererRef: { current: null },
        localeRef: { current: 'en' as const },
        messagesRef: { current: getMessages('en') },
      },
      sfx: { play: vi.fn(), playAnnouncer: vi.fn() },
      interpolator: { push: vi.fn() },
      mergeServerPveProgress: vi.fn(),
      pushToast: vi.fn(),
      setRevealCards: vi.fn(),
      setHudSnapshot,
    } as unknown as TransportCallbackDeps;

    const lobbyTick3 = makeSnapshot({
      tick: 3,
      phase: 'LOBBY_WARMUP',
      players: [makePlayer({ id: 'p1' })],
    });
    const lobbyTick6Idle = makeSnapshot({
      tick: 6,
      phase: 'LOBBY_WARMUP',
      players: [makePlayer({ id: 'p1', x: 50 })],
    });
    const lobbyTick7Dmg = makeSnapshot({
      tick: 7,
      phase: 'LOBBY_WARMUP',
      players: [makePlayer({ id: 'p1', damagePct: 48, comboCount: 2 })],
    });
    const lobbyTick8Weapon = makeSnapshot({
      tick: 8,
      phase: 'LOBBY_WARMUP',
      players: [
        makePlayer({ id: 'p1', damagePct: 48, comboCount: 2, heldItem: 'hammer', heldItemUses: 3 }),
      ],
    });
    const lobbyTick9Ult = makeSnapshot({
      tick: 9,
      phase: 'LOBBY_WARMUP',
      players: [
        makePlayer({
          id: 'p1',
          damagePct: 48,
          comboCount: 2,
          heldItem: 'hammer',
          heldItemUses: 3,
          ultimateCharge: 65,
        }),
      ],
    });
    const lobbyTick10CdStart = makeSnapshot({
      tick: 10,
      phase: 'LOBBY_WARMUP',
      players: [
        makePlayer({
          id: 'p1',
          damagePct: 48,
          comboCount: 2,
          heldItem: 'hammer',
          heldItemUses: 3,
          ultimateCharge: 65,
          abilityCooldownRatio: 0.85,
        }),
      ],
    });
    const lobbyTick11CdSmall = makeSnapshot({
      tick: 11,
      phase: 'LOBBY_WARMUP',
      players: [
        makePlayer({
          id: 'p1',
          damagePct: 48,
          comboCount: 2,
          heldItem: 'hammer',
          heldItemUses: 3,
          ultimateCharge: 65,
          abilityCooldownRatio: 0.82,
        }),
      ],
    });
    const lobbyTick12CdQuantized = makeSnapshot({
      tick: 12,
      phase: 'LOBBY_WARMUP',
      players: [
        makePlayer({
          id: 'p1',
          damagePct: 48,
          comboCount: 2,
          heldItem: 'hammer',
          heldItemUses: 3,
          ultimateCharge: 65,
          abilityCooldownRatio: 0.5,
        }),
      ],
    });
    const lobbyTick13TeamSwitch = makeSnapshot({
      tick: 13,
      phase: 'LOBBY_WARMUP',
      players: [
        makePlayer({
          id: 'p1',
          damagePct: 48,
          comboCount: 2,
          heldItem: 'hammer',
          heldItemUses: 3,
          ultimateCharge: 65,
          abilityCooldownRatio: 0.5,
          team: 'heroes',
          role: 'hero',
        }),
      ],
    });
    const lobbyTick14RoleSwitch = makeSnapshot({
      tick: 14,
      phase: 'LOBBY_WARMUP',
      players: [
        makePlayer({
          id: 'p1',
          damagePct: 48,
          comboCount: 2,
          heldItem: 'hammer',
          heldItemUses: 3,
          ultimateCharge: 65,
          abilityCooldownRatio: 0.5,
          team: 'heroes',
          role: 'ally',
        }),
      ],
    });
    const combatTick15 = makeSnapshot({
      tick: 15,
      phase: 'ROUND_ACTIVE',
      players: [makePlayer({ id: 'p1' })],
    });

    handleIncomingSnapshot(deps, lobbyTick3);
    expect(currentHud).toBe(lobbyTick3);
    // Idle movement in lobby produces 0 state changes
    handleIncomingSnapshot(deps, lobbyTick6Idle);
    expect(currentHud).toBe(lobbyTick3);
    // Active warm-up sparring updates HeroDockCard live (damage/combo, weapon, ult, cooldowns)
    handleIncomingSnapshot(deps, lobbyTick7Dmg);
    expect(currentHud).toBe(lobbyTick7Dmg);
    handleIncomingSnapshot(deps, lobbyTick8Weapon);
    expect(currentHud).toBe(lobbyTick8Weapon);
    handleIncomingSnapshot(deps, lobbyTick9Ult);
    expect(currentHud).toBe(lobbyTick9Ult);
    handleIncomingSnapshot(deps, lobbyTick10CdStart);
    expect(currentHud).toBe(lobbyTick10CdStart);
    handleIncomingSnapshot(deps, lobbyTick11CdSmall);
    expect(currentHud).toBe(lobbyTick10CdStart);
    handleIncomingSnapshot(deps, lobbyTick12CdQuantized);
    expect(currentHud).toBe(lobbyTick12CdQuantized);
    // PvP <-> PvE mode switch updating team/role in idle LOBBY_WARMUP immediately refreshes HeroDockCard
    handleIncomingSnapshot(deps, lobbyTick13TeamSwitch);
    expect(currentHud).toBe(lobbyTick13TeamSwitch);
    handleIncomingSnapshot(deps, lobbyTick14RoleSwitch);
    expect(currentHud).toBe(lobbyTick14RoleSwitch);
    handleIncomingSnapshot(deps, combatTick15);
    expect(currentHud).toBe(combatTick15);

    // 2. React.memo wrappers on LobbyOverlay, CombatAlertOverlays, PhaseTransitionOverlays, BossHealthBar, PveObjectiveHud
    const memoSymbol = Symbol.for('react.memo');
    for (const comp of [
      LobbyOverlay,
      CombatAlertOverlays,
      PhaseTransitionOverlays,
      BossHealthBar,
      PveObjectiveHud,
    ]) {
      expect((comp as unknown as { $$typeof?: symbol }).$$typeof).toBe(memoSymbol);
    }

    // 3. HeroDockCard uses stable key `p.id` across damage changes (no unmount/remount DOM thrashing)
    const dmg0Tree = captureElementTree('en', () =>
      createElement(HeroDockCard, {
        player: makePlayer({ id: 'p1', damagePct: 0 }),
        resolvedLocalId: 'p1',
        isPveActive: false,
        topScore: 0,
        maxStocks: 3,
      }),
    );
    const dmg42Tree = captureElementTree('en', () =>
      createElement(HeroDockCard, {
        player: makePlayer({ id: 'p1', damagePct: 42 }),
        resolvedLocalId: 'p1',
        isPveActive: false,
        topScore: 0,
        maxStocks: 3,
      }),
    );
    const dmg0El = findElements(dmg0Tree, (el) => el.key === 'p1')[0];
    const dmg42El = findElements(dmg42Tree, (el) => el.key === 'p1')[0];
    expect(dmg0El).toBeDefined();
    expect(dmg42El).toBeDefined();
    expect(findElements(dmg42Tree, (el) => el.key === 'p1:42')).toHaveLength(0);

    // 4. PhaseBanners hides timer shield during untimed PvP ROUND_ACTIVE and passes integer ceil seconds during intermissions
    const banners = createElement(PhaseBanners, {
      phase: 'ROUND_ACTIVE',
      phaseTimeLeftSec: 41.2,
      round: 1,
      totalRounds: 5,
      shrinkWarning: false,
      localPlayer: makePlayer({ id: 'p1' }),
      localPlayerId: 'p1',
      players: [makePlayer({ id: 'p1' })],
      packedPlayers: [makePlayer({ id: 'p1' })],
      wishSlots: [],
      toasts: [],
      connectionState: 'connected',
      errorBanner: null,
      muted: false,
      musicMuted: false,
      onToggleMute: () => {},
      onToggleMusic: () => {},
      onDismissError: () => {},
      onOpenMatchMenu: () => {},
    });
    const bannersHtml = renderWithLocale('en', banners);
    expect(bannersHtml).not.toContain('data-testid="pvp-timer-shield"');
    expect(bannersHtml).toContain('data-testid="hud-match-menu-btn"');
    const introBannersHtml = renderWithLocale(
      'en',
      cloneElement(banners, { phase: 'ROUND_INTRO' }),
    );
    expect(introBannersHtml).toContain('data-testid="pvp-timer-shield"');
    expect(introBannersHtml).toContain('42s');
    for (const phase of ['STORY_BRIEFING', 'CAMPAIGN_DEFEAT'] as const) {
      expect(renderWithLocale('en', cloneElement(banners, { phase }))).not.toContain(
        'hud-match-menu-btn',
      );
    }
  });

  it('mounts useGraphicsSettings, useMatchMenuEscape (textarea blur & Codex Escape stack), and resetRoomSessionState clearing matchMenuOpen', () => {
    // 1. Mount useGraphicsSettings with storage + rendererRef sync + governor reset on returning to auto
    const storage = new MemoryStorage();
    const keydownListeners = new Set<(ev: KeyboardEvent) => void>();
    const fakeWindow = {
      localStorage: storage,
      addEventListener: vi.fn((type: string, fn: (ev: KeyboardEvent) => void) => {
        if (type === 'keydown') keydownListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: (ev: KeyboardEvent) => void) => {
        if (type === 'keydown') keydownListeners.delete(fn);
      }),
    };
    class FakeHTMLElement {
      blur = vi.fn();
    }
    const focusedTextarea = new FakeHTMLElement();
    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('HTMLElement', FakeHTMLElement);
    vi.stubGlobal('document', { activeElement: focusedTextarea });

    const setGraphicsProfile = vi.fn();
    const setCurrentFps = vi.fn();
    const setPacketLossPct = vi.fn();
    const rendererRef = {
      current: { setGraphicsProfile, setCurrentFps, setPacketLossPct } as unknown as ArenaRenderer,
    };

    let graphicsHook!: ReturnType<typeof useGraphicsSettings>;
    effectHarness.beginSession();
    function GraphicsHarness() {
      effectHarness.beginRender();
      graphicsHook = useGraphicsSettings(rendererRef);
      return null;
    }
    renderToStaticMarkup(createElement(GraphicsHarness));
    effectHarness.flushCommit();

    expect(setGraphicsProfile).toHaveBeenCalledTimes(1);
    expect(setCurrentFps).toHaveBeenCalledWith(null);
    expect(setPacketLossPct).not.toHaveBeenCalled();

    const resetGovernorSpy = vi.spyOn(graphicsHook.fpsGovernor, 'reset');
    graphicsHook.handleChangeGraphicsSettings({
      ...DEFAULT_GRAPHICS_SETTINGS,
      preset: 'low',
      showFps: true,
      showPacketLoss: true,
    });
    expect(readStoredGraphicsSettings(storage)).toEqual({
      ...DEFAULT_GRAPHICS_SETTINGS,
      preset: 'low',
      showFps: true,
      showPacketLoss: true,
    });
    expect(graphicsHook.resolvedGraphicsProfileRef.current.tier).toBe('low');
    expect(setGraphicsProfile).toHaveBeenLastCalledWith(
      expect.objectContaining({ tier: 'low', showFps: true, showPacketLoss: true }),
    );

    graphicsHook.handleChangeGraphicsSettings({
      ...DEFAULT_GRAPHICS_SETTINGS,
      preset: 'auto',
      showFps: false,
      showPacketLoss: false,
    });
    expect(resetGovernorSpy).toHaveBeenCalledTimes(1);
    expect(setCurrentFps).toHaveBeenLastCalledWith(null);
    expect(setPacketLossPct).toHaveBeenLastCalledWith(null);

    graphicsHook.handleAutoTierChanged('medium');
    graphicsHook.handleChangeGraphicsSettings({
      ...DEFAULT_GRAPHICS_SETTINGS,
      preset: 'auto',
      showFps: true,
    });
    expect(graphicsHook.resolvedGraphicsProfileRef.current.tier).toBe('medium');
    effectHarness.endSession();

    // 2. Mount useMatchMenuEscape: Escape blurs focused <textarea>, opens menu, and yields to Codex on globalModalEscapeStack
    const setMatchMenuOpen = vi.fn();
    let escapeProps: Parameters<typeof useMatchMenuEscape>[0] = {
      isInRoom: true,
      activePhase: 'WISH_PHASE',
      matchMenuOpen: false,
      setMatchMenuOpen,
    };
    effectHarness.beginSession();
    function EscapeHarness() {
      effectHarness.beginRender();
      useMatchMenuEscape(escapeProps);
      return null;
    }
    renderToStaticMarkup(createElement(EscapeHarness));
    effectHarness.flushCommit();
    expect(keydownListeners.size).toBe(1);

    const dispatchEscape = () => {
      let defaultPrevented = false;
      const ev = {
        key: 'Escape',
        repeat: false,
        get defaultPrevented() {
          return defaultPrevented;
        },
        preventDefault: vi.fn(() => {
          defaultPrevented = true;
        }),
      } as unknown as KeyboardEvent;
      for (const listener of Array.from(keydownListeners)) {
        listener(ev);
      }
      return ev;
    };

    // Focused <textarea> during WISH_PHASE -> blurs textarea, preventsDefault, opens MatchMenuModal
    const firstEv = dispatchEscape();
    expect(firstEv.preventDefault).toHaveBeenCalledTimes(1);
    expect(focusedTextarea.blur).toHaveBeenCalledTimes(1);
    expect(setMatchMenuOpen).toHaveBeenCalledWith(true);

    // When Codex is registered on globalModalEscapeStack -> Escape closes Codex only and never re-opens MatchMenuModal
    setMatchMenuOpen.mockClear();
    focusedTextarea.blur.mockClear();
    const closeCodex = vi.fn();
    const unregCodex = globalModalEscapeStack.register('top', closeCodex);
    dispatchEscape();
    expect(closeCodex).toHaveBeenCalledTimes(1);
    expect(setMatchMenuOpen).not.toHaveBeenCalled();
    expect(focusedTextarea.blur).not.toHaveBeenCalled();
    unregCodex();

    // Returning to LOBBY_WARMUP while menu is open automatically closes matchMenuOpen
    escapeProps = {
      isInRoom: true,
      activePhase: 'LOBBY_WARMUP',
      matchMenuOpen: true,
      setMatchMenuOpen,
    };
    renderToStaticMarkup(createElement(EscapeHarness));
    effectHarness.flushCommit();
    expect(setMatchMenuOpen).toHaveBeenCalledWith(false);
    effectHarness.endSession();
    expect(keydownListeners.size).toBe(0);

    // 3. resetRoomSessionState clears matchMenuOpen alongside room/HUD/audio/interpolator state
    const resetMatchMenu = vi.fn();
    const resetRoomState = vi.fn();
    const resetHudSnapshot = vi.fn();
    const resetInterpolator = vi.fn();
    const stopNarration = vi.fn();
    const setBgm = vi.fn();
    const clearListener = vi.fn();
    const clearEffects = vi.fn();
    const resetDeps: RoomSessionResetDeps = {
      refs: {
        localPlayerIdRef: { current: 'p1' },
        latestLocalPlayerRef: { current: makePlayer({ id: 'p1' }) },
        sampledLocalPlayerRef: { current: makePlayer({ id: 'p1' }) },
        lastSensoryFrameRef: {
          current: { snapshot: makeSnapshot({ tick: 42 }), localPlayer: null },
        },
        lastCountdownSecRef: { current: 3 },
        pendingDeckConfigRef: { current: { pureDeckReplay: true } },
        lastNarrationKeyRef: { current: 'ch1' },
        currentPhaseRef: { current: 'ROUND_ACTIVE' },
        isPveModeRef: { current: true },
        rendererRef: { current: { clearEffects } as unknown as ArenaRenderer },
        localeRef: { current: 'en' },
        messagesRef: { current: getMessages('en') },
      },
      sfx: {
        stopStoryNarration: stopNarration,
        setBgmForPhase: setBgm,
        clearListenerPosition: clearListener,
      },
      interpolator: { reset: resetInterpolator },
      setLocalPlayerId: vi.fn(),
      setRoomState: resetRoomState,
      setHudSnapshot: resetHudSnapshot,
      setWishSlotsOverride: vi.fn(),
      setRevealCards: vi.fn(),
      setEvictedRules: vi.fn(),
      setByokOpen: vi.fn(),
      setCodexOpen: vi.fn(),
      setLobbyDrawerOpen: vi.fn(),
      setMatchMenuOpen: resetMatchMenu,
    };

    resetRoomSessionState(resetDeps, { clearBgm: true });
    expect(resetMatchMenu).toHaveBeenCalledWith(false);
    expect(resetRoomState).toHaveBeenCalledWith(null);
    expect(resetHudSnapshot).toHaveBeenCalledWith(null);
    expect(resetInterpolator).toHaveBeenCalledTimes(1);
    expect(stopNarration).toHaveBeenCalledTimes(1);
    expect(setBgm).toHaveBeenCalledWith(null, false);
    expect(clearListener).toHaveBeenCalledTimes(1);
    expect(clearEffects).toHaveBeenCalledTimes(1);
    expect(resetDeps.refs.currentPhaseRef.current).toBe('LOBBY_WARMUP');
  });

  it('syncs transport.setSoloMenuPaused and auto-opens MatchMenuModal after >3s hidden in offline Solo combat', () => {
    // Pure contract checks
    expect(computeSoloMenuPaused(true, true, 'ROUND_ACTIVE')).toBe(true);
    expect(computeSoloMenuPaused(true, true, 'LOBBY_WARMUP')).toBe(false);
    expect(computeSoloMenuPaused(true, false, 'ROUND_ACTIVE')).toBe(false);
    expect(computeSoloMenuPaused(false, true, 'ROUND_ACTIVE')).toBe(false);

    for (const activePhase of ['ROUND_INTRO', 'ROUND_ACTIVE', 'WAVE_CLEAR', 'ROUND_END'] as const) {
      expect(
        shouldAutoOpenSoloMatchMenuOnReturn({
          isLocalSolo: true,
          isInRoom: true,
          activePhase,
          matchMenuOpen: false,
          hasOpenEscapeModal: false,
          hiddenDurationMs: SOLO_BACKGROUND_AUTO_PAUSE_MS + 1,
        }),
      ).toBe(true);
    }

    // Never auto-open at <= 3000ms, in LOBBY_WARMUP, in blocking modal phases, with open Escape modal, or online
    expect(
      shouldAutoOpenSoloMatchMenuOnReturn({
        isLocalSolo: true,
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        matchMenuOpen: false,
        hasOpenEscapeModal: false,
        hiddenDurationMs: SOLO_BACKGROUND_AUTO_PAUSE_MS,
      }),
    ).toBe(false);
    expect(
      shouldAutoOpenSoloMatchMenuOnReturn({
        isLocalSolo: true,
        isInRoom: true,
        activePhase: 'LOBBY_WARMUP',
        matchMenuOpen: false,
        hasOpenEscapeModal: false,
        hiddenDurationMs: 10_000,
      }),
    ).toBe(false);
    expect(
      shouldAutoOpenSoloMatchMenuOnReturn({
        isLocalSolo: true,
        isInRoom: true,
        activePhase: 'WISH_PHASE',
        matchMenuOpen: false,
        hasOpenEscapeModal: false,
        hiddenDurationMs: 10_000,
      }),
    ).toBe(false);
    expect(
      shouldAutoOpenSoloMatchMenuOnReturn({
        isLocalSolo: true,
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        matchMenuOpen: false,
        hasOpenEscapeModal: true,
        hiddenDurationMs: 10_000,
      }),
    ).toBe(false);
    expect(
      shouldAutoOpenSoloMatchMenuOnReturn({
        isLocalSolo: false,
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        matchMenuOpen: false,
        hasOpenEscapeModal: false,
        hiddenDurationMs: 10_000,
      }),
    ).toBe(false);

    // Mounted useSoloPauseSync visibility + transport.setSoloMenuPaused integration
    let clockMs = 1000;
    const visListeners = new Set<() => void>();
    const fakeDocument = {
      hidden: false,
      activeElement: null,
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') visListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') visListeners.delete(fn);
      }),
    };
    const fakeWindow = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('document', fakeDocument);
    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('HTMLElement', class {});

    const setSoloMenuPaused = vi.fn();
    const setMatchMenuOpen = vi.fn();
    let hookProps: Parameters<typeof useSoloPauseSync>[0] = {
      transport: { setSoloMenuPaused },
      isLocalSolo: true,
      isInRoom: true,
      activePhase: 'ROUND_ACTIVE',
      matchMenuOpen: false,
      setMatchMenuOpen,
      nowMs: () => clockMs,
    };

    effectHarness.beginSession();
    function SoloPauseHarness() {
      effectHarness.beginRender();
      useSoloPauseSync(hookProps);
      return null;
    }
    renderToStaticMarkup(createElement(SoloPauseHarness));
    effectHarness.flushCommit();

    expect(setSoloMenuPaused).toHaveBeenLastCalledWith(false);
    expect(visListeners.size).toBe(1);

    // Brief 2s background does NOT open match menu
    fakeDocument.hidden = true;
    for (const fn of visListeners) fn();
    clockMs += 2000;
    fakeDocument.hidden = false;
    for (const fn of visListeners) fn();
    expect(setMatchMenuOpen).not.toHaveBeenCalled();

    // >3s background in ROUND_ACTIVE auto-opens MatchMenuModal
    fakeDocument.hidden = true;
    for (const fn of visListeners) fn();
    clockMs += 3500;
    fakeDocument.hidden = false;
    for (const fn of visListeners) fn();
    expect(setMatchMenuOpen).toHaveBeenCalledWith(true);

    // Opening MatchMenuModal during combat pauses Solo simulation
    hookProps = { ...hookProps, matchMenuOpen: true };
    renderToStaticMarkup(createElement(SoloPauseHarness));
    effectHarness.flushCommit();
    expect(setSoloMenuPaused).toHaveBeenLastCalledWith(true);

    // Returning to LOBBY_WARMUP unpauses Solo simulation
    hookProps = { ...hookProps, activePhase: 'LOBBY_WARMUP', matchMenuOpen: true };
    renderToStaticMarkup(createElement(SoloPauseHarness));
    effectHarness.flushCommit();
    expect(setSoloMenuPaused).toHaveBeenLastCalledWith(false);

    // Unmount cleans up visibility listener and unpauses
    effectHarness.endSession();
    expect(visListeners.size).toBe(0);
  });

  it('registers LazyModalErrorCard and LazyModalLoadingFallback on globalModalEscapeStack and blocks MatchMenuModal on Escape and Solo >3s return', () => {
    let clockMs = 5000;
    const keydownListeners = new Set<(ev: KeyboardEvent) => void>();
    const visListeners = new Set<() => void>();
    const fakeDocument = {
      hidden: false,
      activeElement: null,
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') visListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') visListeners.delete(fn);
      }),
    };
    const fakeWindow = {
      addEventListener: vi.fn((type: string, fn: (ev: KeyboardEvent) => void) => {
        if (type === 'keydown') keydownListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: (ev: KeyboardEvent) => void) => {
        if (type === 'keydown') keydownListeners.delete(fn);
      }),
    };
    vi.stubGlobal('document', fakeDocument);
    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('HTMLElement', class {});

    const dispatchEscape = () => {
      let defaultPrevented = false;
      const ev = {
        key: 'Escape',
        repeat: false,
        get defaultPrevented() {
          return defaultPrevented;
        },
        preventDefault: vi.fn(() => {
          defaultPrevented = true;
        }),
      } as unknown as KeyboardEvent;
      for (const listener of Array.from(keydownListeners)) {
        listener(ev);
      }
      return ev;
    };

    const setMatchMenuOpen = vi.fn();
    const closeOverlay = vi.fn();
    const setSoloMenuPaused = vi.fn();
    let mode: 'error' | 'loading' | 'overlay-only' | 'none' = 'error';

    function CounterexampleHarness() {
      effectHarness.beginRender();
      useSoloPauseSync({
        transport: { setSoloMenuPaused },
        isLocalSolo: true,
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        matchMenuOpen: false,
        setMatchMenuOpen,
        hasOpenOverlayModal: mode !== 'none',
        nowMs: () => clockMs,
      });
      if (mode === 'error') {
        return createElement(LazyModalErrorCard, {
          labels: getMessages('en').mobile.lazyModal,
          zIndex: 'top',
          onRetry: () => {},
          onClose: closeOverlay,
        });
      }
      if (mode === 'loading') {
        return createElement(LazyModalLoadingFallback, {
          label: getMessages('en').mobile.lazyModal.loading,
          zIndex: 'top',
          onClose: closeOverlay,
        });
      }
      return null;
    }

    // Counterexample A & B (Error card mounted): Escape closes error card and NEVER opens MatchMenuModal;
    // Solo >3s background return NEVER auto-opens MatchMenuModal underneath the z-50 error card.
    effectHarness.beginSession();
    renderToStaticMarkup(createElement(CounterexampleHarness));
    effectHarness.flushCommit();
    expect(globalModalEscapeStack.hasLayer('top')).toBe(true);

    const errEsc = dispatchEscape();
    expect(errEsc.preventDefault).toHaveBeenCalledTimes(1);
    expect(closeOverlay).toHaveBeenCalledTimes(1);
    expect(setMatchMenuOpen).not.toHaveBeenCalled();

    fakeDocument.hidden = true;
    for (const fn of visListeners) fn();
    clockMs += 4500;
    fakeDocument.hidden = false;
    for (const fn of visListeners) fn();
    expect(setMatchMenuOpen).not.toHaveBeenCalled();

    // Counterexample A & B (Suspense loading fallback mounted): Escape closes pending modal and
    // Solo >3s background return does NOT open MatchMenuModal underneath it.
    closeOverlay.mockClear();
    effectHarness.endSession();
    mode = 'loading';
    effectHarness.beginSession();
    renderToStaticMarkup(createElement(CounterexampleHarness));
    effectHarness.flushCommit();
    expect(globalModalEscapeStack.hasLayer('top')).toBe(true);

    dispatchEscape();
    expect(closeOverlay).toHaveBeenCalledTimes(1);
    expect(setMatchMenuOpen).not.toHaveBeenCalled();

    fakeDocument.hidden = true;
    for (const fn of visListeners) fn();
    clockMs += 4500;
    fakeDocument.hidden = false;
    for (const fn of visListeners) fn();
    expect(setMatchMenuOpen).not.toHaveBeenCalled();

    // Counterexample B (hasOpenOverlayModal guard even if stack is empty during transition):
    effectHarness.endSession();
    mode = 'overlay-only';
    effectHarness.beginSession();
    renderToStaticMarkup(createElement(CounterexampleHarness));
    effectHarness.flushCommit();
    expect(globalModalEscapeStack.hasAny()).toBe(false);

    dispatchEscape();
    expect(setMatchMenuOpen).not.toHaveBeenCalled();

    fakeDocument.hidden = true;
    for (const fn of visListeners) fn();
    clockMs += 4500;
    fakeDocument.hidden = false;
    for (const fn of visListeners) fn();
    expect(setMatchMenuOpen).not.toHaveBeenCalled();

    // Once overlay is closed (mode = 'none'), Solo >3s background return DOES auto-open MatchMenuModal
    effectHarness.endSession();
    mode = 'none';
    effectHarness.beginSession();
    renderToStaticMarkup(createElement(CounterexampleHarness));
    effectHarness.flushCommit();

    fakeDocument.hidden = true;
    for (const fn of visListeners) fn();
    clockMs += 4500;
    fakeDocument.hidden = false;
    for (const fn of visListeners) fn();
    expect(setMatchMenuOpen).toHaveBeenCalledWith(true);

    effectHarness.endSession();
  });

  it('prevents LazyArenaModalsAndHud chunk failure from soft-locking room exit and blocks wedging matchMenuOpen during Suspense loading', () => {
    let clockMs = 10_000;
    const keydownListeners = new Set<(ev: KeyboardEvent) => void>();
    const visListeners = new Set<() => void>();
    const fakeDocument = {
      hidden: false,
      activeElement: null,
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') visListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') visListeners.delete(fn);
      }),
    };
    const fakeWindow = {
      addEventListener: vi.fn((type: string, fn: (ev: KeyboardEvent) => void) => {
        if (type === 'keydown') keydownListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: (ev: KeyboardEvent) => void) => {
        if (type === 'keydown') keydownListeners.delete(fn);
      }),
    };
    vi.stubGlobal('document', fakeDocument);
    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('HTMLElement', class {});

    const dispatchEscape = () => {
      let defaultPrevented = false;
      const ev = {
        key: 'Escape',
        repeat: false,
        get defaultPrevented() {
          return defaultPrevented;
        },
        preventDefault: vi.fn(() => {
          defaultPrevented = true;
        }),
      } as unknown as KeyboardEvent;
      for (const listener of Array.from(keydownListeners)) {
        listener(ev);
      }
      return ev;
    };

    const setMatchMenuOpen = vi.fn();
    const handleLeaveRoom = vi.fn();
    const setSoloMenuPaused = vi.fn();
    let hudState: 'loading' | 'error' | 'loaded' = 'loading';

    function ArenaHudBoundaryHarness() {
      effectHarness.beginRender();
      useSoloPauseSync({
        transport: { setSoloMenuPaused },
        isLocalSolo: true,
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        matchMenuOpen: false,
        setMatchMenuOpen,
        hasOpenOverlayModal: false,
        nowMs: () => clockMs,
      });
      if (hudState === 'loading') {
        return createElement(LazyModalLoadingFallback, {
          label: getMessages('en').mobile.lazyModal.loading,
          zIndex: 'modal',
          onClose: handleLeaveRoom,
          blockEscapeWhileLoading: true,
        });
      }
      if (hudState === 'error') {
        return createElement(LazyModalErrorCard, {
          labels: getMessages('en').mobile.lazyModal,
          zIndex: 'modal',
          onRetry: () => {},
          onClose: handleLeaveRoom,
        });
      }
      return null;
    }

    // Counterexample B (LazyArenaModalsAndHud suspended in <Suspense>):
    // Escape is a safe no-op (does NOT leave room and does NOT wedge matchMenuOpen = true);
    // Solo >3s background return also does NOT wedge matchMenuOpen = true while MatchMenuOverlay is unmounted.
    effectHarness.beginSession();
    renderToStaticMarkup(createElement(ArenaHudBoundaryHarness));
    effectHarness.flushCommit();
    expect(globalModalEscapeStack.hasAny()).toBe(true);

    const loadEsc = dispatchEscape();
    expect(loadEsc.preventDefault).toHaveBeenCalledTimes(1);
    expect(handleLeaveRoom).not.toHaveBeenCalled();
    expect(setMatchMenuOpen).not.toHaveBeenCalled();

    fakeDocument.hidden = true;
    for (const fn of visListeners) fn();
    clockMs += 4500;
    fakeDocument.hidden = false;
    for (const fn of visListeners) fn();
    expect(setMatchMenuOpen).not.toHaveBeenCalled();
    expect(setSoloMenuPaused).toHaveBeenLastCalledWith(false);

    // Counterexample A (LazyArenaModalsAndHud failed to load into LazyModalErrorCard):
    // Close button + Escape invoke handleLeaveRoom cleanly without soft-locking or opening MatchMenuModal.
    effectHarness.endSession();
    hudState = 'error';
    effectHarness.beginSession();
    const errHtml = renderToStaticMarkup(createElement(ArenaHudBoundaryHarness));
    effectHarness.flushCommit();
    expect(errHtml).toContain('data-testid="lazy-modal-close"');
    expect(globalModalEscapeStack.hasAny()).toBe(true);

    const errEsc = dispatchEscape();
    expect(errEsc.preventDefault).toHaveBeenCalledTimes(1);
    expect(handleLeaveRoom).toHaveBeenCalledTimes(1);
    expect(setMatchMenuOpen).not.toHaveBeenCalled();

    fakeDocument.hidden = true;
    for (const fn of visListeners) fn();
    clockMs += 4500;
    fakeDocument.hidden = false;
    for (const fn of visListeners) fn();
    expect(setMatchMenuOpen).not.toHaveBeenCalled();

    // Once LazyArenaModalsAndHud resolves (fallback unmounted), Escape and >3s return open MatchMenuModal normally
    effectHarness.endSession();
    hudState = 'loaded';
    effectHarness.beginSession();
    renderToStaticMarkup(createElement(ArenaHudBoundaryHarness));
    effectHarness.flushCommit();
    expect(globalModalEscapeStack.hasAny()).toBe(false);

    dispatchEscape();
    expect(setMatchMenuOpen).toHaveBeenCalledWith(true);

    effectHarness.endSession();
  });
});
