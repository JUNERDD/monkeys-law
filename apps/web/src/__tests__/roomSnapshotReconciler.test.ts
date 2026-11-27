import type { ServerSnapshot } from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../i18n/index.js';
import {
  hasPackedPveStateChanged,
  reconcileHudSnapshotWithRoomState,
  resolveActivePveState,
} from '../ui/app/roomSnapshotReconciler.js';
import { createTransportCallbacks } from '../ui/app/transportCallbacks.js';
import type { ArenaSessionRefs, TransportCallbackDeps } from '../ui/app/transportCallbacks.js';
import { makePlayer, makePveState, makeSnapshot } from './helpers/snapshotFixtures.js';
import { makeRoomState } from './uiTestUtils.js';

describe('roomSnapshotReconciler & reliable ROOM_STATE HUD reconciliation', () => {
  it('reconciles stale/backpressured hudSnapshot when reliable ROOM_STATE transitions phase, timer, or STORY_BRIEFING dialogue', () => {
    let hudSnapshot: ServerSnapshot | null = makeSnapshot({
      phase: 'ROUND_ACTIVE',
      phaseTimeLeftSec: 38,
      pveState: makePveState(),
    });

    const refs: ArenaSessionRefs = {
      localPlayerIdRef: { current: 'p1' },
      latestLocalPlayerRef: { current: null },
      sampledLocalPlayerRef: { current: null },
      lastProcessedEventTickRef: { current: -1 },
      lastCountdownSecRef: { current: 2 },
      pendingDeckConfigRef: { current: null },
      lastNarrationKeyRef: { current: null },
      currentPhaseRef: { current: 'ROUND_ACTIVE' },
      isPveModeRef: { current: true },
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
        (
          updater: ServerSnapshot | null | ((p: ServerSnapshot | null) => ServerSnapshot | null),
        ) => {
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

    const callbacks = createTransportCallbacks(deps);

    const chapterClearState = makeRoomState({
      phase: 'CHAPTER_COMPLETE',
      phaseTimeLeftSec: 20,
      pveState: makePveState({ relicChoices: ['relic_titan_heart', 'relic_vamp_fang'] }),
    });
    callbacks.onRoomState?.({ type: 'ROOM_STATE', state: chapterClearState });
    expect(hudSnapshot?.phase).toBe('CHAPTER_COMPLETE');
    expect(hudSnapshot?.phaseTimeLeftSec).toBe(20);
    expect(hudSnapshot?.pveState?.relicChoices).toEqual(['relic_titan_heart', 'relic_vamp_fang']);

    const briefingLine1 = {
      speaker: 'Referee',
      speakerZh: '裁判',
      portraitId: 'referee',
      text: 'Welcome to Canopy!',
      textZh: '欢迎来到翡翠冠层！',
    };
    const briefingState = makeRoomState({
      phase: 'STORY_BRIEFING',
      phaseTimeLeftSec: 30,
      pveState: makePveState({
        missionId: 'ch2_emerald_canopy',
        dialogueLines: [briefingLine1],
        dialogueIndex: 0,
        storySource: 'fallback',
      }),
    });
    callbacks.onRoomState?.({ type: 'ROOM_STATE', state: briefingState });
    expect(hudSnapshot?.phase).toBe('STORY_BRIEFING');
    expect(hudSnapshot?.pveState?.missionId).toBe('ch2_emerald_canopy');
    expect(hudSnapshot?.pveState?.dialogueLines).toEqual([briefingLine1]);
    expect(hudSnapshot?.pveState?.dialogueIndex).toBe(0);

    const geminiLine = { ...briefingLine1, text: 'Gemini dynamic line!', textZh: '动态台词！' };
    const updatedBriefing = makeRoomState({
      phase: 'STORY_BRIEFING',
      phaseTimeLeftSec: 29,
      pveState: makePveState({
        missionId: 'ch2_emerald_canopy',
        dialogueLines: [geminiLine],
        dialogueIndex: 1,
        storySource: 'gemini',
      }),
    });
    callbacks.onRoomState?.({ type: 'ROOM_STATE', state: updatedBriefing });
    expect(hudSnapshot?.pveState?.dialogueIndex).toBe(1);
    expect(hudSnapshot?.pveState?.storySource).toBe('gemini');
    expect(hudSnapshot?.pveState?.dialogueLines?.[0]?.text).toBe('Gemini dynamic line!');

    const wishState = makeRoomState({ phase: 'WISH_PHASE', phaseTimeLeftSec: 25 });
    const reconciledWish = reconcileHudSnapshotWithRoomState(hudSnapshot, wishState);
    expect(reconciledWish?.phase).toBe('WISH_PHASE');
    expect(reconciledWish?.phaseTimeLeftSec).toBe(25);
    expect(reconciledWish?.pveState).toBeUndefined();

    const strippedStorySnap = makeSnapshot({
      phase: 'STORY_BRIEFING',
      pveState: makePveState({ missionId: 'ch2_emerald_canopy' }),
    });
    const resolved = resolveActivePveState(strippedStorySnap, updatedBriefing);
    expect(resolved?.dialogueLines?.[0]?.text).toBe('Gemini dynamic line!');
    expect(resolved?.storySource).toBe('gemini');
  });

  it('B8: reconciles joined/departed players, player lifecycle/metadata/score, mapId, and PvE difficulty under WS backpressure', () => {
    const p1 = makePlayer({
      id: 'p1',
      name: 'Bramble',
      fighterId: 'bramble',
      score: 0,
      isHost: true,
    });
    const p2 = makePlayer({
      id: 'p2',
      name: 'Volt',
      color: '#00BBF9',
      fighterId: 'voltbean',
      isHost: false,
      score: 2,
    });
    const stale = makeSnapshot({
      phase: 'ROUND_ACTIVE',
      round: 1,
      arena: { ...makeSnapshot().arena, mapId: 'crownhold_keep' },
      players: [p1, p2],
    });

    // 1) Round end with p1 updated (score/lifecycle/fighter/name/host), p2 unchanged, and newly joined p3
    const roundEnd = makeRoomState({
      phase: 'ROUND_END',
      round: 1,
      config: { ...makeRoomState().config, mapId: 'magma_foundry' },
      players: [
        {
          id: 'p1',
          name: 'BrambleRenamed',
          color: '#FF595E',
          fighterId: 'gilded',
          isBot: false,
          isHost: false,
          connected: true,
          score: 1,
          lifecycle: 'ELIMINATED',
        },
        {
          id: 'p2',
          name: 'Volt',
          color: '#00BBF9',
          fighterId: 'voltbean',
          isBot: false,
          isHost: false,
          connected: true,
          score: 2,
          lifecycle: 'ALIVE',
        },
        {
          id: 'p3',
          name: 'Newcomer',
          color: '#34D399',
          fighterId: 'peachy',
          isBot: false,
          isHost: true,
          connected: true,
          score: 9,
          lifecycle: 'SPECTATOR_QUEUED',
        },
      ],
    });
    const reconciled = reconcileHudSnapshotWithRoomState(stale, roundEnd);
    expect(reconciled?.phase).toBe('ROUND_END');
    expect(reconciled?.arena.mapId).toBe('magma_foundry');
    expect(
      reconciled?.players.map((p) => [p.id, p.name, p.score, p.lifecycle, p.fighterId, p.isHost]),
    ).toEqual([
      ['p1', 'BrambleRenamed', 1, 'ELIMINATED', 'gilded', false],
      ['p2', 'Volt', 2, 'ALIVE', 'voltbean', false],
      ['p3', 'Newcomer', 9, 'SPECTATOR_QUEUED', 'peachy', true],
    ]);
    // Unchanged existing player preserves exact object reference
    expect(reconciled?.players[1]).toBe(p2);

    // 2) Departed player p2 is dropped while newly joined p3 remains
    const afterDeparture = reconcileHudSnapshotWithRoomState(
      reconciled,
      makeRoomState({
        phase: 'ROUND_END',
        round: 1,
        config: { ...makeRoomState().config, mapId: 'magma_foundry' },
        players: [roundEnd.players[0]!, roundEnd.players[2]!],
      }),
    );
    expect(afterDeparture?.players.map((p) => p.id)).toEqual(['p1', 'p3']);

    // 3) No-op ROOM_STATE matching all fields returns exact prev reference
    const exactMatch = makeRoomState({
      phase: 'ROUND_ACTIVE',
      round: 1,
      config: { ...makeRoomState().config, mapId: 'crownhold_keep' },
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
          name: 'Volt',
          color: '#00BBF9',
          fighterId: 'voltbean',
          isBot: false,
          isHost: false,
          connected: true,
          score: 2,
          lifecycle: 'ALIVE',
        },
      ],
    });
    expect(reconcileHudSnapshotWithRoomState(stale, exactMatch)).toBe(stale);

    // 4) PvE LOBBY_WARMUP difficulty change & oracleProphecy Zh text changes reconcile cleanly
    const boss = makePlayer({ id: 'boss1', team: 'enemies', role: 'boss', hp: 400, maxHp: 500 });
    const pveSnap = makeSnapshot({
      phase: 'LOBBY_WARMUP',
      players: [p1, boss],
      pveState: makePveState({
        difficulty: 'normal',
        oracleProphecy: {
          title: 'Omen',
          titleZh: '预兆一',
          text: 'Beware',
          textZh: '小心',
          source: 'fallback',
        },
      }),
    });
    const hardState = makeRoomState({
      phase: 'LOBBY_WARMUP',
      players: [exactMatch.players[0]!],
      pveState: makePveState({
        difficulty: 'hard',
        oracleProphecy: {
          title: 'Omen',
          titleZh: '预兆二',
          text: 'Beware',
          textZh: '格外小心',
          source: 'fallback',
        },
      }),
    });
    const reconciledPve = reconcileHudSnapshotWithRoomState(pveSnap, hardState);
    expect(reconciledPve?.pveState?.difficulty).toBe('hard');
    expect(reconciledPve?.pveState?.oracleProphecy?.titleZh).toBe('预兆二');
    // Non-hero PvE boss combatant is preserved while PvE remains active
    expect(reconciledPve?.players.some((p) => p.id === 'boss1')).toBe(true);
    expect(hasPackedPveStateChanged(pveSnap.pveState, hardState.pveState)).toBe(true);
  });

  it('reconciles all 6 Sanctuary Town fields in idle LOBBY_WARMUP v3 sync and backpressured PVE_TOWN ROOM_STATE updates', () => {
    const p1 = makePlayer({ id: 'p1', name: 'Host', isHost: true });
    const basePve = makePveState({
      partyGold: 0,
      talkedNpcIds: [],
      activeBounties: [],
      completedBountyIds: [],
      purchasedCurioIds: [],
    });

    // Individual field change detection across all 6 Sanctuary Town fields
    expect(hasPackedPveStateChanged(basePve, { ...basePve })).toBe(false);
    expect(hasPackedPveStateChanged(basePve, { ...basePve, currentTownId: 'town_oakhaven' })).toBe(
      true,
    );
    expect(hasPackedPveStateChanged({ ...basePve, currentTownId: 'town_oakhaven' }, basePve)).toBe(
      true,
    );
    expect(hasPackedPveStateChanged(basePve, { ...basePve, talkedNpcIds: ['elder_rowan'] })).toBe(
      true,
    );
    expect(hasPackedPveStateChanged(basePve, { ...basePve, activeTownBuff: 'ember_roast' })).toBe(
      true,
    );
    expect(hasPackedPveStateChanged({ ...basePve, activeTownBuff: 'ember_roast' }, basePve)).toBe(
      true,
    );
    expect(
      hasPackedPveStateChanged(basePve, {
        ...basePve,
        activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 0, completed: false }],
      }),
    ).toBe(true);
    expect(
      hasPackedPveStateChanged(
        {
          ...basePve,
          activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 1, completed: false }],
        },
        {
          ...basePve,
          activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 2, completed: false }],
        },
      ),
    ).toBe(true);
    expect(
      hasPackedPveStateChanged(
        {
          ...basePve,
          activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 20, completed: false }],
        },
        {
          ...basePve,
          activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 20, completed: true }],
        },
      ),
    ).toBe(true);
    expect(
      hasPackedPveStateChanged(basePve, {
        ...basePve,
        completedBountyIds: ['bounty_canopy_culling'],
      }),
    ).toBe(true);
    expect(
      hasPackedPveStateChanged(basePve, {
        ...basePve,
        purchasedCurioIds: ['curio_training_tome'],
      }),
    ).toBe(true);

    // Counterexample (a): Idle LOBBY_WARMUP v3 SYNC_CAMPAIGN_PROGRESS with partyGold unchanged (0)
    const lobbySnap = makeSnapshot({
      phase: 'LOBBY_WARMUP',
      players: [p1],
      pveState: basePve,
    });
    const syncedLobbyRoom = makeRoomState({
      phase: 'LOBBY_WARMUP',
      players: [
        {
          id: 'p1',
          name: 'Host',
          color: p1.color,
          fighterId: p1.fighterId,
          isBot: false,
          isHost: true,
          connected: true,
          score: p1.score,
          lifecycle: 'ALIVE',
        },
      ],
      pveState: {
        ...basePve,
        talkedNpcIds: ['elder_rowan'],
        activeTownBuff: 'ember_roast',
        activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 5, completed: false }],
        completedBountyIds: ['bounty_canopy_culling'],
        purchasedCurioIds: ['curio_training_tome'],
      },
    });
    const reconciledLobby = reconcileHudSnapshotWithRoomState(lobbySnap, syncedLobbyRoom);
    expect(reconciledLobby).not.toBe(lobbySnap);
    const activeLobbyPve = resolveActivePveState(reconciledLobby, syncedLobbyRoom);
    expect(activeLobbyPve?.activeTownBuff).toBe('ember_roast');
    expect(activeLobbyPve?.talkedNpcIds).toEqual(['elder_rowan']);
    expect(activeLobbyPve?.activeBounties).toEqual([
      { bountyId: 'bounty_ironpaw_sweep', progress: 5, completed: false },
    ]);
    expect(activeLobbyPve?.completedBountyIds).toEqual(['bounty_canopy_culling']);
    expect(activeLobbyPve?.purchasedCurioIds).toEqual(['curio_training_tome']);

    // Counterexample (b): Backpressured PVE_TOWN ROOM_STATE where TOWN_ACCEPT_BOUNTY only mutates activeBounties + timer sync
    const townSnap = makeSnapshot({
      phase: 'PVE_TOWN',
      phaseTimeLeftSec: 45,
      players: [p1],
      pveState: {
        ...basePve,
        currentTownId: 'town_oakhaven',
      },
    });
    const townAcceptedRoom = makeRoomState({
      phase: 'PVE_TOWN',
      phaseTimeLeftSec: 45,
      players: syncedLobbyRoom.players,
      pveState: {
        ...basePve,
        currentTownId: 'town_oakhaven',
        activeBounties: [{ bountyId: 'bounty_ironpaw_sweep', progress: 0, completed: false }],
      },
    });
    const reconciledTown = reconcileHudSnapshotWithRoomState(townSnap, townAcceptedRoom);
    expect(reconciledTown).not.toBe(townSnap);
    expect(reconciledTown?.pveState?.activeBounties).toEqual([
      { bountyId: 'bounty_ironpaw_sweep', progress: 0, completed: false },
    ]);

    // PVE_TOWN is included in INTERMISSION_PHASES so phaseTimeLeftSec drift reconciles even with identical pveState
    const townTimerDrift = makeRoomState({
      ...townAcceptedRoom,
      phaseTimeLeftSec: 40,
    });
    const reconciledTimer = reconcileHudSnapshotWithRoomState(reconciledTown, townTimerDrift);
    expect(reconciledTimer).not.toBe(reconciledTown);
    expect(reconciledTimer?.phaseTimeLeftSec).toBe(40);
  });
});
