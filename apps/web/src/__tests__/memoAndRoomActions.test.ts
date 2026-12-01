import { DEFAULT_CAMPAIGN_MISSION_ID, type CampaignRelicId } from '@monkeys-law/shared';
import { createElement, useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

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
        const prev = slots[item.index];
        prev?.cleanup?.();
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
import { ArenaOverlayModals } from '../ui/app/ArenaOverlayModals.js';
import type { ArenaOverlayModalsProps } from '../ui/app/ArenaOverlayModals.js';
import { useRoomActions } from '../ui/app/useRoomActions.js';
import type { UseRoomActionsParams } from '../ui/app/useRoomActions.js';
import { BottomUtilityRail } from '../ui/banners/BottomUtilityRail.js';
import type { BottomUtilityRailProps } from '../ui/banners/BottomUtilityRail.js';
import { makeRoomState, renderWithLocale } from './uiTestUtils.js';

function shallowPropsEqual<T extends object>(prev: T, next: T): boolean {
  const prevKeys = Object.keys(prev) as Array<keyof T>;
  const nextKeys = Object.keys(next) as Array<keyof T>;
  if (prevKeys.length !== nextKeys.length) return false;
  for (const key of prevKeys) {
    if (!Object.is(prev[key], next[key])) return false;
  }
  return true;
}

describe('useRoomActions callback stability & standard React.memo boundaries (F12)', () => {
  it('keeps all useRoomActions callback identities stable across re-renders while committing latest form & locale state', async () => {
    const connect = vi.fn();
    const createRoom = vi.fn(async () => ({ roomCode: 'DECK9' }));
    const selectFighter = vi.fn();
    const updateRoomConfig = vi.fn();
    const leaveRoom = vi.fn();
    const setHostLlmConfig = vi.fn(async () => ({
      llmStatus: { llmMode: 'host_byok' as const, hasHostKey: true },
    }));
    const deleteHostLlmConfig = vi.fn(async () => ({
      llmStatus: { llmMode: 'fallback_only' as const, hasHostKey: false },
    }));
    const verifyHostLlmConfig = vi.fn(async () => ({ ok: true as const }));
    const refreshHostLlmModels = vi.fn(async () => ({ models: [] }));
    const pushToast = vi.fn();

    const transport = {
      connect,
      createRoom,
      selectFighter,
      updateRoomConfig,
      leaveRoom,
      isJoined: () => true,
      getSessionInfo: () => ({ roomCode: 'ROOM1', reconnectToken: 'tok_1' }),
      setHostLlmConfig,
      deleteHostLlmConfig,
      verifyHostLlmConfig,
      refreshHostLlmModels,
    } as unknown as UseRoomActionsParams['transport'];
    const sfx = {
      unlock: vi.fn(),
      play: vi.fn(),
      clearListenerPosition: vi.fn(),
    } as unknown as UseRoomActionsParams['sfx'];
    const interpolator = { reset: vi.fn() } as unknown as UseRoomActionsParams['interpolator'];
    const stableDeps = {
      initialRoute: { roomCode: null, deckId: null, spectate: false },
      messagesRef: { current: getMessages('en') },
      rendererRef: { current: null },
      transport,
      sfx,
      interpolator,
      setPendingDeckConfig: vi.fn(),
      onResetSession: vi.fn(),
      onSyncCameraMode: vi.fn(),
      setCustomPlayerName: vi.fn(),
      setDefaultNickIndices: vi.fn(),
      setSelectedFighterId: vi.fn(),
      setPreviewDeckId: vi.fn(),
      setErrorBanner: vi.fn(),
      setConnectingAction: vi.fn(),
      setRoomState: vi.fn(),
      pushToast,
    };

    const capturedActions: Array<ReturnType<typeof useRoomActions>> = [];
    const capturedRelics: Array<readonly CampaignRelicId[]> = [];
    const EMPTY: readonly CampaignRelicId[] = [];
    const relicTicks: Array<readonly CampaignRelicId[]> = [
      ['relic_titan_heart'],
      ['relic_titan_heart'],
      ['relic_titan_heart', 'relic_vamp_fang'],
    ];

    effectHarness.beginSession();
    try {
      function MultiRenderHarness() {
        effectHarness.beginRender();
        const [tick, setTick] = useState(0);
        const actions = useRoomActions({
          ...stableDeps,
          locale: tick === 2 ? 'zh-CN' : 'en',
          messages: getMessages(tick === 2 ? 'zh-CN' : 'en'),
          playerName: `Hero${tick}`,
          selectedFighterId: tick === 0 ? 'bramble' : 'peachy',
          joinCodeInput: `JOIN${tick}`,
        });
        const relicKey = (relicTicks[tick] ?? EMPTY).join('|');
        const stableRelics = useMemo<readonly CampaignRelicId[]>(
          () => (relicKey.length === 0 ? EMPTY : (relicKey.split('|') as CampaignRelicId[])),
          [relicKey],
        );

        capturedActions.push(actions);
        capturedRelics.push(stableRelics);

        // Flush commit-phase effects (respecting React deps semantics) before advancing to next render
        effectHarness.flushCommit();
        if (tick < 2) {
          setTick(tick + 1);
        }
        return null;
      }

      renderToStaticMarkup(createElement(MultiRenderHarness));
      expect(capturedActions).toHaveLength(3);

      // Every single returned handler keeps exact identity across all 3 renders
      const handlerKeys = Object.keys(capturedActions[0]!) as Array<
        keyof ReturnType<typeof useRoomActions>
      >;
      for (const key of handlerKeys) {
        expect(capturedActions[1]![key]).toBe(capturedActions[0]![key]);
        expect(capturedActions[2]![key]).toBe(capturedActions[0]![key]);
      }

      // Stabilized activeRelicIds preserves exact reference across unchanged 10Hz ticks, updates on change
      expect(capturedRelics[1]).toBe(capturedRelics[0]);
      expect(capturedRelics[2]).not.toBe(capturedRelics[1]);
      expect(capturedRelics[2]).toEqual(['relic_titan_heart', 'relic_vamp_fang']);

      // Invoking render-0's stabilized callbacks after tick=2 commit MUST read latest tick=2 state
      // (Hero2, JOIN2, peachy, zh-CN) — deleting or breaking the paramsRef sync effect fails this!
      capturedActions[0]!.handleJoinByCode({ preventDefault: vi.fn() } as never);
      expect(sfx.play).toHaveBeenLastCalledWith('ui_confirm');
      expect(connect).toHaveBeenCalledWith({
        playerName: 'Hero2',
        roomCode: 'JOIN2',
        fighterId: 'peachy',
      });

      await capturedActions[0]!.handleLaunchDeck('deck_1', true, true);
      expect(createRoom).toHaveBeenCalledWith({ deckId: 'deck_1', playerName: 'Hero2' });
      capturedActions[0]!.handleSelectFighter('voltbean');
      expect(sfx.play).toHaveBeenLastCalledWith('ui_select');

      await capturedActions[0]!.handleByokSubmit({
        provider: 'openai_compat',
        apiKey: 'sk-test-key-1234',
        model: 'gpt-4.1-mini',
      });
      expect(pushToast).toHaveBeenCalledWith(
        getMessages('zh-CN').app.byokActivatedToast,
        'hype',
        undefined,
        3200,
      );

      // Standard React.memo on ArenaOverlayModals (no custom prop-bag comparator) passes shallow equality
      // on unchanged PvE 10Hz tick using real useRoomActions handlers and stabilized activeRelicIds
      expect((ArenaOverlayModals as unknown as { compare?: unknown }).compare).toBeNull();
      const room = makeRoomState();
      const noop = () => {};
      const tick0Props: ArenaOverlayModalsProps = {
        transport,
        hasRoom: true,
        llmStatus: room.llmStatus,
        activeRelicIds: capturedRelics[0]!,
        isHost: true,
        campaignProgress: { completedChapters: [], completedSideQuests: [], discoveredSecrets: [] },
        byokOpen: false,
        codexOpen: false,
        serverProvidersOpen: false,
        previewDeckId: null,
        providerAccess: null,
        providerAdminToken: '',
        onSetByokOpen: noop,
        onSetCodexOpen: noop,
        onSetServerProvidersOpen: noop,
        onSetProviderAdminToken: noop,
        onSetProviderAccess: noop,
        onSetPreviewDeckId: noop,
        onByokSubmit: capturedActions[0]!.handleByokSubmit,
        onByokRevoke: capturedActions[0]!.handleByokRevoke,
        onByokVerify: capturedActions[0]!.handleByokVerify,
        onByokRefresh: capturedActions[0]!.handleByokRefresh,
        onLaunchDeck: capturedActions[0]!.handleLaunchDeck,
      };
      const tick1Props: ArenaOverlayModalsProps = {
        ...tick0Props,
        activeRelicIds: capturedRelics[1]!,
        onByokSubmit: capturedActions[1]!.handleByokSubmit,
        onByokRevoke: capturedActions[1]!.handleByokRevoke,
        onByokVerify: capturedActions[1]!.handleByokVerify,
        onByokRefresh: capturedActions[1]!.handleByokRefresh,
        onLaunchDeck: capturedActions[1]!.handleLaunchDeck,
      };
      const tick2Props: ArenaOverlayModalsProps = {
        ...tick1Props,
        activeRelicIds: capturedRelics[2]!,
      };
      expect(shallowPropsEqual(tick0Props, tick1Props)).toBe(true);
      expect(shallowPropsEqual(tick1Props, tick2Props)).toBe(false);
    } finally {
      effectHarness.endSession();
    }
  });

  it('uses standard React.memo on BottomUtilityRail with narrow isSpectatorQueued boolean', () => {
    expect((BottomUtilityRail as unknown as { compare?: unknown }).compare).toBeNull();
    const noop = () => {};
    const baseProps: BottomUtilityRailProps = {
      isLobbyPhase: false,
      controlsOpen: false,
      onToggleControls: noop,
      isSpectatorQueued: false,
      cameraMode: 'auto',
      muted: false,
      musicMuted: false,
      onToggleMute: noop,
      onToggleMusic: noop,
    };

    expect(shallowPropsEqual(baseProps, { ...baseProps })).toBe(true);
    expect(shallowPropsEqual(baseProps, { ...baseProps, isSpectatorQueued: true })).toBe(false);

    const aliveHtml = renderWithLocale('en', createElement(BottomUtilityRail, baseProps));
    const spectatorHtml = renderWithLocale(
      'en',
      createElement(BottomUtilityRail, { ...baseProps, isSpectatorQueued: true }),
    );
    expect(aliveHtml).not.toContain(getMessages('en').phaseBanners.spectatingNotice);
    expect(spectatorHtml).toContain(getMessages('en').phaseBanners.spectatingNotice);
  });

  it('routes handleQuickPlayOrCreate directly to connectLocalSolo when playNetworkMode is local_solo without calling createRoom', async () => {
    const createRoom = vi.fn();
    const connect = vi.fn();
    const connectLocalSolo = vi.fn();
    const reset = vi.fn();

    const transport = {
      connect,
      connectLocalSolo,
      createRoom,
      selectFighter: vi.fn(),
      updateRoomConfig: vi.fn(),
      leaveRoom: vi.fn(),
      isJoined: () => false,
      getSessionInfo: () => ({ roomCode: null, reconnectToken: null }),
    } as unknown as UseRoomActionsParams['transport'];
    const sfx = {
      unlock: vi.fn(),
      play: vi.fn(),
      clearListenerPosition: vi.fn(),
    } as unknown as UseRoomActionsParams['sfx'];
    const interpolator = { reset } as unknown as UseRoomActionsParams['interpolator'];

    let captured: ReturnType<typeof useRoomActions> | null = null;
    effectHarness.beginSession();
    try {
      function SoloHarness() {
        effectHarness.beginRender();
        captured = useRoomActions({
          initialRoute: { roomCode: null, deckId: null, spectate: false },
          locale: 'en',
          messages: getMessages('en'),
          messagesRef: { current: getMessages('en') },
          rendererRef: { current: null },
          playerName: 'OfflineHero',
          selectedFighterId: 'voltbean',
          joinCodeInput: '',
          playNetworkMode: 'local_solo',
          transport,
          sfx,
          interpolator,
          setPendingDeckConfig: vi.fn(),
          onResetSession: vi.fn(),
          onSyncCameraMode: vi.fn(),
          setCustomPlayerName: vi.fn(),
          setDefaultNickIndices: vi.fn(),
          setSelectedFighterId: vi.fn(),
          setPreviewDeckId: vi.fn(),
          setErrorBanner: vi.fn(),
          setConnectingAction: vi.fn(),
          setRoomState: vi.fn(),
          pushToast: vi.fn(),
        });
        effectHarness.flushCommit();
        return null;
      }

      renderToStaticMarkup(createElement(SoloHarness));
      expect(captured).not.toBeNull();

      await captured!.handleQuickPlayOrCreate(false);
      expect(createRoom).not.toHaveBeenCalled();
      expect(connect).not.toHaveBeenCalled();
      expect(reset).toHaveBeenCalledTimes(1);
      expect(connectLocalSolo).toHaveBeenCalledWith({
        playerName: 'OfflineHero',
        fighterId: 'voltbean',
        initialConfig: {},
      });

      await captured!.handleQuickPlayOrCreate(true);
      expect(createRoom).not.toHaveBeenCalled();
      expect(connectLocalSolo).toHaveBeenLastCalledWith({
        playerName: 'OfflineHero',
        fighterId: 'voltbean',
        initialConfig: {
          matchMode: 'pve_campaign',
          campaignMissionId: DEFAULT_CAMPAIGN_MISSION_ID,
        },
      });
    } finally {
      effectHarness.endSession();
    }
  });

  it('auto-joins /room/:code?spectate=1 and hosts online rooms as pure spectator with participantRole=spectator', async () => {
    const connect = vi.fn();
    const createRoom = vi.fn(async () => ({ roomCode: 'SPEC7' }));
    const transport = {
      connect,
      createRoom,
      selectFighter: vi.fn(),
      updateRoomConfig: vi.fn(),
      leaveRoom: vi.fn(),
      isJoined: () => false,
      getParticipantRole: () => 'spectator' as const,
      getSessionInfo: () => ({ roomCode: null, reconnectToken: null }),
    } as unknown as UseRoomActionsParams['transport'];
    const sfx = {
      unlock: vi.fn(),
      play: vi.fn(),
      clearListenerPosition: vi.fn(),
    } as unknown as UseRoomActionsParams['sfx'];
    const interpolator = { reset: vi.fn() } as unknown as UseRoomActionsParams['interpolator'];

    let captured: ReturnType<typeof useRoomActions> | null = null;
    effectHarness.beginSession();
    try {
      function SpectatorAutoJoinHarness() {
        effectHarness.beginRender();
        captured = useRoomActions({
          initialRoute: { roomCode: 'K9X2', deckId: null, spectate: true },
          locale: 'en',
          messages: getMessages('en'),
          messagesRef: { current: getMessages('en') },
          rendererRef: { current: null },
          playerName: 'SpectatorHost',
          selectedFighterId: 'bramble',
          joinCodeInput: 'JOIN9',
          playNetworkMode: 'online',
          hostAsSpectator: true,
          transport,
          sfx,
          interpolator,
          setPendingDeckConfig: vi.fn(),
          onResetSession: vi.fn(),
          onSyncCameraMode: vi.fn(),
          setCustomPlayerName: vi.fn(),
          setDefaultNickIndices: vi.fn(),
          setSelectedFighterId: vi.fn(),
          setPreviewDeckId: vi.fn(),
          setErrorBanner: vi.fn(),
          setConnectingAction: vi.fn(),
          setRoomState: vi.fn(),
          pushToast: vi.fn(),
        });
        effectHarness.flushCommit();
        return null;
      }

      renderToStaticMarkup(createElement(SpectatorAutoJoinHarness));
      expect(connect).toHaveBeenCalledWith({
        playerName: 'SpectatorHost',
        roomCode: 'K9X2',
        participantRole: 'spectator',
      });

      connect.mockClear();
      await captured!.handleQuickPlayOrCreate(false);
      expect(createRoom).toHaveBeenCalledWith({ playerName: 'SpectatorHost' });
      expect(connect).toHaveBeenCalledWith({
        playerName: 'SpectatorHost',
        roomCode: 'SPEC7',
        participantRole: 'spectator',
      });

      connect.mockClear();
      captured!.handleSpectateByCode();
      expect(connect).toHaveBeenCalledWith({
        playerName: 'SpectatorHost',
        roomCode: 'JOIN9',
        participantRole: 'spectator',
      });
    } finally {
      effectHarness.endSession();
    }
  });
});
