import { DEFAULT_CAMPAIGN_MISSION_ID, PVE_TOWN_CATALOG } from '@monkeys-law/shared';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EN_MESSAGES,
  SUPPORTED_LOCALES,
  ZH_CN_MESSAGES,
  getMessages,
  localizeTerminalDisconnect,
} from '../i18n/index.js';
import {
  ApiClientError,
  GameTransport,
  type GameTransportCallbacks,
  type GameTransportP2pPathMode,
  type WebSocketLike,
} from '../transport/GameTransport.js';
import { attachArenaTransportCallbacks } from '../transport/createArenaTransport.js';
import { buildTerminalDisconnectInfo } from '../transport/wsProtocol.js';
import type {
  DesktopHostBridge,
  DesktopHostSessionInfo,
  HostP2pBridgeStats,
} from '../transport/webrtc/index.js';
import { LobbyOverlay } from '../ui/LobbyOverlay.js';
import { MatchAwardsModal } from '../ui/MatchAwardsModal.js';
import { StartScreen } from '../ui/StartScreen.js';
import type { StartScreenProps } from '../ui/StartScreen.js';
import { PveCampaignModals } from '../ui/app/PveCampaignModals.js';
import { PveTownModalHost } from '../ui/app/PveTownModalHost.js';
import { shouldRouteDeckLaunchToP2pHost } from '../ui/app/roomDeckLaunchHelpers.js';
import { localizeP2pHostError, useP2pRoomActions } from '../ui/app/useP2pRoomActions.js';
import type { UseP2pRoomActionsParams } from '../ui/app/useP2pRoomActions.js';
import { useRoomActions } from '../ui/app/useRoomActions.js';
import type { UseRoomActionsParams } from '../ui/app/useRoomActions.js';
import { LobbyP2pStatusBadge } from '../ui/lobby/LobbyP2pStatusBadge.js';
import { LobbySettingsSidebar } from '../ui/lobby/LobbySettingsSidebar.js';
import type { P2pHostUiStats } from '../ui/lobby/p2pStatusStore.js';
import {
  getP2pUiStatusSnapshot,
  resetP2pUiStatus,
  setP2pHostStats,
  setP2pPathMode,
} from '../ui/lobby/p2pStatusStore.js';
import { buildLobbyInviteUrl } from '../ui/lobby/useLobbyController.js';
import {
  DEFAULT_PLAY_NETWORK_MODE,
  PLAY_NETWORK_MODES,
  PLAY_NETWORK_MODE_STORAGE_KEY,
  normalizePlayNetworkMode,
  readStoredPlayNetworkMode,
  writeStoredPlayNetworkMode,
} from '../ui/playNetworkMode.js';
import { SpectatorHud } from '../ui/spectator/SpectatorHud.js';
import { StartNetworkModeSwitch } from '../ui/start/StartNetworkModeSwitch.js';
import {
  StartOnlineHostControls,
  buildSpectatorShareUrl,
} from '../ui/start/StartOnlineHostControls.js';
import { RiftCrucibleGateModal } from '../ui/town/RiftCrucibleGateModal.js';
import { TownHubOverlay } from '../ui/town/TownHubOverlay.js';
import { WalkableTownPropDrawer } from '../ui/town/WalkableTownPropDrawer.js';
import {
  captureElementTree,
  findElements,
  makeRoomState,
  renderWithLocale,
} from './uiTestUtils.js';

function makeStartProps(overrides: Partial<StartScreenProps> = {}): StartScreenProps {
  return {
    playerName: 'HostBrawler',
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
    totalChaptersCount: 20,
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

function makeMockDesktopHostBridge(
  sessionOverride: Partial<DesktopHostSessionInfo> = {},
): DesktopHostBridge {
  const session: DesktopHostSessionInfo = {
    roomCode: 'P2P-8F3K9A',
    roomId: 'room_local_1',
    signalingWsUrl: 'wss://signal.monkeyslaw.cc/ws/p2p/P2P-8F3K9A?role=host',
    hostToken: 'host_secret_token',
    iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
    ...sessionOverride,
  };
  return {
    isAvailable: true,
    startHostSession: vi.fn(async () => session),
    stopHostSession: vi.fn(async () => {}),
    setActiveGuestCount: vi.fn(),
    openPeerSocket: vi.fn(async () => {}),
    sendPeerFrame: vi.fn(),
    closePeerSocket: vi.fn(),
    onPeerEvent: vi.fn(() => () => {}),
    requestLocalRest: vi.fn(async () => ({ status: 200, headers: {}, body: '{}' })),
  };
}

describe('P2P Listen Server UI, network mode normalization, and bilingual i18n', () => {
  afterEach(() => {
    resetP2pUiStatus();
    vi.unstubAllGlobals();
  });

  it('preserves local_solo default and normalizes stored p2p_host based on desktop host availability', () => {
    expect(PLAY_NETWORK_MODES).toEqual(['online', 'p2p_host', 'local_solo']);
    expect(DEFAULT_PLAY_NETWORK_MODE).toBe('local_solo');

    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
    };

    // Empty storage always defaults to local_solo (required by smokeInstalled.mjs)
    expect(readStoredPlayNetworkMode(storage, { desktopHostAvailable: true })).toBe('local_solo');
    expect(readStoredPlayNetworkMode(storage, { desktopHostAvailable: false })).toBe('local_solo');

    writeStoredPlayNetworkMode('p2p_host', storage);
    expect(map.get(PLAY_NETWORK_MODE_STORAGE_KEY)).toBe('p2p_host');
    expect(readStoredPlayNetworkMode(storage, { desktopHostAvailable: true })).toBe('p2p_host');
    expect(readStoredPlayNetworkMode(storage, { desktopHostAvailable: false })).toBe('online');
    expect(normalizePlayNetworkMode('p2p_host', { desktopHostAvailable: false })).toBe('online');
    expect(normalizePlayNetworkMode('invalid_mode')).toBeNull();
  });

  it('hides p2p_host pill on pure web browsers and exposes desktop-only p2p_host pill while keeping local_solo default active', () => {
    // Pure web: no desktopHost bridge
    const webTree = captureElementTree('en', () =>
      createElement(StartNetworkModeSwitch, {
        mode: DEFAULT_PLAY_NETWORK_MODE,
        onChangeMode: () => {},
        desktopHostAvailable: false,
      }),
    );
    expect(
      findElements(webTree, (el) => el.props['data-testid'] === 'network-mode-p2p-host'),
    ).toHaveLength(0);
    const webSoloBtn = findElements(
      webTree,
      (el) => el.props['data-testid'] === 'network-mode-local-solo',
    )[0];
    expect(webSoloBtn?.props['aria-pressed']).toBe(true);

    // Desktop with window.desktopHost: exposes p2p_host pill, keeps local_solo active by default
    vi.stubGlobal('window', { desktopHost: makeMockDesktopHostBridge() });
    const onChangeMode = vi.fn();
    const desktopBootTree = captureElementTree('en', () =>
      createElement(
        StartScreen,
        makeStartProps({
          playNetworkMode: DEFAULT_PLAY_NETWORK_MODE,
          onChangePlayNetworkMode: onChangeMode,
        }),
      ),
    );
    const desktopSoloBtn = findElements(
      desktopBootTree,
      (el) => el.type === 'button' && el.props['data-testid'] === 'network-mode-local-solo',
    )[0];
    const desktopP2pBtn = findElements(
      desktopBootTree,
      (el) => el.type === 'button' && el.props['data-testid'] === 'network-mode-p2p-host',
    )[0];
    expect(desktopSoloBtn?.props['aria-pressed']).toBe(true);
    expect(desktopP2pBtn?.props['aria-pressed']).toBe(false);

    const fakeEvent = { currentTarget: { blur: () => {} } };
    (desktopP2pBtn?.props['onClick'] as ((ev: typeof fakeEvent) => void) | undefined)?.(fakeEvent);
    expect(onChangeMode).toHaveBeenCalledWith('p2p_host');
  });

  it('renders bilingual P2P host hint card (fallback decks + lobby BYOK) on start screen when p2p_host is active', () => {
    vi.stubGlobal('window', { desktopHost: makeMockDesktopHostBridge() });

    const enHtml = renderWithLocale(
      'en',
      createElement(
        StartScreen,
        makeStartProps({
          playNetworkMode: 'p2p_host',
        }),
      ),
    );
    expect(enHtml).toContain('data-testid="network-mode-p2p-host"');
    expect(enHtml).toContain('data-testid="p2p-host-info-card"');
    expect(enHtml).toContain('Host Room');
    expect(enHtml).toContain('Built-in Listen Server');
    expect(enHtml).toContain('Host BYOK');
    expect(enHtml).toContain('P2P HOST');

    const zhHtml = renderWithLocale(
      'zh-CN',
      createElement(
        StartScreen,
        makeStartProps({
          playNetworkMode: 'p2p_host',
          connectingAction: true,
        }),
      ),
    );
    expect(zhHtml).toContain('本机建房');
    expect(zhHtml).toContain('内置房主主机');
    expect(zhHtml).toContain('房主 BYOK');
    expect(zhHtml).toContain('P2P 主机');
    expect(zhHtml).toContain('正在启动本机房主服务');

    const controlsHtml = renderWithLocale(
      'en',
      createElement(StartOnlineHostControls, {
        playNetworkMode: 'p2p_host',
        onChangePlayNetworkMode: () => {},
        desktopHostAvailable: true,
        hostAsSpectator: false,
        onToggleHostAsSpectator: () => {},
      }),
    );
    expect(controlsHtml).toContain('p2p-host-info-card');
    expect(controlsHtml).not.toContain('host-as-spectator-toggle');
  });

  it('orchestrates startHostSession -> HostP2pBridgeController -> connectHostP2p and cleans up on leave or error', async () => {
    const bridge = makeMockDesktopHostBridge();
    const statsListeners: Array<(stats: HostP2pBridgeStats) => void> = [];
    const controller = {
      start: vi.fn(),
      stop: vi.fn(),
      getStats: vi.fn<() => HostP2pBridgeStats>(() => ({
        connectedGuests: 0,
        directCount: 0,
        relayCount: 0,
        signalingConnected: true,
      })),
      onStatsChange: vi.fn((cb: (stats: HostP2pBridgeStats) => void) => {
        statsListeners.push(cb);
        return vi.fn();
      }),
    };
    const connectHostP2p = vi.fn();
    const createRoom = vi.fn();
    const connect = vi.fn();
    const leaveRoom = vi.fn();
    const setErrorBanner = vi.fn();
    const setConnectingAction = vi.fn();
    const onResetSession = vi.fn();
    const interpolatorReset = vi.fn();

    const transport = {
      connect,
      connectHostP2p,
      createRoom,
      selectFighter: vi.fn(),
      updateRoomConfig: vi.fn(),
      leaveRoom,
      isJoined: () => false,
      getSessionInfo: () => ({ roomCode: 'P2P-8F3K9A', reconnectToken: 'tok_host' }),
    } as unknown as UseRoomActionsParams['transport'];

    let captured: ReturnType<typeof useRoomActions> | null = null;
    function Harness() {
      captured = useRoomActions({
        initialRoute: { roomCode: null, deckId: null, spectate: false },
        locale: 'zh-CN',
        messages: getMessages('zh-CN'),
        messagesRef: { current: getMessages('zh-CN') },
        rendererRef: { current: null },
        playerName: '房主猴',
        selectedFighterId: 'voltbean',
        joinCodeInput: 'P2P-8F3K9A',
        playNetworkMode: 'p2p_host',
        transport,
        sfx: {
          unlock: vi.fn(),
          play: vi.fn(),
          clearListenerPosition: vi.fn(),
        } as unknown as UseRoomActionsParams['sfx'],
        interpolator: {
          reset: interpolatorReset,
        } as unknown as UseRoomActionsParams['interpolator'],
        setPendingDeckConfig: vi.fn(),
        onResetSession,
        onSyncCameraMode: vi.fn(),
        getHostBridge: () => bridge,
        createBridgeController: () => controller,
        setCustomPlayerName: vi.fn(),
        setDefaultNickIndices: vi.fn(),
        setSelectedFighterId: vi.fn(),
        setPreviewDeckId: vi.fn(),
        setErrorBanner,
        setConnectingAction,
        setRoomState: vi.fn(),
        pushToast: vi.fn(),
      });
      return null;
    }

    renderToStaticMarkup(createElement(Harness));
    expect(captured).not.toBeNull();

    // Launch PvE campaign as P2P host
    await captured!.handleQuickPlayOrCreate(true);
    expect(createRoom).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
    expect(bridge.startHostSession).toHaveBeenCalledWith({
      playerName: '房主猴',
      matchMode: 'pve_campaign',
      campaignMissionId: DEFAULT_CAMPAIGN_MISSION_ID,
    });
    expect(controller.start).toHaveBeenCalledTimes(1);
    expect(interpolatorReset).toHaveBeenCalledTimes(1);
    expect(connectHostP2p).toHaveBeenCalledWith({
      playerName: '房主猴',
      roomCode: 'P2P-8F3K9A',
      bridge,
      fighterId: 'voltbean',
    });

    // Live guest stats update store
    expect(statsListeners).toHaveLength(1);
    statsListeners[0]?.({
      connectedGuests: 3,
      directCount: 2,
      relayCount: 1,
      signalingConnected: true,
    });
    expect(getP2pUiStatusSnapshot().hostedRoomCode).toBe('P2P-8F3K9A');
    expect(getP2pUiStatusSnapshot().hostStats).toEqual({
      connectedGuests: 3,
      directCount: 2,
      relayCount: 1,
      signalingConnected: true,
    });

    // Leaving tears down controller and stops desktop host session
    captured!.handleLeaveRoom();
    expect(leaveRoom).toHaveBeenCalledTimes(1);
    expect(controller.stop).toHaveBeenCalledWith('host_closed');
    expect(bridge.stopHostSession).toHaveBeenCalledTimes(1);
    expect(onResetSession).toHaveBeenCalledTimes(1);
    expect(getP2pUiStatusSnapshot().hostStats).toBeNull();

    // IPC error localization strips Electron wrapper and localizes error code in zh-CN
    const localized = localizeP2pHostError(
      new Error(
        "Error invoking remote method 'desktop-host:start': Error: P2P_SIGNALING_FAILED: Connection refused",
      ),
      'zh-CN',
      getMessages('zh-CN'),
    );
    expect(localized).toContain('握手信令');
    expect(localized).not.toContain('desktop-host:start');
  });

  it('wires transport path mode updates and disconnect teardown via attachArenaTransportCallbacks', () => {
    let boundCallbacks: GameTransportCallbacks = {};
    const mockTransport = {
      setCallbacks: vi.fn((cb: GameTransportCallbacks) => {
        boundCallbacks = cb;
      }),
    } as unknown as Parameters<typeof attachArenaTransportCallbacks>[0];

    const onPath = vi.fn<(mode: GameTransportP2pPathMode) => void>();
    const onDisc = vi.fn();
    const baseState = vi.fn();
    attachArenaTransportCallbacks(
      mockTransport,
      { onConnectionState: baseState },
      { onP2pPathModeChange: onPath, onSessionDisconnected: onDisc },
    );

    boundCallbacks.onP2pPathModeChange?.('direct');
    expect(onPath).toHaveBeenCalledWith('direct');

    boundCallbacks.onConnectionState?.('connected');
    expect(onDisc).not.toHaveBeenCalled();

    boundCallbacks.onConnectionState?.('disconnected');
    expect(onDisc).toHaveBeenCalledTimes(1);
    expect(baseState).toHaveBeenCalledWith('disconnected');
  });

  it('renders Lobby P2P host/guest status badges in EN and zh-CN and builds P2P invite URLs preserving ?spectate=1', () => {
    expect(buildLobbyInviteUrl('p2p-8f3k9a', { origin: 'https://monkeyslaw.cc' })).toBe(
      'https://monkeyslaw.cc/room/P2P-8F3K9A',
    );
    expect(
      buildLobbyInviteUrl('P2P-8F3K9A', { origin: 'https://monkeyslaw.cc/', spectate: true }),
    ).toBe('https://monkeyslaw.cc/room/P2P-8F3K9A?spectate=1');
    expect(buildLobbyInviteUrl('P2P-8F3K9A', { origin: 'null' })).toBe('P2P-8F3K9A');

    // Non-P2P rooms and local_solo never render the P2P badge
    expect(
      renderWithLocale(
        'en',
        createElement(LobbyP2pStatusBadge, { roomCode: 'K9X2', isHost: true }),
      ),
    ).toBe('');
    expect(
      renderWithLocale(
        'en',
        createElement(LobbyP2pStatusBadge, {
          roomCode: 'P2P-8F3K9A',
          isHost: true,
          isLocalSolo: true,
        }),
      ),
    ).toBe('');

    // Host badge with guest breakdown (EN & zh-CN) via store + LobbyOverlay
    setP2pPathMode('host_local');
    setP2pHostStats(
      { connectedGuests: 2, directCount: 1, relayCount: 1, signalingConnected: true },
      'P2P-8F3K9A',
    );
    const p2pRoom = makeRoomState({ roomCode: 'P2P-8F3K9A' });
    const enLobbyHtml = renderWithLocale(
      'en',
      createElement(LobbyOverlay, {
        roomState: p2pRoom,
        localPlayerId: 'p1',
        isHost: true,
        selectedFighterId: 'bramble',
        defaultSetupOpen: true,
        onSelectFighter: () => {},
        onUpdateConfig: () => {},
        onStartMatch: () => {},
        onOpenByok: () => {},
        onLeaveRoom: () => {},
      }),
    );
    expect(enLobbyHtml).toContain('data-testid="lobby-p2p-status-badge"');
    expect(enLobbyHtml).toContain('Host Listen Server · 2 guests');
    expect(enLobbyHtml).toContain('1 direct · 1 relay');
    expect(enLobbyHtml).toContain('data-testid="lobby-copy-p2p-code-btn"');

    const zhLobbyHtml = renderWithLocale(
      'zh-CN',
      createElement(LobbyP2pStatusBadge, {
        roomCode: 'P2P-8F3K9A',
        isHost: true,
        showBreakdown: true,
      }),
    );
    expect(zhLobbyHtml).toContain('本机主机 · 已连 2 人');
    expect(zhLobbyHtml).toContain('1 直连 · 1 中继');

    // Guest Direct & TURN Relay badges (EN & zh-CN)
    const guestDirectEn = renderWithLocale(
      'en',
      createElement(LobbyP2pStatusBadge, {
        roomCode: 'P2P-8F3K9A',
        isHost: false,
        statusOverride: { pathMode: 'direct', hostStats: null, hostedRoomCode: null },
      }),
    );
    expect(guestDirectEn).toContain('P2P Direct');
    expect(guestDirectEn).toContain('data-p2p-path="direct"');

    const guestDirectZh = renderWithLocale(
      'zh-CN',
      createElement(LobbyP2pStatusBadge, {
        roomCode: 'P2P-8F3K9A',
        isHost: false,
        statusOverride: { pathMode: 'direct', hostStats: null, hostedRoomCode: null },
      }),
    );
    expect(guestDirectZh).toContain('P2P 直连');

    const guestRelayEn = renderWithLocale(
      'en',
      createElement(LobbyP2pStatusBadge, {
        roomCode: 'P2P-8F3K9A',
        isHost: false,
        statusOverride: { pathMode: 'relay', hostStats: null, hostedRoomCode: null },
      }),
    );
    expect(guestRelayEn).toContain('TURN Relay');
    expect(guestRelayEn).toContain('data-p2p-path="relay"');

    const guestRelayZh = renderWithLocale(
      'zh-CN',
      createElement(LobbyP2pStatusBadge, {
        roomCode: 'P2P-8F3K9A',
        isHost: false,
        statusOverride: { pathMode: 'relay', hostStats: null, hostedRoomCode: null },
      }),
    );
    expect(guestRelayZh).toContain('中继连接');
  });

  it('maintains full EN and zh-CN parity for the standalone p2pHost i18n slice', () => {
    expect(Object.keys(EN_MESSAGES.p2pHost).sort()).toEqual(
      Object.keys(ZH_CN_MESSAGES.p2pHost).sort(),
    );
    for (const locale of SUPPORTED_LOCALES) {
      const p2p = getMessages(locale).p2pHost;
      expect(p2p.modeTitle.length).toBeGreaterThan(0);
      expect(p2p.modeBadge.length).toBeGreaterThan(0);
      expect(p2p.tagline.length).toBeGreaterThan(0);
      expect(p2p.arenaModeDesc.length).toBeGreaterThan(0);
      expect(p2p.storyModeDesc(20)).toContain('20');
      expect(p2p.hintTitle.length).toBeGreaterThan(0);
      expect(p2p.hintFallbackAndByok.length).toBeGreaterThan(0);
      expect(p2p.statusHostBadge(1)).toContain('1');
      expect(p2p.statusHostBadge(3)).toContain('3');
      expect(p2p.statusHostPathBreakdown(2, 1)).toContain('2');
      expect(p2p.statusSignalingExpired.length).toBeGreaterThan(0);
      expect(p2p.statusGuestDirect.length).toBeGreaterThan(0);
      expect(p2p.statusGuestRelay.length).toBeGreaterThan(0);
      expect(p2p.closeConfirmDetail(2)).toContain('2');
    }
    expect(ZH_CN_MESSAGES.p2pHost.modeTitle).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.p2pHost.statusSignalingExpired).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.p2pHost.statusGuestDirect).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.p2pHost.statusGuestRelay).toMatch(/[\u3400-\u9fff]/);
  });

  it('localizes P2P terminal disconnect codes in EN and zh-CN with zero raw enum codes', () => {
    const p2pTerminalCodes = [
      'P2P_ROOM_OFFLINE',
      'P2P_ICE_FAILED',
      'P2P_SIGNALING_FAILED',
      'HOST_CLOSED',
      'ROOM_FULL',
      'ROOM_NOT_FOUND',
    ] as const;

    for (const code of p2pTerminalCodes) {
      const info = buildTerminalDisconnectInfo(4004, code);
      expect(info).not.toBeNull();

      const enText = localizeTerminalDisconnect(info!, 'en');
      const zhText = localizeTerminalDisconnect(info!, 'zh-CN');

      expect(enText).not.toContain(code);
      expect(enText).not.toContain('Disconnected (');
      expect(enText.length).toBeGreaterThan(10);

      expect(zhText).not.toContain(code);
      expect(zhText).not.toContain('已断开连接（');
      expect(zhText).toMatch(/[\u3400-\u9fff]/);
    }
  });

  it('prevents stale prior-socket disconnects from aborting startHostSession or wedging connectingAction', async () => {
    let resolveStart!: (session: DesktopHostSessionInfo) => void;
    const startSessionPromise = new Promise<DesktopHostSessionInfo>((resolve) => {
      resolveStart = resolve;
    });
    const session: DesktopHostSessionInfo = {
      roomCode: 'P2P-9K2M4Q',
      roomId: 'room_stale_1',
      signalingWsUrl: 'wss://signal.monkeyslaw.cc/ws/p2p/P2P-9K2M4Q?role=host',
      hostToken: 'host_secret_token_stale',
      iceServers: [],
    };
    const bridge = makeMockDesktopHostBridge(session);
    bridge.startHostSession = vi.fn(() => startSessionPromise);

    const controller = {
      start: vi.fn(),
      stop: vi.fn(),
      getStats: vi.fn<() => HostP2pBridgeStats>(() => ({
        connectedGuests: 0,
        directCount: 0,
        relayCount: 0,
        signalingConnected: true,
      })),
      onStatsChange: vi.fn(() => vi.fn()),
    };

    const createdSockets: WebSocketLike[] = [];
    const transport = new GameTransport(
      {},
      {
        wsUrl: 'wss://central.example/ws',
        storage: null,
        createWebSocket: () => {
          const sock: WebSocketLike = {
            readyState: 0,
            binaryType: 'arraybuffer',
            send: vi.fn(),
            close: vi.fn(),
            onopen: null,
            onmessage: null,
            onclose: null,
            onerror: null,
          };
          createdSockets.push(sock);
          return sock;
        },
      },
    );
    const connectHostP2pSpy = vi.spyOn(transport, 'connectHostP2p').mockImplementation(() => {});

    let connectingAction = false;
    const setConnectingAction = vi.fn((next: boolean | ((prev: boolean) => boolean)) => {
      connectingAction = typeof next === 'function' ? next(connectingAction) : next;
    });
    const setErrorBanner = vi.fn();

    let p2pActions: ReturnType<typeof useP2pRoomActions> | null = null;
    function Harness() {
      const paramsRef = {
        current: {
          locale: 'en' as const,
          messages: getMessages('en'),
          selectedFighterId: 'bramble' as const,
          transport,
          interpolator: { reset: vi.fn() } as unknown as UseP2pRoomActionsParams['interpolator'],
          setErrorBanner,
          setConnectingAction,
          getHostBridge: () => bridge,
          createBridgeController: () => controller,
        },
      };
      p2pActions = useP2pRoomActions(paramsRef);
      return null;
    }

    renderToStaticMarkup(createElement(Harness));
    expect(p2pActions).not.toBeNull();

    // Wire the exact transport disconnect hook used by useArenaTransportBinding
    attachArenaTransportCallbacks(
      transport,
      {
        onConnectionState: (state) => {
          if (state === 'connected' || state === 'disconnected') setConnectingAction(false);
        },
      },
      {
        onSessionDisconnected: () => {
          p2pActions!.stopP2pHostSession({ fromTransportDisconnect: true });
        },
      },
    );

    // 1. Start a prior non-P2P join attempt so transport is currently 'connecting'
    transport.connect({ playerName: 'OldAttempt', roomCode: 'OLD123' });
    expect(transport.getConnectionState()).toBe('connecting');

    // 2. Launch P2P host while prior socket is in flight; simulate an additional stale disconnect mid-await
    setConnectingAction(true);
    const launchPromise = p2pActions!.launchP2pHostRoom('HostHero', false, false);
    // Transport disconnected prior socket synchronously and kept connectingAction = true
    expect(connectingAction).toBe(true);
    // Simulate a late stale onSessionDisconnected firing while startHostSession is still pending
    expect(p2pActions!.stopP2pHostSession({ fromTransportDisconnect: true })).toBe(false);

    resolveStart(session);
    await launchPromise;

    expect(bridge.stopHostSession).not.toHaveBeenCalled();
    expect(controller.start).toHaveBeenCalledTimes(1);
    expect(connectHostP2pSpy).toHaveBeenCalledWith({
      playerName: 'HostHero',
      roomCode: 'P2P-9K2M4Q',
      bridge,
      fighterId: 'bramble',
    });

    // 3. Superseding P2P launch while startHostSession is pending stops host without clobbering superseding connectingAction
    let resolveAborted!: (s: DesktopHostSessionInfo) => void;
    bridge.startHostSession = vi.fn(
      () =>
        new Promise<DesktopHostSessionInfo>((resolve) => {
          resolveAborted = resolve;
        }),
    );
    setConnectingAction(true);
    const abortedLaunch = p2pActions!.launchP2pHostRoom('HostHero', false, false);
    p2pActions!.stopP2pHostSession(); // superseded by non-P2P join/create
    resolveAborted(session);
    await abortedLaunch;

    expect(connectingAction).toBe(true);
    expect(bridge.stopHostSession).toHaveBeenCalled();
    expect(connectHostP2pSpy).toHaveBeenCalledTimes(1);

    transport.disconnect();
  });

  it('distinguishes signaling reconnecting vs expired room code in p2pStatusStore and LobbyP2pStatusBadge', () => {
    const reconnectingStats: P2pHostUiStats = {
      connectedGuests: 1,
      directCount: 1,
      relayCount: 0,
      signalingConnected: false,
      signalingExpired: false,
    };
    setP2pHostStats(reconnectingStats, 'P2P-8F3K9A');
    expect(getP2pUiStatusSnapshot().hostStats?.signalingExpired).toBe(false);

    const reconnHtmlEn = renderWithLocale(
      'en',
      createElement(LobbyP2pStatusBadge, { roomCode: 'P2P-8F3K9A', isHost: true }),
    );
    expect(reconnHtmlEn).toContain('data-p2p-signaling="reconnecting"');
    expect(reconnHtmlEn).toContain('bg-[#f4c430]');
    expect(reconnHtmlEn).toContain(EN_MESSAGES.p2pHost.statusSignalingReconnecting);

    const expiredStats: P2pHostUiStats = {
      ...reconnectingStats,
      signalingExpired: true,
    };
    setP2pHostStats(expiredStats, 'P2P-8F3K9A');
    expect(getP2pUiStatusSnapshot().hostStats?.signalingExpired).toBe(true);

    const expiredHtmlEn = renderWithLocale(
      'en',
      createElement(LobbyP2pStatusBadge, { roomCode: 'P2P-8F3K9A', isHost: true }),
    );
    expect(expiredHtmlEn).toContain('data-p2p-signaling="expired"');
    expect(expiredHtmlEn).toContain('bg-[#fb7185]');
    expect(expiredHtmlEn).toContain(EN_MESSAGES.p2pHost.statusSignalingExpired);

    const expiredHtmlZh = renderWithLocale(
      'zh-CN',
      createElement(LobbyP2pStatusBadge, { roomCode: 'P2P-8F3K9A', isHost: true }),
    );
    expect(expiredHtmlZh).toContain('data-p2p-signaling="expired"');
    expect(expiredHtmlZh).toContain(ZH_CN_MESSAGES.p2pHost.statusSignalingExpired);
  });

  it('builds shareable signaling-origin invite links for P2P rooms on Desktop custom protocol and SpectatorHud', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.stubGlobal('window', {
      location: { origin: 'monkeyslaw-client://app' },
      desktopHost: {
        ...makeMockDesktopHostBridge(),
        signalingUrls: ['https://signal-edge.example/'],
      },
    });

    expect(buildLobbyInviteUrl('p2p-8f3k9a')).toBe('https://signal-edge.example/room/P2P-8F3K9A');
    expect(buildLobbyInviteUrl('P2P-8F3K9A', { spectate: true })).toBe(
      'https://signal-edge.example/room/P2P-8F3K9A?spectate=1',
    );
    // Central room codes still use window.location.origin when valid http(s)
    vi.stubGlobal('window', {
      location: { origin: 'https://play.monkeyslaw.cc' },
      desktopHost: {
        ...makeMockDesktopHostBridge(),
        signalingUrls: ['https://signal-edge.example/'],
      },
    });
    expect(buildLobbyInviteUrl('K9X2')).toBe('https://play.monkeyslaw.cc/room/K9X2');
    // P2P room on loopback dev server still resolves signaling origin instead of 127.0.0.1
    vi.stubGlobal('window', {
      location: { origin: 'http://127.0.0.1:5173' },
      desktopHost: {
        ...makeMockDesktopHostBridge(),
        signalingUrls: ['https://signal-edge.example'],
      },
    });
    const hudTree = captureElementTree('en', () =>
      createElement(SpectatorHud, {
        roomState: makeRoomState({ roomCode: 'P2P-8F3K9A' }),
        pveState: null,
        isHost: true,
      }),
    );
    const copyLinkBtn = findElements(
      hudTree,
      (el) => el.type === 'button' && el.props['data-testid'] === 'spectator-copy-link-btn',
    )[0];
    expect(copyLinkBtn).toBeDefined();
    (
      copyLinkBtn?.props['onClick'] as
        | ((ev: { currentTarget: { blur: () => void } }) => void)
        | undefined
    )?.({
      currentTarget: { blur: () => {} },
    });
    expect(writeText).toHaveBeenCalledWith(
      'https://signal-edge.example/room/P2P-8F3K9A?spectate=1',
    );
  });

  it('uses elastic min-height header on LobbySettingsSidebar so P2P room code and status badge do not clip', () => {
    setP2pPathMode('host_local');
    setP2pHostStats(
      { connectedGuests: 2, directCount: 1, relayCount: 1, signalingConnected: true },
      'P2P-8F3K9A',
    );
    const p2pRoom = makeRoomState({ roomCode: 'P2P-8F3K9A' });
    const sidebarHtml = renderWithLocale(
      'en',
      createElement(LobbySettingsSidebar, {
        titleId: 'settings-title',
        idPrefix: 'settings',
        roomState: p2pRoom,
        isHost: true,
        modeGroup: 'pvp',
        activeModeLabel: 'Standard Brawl',
        activeDifficulty: 'normal',
        activeSection: 'stage',
        onSelectSection: () => {},
      }),
    );
    expect(sidebarHtml).toContain('md:min-h-[88px]');
    expect(sidebarHtml).toContain('md:py-3');
    expect(sidebarHtml).not.toContain('md:h-[88px]');
    expect(sidebarHtml).toContain('data-testid="lobby-copy-p2p-code-btn"');
    expect(sidebarHtml).toContain('data-testid="lobby-p2p-status-badge"');
  });

  it('hides deck share section for P2P rooms, disables Rift Gate deck input for non-hosts, and routes P2P host deck launch locally', async () => {
    const baseAwardsProps = {
      roomId: 'room_1',
      matchId: 'match_1',
      timeLeftSec: 12,
      players: makeRoomState().players,
      awards: [],
      activeRules: [
        {
          slotIndex: 0,
          rule: {
            id: 'mod_1',
            title: 'Moon-Jump Chaos',
            monkeyPawNote: 'Floaty!',
            category: 'physics' as const,
            iconEmoji: '🌙',
            fairnessMode: 'symmetric' as const,
            origin: 'fallback' as const,
          },
          status: 'ACTIVE' as const,
          activatedAtRound: 1,
          evictVotes: 0,
        },
      ],
      isHost: true,
      onSaveDeck: vi.fn(async () => ({
        deckId: 'deck_1',
        sharePath: '/?deck=deck_1',
        preview: {
          schemaVersion: 1 as const,
          deckId: 'deck_1',
          createdAt: '2026-12-03T00:00:00.000Z',
          rules: [],
        },
      })),
      onPlayAgain: () => {},
    };

    const onlineAwardsHtml = renderWithLocale(
      'en',
      createElement(MatchAwardsModal, { ...baseAwardsProps, hideDeckShare: false }),
    );
    expect(onlineAwardsHtml).toContain('data-testid="awards-share-deck-section"');

    const p2pAwardsHtml = renderWithLocale(
      'en',
      createElement(MatchAwardsModal, { ...baseAwardsProps, hideDeckShare: true }),
    );
    expect(p2pAwardsHtml).not.toContain('data-testid="awards-share-deck-section"');

    // Non-host guest cannot type or submit a deck in RiftCrucibleGateModal
    const onOpenDeckReplay = vi.fn();
    const guestGateTree = captureElementTree('en', () =>
      createElement(RiftCrucibleGateModal, {
        isHost: false,
        onEnterPvpMode: () => {},
        onOpenDeckReplay,
        onReturnWorldMap: () => {},
        onClose: () => {},
      }),
    );
    const deckInput = findElements(
      guestGateTree,
      (el) => el.props['data-testid'] === 'rift-gate-deck-input',
    )[0];
    const deckBtn = findElements(
      guestGateTree,
      (el) => el.props['data-testid'] === 'rift-gate-deck-submit-btn',
    )[0];
    expect(deckInput?.props['disabled']).toBe(true);
    expect(deckBtn?.props['disabled']).toBe(true);
    const deckForm = findElements(guestGateTree, (el) => el.type === 'form')[0];
    (deckForm?.props['onSubmit'] as ((ev: { preventDefault: () => void }) => void) | undefined)?.({
      preventDefault: () => {},
    });
    expect(onOpenDeckReplay).not.toHaveBeenCalled();

    // P2P host handleLaunchDeck routes through startHostSession({ playerName, deckId }) without stopping warm child or hitting central createRoom
    const rehostedSession: DesktopHostSessionInfo = {
      roomCode: 'P2P-DECK77',
      roomId: 'room_deck_77',
      signalingWsUrl: 'wss://signal.monkeyslaw.cc/ws/p2p/P2P-DECK77?role=host',
      hostToken: 'host_tok_deck',
      iceServers: [],
    };
    const bridge = makeMockDesktopHostBridge();
    const controller = {
      start: vi.fn(),
      stop: vi.fn(),
      getStats: vi.fn<() => HostP2pBridgeStats>(() => ({
        connectedGuests: 0,
        directCount: 0,
        relayCount: 0,
        signalingConnected: true,
      })),
      onStatsChange: vi.fn(() => vi.fn()),
    };
    let joined = false;
    const createRoom = vi.fn();
    const connect = vi.fn();
    const connectHostP2p = vi.fn(() => {
      joined = true;
    });
    const leaveRoom = vi.fn(() => {
      joined = false;
    });
    const setPendingDeckConfig = vi.fn();
    const setPreviewDeckId = vi.fn();
    const onResetSession = vi.fn();
    const setErrorBanner = vi.fn();
    const setConnectingAction = vi.fn();

    const transport = {
      connect,
      connectHostP2p,
      createRoom,
      disconnect: vi.fn(),
      selectFighter: vi.fn(),
      updateRoomConfig: vi.fn(),
      leaveRoom,
      isJoined: () => joined,
      getP2pPathMode: () => (joined ? ('host_local' as const) : null),
      getSessionInfo: () => ({
        roomCode: joined ? 'P2P-8F3K9A' : null,
        reconnectToken: 'tok_host',
      }),
    } as unknown as UseRoomActionsParams['transport'];

    let captured: ReturnType<typeof useRoomActions> | null = null;
    function DeckHarness() {
      captured = useRoomActions({
        initialRoute: { roomCode: null, deckId: null, spectate: false },
        locale: 'en',
        messages: getMessages('en'),
        messagesRef: { current: getMessages('en') },
        rendererRef: { current: null },
        playerName: 'DeckHost',
        selectedFighterId: 'voltbean',
        joinCodeInput: '',
        playNetworkMode: 'p2p_host',
        transport,
        sfx: {
          unlock: vi.fn(),
          play: vi.fn(),
          clearListenerPosition: vi.fn(),
        } as unknown as UseRoomActionsParams['sfx'],
        interpolator: { reset: vi.fn() } as unknown as UseRoomActionsParams['interpolator'],
        setPendingDeckConfig,
        onResetSession,
        onSyncCameraMode: vi.fn(),
        getHostBridge: () => bridge,
        createBridgeController: () => controller,
        setCustomPlayerName: vi.fn(),
        setDefaultNickIndices: vi.fn(),
        setSelectedFighterId: vi.fn(),
        setPreviewDeckId,
        setErrorBanner,
        setConnectingAction,
        setRoomState: vi.fn(),
        pushToast: vi.fn(),
      });
      return null;
    }

    renderToStaticMarkup(createElement(DeckHarness));
    await captured!.handleQuickPlayOrCreate(false);
    expect(joined).toBe(true);

    bridge.startHostSession = vi.fn(async () => rehostedSession);
    connectHostP2p.mockClear();

    await captured!.handleLaunchDeck('deck_local_77', true, true);
    expect(createRoom).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
    // Warm host utilityProcess preserved across P2P deck re-launch
    expect(bridge.stopHostSession).not.toHaveBeenCalled();
    expect(leaveRoom).toHaveBeenCalledTimes(1);
    expect(onResetSession).toHaveBeenCalledTimes(1);
    expect(bridge.startHostSession).toHaveBeenCalledWith({
      playerName: 'DeckHost',
      deckId: 'deck_local_77',
    });
    expect(setPendingDeckConfig).toHaveBeenCalledWith({
      pureDeckReplay: true,
      autoFillBots: true,
    });
    expect(setPreviewDeckId).toHaveBeenCalledWith(null);
    expect(connectHostP2p).toHaveBeenCalledWith({
      playerName: 'DeckHost',
      roomCode: 'P2P-DECK77',
      bridge,
      deckId: 'deck_local_77',
      fighterId: 'voltbean',
    });
  });

  it('ignores sticky online hostAsSpectator state in p2p_host mode and disconnects stale sockets before online createRoom', async () => {
    const bridge = makeMockDesktopHostBridge();
    const controller = {
      start: vi.fn(),
      stop: vi.fn(),
      getStats: vi.fn<() => HostP2pBridgeStats>(() => ({
        connectedGuests: 0,
        directCount: 0,
        relayCount: 0,
        signalingConnected: true,
      })),
      onStatsChange: vi.fn(() => vi.fn()),
    };
    const callOrder: string[] = [];
    const disconnect = vi.fn(() => {
      callOrder.push('disconnect');
    });
    const createRoom = vi.fn(async () => {
      callOrder.push('createRoom');
      return { roomCode: 'ONL99' };
    });
    const connect = vi.fn();
    const connectHostP2p = vi.fn();

    let mode: 'p2p_host' | 'online' = 'p2p_host';
    const transport = {
      connect,
      connectHostP2p,
      createRoom,
      disconnect,
      selectFighter: vi.fn(),
      updateRoomConfig: vi.fn(),
      leaveRoom: vi.fn(),
      isJoined: () => false,
      getSessionInfo: () => ({ roomCode: null, reconnectToken: null }),
    } as unknown as UseRoomActionsParams['transport'];

    let captured: ReturnType<typeof useRoomActions> | null = null;
    function ModeSwitchHarness() {
      captured = useRoomActions({
        initialRoute: { roomCode: null, deckId: null, spectate: false },
        locale: 'en',
        messages: getMessages('en'),
        messagesRef: { current: getMessages('en') },
        rendererRef: { current: null },
        playerName: 'ModeSwitcher',
        selectedFighterId: 'bramble',
        joinCodeInput: '',
        playNetworkMode: mode,
        hostAsSpectator: true,
        transport,
        sfx: {
          unlock: vi.fn(),
          play: vi.fn(),
          clearListenerPosition: vi.fn(),
        } as unknown as UseRoomActionsParams['sfx'],
        interpolator: { reset: vi.fn() } as unknown as UseRoomActionsParams['interpolator'],
        setPendingDeckConfig: vi.fn(),
        onResetSession: vi.fn(),
        onSyncCameraMode: vi.fn(),
        getHostBridge: () => bridge,
        createBridgeController: () => controller,
        setCustomPlayerName: vi.fn(),
        setDefaultNickIndices: vi.fn(),
        setSelectedFighterId: vi.fn(),
        setPreviewDeckId: vi.fn(),
        setErrorBanner: vi.fn(),
        setConnectingAction: vi.fn(),
        setRoomState: vi.fn(),
        pushToast: vi.fn(),
      });
      return null;
    }

    renderToStaticMarkup(createElement(ModeSwitchHarness));
    // B17: sticky hostAsSpectator=true from Online tab must NOT force P2P host into spectator seat
    await captured!.handleQuickPlayOrCreate(false);
    expect(connectHostP2p).toHaveBeenCalledWith({
      playerName: 'ModeSwitcher',
      roomCode: 'P2P-8F3K9A',
      bridge,
      fighterId: 'bramble',
    });

    // Switch back to online: disconnects any unjoined prior socket BEFORE createRoom and honors hostAsSpectator=true
    mode = 'online';
    renderToStaticMarkup(createElement(ModeSwitchHarness));
    callOrder.length = 0;
    await captured!.handleQuickPlayOrCreate(false);
    expect(callOrder).toEqual(['disconnect', 'createRoom']);
    expect(connect).toHaveBeenCalledWith({
      playerName: 'ModeSwitcher',
      roomCode: 'ONL99',
      participantRole: 'spectator',
    });

    // Online handleLaunchDeck also disconnects unjoined prior socket before createRoom
    callOrder.length = 0;
    await captured!.handleLaunchDeck('deck_online_1', false, false);
    expect(callOrder).toEqual(['disconnect', 'createRoom']);
  });

  it('localizes lowercase host_closed terminal disconnects and bare/URL-prefixed P2P IPC errors in EN and zh-CN', () => {
    const lowerCloseInfo = buildTerminalDisconnectInfo(1000, 'host_closed');
    expect(lowerCloseInfo).not.toBeNull();
    const enClose = localizeTerminalDisconnect(lowerCloseInfo!, 'en');
    const zhClose = localizeTerminalDisconnect(lowerCloseInfo!, 'zh-CN');
    expect(enClose).not.toContain('host_closed');
    expect(enClose).not.toContain('Disconnected (');
    expect(zhClose).not.toContain('host_closed');
    expect(zhClose).not.toContain('已断开连接（');
    expect(zhClose).toMatch(/[\u3400-\u9fff]/);

    for (const rawErr of [
      new Error('FORBIDDEN'),
      new Error("Error invoking remote method 'desktop-host:local-rest': Error: FORBIDDEN"),
      new Error('HOST_UNAVAILABLE'),
      new Error(
        "Error invoking remote method 'desktop-host:start': Error: P2P_SIGNALING_FAILED: https://signal.monkeyslaw.cc/api/p2p/rooms: fetch failed",
      ),
      new ApiClientError(
        503,
        'P2P_SIGNALING_FAILED',
        'https://signal.monkeyslaw.cc/api/p2p/rooms: fetch failed',
      ),
    ]) {
      const enMsg = localizeP2pHostError(rawErr, 'en', EN_MESSAGES);
      const zhMsg = localizeP2pHostError(rawErr, 'zh-CN', ZH_CN_MESSAGES);
      expect(enMsg).not.toBe('FORBIDDEN');
      expect(enMsg).not.toBe('HOST_UNAVAILABLE');
      expect(enMsg).not.toContain('https://signal.monkeyslaw.cc');
      expect(enMsg).not.toContain('P2P_SIGNALING_FAILED');
      expect(zhMsg).not.toContain('FORBIDDEN');
      expect(zhMsg).not.toContain('HOST_UNAVAILABLE');
      expect(zhMsg).not.toContain('https://signal.monkeyslaw.cc');
      expect(zhMsg).toMatch(/[\u3400-\u9fff]/);
    }
  });

  it('prevents superseded launch #1 rejection or resolution from tearing down active launch #2 and cleans up failed deck re-launches', async () => {
    let rejectFirst!: (err: unknown) => void;
    let resolveSecond!: (session: DesktopHostSessionInfo) => void;
    const firstPromise = new Promise<DesktopHostSessionInfo>((_resolve, reject) => {
      rejectFirst = reject;
    });
    const secondPromise = new Promise<DesktopHostSessionInfo>((resolve) => {
      resolveSecond = resolve;
    });

    const secondSession: DesktopHostSessionInfo = {
      roomCode: 'P2P-2ND888',
      roomId: 'room_2nd',
      signalingWsUrl: 'wss://signal.monkeyslaw.cc/ws/p2p/P2P-2ND888?role=host',
      hostToken: 'host_tok_2nd',
      iceServers: [],
    };
    let callIdx = 0;
    const bridge = makeMockDesktopHostBridge(secondSession);
    bridge.startHostSession = vi.fn(() => {
      callIdx += 1;
      return callIdx === 1 ? firstPromise : secondPromise;
    });

    const controller2 = {
      start: vi.fn(),
      stop: vi.fn(),
      getStats: vi.fn<() => HostP2pBridgeStats>(() => ({
        connectedGuests: 0,
        directCount: 0,
        relayCount: 0,
        signalingConnected: true,
      })),
      onStatsChange: vi.fn(() => vi.fn()),
    };

    const setErrorBanner = vi.fn();
    const setConnectingAction = vi.fn();
    const setPreviewDeckId = vi.fn();
    const connectHostP2p = vi.fn();
    let currentBridge: DesktopHostBridge | null = bridge;

    let p2pActions: ReturnType<typeof useP2pRoomActions> | null = null;
    function RaceHarness() {
      const paramsRef = {
        current: {
          locale: 'en' as const,
          messages: getMessages('en'),
          selectedFighterId: 'bramble' as const,
          transport: {
            connectHostP2p,
            isJoined: () => false,
            leaveRoom: vi.fn(),
          } as unknown as UseP2pRoomActionsParams['transport'],
          interpolator: { reset: vi.fn() } as unknown as UseP2pRoomActionsParams['interpolator'],
          setErrorBanner,
          setConnectingAction,
          setPreviewDeckId,
          getHostBridge: () => currentBridge,
          createBridgeController: () => controller2,
        },
      };
      p2pActions = useP2pRoomActions(paramsRef);
      return null;
    }

    renderToStaticMarkup(createElement(RaceHarness));
    expect(p2pActions).not.toBeNull();

    // Launch #1 starts and hangs; Launch #2 supersedes it and succeeds first
    const launch1 = p2pActions!.launchP2pHostRoom('Host1', false, false);
    const launch2 = p2pActions!.launchP2pHostRoom('Host2', false, false);
    resolveSecond(secondSession);
    await launch2;
    expect(p2pActions!.isHostingP2pRoom()).toBe(true);
    expect(controller2.start).toHaveBeenCalledTimes(1);

    // Late rejection from Launch #1 must NOT tear down Launch #2 or flash an error banner
    rejectFirst(new Error('P2P_SIGNALING_FAILED'));
    await launch1;
    expect(p2pActions!.isHostingP2pRoom()).toBe(true);
    expect(controller2.stop).not.toHaveBeenCalled();
    expect(bridge.stopHostSession).not.toHaveBeenCalled();
    expect(setErrorBanner).not.toHaveBeenCalled();

    // Deck re-launch failure with skipBridgeStop=true stops warm prevActiveBridge and clears previewDeckId
    bridge.startHostSession = vi.fn(async () => {
      throw new Error('INVALID_DECK: Deck missing');
    });
    await p2pActions!.launchP2pHostRoom('Host2', false, false, {
      deckId: 'missing_deck',
      pendingDeckConfig: { pureDeckReplay: false },
    });
    expect(p2pActions!.isHostingP2pRoom()).toBe(false);
    expect(bridge.stopHostSession).toHaveBeenCalledTimes(1);
    expect(setPreviewDeckId).toHaveBeenCalledWith(null);
    expect(setConnectingAction).toHaveBeenLastCalledWith(false);

    // Re-host, then deck re-launch when bridge becomes null stops prevActiveBridge and clears previewDeckId
    bridge.startHostSession = vi.fn(async () => secondSession);
    await p2pActions!.launchP2pHostRoom('Host2', false, false);
    expect(p2pActions!.isHostingP2pRoom()).toBe(true);
    (bridge.stopHostSession as ReturnType<typeof vi.fn>).mockClear();
    setPreviewDeckId.mockClear();
    currentBridge = null;
    await p2pActions!.launchP2pHostRoom('Host2', false, false, {
      deckId: 'deck_bridge_gone',
      pendingDeckConfig: { pureDeckReplay: true },
    });
    expect(bridge.stopHostSession).toHaveBeenCalledTimes(1);
    expect(setPreviewDeckId).toHaveBeenCalledWith(null);
  });

  it('blocks RiftCrucibleGateModal and PveTownModalHost deck replay for P2P guests even when canControlPve is true', () => {
    const onOpenDeckReplay = vi.fn();

    // 1. P2P guest with delegated canControlPve=true (isHost=true) on WebRTC direct/relay path
    setP2pPathMode('direct');
    const p2pGuestTree = captureElementTree('en', () =>
      createElement(RiftCrucibleGateModal, {
        isHost: true,
        onEnterPvpMode: () => {},
        onOpenDeckReplay,
        onReturnWorldMap: () => {},
        onClose: () => {},
      }),
    );
    const guestInput = findElements(
      p2pGuestTree,
      (el) => el.props['data-testid'] === 'rift-gate-deck-input',
    )[0];
    const guestSubmit = findElements(
      p2pGuestTree,
      (el) => el.props['data-testid'] === 'rift-gate-deck-submit-btn',
    )[0];
    expect(guestInput?.props['disabled']).toBe(true);
    expect(guestSubmit?.props['disabled']).toBe(true);

    // 2. Explicit isRoomHost=false overrides delegated isHost=true even when pathMode is idle
    resetP2pUiStatus();
    const nonRoomHostTree = captureElementTree('en', () =>
      createElement(RiftCrucibleGateModal, {
        isHost: true,
        isRoomHost: false,
        onEnterPvpMode: () => {},
        onOpenDeckReplay,
        onReturnWorldMap: () => {},
        onClose: () => {},
      }),
    );
    expect(
      findElements(nonRoomHostTree, (el) => el.props['data-testid'] === 'rift-gate-deck-input')[0]
        ?.props['disabled'],
    ).toBe(true);

    // 3. PveTownModalHost blocks onOpenDeckReplay callback when transport pathMode is direct/relay despite canControlPve=true, while allowing P2P host
    const baseTownProps = {
      sfx: { unlock: vi.fn(), play: vi.fn() } as unknown as Parameters<
        typeof PveTownModalHost
      >[0]['sfx'],
      activePveState: {
        missionId: 'ch1_whispering_woods',
        stageStyle: 'walkable_town',
        wave: 1,
        totalWaves: 1,
        livesLeft: 3,
        partyGold: 50,
      } as unknown as NonNullable<Parameters<typeof PveTownModalHost>[0]['activePveState']>,
      localPlayerId: 'guest_1',
      localPackedPlayer: null,
      canControlPve: true,
      campaignProgress: { completedChapters: [], completedSideQuests: [], discoveredSecrets: [] },
      sketchBrawlMatches: 0,
      onEnterPvpMode: () => {},
      onOpenDeckReplay,
      onOpenCodex: () => {},
    };
    const guestTownEl = PveTownModalHost({
      ...baseTownProps,
      transport: {
        isLocalSolo: () => false,
        getP2pPathMode: () => 'relay' as const,
        getSessionInfo: () => ({ roomCode: 'P2P-8F3K9A', reconnectToken: 'tok' }),
        send: vi.fn(),
        allocateStatPoint: vi.fn(),
        equipPveLoadout: vi.fn(),
        buyShopItem: vi.fn(),
      } as unknown as Parameters<typeof PveTownModalHost>[0]['transport'],
    });
    (guestTownEl.props as { onOpenDeckReplay: (id: string) => void }).onOpenDeckReplay(
      'deck_from_guest',
    );
    expect(onOpenDeckReplay).not.toHaveBeenCalled();

    const hostTownEl = PveTownModalHost({
      ...baseTownProps,
      localPlayerId: 'host_1',
      transport: {
        isLocalSolo: () => false,
        getP2pPathMode: () => 'host_local' as const,
        getSessionInfo: () => ({ roomCode: 'P2P-8F3K9A', reconnectToken: 'tok' }),
        send: vi.fn(),
        allocateStatPoint: vi.fn(),
        equipPveLoadout: vi.fn(),
        buyShopItem: vi.fn(),
      } as unknown as Parameters<typeof PveTownModalHost>[0]['transport'],
    });
    (hostTownEl.props as { onOpenDeckReplay: (id: string) => void }).onOpenDeckReplay(
      'deck_from_host',
    );
    expect(onOpenDeckReplay).toHaveBeenCalledWith('deck_from_host');

    // 4. Full PveCampaignModals -> PveTownModalHost -> TownHubOverlay / WalkableTownPropDrawer -> RiftCrucibleGateModal chain
    resetP2pUiStatus();
    const townState = {
      missionId: 'ch1_whispering_woods',
      stageStyle: 'walkable_town',
      currentTownId: 'town_oakhaven',
      wave: 1,
      totalWaves: 1,
      livesLeft: 3,
      partyGold: 80,
    } as unknown as NonNullable<Parameters<typeof PveCampaignModals>[0]['activePveState']>;
    const neutralTransport = {
      isLocalSolo: () => false,
      getP2pPathMode: () => null,
      getSessionInfo: () => ({ roomCode: null, reconnectToken: null }),
      send: vi.fn(),
      allocateStatPoint: vi.fn(),
      equipPveLoadout: vi.fn(),
      buyShopItem: vi.fn(),
      abortMatch: vi.fn(),
      selectMapNode: vi.fn(),
      enterMapNode: vi.fn(),
      submitCrossroadsBargain: vi.fn(),
      advanceStory: vi.fn(),
      skipStory: vi.fn(),
      pickRelic: vi.fn(),
      nextChapter: vi.fn(),
      playAgain: vi.fn(),
      retryChapter: vi.fn(),
    } as unknown as Parameters<typeof PveCampaignModals>[0]['transport'];
    const baseCampaignProps = {
      transport: neutralTransport,
      sfx: { unlock: vi.fn(), play: vi.fn(), stopStoryNarration: vi.fn() } as unknown as Parameters<
        typeof PveCampaignModals
      >[0]['sfx'],
      activePhase: 'PVE_TOWN' as const,
      activePveState: townState,
      localPlayerId: 'p2',
      localPackedPlayer: null,
      canControlPve: true,
      campaignProgress: { completedChapters: [], completedSideQuests: [], discoveredSecrets: [] },
      sketchBrawlMatches: 0,
      effectiveTimeLeft: 30,
      onOpenCodex: () => {},
      onLeaveRoom: () => {},
      onPlayStoryNarration: () => {},
      onStopStoryNarration: () => {},
    };
    const townDef = PVE_TOWN_CATALOG[0]!;
    const heroProgress = {
      level: 1,
      xp: 0,
      xpToNext: 100,
      statPoints: 0,
      stats: { str: 1, mag: 1, def: 1, agi: 1 },
      equippedWeaponId: 'oak_blade',
      equippedCompanionId: null,
      unlockedWeaponIds: ['oak_blade'],
      unlockedCompanionIds: [],
      potions: 1,
      tonics: 0,
    } as unknown as Parameters<typeof WalkableTownPropDrawer>[0]['heroProgress'];

    // 4. Full PveCampaignModals -> PveTownModalHost -> TownHubOverlay / WalkableTownPropDrawer -> RiftCrucibleGateModal chain across all 3 roles
    for (const [roomCode, isRoomHostFlag, expectedCanLaunch] of [
      ['P2P-8F3K9A', false, false],
      ['P2P-8F3K9A', true, true],
      ['K9X2', false, true],
    ] as const) {
      const classicTownState = {
        ...townState,
        stageStyle: 'classic',
      } as unknown as NonNullable<Parameters<typeof PveCampaignModals>[0]['activePveState']>;
      let capturedTownProps: Parameters<typeof PveTownModalHost>[0] | undefined;
      function InspectCampaignHarness() {
        const campaignEl = (
          PveCampaignModals as unknown as {
            type: (
              p: Parameters<typeof PveCampaignModals>[0],
            ) => ReactElement<{ children: unknown }>;
          }
        ).type({
          ...baseCampaignProps,
          activePveState: classicTownState,
          roomState: makeRoomState({ roomCode, phase: 'PVE_TOWN' }),
          isHost: isRoomHostFlag,
          onOpenDeckReplay,
        });
        const modalHostChildren = Array.isArray(campaignEl.props.children)
          ? campaignEl.props.children
          : [campaignEl.props.children];
        const townModalEl = modalHostChildren.find(
          (child: unknown) =>
            Boolean(child) &&
            typeof child === 'object' &&
            'type' in (child as Record<string, unknown>) &&
            (child as { type: unknown }).type === PveTownModalHost,
        ) as { props: Parameters<typeof PveTownModalHost>[0] } | undefined;
        capturedTownProps = townModalEl?.props;
        return null;
      }
      renderWithLocale('en', createElement(InspectCampaignHarness));
      expect(capturedTownProps?.canLaunchDeck).toBe(expectedCanLaunch);

      // Feed the live PveTownModalHost output props into both WalkableTownPropDrawer and TownHubOverlay
      const renderedWalkableHost = PveTownModalHost({
        ...capturedTownProps!,
        activePveState: townState,
      });
      const walkableProps = renderedWalkableHost.props as {
        canLaunchDeck: boolean;
        onOpenDeckReplay: (id: string) => void;
      };
      expect(walkableProps.canLaunchDeck).toBe(expectedCanLaunch);

      const drawerTree = captureElementTree('en', () =>
        createElement(WalkableTownPropDrawer, {
          serviceKind: 'pvp_crucible',
          townDef,
          partyGold: 80,
          heroProgress,
          forgedGear: [],
          activeBounties: [],
          completedBountyIds: [],
          purchasedCurioIds: [],
          isHost: true,
          canLaunchDeck: walkableProps.canLaunchDeck,
          onOrderMeal: () => {},
          onAcceptBounty: () => {},
          onClaimBounty: () => {},
          onBuyCurio: () => {},
          onEnterPvpMode: () => {},
          onOpenDeckReplay: walkableProps.onOpenDeckReplay,
          onLeaveTown: () => {},
          onClose: () => {},
        }),
      );
      expect(
        findElements(drawerTree, (el) => el.props['data-testid'] === 'rift-gate-deck-input')[0]
          ?.props['disabled'],
      ).toBe(!expectedCanLaunch);
      expect(
        findElements(drawerTree, (el) => el.props['data-testid'] === 'rift-gate-deck-submit-btn')[0]
          ?.props['disabled'],
      ).toBe(true);

      const hubTree = captureElementTree('en', () =>
        createElement(TownHubOverlay, {
          pveState: townState,
          isHost: true,
          canLaunchDeck: walkableProps.canLaunchDeck,
          initialRiftGateOpen: true,
          onTalkNpc: () => {},
          onOrderMeal: () => {},
          onAcceptBounty: () => {},
          onClaimBounty: () => {},
          onBuyCurio: () => {},
          onLeaveTown: () => {},
          onEnterPvpMode: () => {},
          onOpenDeckReplay: walkableProps.onOpenDeckReplay,
        }),
      );
      expect(
        findElements(hubTree, (el) => el.props['data-testid'] === 'rift-gate-deck-input')[0]?.props[
          'disabled'
        ],
      ).toBe(!expectedCanLaunch);

      onOpenDeckReplay.mockClear();
      walkableProps.onOpenDeckReplay(`deck_${roomCode}`);
      if (expectedCanLaunch) {
        expect(onOpenDeckReplay).toHaveBeenCalledWith(`deck_${roomCode}`);
      } else {
        expect(onOpenDeckReplay).not.toHaveBeenCalled();
      }
    }
  });

  it('preserves connectingAction when a pending P2P host launch is superseded by connectToCode or online createRoom', async () => {
    let rejectFirstP2p!: (err: unknown) => void;
    let resolveSecondP2p!: (s: DesktopHostSessionInfo) => void;
    let p2pCall = 0;
    const bridge = makeMockDesktopHostBridge();
    bridge.startHostSession = vi.fn(() => {
      p2pCall += 1;
      if (p2pCall === 1) {
        return new Promise<DesktopHostSessionInfo>((_res, rej) => {
          rejectFirstP2p = rej;
        });
      }
      return new Promise<DesktopHostSessionInfo>((res) => {
        resolveSecondP2p = res;
      });
    });

    let resolveOnlineCreate!: (res: { roomCode: string }) => void;
    const createRoom = vi.fn(
      () =>
        new Promise<{ roomCode: string }>((res) => {
          resolveOnlineCreate = res;
        }),
    );
    const connect = vi.fn();
    let connectingAction = false;
    const setConnectingAction = vi.fn((next: boolean | ((prev: boolean) => boolean)) => {
      connectingAction = typeof next === 'function' ? next(connectingAction) : next;
    });
    const setErrorBanner = vi.fn();
    let mode: 'p2p_host' | 'online' = 'p2p_host';

    const transport = {
      connect,
      connectHostP2p: vi.fn(),
      createRoom,
      disconnect: vi.fn(),
      selectFighter: vi.fn(),
      updateRoomConfig: vi.fn(),
      leaveRoom: vi.fn(),
      isJoined: () => false,
      getSessionInfo: () => ({ roomCode: null, reconnectToken: null }),
    } as unknown as UseRoomActionsParams['transport'];

    let captured: ReturnType<typeof useRoomActions> | null = null;
    function SupersedeHarness() {
      captured = useRoomActions({
        initialRoute: { roomCode: null, deckId: null, spectate: false },
        locale: 'en',
        messages: getMessages('en'),
        messagesRef: { current: getMessages('en') },
        rendererRef: { current: null },
        playerName: 'Racer',
        selectedFighterId: 'bramble',
        joinCodeInput: 'K9X2',
        playNetworkMode: mode,
        transport,
        sfx: {
          unlock: vi.fn(),
          play: vi.fn(),
          clearListenerPosition: vi.fn(),
        } as unknown as UseRoomActionsParams['sfx'],
        interpolator: { reset: vi.fn() } as unknown as UseRoomActionsParams['interpolator'],
        setPendingDeckConfig: vi.fn(),
        onResetSession: vi.fn(),
        onSyncCameraMode: vi.fn(),
        getHostBridge: () => bridge,
        setCustomPlayerName: vi.fn(),
        setDefaultNickIndices: vi.fn(),
        setSelectedFighterId: vi.fn(),
        setPreviewDeckId: vi.fn(),
        setErrorBanner,
        setConnectingAction,
        setRoomState: vi.fn(),
        pushToast: vi.fn(),
      });
      return null;
    }

    renderToStaticMarkup(createElement(SupersedeHarness));
    // 1. P2P launch #1 superseded by connectToCode; late P2P rejection keeps connectingAction === true
    const p2pAttempt1 = captured!.handleQuickPlayOrCreate(false);
    expect(connectingAction).toBe(true);
    captured!.handleJoinByCode({ preventDefault: () => {} } as unknown as Parameters<
      ReturnType<typeof useRoomActions>['handleJoinByCode']
    >[0]);
    expect(connect).toHaveBeenCalledWith({
      playerName: 'Racer',
      roomCode: 'K9X2',
      fighterId: 'bramble',
    });
    rejectFirstP2p(new Error('P2P_SIGNALING_FAILED'));
    await p2pAttempt1;
    expect(connectingAction).toBe(true);
    expect(setErrorBanner).not.toHaveBeenCalledWith(expect.stringContaining('signaling'));

    // 2. P2P launch #2 superseded by online createRoom; late P2P resolution keeps connectingAction === true
    const p2pAttempt2 = captured!.handleQuickPlayOrCreate(false);
    mode = 'online';
    renderToStaticMarkup(createElement(SupersedeHarness));
    const onlineAttempt = captured!.handleQuickPlayOrCreate(false);
    resolveSecondP2p({
      roomCode: 'P2P-STALE9',
      roomId: 'room_stale_9',
      signalingWsUrl: 'wss://signal.monkeyslaw.cc/ws/p2p/P2P-STALE9?role=host',
      hostToken: 'tok_stale',
      iceServers: [],
    });
    await p2pAttempt2;
    expect(connectingAction).toBe(true);
    resolveOnlineCreate({ roomCode: 'ONL77' });
    await onlineAttempt;
  });

  it('resolves signaling origin for P2P codes in StartOnlineHostControls buildSpectatorShareUrl and covers shouldRouteDeckLaunchToP2pHost branches', () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const mockBridge = makeMockDesktopHostBridge();
    vi.stubGlobal('window', {
      location: { origin: 'monkeyslaw-client://app' },
      desktopHost: {
        ...mockBridge,
        signalingUrls: ['https://signal-edge.example/'],
      },
    });

    expect(buildSpectatorShareUrl('p2p-8f3k9a')).toBe(
      'https://signal-edge.example/room/P2P-8F3K9A?spectate=1',
    );
    expect(buildSpectatorShareUrl('k9x2', 'https://arena.example')).toBe(
      'https://arena.example/room/K9X2?spectate=1',
    );

    const controlsTree = captureElementTree('en', () =>
      createElement(StartOnlineHostControls, {
        playNetworkMode: 'online',
        onChangePlayNetworkMode: () => {},
        hostAsSpectator: true,
        onToggleHostAsSpectator: () => {},
        roomCodePreview: 'P2P-8F3K9A',
      }),
    );
    const copySpectateBtn = findElements(
      controlsTree,
      (el) => el.type === 'button' && el.props['data-testid'] === 'start-copy-spectate-link-btn',
    )[0];
    expect(copySpectateBtn).toBeDefined();
    (
      copySpectateBtn?.props['onClick'] as
        | ((ev: { currentTarget: { blur: () => void } }) => void)
        | undefined
    )?.({
      currentTarget: { blur: () => {} },
    });
    expect(writeText).toHaveBeenCalledWith(
      'https://signal-edge.example/room/P2P-8F3K9A?spectate=1',
    );

    // Exhaustive fallback branch coverage for shouldRouteDeckLaunchToP2pHost
    expect(
      shouldRouteDeckLaunchToP2pHost({
        isHostingP2p: false,
        playNetworkMode: 'p2p_host',
        getHostBridge: () => null,
      }),
    ).toBe(false);
    expect(
      shouldRouteDeckLaunchToP2pHost({
        isHostingP2p: false,
        activeRoomCode: 'P2P-8F3K9A',
        isHost: true,
        transportPathMode: null,
        getHostBridge: () => mockBridge,
      }),
    ).toBe(true);
    expect(
      shouldRouteDeckLaunchToP2pHost({
        isHostingP2p: false,
        activeRoomCode: 'P2P-8F3K9A',
        isHost: false,
        getHostBridge: () => mockBridge,
      }),
    ).toBe(false);
    expect(
      shouldRouteDeckLaunchToP2pHost({
        isHostingP2p: false,
        activeRoomCode: 'P2P-8F3K9A',
        isHost: true,
        transportPathMode: 'direct',
        getHostBridge: () => mockBridge,
      }),
    ).toBe(false);
    expect(
      shouldRouteDeckLaunchToP2pHost({
        isHostingP2p: false,
        activeRoomCode: 'K9X2',
        playNetworkMode: 'p2p_host',
        getHostBridge: () => mockBridge,
      }),
    ).toBe(false);
    expect(
      shouldRouteDeckLaunchToP2pHost({
        isHostingP2p: false,
        activeRoomCode: null,
        playNetworkMode: 'p2p_host',
        getHostBridge: () => mockBridge,
      }),
    ).toBe(true);
    expect(
      shouldRouteDeckLaunchToP2pHost({
        isHostingP2p: false,
        activeRoomCode: null,
        playNetworkMode: 'online',
        getHostBridge: () => mockBridge,
      }),
    ).toBe(false);
  });
});
