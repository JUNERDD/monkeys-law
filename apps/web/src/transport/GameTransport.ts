import {
  BinarySnapshotDecoder,
  RECONNECT_GRACE_SEC,
  type ClientMessage,
  type FighterId,
  type InputFrameMessage,
  type ParticipantRole,
  type WireEncoding,
} from '@monkeys-law/shared';
import { createLocalSoloSocket } from './localWorker/localSoloSocket.js';
import { PacketLossMonitor } from './packetLossMonitor.js';
import { clearStoredReconnectToken, getStoredReconnectToken } from './reconnectStorage.js';
import { RoomClientCommands } from './roomClientCommands.js';
import * as Lifecycle from './transportSessionLifecycle.js';
import { VisibilityController, getVisibilityDocument } from './visibilityMonitor.js';
import * as WebRtc from './webrtc/index.js';
import {
  DEFAULT_WS_CLIENT_PING_INTERVAL_MS,
  DEFAULT_WS_CLIENT_PONG_TIMEOUT_MS,
  WsHeartbeatController,
} from './wsHeartbeat.js';
import { ReconnectScheduler, normalizeConnectParams, serializeClientFrame } from './wsProtocol.js';
import {
  closeSocketQuietly,
  deriveDefaultWsUrl,
  wrapBrowserWebSocket,
  type ConnectParams,
  type ConnectionState,
  type GameTransportCallbacks,
  type GameTransportOptions,
  type GameTransportP2pPathMode,
  type LocalSoloConnectParams,
} from './wsTypes.js';

export { ApiClientError, parseErrorResponse, readJsonResponse } from './httpJson.js';
export type { FetchLike } from './httpJson.js';
export * from './reconnectStorage.js';
export {
  createRoom,
  deleteHostLlmConfig,
  fetchDeckPreview,
  refreshHostLlmModels,
  saveDeckSnapshot,
  setHostLlmConfig,
  verifyHostLlmConfig,
} from './roomRestApi.js';
export {
  DEFAULT_WS_CLIENT_PING_INTERVAL_MS,
  DEFAULT_WS_CLIENT_PONG_TIMEOUT_MS,
  WsHeartbeatController,
} from './wsHeartbeat.js';
export { deriveDefaultWsUrl } from './wsTypes.js';
export type {
  ConnectParams,
  ConnectionState,
  GameTransportCallbacks,
  GameTransportOptions,
  GameTransportP2pPathMode,
  LocalSoloConnectParams,
  TerminalDisconnectInfo,
  WebSocketCloseEventLike,
  WebSocketFactory,
  WebSocketLike,
} from './wsTypes.js';
export type HostP2pConnectParams = WebRtc.HostP2pConnectParams;

const WS_OPEN = 1;
const MIN_DEFAULT_RECONNECT_WINDOW_MS = 45_000;

export class GameTransport extends RoomClientCommands {
  private readonly endpointConfig: WebRtc.TransportEndpointResolverConfig;
  private readonly storage: Storage | null | undefined;
  private readonly fallbackStorage: Storage | null | undefined;
  private readonly nowMs: () => number;
  private readonly preferredWireEncoding: WireEncoding | undefined;
  private readonly reconnect: ReconnectScheduler;
  private readonly heartbeat: WsHeartbeatController;
  private readonly packetLoss = new PacketLossMonitor();
  private readonly binaryDecoder = new BinarySnapshotDecoder();
  private readonly visibility = new VisibilityController();
  private readonly session = Lifecycle.createTransportSessionState();
  private readonly sessionHost: Lifecycle.TransportSessionHost;
  private activeEndpoint: WebRtc.ResolvedTransportEndpoint | null = null;
  private hostP2pBridge: WebRtc.DesktopHostBridge | null = null;
  private lastP2pPathMode: GameTransportP2pPathMode = null;
  private callbacks: GameTransportCallbacks;

  constructor(callbacks: GameTransportCallbacks = {}, options: GameTransportOptions = {}) {
    super(options.apiBaseUrl ?? '', options.fetchImpl);
    this.callbacks = callbacks;
    const wsUrl = options.wsUrl ?? deriveDefaultWsUrl();
    const createWs = options.createWebSocket ?? ((url) => wrapBrowserWebSocket(new WebSocket(url)));
    this.endpointConfig = WebRtc.buildEndpointResolverConfig(wsUrl, createWs, options, (m) =>
      this.emitP2pPathMode(m),
    );
    this.storage = options.storage;
    this.fallbackStorage = options.fallbackStorage;
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.preferredWireEncoding = options.wireEncoding;
    const defaultWindowMs = Math.max(MIN_DEFAULT_RECONNECT_WINDOW_MS, RECONNECT_GRACE_SEC * 1000);
    this.reconnect = new ReconnectScheduler(
      this.nowMs,
      options.reconnectWindowMs ?? defaultWindowMs,
      options.baseBackoffMs ?? 300,
      options.maxBackoffMs ?? 3000,
    );
    this.heartbeat = new WsHeartbeatController(
      {
        sendPing: () => this.sendPing(),
        onTimeout: () => Lifecycle.handleTransportHeartbeatTimeout(this.sessionHost),
      },
      options.heartbeatIntervalMs ?? DEFAULT_WS_CLIENT_PING_INTERVAL_MS,
      options.heartbeatTimeoutMs ?? DEFAULT_WS_CLIENT_PONG_TIMEOUT_MS,
    );
    this.sessionHost = {
      session: this.session,
      storage: this.storage,
      fallbackStorage: this.fallbackStorage,
      preferredWireEncoding: this.preferredWireEncoding,
      nowMs: this.nowMs,
      reconnect: this.reconnect,
      heartbeat: this.heartbeat,
      packetLoss: this.packetLoss,
      binaryDecoder: this.binaryDecoder,
      getCallbacks: () => this.callbacks,
      setState: (next) => this.setState(next),
      detachVisibility: () => this.visibility.detach(),
      syncSoloVisibility: (force) => this.syncSoloVisibility(force),
      sendMessage: (msg) => this.send(msg),
      closeCurrentSocket: () => this.closeCurrentSocket(),
      openReconnectSocket: () => this.openSocket(true),
      onTransportDisconnected: () => this.clearActiveP2pEndpoint(),
    };
  }

  setCallbacks = (callbacks: GameTransportCallbacks): void => {
    this.callbacks = callbacks;
  };
  getConnectionState = (): ConnectionState => this.session.state;
  getWireEncoding = (): WireEncoding => this.session.wireEncoding;
  getPacketLossPct = (): number | null => this.packetLoss.getLossPct();
  getProtocolErrorCount = (): number => this.packetLoss.getProtocolErrorCount();
  getP2pPathMode = (): GameTransportP2pPathMode => this.activeEndpoint?.getP2pPathMode() ?? null;
  isLocalSolo = (): boolean => this.session.localSoloMode;
  isJoined = (): boolean => this.session.state === 'connected' && this.session.hasJoinedRoom;
  getParticipantRole = (): ParticipantRole | undefined =>
    this.session.lastConnectParams?.participantRole;
  getSessionInfo = () => ({
    playerId: this.session.playerId,
    roomCode: this.session.roomCode,
    roomId: this.session.roomId,
    reconnectToken: this.session.reconnectToken,
  });

  setSoloMenuPaused = (paused: boolean): void => {
    this.session.soloMenuPaused = Boolean(paused);
    this.syncSoloVisibility();
  };

  connect(params: ConnectParams): void {
    this.startRemoteConnect(params, null);
  }

  connectHostP2p(params: HostP2pConnectParams): void {
    const bridge = params.bridge ?? WebRtc.getDesktopHostBridge();
    if (!bridge) throw new Error('Desktop host bridge is unavailable.');
    this.startRemoteConnect(params, bridge);
  }

  connectLocalSolo(params: LocalSoloConnectParams): void {
    this.resetTransportBeforeConnect(true);
    this.session.playerId =
      this.session.roomCode =
      this.session.roomId =
      this.session.reconnectToken =
        null;
    this.session.lastConnectParams = {
      playerName: params.playerName,
      ...(params.fighterId ? { fighterId: params.fighterId } : {}),
    };
    this.visibility.attach(
      (hidden) => {
        if (!hidden) this.packetLoss.resetWindow();
        this.syncSoloVisibility();
      },
      () => {
        this.packetLoss.resetWindow();
        this.syncSoloVisibility();
      },
    );
    this.setState('connecting');
    const socket = createLocalSoloSocket({
      ...(params.initialConfig !== undefined ? { initialConfig: params.initialConfig } : {}),
      ...(params.matchSeed !== undefined ? { matchSeed: params.matchSeed } : {}),
      ...(params.tickMs !== undefined ? { tickMs: params.tickMs } : {}),
      nowMs: this.nowMs,
    });
    Lifecycle.bindTransportSocketHandlers(this.sessionHost, socket, true);
  }

  disconnect(): void {
    this.session.intentionalDisconnect = true;
    this.resetSessionTransientFlags(false);
    this.heartbeat.stop();
    this.visibility.detach();
    this.binaryDecoder.reset();
    this.packetLoss.reset();
    this.reconnect.clear();
    this.closeCurrentSocket();
    this.clearActiveP2pEndpoint();
    this.setState('disconnected');
  }

  leaveRoom(): void {
    this.send({ type: 'LEAVE_ROOM' });
    if (!this.session.localSoloMode && this.session.roomCode) {
      clearStoredReconnectToken(this.session.roomCode, this.storage, this.fallbackStorage);
    }
    this.session.reconnectToken =
      this.session.playerId =
      this.session.roomCode =
      this.session.roomId =
        null;
    this.session.lastConnectParams = null;
    this.disconnect();
  }

  override send(msg: ClientMessage): boolean {
    if (!this.session.ws || this.session.ws.readyState !== WS_OPEN) return false;
    this.session.ws.send(serializeClientFrame(msg, this.session.wireEncoding));
    return true;
  }

  sendInput(frame: Omit<InputFrameMessage, 'type'>): boolean {
    return this.isJoined() ? this.send({ type: 'INPUT', ...frame }) : false;
  }
  selectFighter(fighterId: FighterId): boolean {
    if (this.session.lastConnectParams) {
      this.session.lastConnectParams = { ...this.session.lastConnectParams, fighterId };
    }
    return this.send({ type: 'SELECT_FIGHTER', fighterId });
  }
  sendPing(): boolean {
    return this.send({ type: 'PING', clientTimeMs: this.nowMs() });
  }

  private startRemoteConnect(
    params: ConnectParams,
    hostBridge: WebRtc.DesktopHostBridge | null,
  ): void {
    this.resetTransportBeforeConnect(false);
    this.hostP2pBridge = hostBridge;
    const normalized = normalizeConnectParams(params, (code) =>
      getStoredReconnectToken(code, this.storage, this.fallbackStorage, this.nowMs),
    );
    this.session.lastConnectParams = normalized;
    this.session.roomCode = normalized.roomCode ?? null;
    this.session.reconnectToken = normalized.reconnectToken ?? null;
    this.visibility.attach(
      (hidden) => Lifecycle.handleRemoteVisibilityTransition(this.sessionHost, hidden),
      () => Lifecycle.handleRemoteWakeTransition(this.sessionHost),
    );
    this.openSocket(false);
  }

  private resetSessionTransientFlags(localSolo: boolean): void {
    this.session.localSoloMode = localSolo;
    this.session.soloMenuPaused = false;
    this.session.lastSentSoloHidden = null;
    this.session.resumeReconnectOnForeground = false;
    this.session.hasJoinedRoom = false;
  }

  private resetTransportBeforeConnect(localSolo: boolean): void {
    this.heartbeat.stop();
    this.reconnect.clear();
    this.closeCurrentSocket();
    this.clearActiveP2pEndpoint();
    this.binaryDecoder.reset();
    this.packetLoss.reset();
    this.session.intentionalDisconnect = false;
    this.resetSessionTransientFlags(localSolo);
    this.session.wireEncoding = 'json';
    this.reconnect.reset();
  }

  private clearActiveP2pEndpoint(): void {
    this.hostP2pBridge = null;
    this.activeEndpoint = null;
    this.clearRestTransportOverride();
    this.emitP2pPathMode(null);
  }

  private emitP2pPathMode(mode: GameTransportP2pPathMode): void {
    if (this.lastP2pPathMode !== mode) {
      this.lastP2pPathMode = mode;
      this.callbacks.onP2pPathModeChange?.(mode);
    }
  }

  private openSocket(isReconnect: boolean): void {
    this.heartbeat.stop();
    this.session.hasJoinedRoom = false;
    this.session.wireEncoding = 'json';
    this.binaryDecoder.reset();
    this.setState(isReconnect ? 'reconnecting' : 'connecting');
    const roomCode = this.session.roomCode ?? this.session.lastConnectParams?.roomCode;
    const endpoint = WebRtc.resolveConnectEndpoint(
      roomCode,
      this.endpointConfig,
      this.hostP2pBridge,
      isReconnect,
    );
    this.activeEndpoint = endpoint;
    if (endpoint.fetchOverride) {
      this.setRestTransportOverride(endpoint.fetchOverride, endpoint.apiBaseUrlOverride);
    } else {
      this.clearRestTransportOverride();
    }
    this.emitP2pPathMode(endpoint.getP2pPathMode());
    Lifecycle.bindTransportSocketHandlers(this.sessionHost, endpoint.socket, false);
  }

  private syncSoloVisibility(force = false): void {
    if (!this.session.localSoloMode || !this.isJoined()) return;
    const hidden = Boolean(getVisibilityDocument()?.hidden) || this.session.soloMenuPaused;
    if (!force && this.session.lastSentSoloHidden === hidden) return;
    this.session.lastSentSoloHidden = hidden;
    this.send({ type: 'CLIENT_VISIBILITY', hidden });
  }

  private closeCurrentSocket(): void {
    this.session.hasJoinedRoom = false;
    this.session.wireEncoding = 'json';
    const sock = this.session.ws;
    this.session.ws = null;
    closeSocketQuietly(sock);
  }

  private setState(next: ConnectionState): void {
    if (this.session.state !== next) {
      this.session.state = next;
      this.callbacks.onConnectionState?.(next);
    }
  }
}
