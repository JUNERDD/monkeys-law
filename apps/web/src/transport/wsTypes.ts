import {
  isPlainRecord,
  type FighterId,
  type LlmStatusMessage,
  type P2pIceCandidatePayload,
  type ParticipantRole,
  type PongMessage,
  type RoomConfigPatch,
  type RoomStateMessage,
  type RuleEvictedMessage,
  type RuleRevealMessage,
  type ServerErrorMessage,
  type SketchDefinedMessage,
  type SnapshotMessage,
  type WelcomeMessage,
  type WireEncoding,
  type WishProgressMessage,
} from '@monkeys-law/shared';
import type { FetchLike } from './httpJson.js';

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export type P2pPathType = 'direct' | 'relay' | 'unknown';
export type GameTransportP2pPathMode = 'direct' | 'relay' | 'host_local' | null;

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

export interface RtcDataChannelLike {
  readonly label: string;
  readonly readyState: RTCDataChannelState;
  binaryType: BinaryType;
  readonly bufferedAmount: number;
  send(data: ArrayBuffer | ArrayBufferView<ArrayBuffer>): void;
  close(): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { readonly data: unknown }) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

export interface RtcPeerConnectionLike {
  readonly connectionState?: RTCPeerConnectionState;
  readonly iceConnectionState?: RTCIceConnectionState;
  createDataChannel(label: string, init?: RTCDataChannelInit): RtcDataChannelLike;
  createOffer(options?: RTCOfferOptions): Promise<RTCSessionDescriptionInit>;
  createAnswer(options?: RTCAnswerOptions): Promise<RTCSessionDescriptionInit>;
  setLocalDescription(description?: RTCLocalSessionDescriptionInit): Promise<void>;
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>;
  addIceCandidate(candidate?: RTCIceCandidateInit | null): Promise<void>;
  getStats?(): Promise<ReadonlyMap<string, unknown>>;
  restartIce?(): void;
  close(): void;
  onicecandidate:
    | ((ev: { readonly candidate: RTCIceCandidate | RTCIceCandidateInit | null }) => void)
    | null;
  oniceconnectionstatechange?: (() => void) | null;
  onconnectionstatechange?: (() => void) | null;
}

export type PeerConnectionFactory = (config: RTCConfiguration) => RtcPeerConnectionLike;

export interface GameTransportCallbacks {
  onConnectionState?: (state: ConnectionState) => void;
  onTerminalDisconnect?: (info: TerminalDisconnectInfo) => void;
  onP2pPathModeChange?: (mode: GameTransportP2pPathMode) => void;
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
  p2pSignalingUrls?: readonly string[] | string;
  p2pFetchImpl?: FetchLike;
  p2pCreateSignalingWebSocket?: WebSocketFactory;
  p2pCreatePeerConnection?: PeerConnectionFactory;
}

export function deriveDefaultWsUrl(): string {
  if (typeof window === 'undefined' || !window.location) return 'ws://localhost:3001/ws';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export function isSessionReplacedClose(code?: number, reason?: string): boolean {
  return code === 4000 || reason === 'replaced_by_reconnect';
}

export function isTerminalCloseCode(code?: number, reason?: string): boolean {
  if (isSessionReplacedClose(code, reason) || code === 1000) return true;
  return typeof code === 'number' && code >= 4001 && code <= 4099;
}

export function closeSocketQuietly(sock: WebSocketLike | null): void {
  if (!sock) return;
  sock.onopen = sock.onmessage = sock.onclose = sock.onerror = null;
  try {
    sock.close(1000, 'client_close');
  } catch {
    // Ignore close errors
  }
}

export function wrapBrowserWebSocket(ws: WebSocket): WebSocketLike {
  if ('binaryType' in ws) ws.binaryType = 'arraybuffer';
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

export function createDefaultPeerConnection(config: RTCConfiguration): RtcPeerConnectionLike {
  return new RTCPeerConnection(config) as unknown as RtcPeerConnectionLike;
}

export function sendDataChannelBytes(dc: RtcDataChannelLike, bytes: Uint8Array): void {
  const payload: Uint8Array<ArrayBuffer> =
    bytes.buffer instanceof ArrayBuffer
      ? (bytes as Uint8Array<ArrayBuffer>)
      : new Uint8Array(bytes);
  dc.send(payload);
}

export function closePeerConnectionResources(
  pc: RtcPeerConnectionLike | null,
  channels: readonly (RtcDataChannelLike | null)[],
): void {
  for (const ch of channels) {
    if (!ch) continue;
    ch.onopen = ch.onmessage = ch.onclose = ch.onerror = null;
    try {
      ch.close();
    } catch {
      // Ignore close errors.
    }
  }
  if (!pc) return;
  pc.onicecandidate = pc.oniceconnectionstatechange = pc.onconnectionstatechange = null;
  try {
    pc.close();
  } catch {
    // Ignore close errors.
  }
}

export function normalizeIceCandidate(
  cand: RTCIceCandidate | RTCIceCandidateInit | null,
): P2pIceCandidatePayload | null {
  if (!cand || typeof cand.candidate !== 'string') return null;
  return {
    candidate: cand.candidate,
    ...(cand.sdpMid !== undefined ? { sdpMid: cand.sdpMid } : {}),
    ...(cand.sdpMLineIndex !== undefined ? { sdpMLineIndex: cand.sdpMLineIndex } : {}),
    ...(cand.usernameFragment !== undefined ? { usernameFragment: cand.usernameFragment } : {}),
  };
}

export async function flushIceCandidates(
  pc: RtcPeerConnectionLike,
  queue: P2pIceCandidatePayload[],
): Promise<void> {
  while (queue.length > 0) {
    await pc.addIceCandidate(queue.shift()!).catch(() => {});
  }
}

export async function negotiateHostAnswer(
  pc: RtcPeerConnectionLike,
  offerSdp: string,
  pendingIce: P2pIceCandidatePayload[],
  isStillValid: () => boolean,
  onRemoteSet: () => void,
): Promise<string | null> {
  await pc.setRemoteDescription({ type: 'offer', sdp: offerSdp });
  if (!isStillValid()) return null;
  onRemoteSet();
  await flushIceCandidates(pc, pendingIce);
  if (!isStillValid()) return null;
  const answer = await pc.createAnswer();
  if (!isStillValid() || !answer.sdp) return null;
  await pc.setLocalDescription(answer);
  return isStillValid() ? answer.sdp : null;
}

export async function detectIcePathType(pc: RtcPeerConnectionLike): Promise<P2pPathType> {
  if (typeof pc.getStats !== 'function') return 'unknown';
  let stats: ReadonlyMap<string, unknown>;
  try {
    stats = await pc.getStats();
  } catch {
    return 'unknown';
  }
  let pair: Record<string, unknown> | null = null;
  for (const stat of stats.values()) {
    if (
      isPlainRecord(stat) &&
      stat.type === 'transport' &&
      typeof stat.selectedCandidatePairId === 'string'
    ) {
      const found = stats.get(stat.selectedCandidatePairId);
      if (isPlainRecord(found)) pair = found;
      break;
    }
  }
  if (!pair) {
    for (const stat of stats.values()) {
      if (
        isPlainRecord(stat) &&
        stat.type === 'candidate-pair' &&
        (stat.selected === true || (stat.nominated === true && stat.state === 'succeeded'))
      ) {
        pair = stat;
        break;
      }
    }
  }
  if (!pair) return 'unknown';
  const getType = (id: unknown): string | null => {
    if (typeof id !== 'string') return null;
    const entry = stats.get(id);
    return isPlainRecord(entry) && typeof entry.candidateType === 'string'
      ? entry.candidateType
      : null;
  };
  const localType = getType(pair.localCandidateId);
  const remoteType = getType(pair.remoteCandidateId);
  if (localType === 'relay' || remoteType === 'relay') return 'relay';
  return localType || remoteType ? 'direct' : 'unknown';
}
