import {
  BinarySnapshotDecoder,
  RECONNECT_GRACE_SEC,
  type ClientMessage,
  type FighterId,
  type InputFrameMessage,
  type WireEncoding,
} from '@monkeys-law/shared';
import { createLocalSoloSocket } from './localWorker/localSoloSocket.js';
import { PacketLossMonitor } from './packetLossMonitor.js';
import {
  clearStoredReconnectToken,
  getStoredReconnectToken,
  setStoredReconnectToken,
} from './reconnectStorage.js';
import { RoomClientCommands } from './roomClientCommands.js';
import { VisibilityController, getVisibilityDocument } from './visibilityMonitor.js';
import {
  ReconnectScheduler,
  buildJoinRoomMessage,
  buildTerminalDisconnectInfo,
  dispatchParsedServerMessage,
  normalizeConnectParams,
  parseServerFrameWithMeta,
  resolveRequestedWireEncoding,
  serializeClientFrame,
} from './wsProtocol.js';
import {
  closeSocketQuietly,
  deriveDefaultWsUrl,
  wrapBrowserWebSocket,
  type ConnectParams,
  type ConnectionState,
  type GameTransportCallbacks,
  type GameTransportOptions,
  type LocalSoloConnectParams,
  type WebSocketCloseEventLike,
  type WebSocketFactory,
  type WebSocketLike,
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
export { deriveDefaultWsUrl } from './wsTypes.js';
export type {
  ConnectParams,
  ConnectionState,
  GameTransportCallbacks,
  GameTransportOptions,
  LocalSoloConnectParams,
  TerminalDisconnectInfo,
  WebSocketCloseEventLike,
  WebSocketFactory,
  WebSocketLike,
} from './wsTypes.js';

const WS_OPEN = 1;

export class GameTransport extends RoomClientCommands {
  private readonly wsUrl: string;
  private readonly storage: Storage | null | undefined;
  private readonly createWebSocket: WebSocketFactory;
  private readonly nowMs: () => number;
  private readonly preferredWireEncoding: WireEncoding | undefined;
  private readonly reconnect: ReconnectScheduler;
  private readonly packetLoss = new PacketLossMonitor();
  private readonly binaryDecoder = new BinarySnapshotDecoder();
  private readonly visibility = new VisibilityController();
  private callbacks: GameTransportCallbacks;
  private ws: WebSocketLike | null = null;
  private state: ConnectionState = 'idle';
  private wireEncoding: WireEncoding = 'json';
  private localSoloMode = false;
  private hasJoinedRoom = false;
  private intentionalDisconnect = false;
  private lastConnectParams: ConnectParams | null = null;
  private playerId: string | null = null;
  private roomCode: string | null = null;
  private roomId: string | null = null;
  private reconnectToken: string | null = null;

  constructor(callbacks: GameTransportCallbacks = {}, options: GameTransportOptions = {}) {
    super(options.apiBaseUrl ?? '', options.fetchImpl);
    this.callbacks = callbacks;
    this.wsUrl = options.wsUrl ?? deriveDefaultWsUrl();
    this.storage = options.storage;
    this.createWebSocket =
      options.createWebSocket ?? ((url) => wrapBrowserWebSocket(new WebSocket(url)));
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.preferredWireEncoding = options.wireEncoding;
    this.reconnect = new ReconnectScheduler(
      this.nowMs,
      options.reconnectWindowMs ?? RECONNECT_GRACE_SEC * 1000,
      options.baseBackoffMs ?? 300,
      options.maxBackoffMs ?? 3000,
    );
  }

  setCallbacks = (callbacks: GameTransportCallbacks): void => {
    this.callbacks = callbacks;
  };
  getConnectionState = (): ConnectionState => this.state;
  getWireEncoding = (): WireEncoding => this.wireEncoding;
  getPacketLossPct = (): number | null => this.packetLoss.getLossPct();
  getProtocolErrorCount = (): number => this.packetLoss.getProtocolErrorCount();
  isLocalSolo = (): boolean => this.localSoloMode;
  isJoined = (): boolean => this.state === 'connected' && this.hasJoinedRoom;
  getSessionInfo = () => ({
    playerId: this.playerId,
    roomCode: this.roomCode,
    roomId: this.roomId,
    reconnectToken: this.reconnectToken,
  });

  connect(params: ConnectParams): void {
    this.resetTransportBeforeConnect(false);
    this.lastConnectParams = normalizeConnectParams(params, (code) =>
      getStoredReconnectToken(code, this.storage),
    );
    if (this.lastConnectParams.roomCode) this.roomCode = this.lastConnectParams.roomCode;
    if (this.lastConnectParams.reconnectToken) {
      this.reconnectToken = this.lastConnectParams.reconnectToken;
    }
    this.visibility.attach((hidden) => {
      if (!hidden) this.packetLoss.resetWindow();
      if (this.isJoined() && !this.localSoloMode) {
        this.send({ type: 'CLIENT_VISIBILITY', hidden });
      }
    });
    this.openSocket(false);
  }

  connectLocalSolo(params: LocalSoloConnectParams): void {
    this.resetTransportBeforeConnect(true);
    this.visibility.detach();
    this.playerId = this.roomCode = this.roomId = this.reconnectToken = null;
    this.lastConnectParams = {
      playerName: params.playerName,
      ...(params.fighterId ? { fighterId: params.fighterId } : {}),
    };
    this.setState('connecting');
    const socket = createLocalSoloSocket({
      ...(params.initialConfig !== undefined ? { initialConfig: params.initialConfig } : {}),
      ...(params.matchSeed !== undefined ? { matchSeed: params.matchSeed } : {}),
      ...(params.tickMs !== undefined ? { tickMs: params.tickMs } : {}),
      nowMs: this.nowMs,
    });
    this.attachSocketHandlers(socket, true);
  }

  disconnect(): void {
    this.intentionalDisconnect = true;
    this.localSoloMode = false;
    this.hasJoinedRoom = false;
    this.visibility.detach();
    this.binaryDecoder.reset();
    this.packetLoss.reset();
    this.reconnect.clear();
    this.closeCurrentSocket();
    this.setState('disconnected');
  }

  leaveRoom(): void {
    this.send({ type: 'LEAVE_ROOM' });
    if (!this.localSoloMode && this.roomCode) {
      clearStoredReconnectToken(this.roomCode, this.storage);
    }
    this.reconnectToken = this.playerId = this.roomCode = this.roomId = null;
    this.lastConnectParams = null;
    this.disconnect();
  }

  override send(msg: ClientMessage): boolean {
    if (!this.ws || this.ws.readyState !== WS_OPEN) return false;
    this.ws.send(serializeClientFrame(msg, this.wireEncoding));
    return true;
  }

  sendInput(frame: Omit<InputFrameMessage, 'type'>): boolean {
    return this.isJoined() ? this.send({ type: 'INPUT', ...frame }) : false;
  }
  selectFighter(fighterId: FighterId): boolean {
    if (this.lastConnectParams) this.lastConnectParams = { ...this.lastConnectParams, fighterId };
    return this.send({ type: 'SELECT_FIGHTER', fighterId });
  }
  sendPing(): boolean {
    return this.send({ type: 'PING', clientTimeMs: this.nowMs() });
  }

  private resetTransportBeforeConnect(localSolo: boolean): void {
    this.reconnect.clear();
    this.closeCurrentSocket();
    this.binaryDecoder.reset();
    this.packetLoss.reset();
    this.intentionalDisconnect = false;
    this.localSoloMode = localSolo;
    this.hasJoinedRoom = false;
    this.wireEncoding = 'json';
    this.reconnect.reset();
  }

  private openSocket(isReconnect: boolean): void {
    this.hasJoinedRoom = false;
    this.wireEncoding = 'json';
    this.binaryDecoder.reset();
    this.setState(isReconnect ? 'reconnecting' : 'connecting');
    this.attachSocketHandlers(this.createWebSocket(this.wsUrl), false);
  }

  private attachSocketHandlers(socket: WebSocketLike, isLocalSolo: boolean): void {
    this.ws = socket;
    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.setState('connected');
      if (!this.lastConnectParams) return;
      const reqEnc: WireEncoding = isLocalSolo
        ? 'json'
        : resolveRequestedWireEncoding(socket, this.preferredWireEncoding);
      this.send(
        buildJoinRoomMessage(
          this.lastConnectParams,
          isLocalSolo ? null : this.roomCode,
          isLocalSolo ? null : this.reconnectToken,
          reqEnc,
        ),
      );
    };
    socket.onmessage = (ev) => {
      if (this.ws !== socket) return;
      const parsed = parseServerFrameWithMeta(
        ev.data,
        this.callbacks.onProtocolError,
        this.binaryDecoder,
      );
      if (!parsed) {
        this.packetLoss.recordProtocolError();
        return;
      }
      const { message: msg, wireMeta } = parsed;
      if (msg.type === 'SNAPSHOT') {
        this.packetLoss.recordSnapshotTick(msg.snapshot.tick, wireMeta, msg.snapshot.phase);
      }
      dispatchParsedServerMessage(msg, this.callbacks, {
        onWelcomeAccepted: (welcome) => {
          this.reconnect.reset();
          this.binaryDecoder.reset();
          this.packetLoss.markConnected();
          this.hasJoinedRoom = true;
          this.wireEncoding = !isLocalSolo && welcome.wireEncoding === 'bin_v1' ? 'bin_v1' : 'json';
          this.playerId = welcome.playerId;
          this.roomCode = welcome.roomCode;
          this.roomId = welcome.roomId;
          this.reconnectToken = welcome.reconnectToken;
          if (!isLocalSolo) {
            setStoredReconnectToken(welcome.roomCode, welcome.reconnectToken, this.storage);
            if (getVisibilityDocument()?.hidden) {
              this.send({ type: 'CLIENT_VISIBILITY', hidden: true });
            }
          }
        },
        onRoomNotFound: () => {
          if (!isLocalSolo && this.roomCode) {
            clearStoredReconnectToken(this.roomCode, this.storage);
          }
        },
      });
    };
    socket.onerror = () => {};
    socket.onclose = (ev) => this.handleSocketClose(socket, ev, isLocalSolo);
  }

  private handleSocketClose(
    socket: WebSocketLike,
    ev: WebSocketCloseEventLike | undefined,
    isLocalSolo: boolean,
  ): void {
    if (this.ws !== socket) return;
    this.ws = null;
    this.hasJoinedRoom = false;
    this.binaryDecoder.reset();
    this.packetLoss.reset();
    this.wireEncoding = 'json';
    if (isLocalSolo || this.intentionalDisconnect) {
      this.localSoloMode = false;
      this.visibility.detach();
      this.setState('disconnected');
      return;
    }
    const terminal = buildTerminalDisconnectInfo(
      typeof ev?.code === 'number' ? ev.code : undefined,
      typeof ev?.reason === 'string' ? ev.reason : undefined,
    );
    if (terminal) {
      if (this.roomCode) clearStoredReconnectToken(this.roomCode, this.storage);
      this.reconnectToken = null;
      this.reconnect.clear();
      this.visibility.detach();
      this.setState('disconnected');
      this.callbacks.onTerminalDisconnect?.(terminal);
      return;
    }
    this.reconnect.schedule(
      () => this.intentionalDisconnect,
      () => this.setState('reconnecting'),
      () => this.openSocket(true),
      () => {
        this.visibility.detach();
        this.setState('disconnected');
      },
    );
  }

  private closeCurrentSocket(): void {
    this.hasJoinedRoom = false;
    this.wireEncoding = 'json';
    const sock = this.ws;
    this.ws = null;
    closeSocketQuietly(sock);
  }

  private setState(next: ConnectionState): void {
    if (this.state !== next) {
      this.state = next;
      this.callbacks.onConnectionState?.(next);
    }
  }
}
