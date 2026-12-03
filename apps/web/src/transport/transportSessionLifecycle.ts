import {
  type BinarySnapshotDecoder,
  type ClientMessage,
  type WireEncoding,
} from '@monkeys-law/shared';
import type { PacketLossMonitor } from './packetLossMonitor.js';
import type { ReconnectScheduler } from './reconnectScheduler.js';
import { clearStoredReconnectToken, setStoredReconnectToken } from './reconnectStorage.js';
import { getVisibilityDocument } from './visibilityMonitor.js';
import type { WsHeartbeatController } from './wsHeartbeat.js';
import {
  buildJoinRoomMessage,
  buildTerminalDisconnectInfo,
  dispatchParsedServerMessage,
  parseServerFrameWithMeta,
  resolveRequestedWireEncoding,
} from './wsProtocol.js';
import {
  closeSocketQuietly,
  type ConnectParams,
  type ConnectionState,
  type GameTransportCallbacks,
  type WebSocketCloseEventLike,
  type WebSocketLike,
} from './wsTypes.js';

export interface TransportSessionState {
  ws: WebSocketLike | null;
  state: ConnectionState;
  wireEncoding: WireEncoding;
  localSoloMode: boolean;
  soloMenuPaused: boolean;
  lastSentSoloHidden: boolean | null;
  resumeReconnectOnForeground: boolean;
  hasJoinedRoom: boolean;
  intentionalDisconnect: boolean;
  lastConnectParams: ConnectParams | null;
  playerId: string | null;
  roomCode: string | null;
  roomId: string | null;
  reconnectToken: string | null;
}

export function createTransportSessionState(): TransportSessionState {
  return {
    ws: null,
    state: 'idle',
    wireEncoding: 'json',
    localSoloMode: false,
    soloMenuPaused: false,
    lastSentSoloHidden: null,
    resumeReconnectOnForeground: false,
    hasJoinedRoom: false,
    intentionalDisconnect: false,
    lastConnectParams: null,
    playerId: null,
    roomCode: null,
    roomId: null,
    reconnectToken: null,
  };
}

export interface TransportSessionHost {
  readonly session: TransportSessionState;
  readonly storage: Storage | null | undefined;
  readonly fallbackStorage: Storage | null | undefined;
  readonly preferredWireEncoding: WireEncoding | undefined;
  readonly nowMs: () => number;
  readonly reconnect: ReconnectScheduler;
  readonly heartbeat: WsHeartbeatController;
  readonly packetLoss: PacketLossMonitor;
  readonly binaryDecoder: BinarySnapshotDecoder;
  readonly getCallbacks: () => GameTransportCallbacks;
  readonly setState: (next: ConnectionState) => void;
  readonly detachVisibility: () => void;
  readonly syncSoloVisibility: (force?: boolean) => void;
  readonly sendMessage: (msg: ClientMessage) => boolean;
  readonly closeCurrentSocket: () => void;
  readonly openReconnectSocket: () => void;
  readonly onTransportDisconnected?: () => void;
}

export function bindTransportSocketHandlers(
  host: TransportSessionHost,
  socket: WebSocketLike,
  isLocalSolo: boolean,
): void {
  const s = host.session;
  s.ws = socket;
  socket.onopen = () => {
    if (s.ws !== socket) return;
    host.setState('connected');
    if (!s.lastConnectParams) return;
    const reqEnc: WireEncoding = isLocalSolo
      ? 'json'
      : resolveRequestedWireEncoding(socket, host.preferredWireEncoding);
    host.sendMessage(
      buildJoinRoomMessage(
        s.lastConnectParams,
        isLocalSolo ? null : s.roomCode,
        isLocalSolo ? null : s.reconnectToken,
        reqEnc,
      ),
    );
  };

  socket.onmessage = (ev) => {
    if (s.ws !== socket) return;
    if (!isLocalSolo) {
      host.heartbeat.noteInboundActivity();
    }
    const callbacks = host.getCallbacks();
    const parsed = parseServerFrameWithMeta(ev.data, callbacks.onProtocolError, host.binaryDecoder);
    if (!parsed) {
      host.packetLoss.recordProtocolError();
      return;
    }
    const { message: msg, wireMeta } = parsed;
    if (!isLocalSolo && msg.type === 'SNAPSHOT') {
      const hidden = Boolean(getVisibilityDocument()?.hidden);
      host.packetLoss.recordSnapshotTick(
        msg.snapshot.tick,
        wireMeta,
        msg.snapshot.phase,
        hidden ? undefined : host.nowMs(),
      );
    }
    dispatchParsedServerMessage(msg, callbacks, {
      onWelcomeAccepted: (welcome) => {
        host.reconnect.reset();
        s.resumeReconnectOnForeground = false;
        host.binaryDecoder.reset();
        if (!isLocalSolo) host.packetLoss.markConnected();
        s.hasJoinedRoom = true;
        s.wireEncoding = !isLocalSolo && welcome.wireEncoding === 'bin_v1' ? 'bin_v1' : 'json';
        s.playerId = welcome.playerId;
        s.roomCode = welcome.roomCode;
        s.roomId = welcome.roomId;
        s.reconnectToken = welcome.reconnectToken;
        if (isLocalSolo) {
          host.heartbeat.stop();
          host.syncSoloVisibility(true);
          return;
        }
        setStoredReconnectToken(
          welcome.roomCode,
          welcome.reconnectToken,
          host.storage,
          host.fallbackStorage,
          host.nowMs,
        );
        const hidden = Boolean(getVisibilityDocument()?.hidden);
        host.heartbeat.start(hidden);
        if (hidden) {
          host.sendMessage({ type: 'CLIENT_VISIBILITY', hidden: true });
        }
      },
      onRoomNotFound: () => {
        if (!isLocalSolo && s.roomCode) {
          clearStoredReconnectToken(s.roomCode, host.storage, host.fallbackStorage);
        }
      },
    });
  };

  socket.onerror = () => {};
  socket.onclose = (ev) => handleTransportSocketClose(host, socket, ev, isLocalSolo);
}

export function handleTransportSocketClose(
  host: TransportSessionHost,
  socket: WebSocketLike,
  ev: WebSocketCloseEventLike | undefined,
  isLocalSolo: boolean,
): void {
  const s = host.session;
  if (s.ws !== socket) return;
  s.ws = null;
  s.hasJoinedRoom = false;
  host.heartbeat.stop();
  host.binaryDecoder.reset();
  host.packetLoss.reset();
  s.wireEncoding = 'json';

  if (isLocalSolo || s.intentionalDisconnect) {
    s.localSoloMode = false;
    s.soloMenuPaused = false;
    s.lastSentSoloHidden = null;
    s.resumeReconnectOnForeground = false;
    host.detachVisibility();
    host.setState('disconnected');
    return;
  }

  const terminal = buildTerminalDisconnectInfo(
    typeof ev?.code === 'number' ? ev.code : undefined,
    typeof ev?.reason === 'string' ? ev.reason : undefined,
  );
  if (terminal) {
    s.resumeReconnectOnForeground = false;
    if (s.roomCode) {
      if (terminal.replaced) {
        clearStoredReconnectToken(s.roomCode, host.storage, host.fallbackStorage, {
          expectedToken: s.reconnectToken,
        });
      } else {
        clearStoredReconnectToken(s.roomCode, host.storage, host.fallbackStorage);
      }
    }
    s.reconnectToken = null;
    host.reconnect.clear();
    host.detachVisibility();
    host.onTransportDisconnected?.();
    host.setState('disconnected');
    host.getCallbacks().onTerminalDisconnect?.(terminal);
    return;
  }

  host.reconnect.schedule(
    () => s.intentionalDisconnect,
    () => host.setState('reconnecting'),
    () => host.openReconnectSocket(),
    () => {
      if (getVisibilityDocument()?.hidden) {
        // Mobile background clock freeze exhausted wall-clock window: stop timers and wait passively.
        s.resumeReconnectOnForeground = true;
        host.setState('reconnecting');
        return;
      }
      host.detachVisibility();
      host.onTransportDisconnected?.();
      host.setState('disconnected');
    },
  );
}

export function handleTransportHeartbeatTimeout(host: TransportSessionHost): void {
  const s = host.session;
  const sock = s.ws;
  if (!sock || s.localSoloMode || s.intentionalDisconnect) return;
  closeSocketQuietly(sock);
  handleTransportSocketClose(host, sock, { code: 1006, reason: 'heartbeat_timeout' }, false);
}

export function handleRemoteVisibilityTransition(
  host: TransportSessionHost,
  hidden: boolean,
): void {
  const s = host.session;
  if (s.localSoloMode) return;
  if (hidden) {
    host.heartbeat.setPaused(true);
    host.packetLoss.clearStallTracking();
    if (s.state === 'connected' && s.hasJoinedRoom) {
      host.sendMessage({ type: 'CLIENT_VISIBILITY', hidden: true });
    }
    return;
  }
  host.packetLoss.resetWindow();
  if (s.state === 'connected' && s.hasJoinedRoom) {
    host.sendMessage({ type: 'CLIENT_VISIBILITY', hidden: false });
    host.heartbeat.setPaused(false);
    host.heartbeat.probeNow();
    return;
  }
  wakeRemoteReconnectIfNeeded(host);
}

export function handleRemoteWakeTransition(host: TransportSessionHost): void {
  const s = host.session;
  if (s.localSoloMode || getVisibilityDocument()?.hidden) return;
  host.packetLoss.resetWindow();
  if (s.state === 'connected' && s.hasJoinedRoom) {
    host.heartbeat.setPaused(false);
    host.heartbeat.probeNow();
    return;
  }
  wakeRemoteReconnectIfNeeded(host);
}

function wakeRemoteReconnectIfNeeded(host: TransportSessionHost): void {
  const s = host.session;
  if (s.intentionalDisconnect || s.localSoloMode || !s.lastConnectParams) return;
  if (!s.resumeReconnectOnForeground && s.state !== 'reconnecting') return;
  s.resumeReconnectOnForeground = false;
  host.reconnect.resetWindowForWake();
  if (s.ws) host.closeCurrentSocket();
  host.openReconnectSocket();
}
