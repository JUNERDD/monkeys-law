import {
  RECONNECT_GRACE_SEC,
  type CampaignMissionId,
  type CampaignRelicId,
  type ClientMessage,
  type FighterId,
  type InputFrameMessage,
  type PveShopItemKind,
  type PveStatKey,
  type PveWorldMapNodeId,
  type RoomConfigPatch,
  type WireEncoding,
} from '@monkeys-law/shared';
import { PacketLossMonitor } from './packetLossMonitor.js';
import {
  clearStoredReconnectToken,
  getStoredReconnectToken,
  setStoredReconnectToken,
} from './reconnectStorage.js';
import { RoomRestClient } from './roomRestApi.js';
import {
  ReconnectScheduler,
  buildJoinRoomMessage,
  buildSyncCampaignProgressMessage,
  buildTerminalDisconnectInfo,
  dispatchParsedServerMessage,
  normalizeConnectParams,
  parseServerFrame,
  resolveRequestedWireEncoding,
  serializeClientFrame,
  type SyncCampaignProgressPayload,
} from './wsProtocol.js';
import {
  deriveDefaultWsUrl,
  wrapBrowserWebSocket,
  type ConnectParams,
  type ConnectionState,
  type GameTransportCallbacks,
  type GameTransportOptions,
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
  TerminalDisconnectInfo,
  WebSocketCloseEventLike,
  WebSocketFactory,
  WebSocketLike,
} from './wsTypes.js';

const WS_OPEN = 1;

export class GameTransport extends RoomRestClient {
  private readonly wsUrl: string;
  private readonly storage: Storage | null | undefined;
  private readonly createWebSocket: WebSocketFactory;
  private readonly nowMs: () => number;
  private readonly preferredWireEncoding: WireEncoding | undefined;
  private readonly reconnect: ReconnectScheduler;
  private readonly packetLoss = new PacketLossMonitor();
  private callbacks: GameTransportCallbacks;
  private ws: WebSocketLike | null = null;
  private state: ConnectionState = 'idle';
  private wireEncoding: WireEncoding = 'json';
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
  isJoined = (): boolean => this.state === 'connected' && this.hasJoinedRoom;
  getSessionInfo = () => ({
    playerId: this.playerId,
    roomCode: this.roomCode,
    roomId: this.roomId,
    reconnectToken: this.reconnectToken,
  });

  connect(params: ConnectParams): void {
    this.reconnect.clear();
    this.closeCurrentSocket();
    this.packetLoss.reset();
    this.intentionalDisconnect = false;
    this.hasJoinedRoom = false;
    this.reconnect.reset();

    this.lastConnectParams = normalizeConnectParams(params, (code) =>
      getStoredReconnectToken(code, this.storage),
    );
    if (this.lastConnectParams.roomCode) this.roomCode = this.lastConnectParams.roomCode;
    if (this.lastConnectParams.reconnectToken) {
      this.reconnectToken = this.lastConnectParams.reconnectToken;
    }
    this.openSocket(false);
  }

  disconnect(): void {
    this.intentionalDisconnect = true;
    this.hasJoinedRoom = false;
    this.packetLoss.reset();
    this.reconnect.clear();
    this.closeCurrentSocket();
    this.setState('disconnected');
  }

  leaveRoom(): void {
    this.send({ type: 'LEAVE_ROOM' });
    if (this.roomCode) clearStoredReconnectToken(this.roomCode, this.storage);
    this.reconnectToken = null;
    this.playerId = null;
    this.roomCode = null;
    this.roomId = null;
    this.lastConnectParams = null;
    this.disconnect();
  }

  send(msg: ClientMessage): boolean {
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
  updateRoomConfig(patch: RoomConfigPatch): boolean {
    return this.send({ type: 'UPDATE_ROOM_CONFIG', patch });
  }
  startMatch(): boolean {
    return this.send({ type: 'START_MATCH' });
  }
  submitWish(text: string, wishEpoch?: string): boolean {
    return this.send({ type: 'SUBMIT_WISH', text, ...(wishEpoch ? { wishEpoch } : {}) });
  }
  voteEvict(ruleId: string): boolean {
    return this.send({ type: 'VOTE_EVICT', ruleId });
  }
  sendVibeReact(emoji: string): boolean {
    return this.send({ type: 'VIBE_REACT', emoji });
  }
  playAgain(mode?: 'replay' | 'remix'): boolean {
    return this.send({ type: 'PLAY_AGAIN', ...(mode ? { mode } : {}) });
  }
  abortMatch(): boolean {
    return this.send({ type: 'ABORT_MATCH' });
  }
  advanceStory(): boolean {
    return this.send({ type: 'ADVANCE_STORY' });
  }
  skipStory(): boolean {
    return this.send({ type: 'SKIP_STORY' });
  }
  pickRelic(relicId: CampaignRelicId): boolean {
    return this.send({ type: 'PICK_RELIC', relicId });
  }
  nextChapter(missionId?: CampaignMissionId): boolean {
    return this.send({ type: 'NEXT_CHAPTER', ...(missionId ? { missionId } : {}) });
  }
  retryChapter(): boolean {
    return this.send({ type: 'RETRY_CHAPTER' });
  }
  selectMapNode(nodeId: PveWorldMapNodeId): boolean {
    return this.send({ type: 'SELECT_MAP_NODE', nodeId });
  }
  enterMapNode(nodeId: PveWorldMapNodeId): boolean {
    return this.send({ type: 'ENTER_MAP_NODE', nodeId });
  }
  allocateStatPoint(stat: PveStatKey): boolean {
    return this.send({ type: 'ALLOCATE_STAT_POINT', stat });
  }
  equipPveLoadout(p: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }): boolean {
    return this.send({
      type: 'EQUIP_PVE_LOADOUT',
      ...(p.weaponId !== undefined ? { weaponId: p.weaponId } : {}),
      ...(p.companionId !== undefined ? { companionId: p.companionId } : {}),
    });
  }
  buyShopItem(itemKind: PveShopItemKind, itemId?: string): boolean {
    return this.send({
      type: 'BUY_SHOP_ITEM',
      itemKind,
      ...(itemId !== undefined ? { itemId } : {}),
    });
  }
  submitCrossroadsBargain(p: {
    readonly choiceId?: string;
    readonly customWishText?: string;
  }): boolean {
    return this.send({
      type: 'SUBMIT_CROSSROADS_BARGAIN',
      ...(p.choiceId !== undefined ? { choiceId: p.choiceId } : {}),
      ...(p.customWishText !== undefined ? { customWishText: p.customWishText } : {}),
    });
  }
  syncCampaignProgress(progress: SyncCampaignProgressPayload): boolean {
    return this.send(buildSyncCampaignProgressMessage(progress));
  }
  sendPing(): boolean {
    return this.send({ type: 'PING', clientTimeMs: this.nowMs() });
  }

  private openSocket(isReconnect: boolean): void {
    this.hasJoinedRoom = false;
    this.wireEncoding = 'json';
    this.setState(isReconnect ? 'reconnecting' : 'connecting');
    const socket = this.createWebSocket(this.wsUrl);
    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.setState('connected');
      if (this.lastConnectParams) {
        const reqEnc = resolveRequestedWireEncoding(socket, this.preferredWireEncoding);
        this.send(
          buildJoinRoomMessage(this.lastConnectParams, this.roomCode, this.reconnectToken, reqEnc),
        );
      }
    };
    socket.onmessage = (ev) => {
      if (this.ws !== socket) return;
      const msg = parseServerFrame(ev.data, this.callbacks.onProtocolError);
      if (!msg) return;
      if (msg.type === 'SNAPSHOT') this.packetLoss.recordSnapshotTick(msg.snapshot.tick);
      dispatchParsedServerMessage(msg, this.callbacks, {
        onWelcomeAccepted: (welcome) => {
          this.reconnect.reset();
          this.packetLoss.markConnected();
          this.hasJoinedRoom = true;
          this.wireEncoding = welcome.wireEncoding === 'bin_v1' ? 'bin_v1' : 'json';
          this.playerId = welcome.playerId;
          this.roomCode = welcome.roomCode;
          this.roomId = welcome.roomId;
          this.reconnectToken = welcome.reconnectToken;
          setStoredReconnectToken(welcome.roomCode, welcome.reconnectToken, this.storage);
        },
        onRoomNotFound: () => {
          if (this.roomCode) clearStoredReconnectToken(this.roomCode, this.storage);
        },
      });
    };
    socket.onerror = () => {};
    socket.onclose = (ev) => {
      if (this.ws !== socket) return;
      this.ws = null;
      this.hasJoinedRoom = false;
      this.packetLoss.reset();
      this.wireEncoding = 'json';
      if (this.intentionalDisconnect) {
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
        this.setState('disconnected');
        this.callbacks.onTerminalDisconnect?.(terminal);
        return;
      }
      this.reconnect.schedule(
        () => this.intentionalDisconnect,
        () => this.setState('reconnecting'),
        () => this.openSocket(true),
        () => this.setState('disconnected'),
      );
    };
  }

  private closeCurrentSocket(): void {
    this.hasJoinedRoom = false;
    this.wireEncoding = 'json';
    if (!this.ws) return;
    const sock = this.ws;
    this.ws = null;
    sock.onopen = null;
    sock.onmessage = null;
    sock.onclose = null;
    sock.onerror = null;
    try {
      sock.close(1000, 'client_close');
    } catch {
      // Ignore close errors
    }
  }

  private setState(next: ConnectionState): void {
    if (this.state !== next) {
      this.state = next;
      this.callbacks.onConnectionState?.(next);
    }
  }
}
