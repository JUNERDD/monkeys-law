import type {
  FighterId,
  LlmStatusMessage,
  ParticipantRole,
  PongMessage,
  RoomConfigPatch,
  RoomStateMessage,
  RuleEvictedMessage,
  RuleRevealMessage,
  ServerErrorMessage,
  SketchDefinedMessage,
  SnapshotMessage,
  WelcomeMessage,
  WireEncoding,
  WishProgressMessage,
} from '@monkeys-law/shared';
import type { FetchLike } from './httpJson.js';

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface WebSocketCloseEventLike {
  readonly code?: number;
  readonly reason?: string;
}

export interface TerminalDisconnectInfo {
  readonly code?: number;
  readonly reason?: string;
  readonly replaced: boolean;
  readonly message: string;
}

export interface WebSocketLike {
  readonly readyState: number;
  binaryType?: string;
  send(data: string | Uint8Array | ArrayBuffer): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: WebSocketCloseEventLike) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

export interface GameTransportCallbacks {
  onConnectionState?: (state: ConnectionState) => void;
  onTerminalDisconnect?: (info: TerminalDisconnectInfo) => void;
  onWelcome?: (msg: WelcomeMessage) => void;
  onRoomState?: (msg: RoomStateMessage) => void;
  onSnapshot?: (msg: SnapshotMessage) => void;
  onRuleReveal?: (msg: RuleRevealMessage) => void;
  onRuleEvicted?: (msg: RuleEvictedMessage) => void;
  onLlmStatus?: (msg: LlmStatusMessage) => void;
  onWishProgress?: (msg: WishProgressMessage) => void;
  onSketchDefined?: (msg: SketchDefinedMessage) => void;
  onServerError?: (msg: ServerErrorMessage) => void;
  onPong?: (msg: PongMessage) => void;
  onProtocolError?: (reason: string, code?: 'PROTOCOL_ERROR') => void;
}

export interface ConnectParams {
  playerName: string;
  roomCode?: string;
  deckId?: string;
  reconnectToken?: string;
  fighterId?: FighterId;
  participantRole?: ParticipantRole;
}

export interface LocalSoloConnectParams {
  playerName: string;
  fighterId?: FighterId;
  initialConfig?: RoomConfigPatch;
  matchSeed?: number;
  tickMs?: number;
}

export interface GameTransportOptions {
  wsUrl?: string;
  apiBaseUrl?: string;
  storage?: Storage | null;
  fallbackStorage?: Storage | null;
  fetchImpl?: FetchLike;
  createWebSocket?: WebSocketFactory;
  nowMs?: () => number;
  reconnectWindowMs?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  heartbeatIntervalMs?: number;
  heartbeatTimeoutMs?: number;
  wireEncoding?: WireEncoding;
}

export function deriveDefaultWsUrl(): string {
  if (typeof window === 'undefined' || !window.location) {
    return 'ws://localhost:3001/ws';
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export function isSessionReplacedClose(code?: number, reason?: string): boolean {
  return code === 4000 || reason === 'replaced_by_reconnect';
}

export function isTerminalCloseCode(code?: number, reason?: string): boolean {
  if (isSessionReplacedClose(code, reason) || code === 1000) {
    return true;
  }
  return typeof code === 'number' && code >= 4001 && code <= 4099;
}

export function closeSocketQuietly(sock: WebSocketLike | null): void {
  if (!sock) return;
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

export function wrapBrowserWebSocket(ws: WebSocket): WebSocketLike {
  if ('binaryType' in ws) {
    ws.binaryType = 'arraybuffer';
  }
  return {
    get readyState() {
      return ws.readyState;
    },
    get binaryType() {
      return ws.binaryType;
    },
    set binaryType(val: string) {
      ws.binaryType = val as BinaryType;
    },
    send(data: string | Uint8Array | ArrayBuffer) {
      if (data instanceof Uint8Array) {
        ws.send(
          data.buffer instanceof ArrayBuffer
            ? (data as Uint8Array<ArrayBuffer>)
            : new Uint8Array(data),
        );
        return;
      }
      ws.send(data);
    },
    close(code?: number, reason?: string) {
      ws.close(code, reason);
    },
    get onopen() {
      return ws.onopen as ((ev: unknown) => void) | null;
    },
    set onopen(fn: ((ev: unknown) => void) | null) {
      ws.onopen = fn ? (ev) => fn(ev) : null;
    },
    get onmessage() {
      return ws.onmessage as ((ev: { data: unknown }) => void) | null;
    },
    set onmessage(fn: ((ev: { data: unknown }) => void) | null) {
      ws.onmessage = fn ? (ev) => fn({ data: ev.data }) : null;
    },
    get onclose() {
      return ws.onclose as ((ev: WebSocketCloseEventLike) => void) | null;
    },
    set onclose(fn: ((ev: WebSocketCloseEventLike) => void) | null) {
      ws.onclose = fn ? (ev) => fn({ code: ev.code, reason: ev.reason }) : null;
    },
    get onerror() {
      return ws.onerror as ((ev: unknown) => void) | null;
    },
    set onerror(fn: ((ev: unknown) => void) | null) {
      ws.onerror = fn ? (ev) => fn(ev) : null;
    },
  };
}
