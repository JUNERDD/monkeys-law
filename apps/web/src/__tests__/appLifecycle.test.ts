import type { GamePhase } from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../i18n/index.js';
import type { ArenaSessionRefs } from '../ui/app/transportCallbacks.js';
import { createTransportCallbacks, resetRoomSessionState } from '../ui/app/transportCallbacks.js';
import { shouldSyncCampaignProgressInPhase } from '../ui/app/pveSessionHelpers.js';
import { resolveEffectiveLobbyDrawer } from '../ui/LobbyOverlay.js';

import { makeSnapshot } from './helpers/snapshotFixtures.js';
import { makeRoomState } from './uiTestUtils.js';

function createMockSessionDeps() {
  const refs: ArenaSessionRefs = {
    localPlayerIdRef: { current: null },
    latestLocalPlayerRef: { current: null },
    sampledLocalPlayerRef: { current: null },
    lastSensoryFrameRef: { current: null },
    lastCountdownSecRef: { current: null },
    pendingDeckConfigRef: { current: null },
    lastNarrationKeyRef: { current: null },
    currentPhaseRef: { current: 'LOBBY_WARMUP' },
    isPveModeRef: { current: false },
    rendererRef: {
      current: {
        clearEffects: vi.fn(),
        ingestSensoryEvents: vi.fn(),
      } as unknown as ArenaSessionRefs['rendererRef']['current'],
    },
    localeRef: { current: 'en' },
    messagesRef: { current: getMessages('en') },
  };

  const sfx = {
    play: vi.fn(),
    playAnnouncer: vi.fn(),
    stopStoryNarration: vi.fn(),
    setBgmForPhase: vi.fn(),
    clearListenerPosition: vi.fn(),
  };
  const interpolator = {
    push: vi.fn(),
    reset: vi.fn(),
  };
  const transport = {
    updateRoomConfig: vi.fn(),
    syncCampaignProgress: vi.fn(),
  };

  const setLocalPlayerId = vi.fn();
  const setRoomState = vi.fn();
  const setHudSnapshot = vi.fn();
  const setWishSlotsOverride = vi.fn();
  const setRevealCards = vi.fn();
  const setEvictedRules = vi.fn();
  const setByokOpen = vi.fn();
  const setCodexOpen = vi.fn();
  const setLobbyDrawerOpen = vi.fn();
  const setConnectionState = vi.fn();
  const setConnectingAction = vi.fn();
  const setErrorBanner = vi.fn();
  const setSelectedFighterId = vi.fn();
  const mergeServerPveProgress = vi.fn();
  const pushToast = vi.fn();

  const deps = {
    refs,
    transport,
    sfx,
    interpolator,
    mergeServerPveProgress,
    pushToast,
    setLocalPlayerId,
    setRoomState,
    setHudSnapshot,
    setWishSlotsOverride,
    setRevealCards,
    setEvictedRules,
    setByokOpen,
    setCodexOpen,
    setLobbyDrawerOpen,
    setConnectionState,
    setConnectingAction,
    setErrorBanner,
    setSelectedFighterId,
  };

  return { deps, refs, sfx, interpolator, transport };
}

describe('App session lifecycle & B10/B11/B20 regression guards', () => {
  it('accepts low snapshot ticks on a new match and after a same-player reconnect', () => {
    const { deps, refs, sfx } = createMockSessionDeps();
    const callbacks = createTransportCallbacks(deps);
    const welcome = {
      type: 'WELCOME',
      roomId: 'r',
      roomCode: 'ROOM1',
      playerId: 'p1',
      reconnectToken: 'tok',
      isHost: true,
      serverTimeMs: 3,
    } as const;
    const frame = (tick: number) =>
      callbacks.onSnapshot?.({
        type: 'SNAPSHOT',
        snapshot: makeSnapshot({ tick, events: [{ k: 'sfx', id: 'pop' }] }),
      });
    callbacks.onWelcome?.(welcome);
    callbacks.onRoomState?.({ type: 'ROOM_STATE', state: makeRoomState({ matchId: 'm1' }) });
    frame(204);
    frame(203);
    expect(sfx.play).toHaveBeenCalledTimes(1);
    callbacks.onRoomState?.({ type: 'ROOM_STATE', state: makeRoomState({ matchId: 'm2' }) });
    expect(refs.lastSensoryFrameRef.current).toBeNull();
    frame(2);
    callbacks.onWelcome?.(welcome);
    frame(1);
    expect(sfx.play).toHaveBeenCalledTimes(3);
  });

  it('B10: onWelcome never sends SYNC_CAMPAIGN_PROGRESS mid-match; sync is strictly gated to host in LOBBY_WARMUP with non-empty progress', () => {
    const { deps, transport } = createMockSessionDeps();
    const callbacks = createTransportCallbacks(deps);

    callbacks.onWelcome?.({
      type: 'WELCOME',
      roomId: 'r1',
      roomCode: 'HOST1',
      playerId: 'p1',
      reconnectToken: 'tok_1',
      isHost: true,
      serverTimeMs: 1000,
    });

    // onWelcome must NOT fire syncCampaignProgress (avoids INVALID_PHASE on mid-match reconnect)
    expect(transport.syncCampaignProgress).not.toHaveBeenCalled();

    const savedProgress = {
      completedChapters: ['ch1_crownhold_keep'] as const,
      completedSideQuests: [] as const,
      discoveredSecrets: [] as const,
    };
    const emptyProgress = {
      completedChapters: [] as const,
      completedSideQuests: [] as const,
      discoveredSecrets: [] as const,
    };

    const nonLobbyPhases: readonly GamePhase[] = [
      'STORY_BRIEFING',
      'ROUND_INTRO',
      'ROUND_ACTIVE',
      'WAVE_CLEAR',
      'ROUND_END',
      'WISH_PHASE',
      'COMPILING',
      'CARD_REVEAL',
      'CHAPTER_COMPLETE',
      'CAMPAIGN_VICTORY',
      'CAMPAIGN_DEFEAT',
      'MATCH_AWARDS',
    ];
    for (const phase of nonLobbyPhases) {
      expect(shouldSyncCampaignProgressInPhase(true, true, phase, savedProgress)).toBe(false);
    }

    expect(shouldSyncCampaignProgressInPhase(false, true, 'LOBBY_WARMUP', savedProgress)).toBe(
      false,
    );
    expect(shouldSyncCampaignProgressInPhase(true, false, 'LOBBY_WARMUP', savedProgress)).toBe(
      false,
    );
    expect(shouldSyncCampaignProgressInPhase(true, true, 'LOBBY_WARMUP', emptyProgress)).toBe(
      false,
    );
    expect(shouldSyncCampaignProgressInPhase(true, true, 'LOBBY_WARMUP', savedProgress)).toBe(true);
  });

  it('B20: terminal disconnect and room teardown clear pendingDeckConfigRef so a subsequent Co-op Story room is never overwritten to deck mode', () => {
    const { deps, refs, transport, sfx, interpolator } = createMockSessionDeps();
    const callbacks = createTransportCallbacks(deps);

    // 1. User initiates deck launch, setting pendingDeckConfigRef, then WS terminates before WELCOME
    refs.pendingDeckConfigRef.current = { pureDeckReplay: true, autoFillBots: true };
    callbacks.onTerminalDisconnect?.({
      reason: 'Connection lost',
      code: 4000,
      replaced: false,
      message: 'Connection lost',
    });

    expect(refs.pendingDeckConfigRef.current).toBeNull();
    expect(sfx.stopStoryNarration).toHaveBeenCalledTimes(1);
    expect(sfx.setBgmForPhase).toHaveBeenCalledWith(null, false);
    expect(sfx.clearListenerPosition).toHaveBeenCalledTimes(1);
    expect(interpolator.reset).toHaveBeenCalledTimes(1);
    expect(deps.setLobbyDrawerOpen).toHaveBeenCalledWith(false);

    // 2. Next, user launches a Co-op Story room and receives WELCOME as host
    callbacks.onWelcome?.({
      type: 'WELCOME',
      roomId: 'r2',
      roomCode: 'COOP9',
      playerId: 'p1',
      reconnectToken: 'tok_2',
      isHost: true,
      serverTimeMs: 2000,
    });

    // Must NOT overwrite Co-op Story room config with stale deck settings!
    expect(transport.updateRoomConfig).not.toHaveBeenCalled();

    // 3. Manual leave room (resetRoomSessionState) also clears pendingDeckConfigRef
    refs.pendingDeckConfigRef.current = { pureDeckReplay: false };
    resetRoomSessionState(deps);
    expect(refs.pendingDeckConfigRef.current).toBeNull();

    // 4. Legitimate deck launch consumes pendingDeckConfigRef once on host WELCOME and clears it
    refs.pendingDeckConfigRef.current = { pureDeckReplay: true, autoFillBots: true };
    callbacks.onWelcome?.({
      type: 'WELCOME',
      roomId: 'r3',
      roomCode: 'DECK1',
      playerId: 'p1',
      reconnectToken: 'tok_3',
      isHost: true,
      serverTimeMs: 3000,
    });
    expect(refs.pendingDeckConfigRef.current).toBeNull();
    expect(transport.updateRoomConfig).toHaveBeenCalledTimes(1);
    expect(transport.updateRoomConfig).toHaveBeenCalledWith({
      pureDeckReplay: true,
      matchMode: 'pure_deck_replay',
      autoFillBots: true,
    });

    // Subsequent reconnect WELCOME does not re-send updateRoomConfig
    callbacks.onWelcome?.({
      type: 'WELCOME',
      roomId: 'r3',
      roomCode: 'DECK1',
      playerId: 'p1',
      reconnectToken: 'tok_3',
      isHost: true,
      serverTimeMs: 4000,
    });
    expect(transport.updateRoomConfig).toHaveBeenCalledTimes(1);
  });

  it('B11: LobbyOverlay single discriminated activeDrawer immediately releases guest mission drawer on PvE -> PvP switch', () => {
    // Guest opens Mission Picker in PvE lobby -> effective drawer is 'mission' (input paused)
    expect(resolveEffectiveLobbyDrawer('mission', true)).toBe('mission');
    // Host switches mode to PvP -> effective drawer immediately collapses to 'none' (input unpaused)
    expect(resolveEffectiveLobbyDrawer('mission', false)).toBe('none');
    // Other drawers ('setup', 'fighter') remain valid in both PvE and PvP
    expect(resolveEffectiveLobbyDrawer('setup', false)).toBe('setup');
    expect(resolveEffectiveLobbyDrawer('fighter', false)).toBe('fighter');
    expect(resolveEffectiveLobbyDrawer('none', true)).toBe('none');
  });
});
