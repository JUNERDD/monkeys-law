import { DEFAULT_CAMPAIGN_MISSION_ID } from '@monkeys-law/shared';
import { createElement } from 'react';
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
import { StartScreen } from '../ui/StartScreen.js';
import type { StartScreenProps } from '../ui/StartScreen.js';
import { localizeP2pHostError, useP2pRoomActions } from '../ui/app/useP2pRoomActions.js';
import type { UseP2pRoomActionsParams } from '../ui/app/useP2pRoomActions.js';
import { useRoomActions } from '../ui/app/useRoomActions.js';
import type { UseRoomActionsParams } from '../ui/app/useRoomActions.js';
import { LobbyP2pStatusBadge } from '../ui/lobby/LobbyP2pStatusBadge.js';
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
import { StartNetworkModeSwitch } from '../ui/start/StartNetworkModeSwitch.js';
import { StartOnlineHostControls } from '../ui/start/StartOnlineHostControls.js';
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
      expect(p2p.statusGuestDirect.length).toBeGreaterThan(0);
      expect(p2p.statusGuestRelay.length).toBeGreaterThan(0);
      expect(p2p.closeConfirmDetail(2)).toContain('2');
    }
    expect(ZH_CN_MESSAGES.p2pHost.modeTitle).toMatch(/[\u3400-\u9fff]/);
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

    // 3. Explicit cancellation while startHostSession is pending must stop host and clear connectingAction
    let resolveAborted!: (s: DesktopHostSessionInfo) => void;
    bridge.startHostSession = vi.fn(
      () =>
        new Promise<DesktopHostSessionInfo>((resolve) => {
          resolveAborted = resolve;
        }),
    );
    setConnectingAction(true);
    const abortedLaunch = p2pActions!.launchP2pHostRoom('HostHero', false, false);
    p2pActions!.stopP2pHostSession(); // explicit user cancel
    resolveAborted(session);
    await abortedLaunch;

    expect(connectingAction).toBe(false);
    expect(bridge.stopHostSession).toHaveBeenCalled();
    expect(connectHostP2pSpy).toHaveBeenCalledTimes(1);

    transport.disconnect();
  });
});
