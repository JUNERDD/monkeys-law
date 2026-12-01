import type {
  ActiveRuleSlot,
  PackedPveDmSummary,
  RoomSeatSummary,
  RoomStatePayload,
} from '@monkeys-law/shared';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { buildJoinRoomMessage, normalizeConnectParams } from '../transport/wsProtocol.js';
import type { LocalCampaignProgress } from '../ui/app/campaignProgressStorage.js';
import {
  canControlPveIntermission,
  parseRoute,
  shouldSyncCampaignProgressInPhase,
} from '../ui/app/pveSessionHelpers.js';
import {
  hasPackedPveStateChanged,
  reconcileHudSnapshotWithRoomState,
} from '../ui/app/roomSnapshotReconciler.js';
import { deriveIsLocalSpectator } from '../ui/app/useArenaDerivedState.js';
import { LobbyOverlay } from '../ui/LobbyOverlay.js';
import { LobbyPlayersRosterCard } from '../ui/lobby/LobbyPlayersRosterCard.js';
import { canStartLobbyMatch } from '../ui/lobby/lobbyRoomView.js';
import { SpectatorDmBar } from '../ui/spectator/SpectatorDmBar.js';
import { SpectatorHud } from '../ui/spectator/SpectatorHud.js';
import {
  StartOnlineHostControls,
  buildSpectatorShareUrl,
} from '../ui/start/StartOnlineHostControls.js';
import { WishEvictionPanel } from '../ui/WishEvictionPanel.js';
import { WishModal } from '../ui/WishModal.js';
import { makePveState, makeSnapshot } from './helpers/snapshotFixtures.js';
import {
  captureElementTree,
  findElements,
  makeRoomState,
  renderWithLocale,
} from './uiTestUtils.js';

function makeSpectatorSeat(overrides: Partial<RoomSeatSummary> = {}): RoomSeatSummary {
  return {
    id: 'spec_host',
    name: 'HostWatcher',
    participantRole: 'spectator',
    isHost: true,
    isAgent: false,
    connected: true,
    slotLabel: 'SPEC_1',
    ...overrides,
  };
}

function makeDmSeat(overrides: Partial<RoomSeatSummary> = {}): RoomSeatSummary {
  return {
    id: 'dm_agent',
    name: 'DungeonArchitect',
    participantRole: 'pve_dm',
    isHost: false,
    isAgent: true,
    connected: true,
    slotLabel: 'DM',
    ...overrides,
  };
}

function makeDmSummary(overrides: Partial<PackedPveDmSummary> = {}): PackedPveDmSummary {
  return {
    active: true,
    threat: 64,
    maxThreat: 100,
    eventCooldownSec: 9,
    curseWindowRemainingSec: 7,
    curseUsedThisChapter: false,
    bossFocusSlot: 'P1',
    bossAggression: 'relentless',
    matchOutcome: 'ongoing',
    ...overrides,
  };
}

describe('Spectator route parsing, transport wiring, lobby readiness, and HUD', () => {
  it('parseRoute enables spectate strictly for ?spectate=1 and rejects non-1 values', () => {
    expect(parseRoute('https://arena.example/room/k9x2?spectate=1')).toEqual({
      roomCode: 'K9X2',
      deckId: null,
      spectate: true,
    });
    expect(parseRoute('https://arena.example/room/K9X2?spectate=true')).toEqual({
      roomCode: 'K9X2',
      deckId: null,
      spectate: false,
    });
    expect(parseRoute('https://arena.example/room/K9X2?spectate=0')).toEqual({
      roomCode: 'K9X2',
      deckId: null,
      spectate: false,
    });
    expect(parseRoute('https://arena.example/room/K9X2')).toEqual({
      roomCode: 'K9X2',
      deckId: null,
      spectate: false,
    });
    expect(parseRoute('https://arena.example/?deck=deck_99')).toEqual({
      roomCode: null,
      deckId: 'deck_99',
      spectate: false,
    });
  });

  it('propagates optional participantRole through normalizeConnectParams and buildJoinRoomMessage', () => {
    const normalized = normalizeConnectParams(
      { playerName: 'Observer', roomCode: 'k9x2', participantRole: 'spectator' },
      () => null,
    );
    expect(normalized.participantRole).toBe('spectator');
    expect(normalized.roomCode).toBe('K9X2');

    const joinMsg = buildJoinRoomMessage(normalized, null, null, 'bin_v1');
    expect(joinMsg).toEqual({
      type: 'JOIN_ROOM',
      playerName: 'Observer',
      roomCode: 'K9X2',
      participantRole: 'spectator',
      wireEncoding: 'bin_v1',
    });
  });

  it('allows pure spectator host with 0 human combatants to start valid PvP and PvE lobbies', () => {
    const spectatorHost = makeSpectatorSeat();
    const agentP1 = {
      id: 'agent_1',
      name: 'AgentAlpha',
      color: '#FF595E',
      fighterId: 'bramble' as const,
      isBot: false,
      isHost: false,
      connected: true,
      score: 0,
      lifecycle: 'ALIVE' as const,
      participantRole: 'combatant' as const,
      isAgent: true,
      controlMode: 'hybrid' as const,
      slotLabel: 'P1',
      currentStance: 'rushdown' as const,
    };
    const agentP2 = {
      ...agentP1,
      id: 'agent_2',
      name: 'AgentBeta',
      color: '#00BBF9',
      fighterId: 'voltbean' as const,
      controlMode: 'manual_ws' as const,
      slotLabel: 'P2',
      currentStance: 'edgeguard' as const,
    };

    const pvpTwoAgents = makeRoomState({
      hostPlayerId: spectatorHost.id,
      config: { ...makeRoomState().config, matchMode: 'standard', autoFillBots: false },
      players: [agentP1, agentP2],
      spectators: [spectatorHost],
    });
    expect(canStartLobbyMatch(pvpTwoAgents)).toBe(true);

    const pvpOneAgentNoBots = makeRoomState({
      ...pvpTwoAgents,
      players: [agentP1],
    });
    expect(canStartLobbyMatch(pvpOneAgentNoBots)).toBe(false);

    const pvpZeroCombatantsAutoFill = makeRoomState({
      ...pvpTwoAgents,
      config: {
        ...makeRoomState().config,
        matchMode: 'standard',
        autoFillBots: true,
        botFillCount: 4,
      },
      players: [],
    });
    expect(canStartLobbyMatch(pvpZeroCombatantsAutoFill)).toBe(true);

    const pveAgentHeroAndDm = makeRoomState({
      hostPlayerId: spectatorHost.id,
      config: { ...makeRoomState().config, matchMode: 'pve_campaign' },
      players: [agentP1],
      spectators: [spectatorHost],
      dmSeat: makeDmSeat(),
    });
    expect(canStartLobbyMatch(pveAgentHeroAndDm)).toBe(true);

    const pveOnlyDmNoHero = makeRoomState({
      ...pveAgentHeroAndDm,
      players: [],
    });
    expect(canStartLobbyMatch(pveOnlyDmNoHero)).toBe(false);

    // Pure spectator host and DM seat must never gain PvE hero intermission authority
    expect(canControlPveIntermission(pveAgentHeroAndDm, spectatorHost.id)).toBe(false);
    expect(canControlPveIntermission(pveAgentHeroAndDm, 'dm_agent')).toBe(false);
  });

  it('derives isLocalSpectator from roomState.spectators and joined participantRole', () => {
    const spectatorHost = makeSpectatorSeat();
    const room = makeRoomState({
      hostPlayerId: spectatorHost.id,
      spectators: [spectatorHost],
    });
    expect(deriveIsLocalSpectator(room, spectatorHost.id)).toBe(true);
    expect(deriveIsLocalSpectator(room, 'p1')).toBe(false);
    expect(deriveIsLocalSpectator(room, 'unknown', 'spectator')).toBe(true);
    expect(deriveIsLocalSpectator(null, spectatorHost.id, 'spectator')).toBe(false);
  });

  it('detects PackedPveState.dmState changes in hasPackedPveStateChanged and ROOM_STATE reconciliation', () => {
    const baseDm = makeDmSummary();
    const pveA = makePveState({ dmState: baseDm });
    const pveSame = makePveState({ dmState: { ...baseDm } });
    const pveHigherThreat = makePveState({ dmState: { ...baseDm, threat: 72 } });
    const pveCurseTick = makePveState({ dmState: { ...baseDm, curseWindowRemainingSec: 4 } });
    const pveOutcome = makePveState({ dmState: { ...baseDm, matchOutcome: 'dm_victory' } });

    expect(hasPackedPveStateChanged(pveA, pveSame)).toBe(false);
    expect(hasPackedPveStateChanged(pveA, pveHigherThreat)).toBe(true);
    expect(hasPackedPveStateChanged(pveA, pveCurseTick)).toBe(true);
    expect(hasPackedPveStateChanged(pveA, pveOutcome, { includeCombatCounters: false })).toBe(true);

    const snap = makeSnapshot({ phase: 'ROUND_ACTIVE', pveState: pveA });
    const updatedRoom = makeRoomState({
      phase: 'ROUND_ACTIVE',
      pveState: pveOutcome,
    });
    const reconciled = reconcileHudSnapshotWithRoomState(snap, updatedRoom);
    expect(reconciled).not.toBe(snap);
    expect(reconciled?.pveState?.dmState?.matchOutcome).toBe('dm_victory');
  });

  it('renders SpectatorHud, SpectatorDmBar, LobbyPlayersRosterCard, and StartOnlineHostControls in en and zh-CN', () => {
    const spectatorHost = makeSpectatorSeat();
    const dmSeat = makeDmSeat();
    const roomState: RoomStatePayload = makeRoomState({
      roomCode: 'K9X2',
      hostPlayerId: spectatorHost.id,
      config: { ...makeRoomState().config, matchMode: 'pve_campaign' },
      players: [
        {
          id: 'agent_1',
          name: 'AgentAlpha',
          color: '#FF595E',
          fighterId: 'bramble',
          isBot: false,
          isHost: false,
          connected: true,
          score: 2,
          lifecycle: 'ALIVE',
          participantRole: 'combatant',
          isAgent: true,
          controlMode: 'hybrid',
          slotLabel: 'P1',
          currentStance: 'rushdown',
        },
        {
          id: 'agent_2',
          name: 'AgentBeta',
          color: '#00BBF9',
          fighterId: 'voltbean',
          isBot: false,
          isHost: false,
          connected: true,
          score: 1,
          lifecycle: 'ALIVE',
          participantRole: 'combatant',
          isAgent: true,
          controlMode: 'manual_ws',
          slotLabel: 'P2',
          currentStance: 'edgeguard',
        },
      ],
      spectators: [spectatorHost],
      dmSeat,
    });
    const pveState = makePveState({ dmState: makeDmSummary() });

    // SpectatorHud + SpectatorDmBar (EN)
    const enHud = renderWithLocale(
      'en',
      createElement(SpectatorHud, {
        roomState,
        pveState,
        isHost: true,
        onOpenByok: () => {},
      }),
    );
    expect(enHud).toContain('SPECTATOR HOST');
    expect(enHud).toContain('K9X2');
    expect(enHud).toContain('Copy Code');
    expect(enHud).toContain('Copy Spectate Link');
    expect(enHud).toContain('Rushdown');
    expect(enHud).toContain('Edgeguard');
    expect(enHud).toContain('AUTOPILOT');
    expect(enHud).toContain('WS MANUAL');
    expect(enHud).toContain('DungeonArchitect');
    expect(enHud).toContain('64/100');
    expect(enHud).toContain('Hazard 9s');
    expect(enHud).toContain('Boss Curse 7s');
    expect(enHud).toContain('Focus P1');
    expect(enHud).toContain('Relentless');
    expect(enHud).toContain('Clash Live');

    // SpectatorHud + SpectatorDmBar (zh-CN)
    const zhHud = renderWithLocale(
      'zh-CN',
      createElement(SpectatorHud, {
        roomState,
        pveState,
        isHost: false,
      }),
    );
    expect(zhHud).toContain('观战模式');
    expect(zhHud).toContain('复制房号');
    expect(zhHud).toContain('复制观战链接');
    expect(zhHud).toContain('强攻突进');
    expect(zhHud).toContain('悬崖压制');
    expect(zhHud).toContain('战术托管');
    expect(zhHud).toContain('WS 手操');
    expect(zhHud).toContain('威胁值');
    expect(zhHud).toContain('天灾冷却 9秒');
    expect(zhHud).toContain('首领诅咒 7秒');
    expect(zhHud).toContain('集火 P1');
    expect(zhHud).toContain('狂暴连压');
    expect(zhHud).toContain('对抗进行中');

    // SpectatorDmBar hides when neither dmState.active nor dmSeat is present
    const emptyDmHtml = renderWithLocale(
      'en',
      createElement(SpectatorDmBar, { dmState: null, dmSeat: null }),
    );
    expect(emptyDmHtml).toBe('');

    // LobbyPlayersRosterCard renders agent, controlMode, slotLabel, DM seat, and spectators
    const enRoster = renderWithLocale(
      'en',
      createElement(LobbyPlayersRosterCard, {
        roomState,
        localPlayerId: spectatorHost.id,
        humanCount: 0,
      }),
    );
    expect(enRoster).toContain('AGENT');
    expect(enRoster).toContain('Dungeon Master');
    expect(enRoster).toContain('Spectators (1)');
    expect(enRoster).toContain('SPEC_1');
    expect(enRoster).toContain('DM');

    const zhRoster = renderWithLocale(
      'zh-CN',
      createElement(LobbyPlayersRosterCard, {
        roomState,
        localPlayerId: spectatorHost.id,
        humanCount: 0,
      }),
    );
    expect(zhRoster).toContain('智能体');
    expect(zhRoster).toContain('地下城主');
    expect(zhRoster).toContain('观战席位（1）');

    // StartOnlineHostControls toggle & share URL builder
    expect(buildSpectatorShareUrl('k9x2', 'https://arena.example')).toBe(
      'https://arena.example/room/K9X2?spectate=1',
    );
    const onToggle = vi.fn();
    const controlsTree = captureElementTree('en', () =>
      createElement(StartOnlineHostControls, {
        playNetworkMode: 'online',
        onChangePlayNetworkMode: () => {},
        hostAsSpectator: true,
        onToggleHostAsSpectator: onToggle,
        roomCodePreview: 'K9X2',
      }),
    );
    const toggleBtn = findElements(
      controlsTree,
      (el) => el.type === 'button' && el.props['data-testid'] === 'host-as-spectator-toggle',
    )[0];
    expect(toggleBtn?.props['aria-pressed']).toBe(true);
    const onClick = toggleBtn?.props['onClick'] as
      | ((ev: { currentTarget: { blur: () => void } }) => void)
      | undefined;
    onClick?.({ currentTarget: { blur: () => {} } });
    expect(onToggle).toHaveBeenCalledTimes(1);

    const soloControlsHtml = renderWithLocale(
      'en',
      createElement(StartOnlineHostControls, {
        playNetworkMode: 'local_solo',
        onChangePlayNetworkMode: () => {},
        hostAsSpectator: true,
        onToggleHostAsSpectator: () => {},
      }),
    );
    expect(soloControlsHtml).not.toContain('host-as-spectator-toggle');
  });

  it('suppresses SpectatorDmBar and Lobby DM seat section in PvP modes even with stale dmSeat/dmState', () => {
    const spectatorHost = makeSpectatorSeat();
    const pvpRoomWithStaleDm = makeRoomState({
      roomCode: 'PVP1',
      hostPlayerId: spectatorHost.id,
      config: { ...makeRoomState().config, matchMode: 'standard' },
      spectators: [spectatorHost],
      dmSeat: makeDmSeat(),
    });
    const stalePveState = makePveState({ dmState: makeDmSummary() });

    const pvpHudHtml = renderWithLocale(
      'en',
      createElement(SpectatorHud, {
        roomState: pvpRoomWithStaleDm,
        pveState: stalePveState,
        isHost: true,
      }),
    );
    expect(pvpHudHtml).not.toContain('spectator-dm-bar');
    expect(pvpHudHtml).not.toContain('DungeonArchitect');

    const pvpRosterHtml = renderWithLocale(
      'en',
      createElement(LobbyPlayersRosterCard, {
        roomState: pvpRoomWithStaleDm,
        localPlayerId: spectatorHost.id,
        humanCount: 1,
      }),
    );
    expect(pvpRosterHtml).not.toContain('lobby-dm-seat-section');
    expect(pvpRosterHtml).not.toContain('DungeonArchitect');
  });

  it('offsets SpectatorHud below PvePartyHudCards in belt-scroll combat and widens max-width for single-row EN controls', () => {
    const spectatorHost = makeSpectatorSeat();
    const roomState = makeRoomState({
      roomCode: 'PA4K',
      hostPlayerId: spectatorHost.id,
      config: { ...makeRoomState().config, matchMode: 'pve_campaign' },
      spectators: [spectatorHost],
      dmSeat: makeDmSeat(),
    });
    const pveState = makePveState({ dmState: makeDmSummary() });

    const defaultTree = captureElementTree('en', () =>
      createElement(SpectatorHud, {
        roomState,
        pveState,
        isHost: false,
      }),
    );
    const defaultAside = findElements(
      defaultTree,
      (el) => el.type === 'aside' && el.props['data-testid'] === 'spectator-hud',
    )[0];
    expect((defaultAside?.props['style'] as { top?: string } | undefined)?.top).toBe(
      'calc(env(safe-area-inset-top, 0px) + 52px)',
    );
    expect(String(defaultAside?.props['className'])).toContain(
      'max-w-[min(430px,calc(100vw-20px))]',
    );

    const beltScrollTree = captureElementTree('en', () =>
      createElement(SpectatorHud, {
        roomState,
        pveState,
        isHost: false,
        isBeltScrollCombat: true,
      }),
    );
    const beltAside = findElements(
      beltScrollTree,
      (el) => el.type === 'aside' && el.props['data-testid'] === 'spectator-hud',
    )[0];
    expect((beltAside?.props['style'] as { top?: string } | undefined)?.top).toBe(
      'calc(env(safe-area-inset-top, 0px) + 92px)',
    );
  });

  it('blocks spectator SYNC_CAMPAIGN_PROGRESS, WishModal VOTE_EVICT, and hero-only PvE lobby actions while keeping spectator-host controls', () => {
    // 1. Spectators never emit SYNC_CAMPAIGN_PROGRESS (neither guest spectator with heroProgress nor spectator host)
    const savedHeroProgress: LocalCampaignProgress = {
      schemaVersion: 4,
      completedChapters: ['ch1_crownhold_keep'],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 250,
      heroProgress: {
        level: 4,
        xp: 40,
        xpToNext: 200,
        statPoints: 2,
        stats: { str: 3, mag: 2, def: 2, agi: 2 },
        equippedWeaponId: 'iron_sword',
        equippedCompanionId: null,
        unlockedWeaponIds: ['iron_sword'],
        unlockedCompanionIds: [],
        potions: 2,
        tonics: 1,
      },
    };
    expect(
      shouldSyncCampaignProgressInPhase(
        true,
        false,
        'LOBBY_WARMUP',
        savedHeroProgress,
        'prof_1',
        false,
      ),
    ).toBe(true);
    expect(
      shouldSyncCampaignProgressInPhase(
        true,
        false,
        'LOBBY_WARMUP',
        savedHeroProgress,
        'prof_1',
        true,
      ),
    ).toBe(false);
    expect(
      shouldSyncCampaignProgressInPhase(
        true,
        true,
        'LOBBY_WARMUP',
        savedHeroProgress,
        'prof_1',
        true,
      ),
    ).toBe(false);

    // 2. WishModal / WishEvictionPanel render active rules read-only for spectators with zero VOTE_EVICT buttons
    const activeRules: ActiveRuleSlot[] = [
      {
        slotIndex: 0,
        status: 'ACTIVE',
        evictVotes: 1,
        activatedAtRound: 1,
        rule: {
          id: 'rule_moon',
          title: 'Moon Gravity',
          titleZh: '月球重力',
          monkeyPawNote: 'Jumps float high, landings bruise.',
          monkeyPawNoteZh: '跳跃漂浮高空，落地更加沉重。',
          category: 'physics',
          authorId: 'agent_1',
          authorName: 'AgentAlpha',
          wishText: 'Low gravity',
          iconEmoji: '🌙',
          fairnessMode: 'symmetric',
        },
      },
    ];
    const onVoteEvict = vi.fn();
    const onVibeReact = vi.fn();

    const spectatorWishTree = captureElementTree('en', () =>
      createElement(WishModal, {
        round: 1,
        matchId: 'm_1',
        timeLeftSec: 18,
        localPlayerId: 'spec_host',
        isLocalSpectator: true,
        wishSlots: [],
        activeRules,
        onSubmitWish: () => {},
        onVoteEvict,
        onVibeReact,
      }),
    );
    const readonlyRuleCards = findElements(
      spectatorWishTree,
      (el) => el.type === 'div' && el.props['data-testid'] === 'wish-rule-readonly-rule_moon',
    );
    expect(readonlyRuleCards).toHaveLength(1);
    const voteButtons = findElements(
      spectatorWishTree,
      (el) => el.type === 'button' && el.props['aria-pressed'] !== undefined,
    );
    expect(voteButtons).toHaveLength(0);
    expect(onVoteEvict).not.toHaveBeenCalled();

    // Direct WishEvictionPanel without onVoteEvict also renders read-only cards and keeps crowd reactions clickable
    const readonlyPanelHtml = renderWithLocale(
      'en',
      createElement(WishEvictionPanel, {
        showLockedNotice: false,
        activeRules,
        votedRuleId: null,
        onVibeReact,
      }),
    );
    expect(readonlyPanelHtml).toContain('Moon Gravity');
    expect(readonlyPanelHtml).toContain('wish-rule-readonly-rule_moon');

    // 3. Spectator Host in PvE LobbyOverlay keeps host config/start controls while hiding hero-only World Map / Fighter actions
    const spectatorHost = makeSpectatorSeat();
    const pveLobbyState = makeRoomState({
      roomCode: 'SPEC',
      hostPlayerId: spectatorHost.id,
      config: { ...makeRoomState().config, matchMode: 'pve_campaign' },
      players: [
        {
          id: 'agent_hero',
          name: 'AgentHero',
          color: '#FF595E',
          fighterId: 'bramble',
          isBot: false,
          isHost: false,
          connected: true,
          score: 0,
          lifecycle: 'ALIVE',
          participantRole: 'combatant',
          isAgent: true,
          slotLabel: 'P1',
        },
      ],
      spectators: [spectatorHost],
    });

    const onSelectNode = vi.fn();
    const onEnterNode = vi.fn();
    const onAllocateStat = vi.fn();
    const onEquipLoadout = vi.fn();
    const onBuyItem = vi.fn();
    const onStartMatch = vi.fn();
    const onUpdateConfig = vi.fn();

    const lobbyTree = captureElementTree('en', () =>
      createElement(LobbyOverlay, {
        roomState: pveLobbyState,
        localPlayerId: spectatorHost.id,
        isHost: true,
        isLocalSpectator: true,
        selectedFighterId: 'bramble',
        campaignProgress: savedHeroProgress,
        onSelectFighter: () => {},
        onUpdateConfig,
        onStartMatch,
        onOpenByok: () => {},
        onSelectNode,
        onEnterNode,
        onAllocateStat,
        onEquipLoadout,
        onBuyItem,
        onLeaveRoom: () => {},
      }),
    );

    // No World Map drawer button or fighter selector exposed for spectator host
    expect(
      findElements(
        lobbyTree,
        (el) =>
          el.props['data-testid'] === 'lobby-open-world-map-btn' ||
          el.props['data-testid'] === 'lobby-mobile-worldmap-btn' ||
          el.props['data-testid'] === 'pve-world-map-overlay' ||
          el.props['data-testid'] === 'lobby-mobile-fighter-btn',
      ),
    ).toHaveLength(0);

    // Spectator host CAN still toggle room mode config and start the match
    const modeRadios = findElements(
      lobbyTree,
      (el) => el.type === 'button' && el.props['role'] === 'radio',
    );
    expect(modeRadios.length).toBeGreaterThan(0);
    expect(modeRadios.every((radio) => radio.props['disabled'] === false)).toBe(true);

    const startBtn = findElements(
      lobbyTree,
      (el) => el.type === 'button' && el.props['data-game-initial'] === true,
    )[0];
    expect(startBtn).toBeDefined();
    expect(startBtn?.props['disabled']).toBe(false);
    const onStartClick = startBtn?.props['onClick'] as
      | ((ev: { currentTarget: { blur: () => void } }) => void)
      | undefined;
    onStartClick?.({ currentTarget: { blur: () => {} } });
    expect(onStartMatch).toHaveBeenCalledTimes(1);
    expect(onSelectNode).not.toHaveBeenCalled();
    expect(onEnterNode).not.toHaveBeenCalled();
    expect(onAllocateStat).not.toHaveBeenCalled();
    expect(onEquipLoadout).not.toHaveBeenCalled();
    expect(onBuyItem).not.toHaveBeenCalled();
  });
});
