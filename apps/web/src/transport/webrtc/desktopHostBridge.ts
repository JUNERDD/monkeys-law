import { BIN_V1_OP_INPUT, BIN_V1_OP_PING } from '@monkeys-law/shared';
import type { CreateRoomRequest, IceServerConfig } from '@monkeys-law/shared';
import type { FetchLike } from '../httpJson.js';
import { sendDataChannelBytes } from '../wsTypes.js';
import type { RtcDataChannelLike, WebSocketLike } from '../wsTypes.js';
import { decodeP2pFrame, encodeP2pJsonWsFrame } from './dualChannelCodec.js';
import type { HostDualChannelTracker, P2pRestRpcRequest } from './dualChannelCodec.js';

// Typed Preload Bridge Wrapper for Electron Embedded Host (`window.desktopHost`)

export type DesktopHostPeerSlot = 'host' | `guest-${number}`;

export interface DesktopHostSessionInfo {
  readonly roomCode: string;
  readonly roomId: string;
  readonly signalingWsUrl: string;
  readonly hostToken: string;
  readonly iceServers: readonly IceServerConfig[];
}

export type DesktopHostPeerEvent =
  | { readonly peerSlot: string; readonly kind: 'open' }
  | { readonly peerSlot: string; readonly kind: 'message'; readonly data: string | Uint8Array }
  | { readonly peerSlot: string; readonly kind: 'error'; readonly reason?: string }
  | {
      readonly peerSlot: string;
      readonly kind: 'close';
      readonly code?: number;
      readonly reason?: string;
    };

export interface DesktopHostRestRequest {
  readonly method: string;
  readonly path: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
}

export interface DesktopHostRestResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

export interface DesktopHostBridge {
  readonly isAvailable: boolean;
  readonly signalingUrls?: readonly string[];
  startHostSession(init?: CreateRoomRequest): Promise<DesktopHostSessionInfo>;
  stopHostSession(): Promise<void>;
  setActiveGuestCount(count: number): void;
  openPeerSocket(peerSlot: DesktopHostPeerSlot): Promise<void>;
  sendPeerFrame(peerSlot: DesktopHostPeerSlot, frame: string | Uint8Array | ArrayBuffer): void;
  closePeerSocket(peerSlot: DesktopHostPeerSlot, code?: number, reason?: string): void;
  onPeerEvent(cb: (event: DesktopHostPeerEvent) => void): () => void;
  requestLocalRest(
    peerSlot: DesktopHostPeerSlot,
    req: DesktopHostRestRequest,
  ): Promise<DesktopHostRestResponse>;
}

declare global {
  interface Window {
    readonly desktopHost?: DesktopHostBridge;
  }
}

const WS_CONNECTING = 0;
const WS_OPEN = 1;
const WS_CLOSED = 3;
const BRIDGE_METHODS = [
  'startHostSession',
  'stopHostSession',
  'setActiveGuestCount',
  'openPeerSocket',
  'sendPeerFrame',
  'closePeerSocket',
  'onPeerEvent',
  'requestLocalRest',
] as const;

export function getDesktopHostBridge(): DesktopHostBridge | null {
  const c = globalThis.window?.desktopHost;
  return c?.isAvailable === true && BRIDGE_METHODS.every((k) => typeof c[k] === 'function')
    ? c
    : null;
}

export function getDesktopHostSignalingUrls(): readonly string[] {
  const raw = globalThis.window?.desktopHost;
  if (!raw || raw.isAvailable === false || !Array.isArray(raw.signalingUrls)) return [];
  return raw.signalingUrls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0);
}

export const isDesktopHostAvailable = (): boolean => getDesktopHostBridge() !== null;

/** Adapts an Electron IPC loopback peer slot into a `bin_v1`-capable `WebSocketLike`. */
export function createDesktopHostLocalSocket(
  bridge: DesktopHostBridge,
  peerSlot: DesktopHostPeerSlot,
): WebSocketLike {
  let readyState = WS_CONNECTING;
  let opened = false;
  let closed = false;
  let binaryType = 'arraybuffer';
  let unsubscribe: (() => void) | null = null;

  const stopListener = (): void => {
    const fn = unsubscribe;
    unsubscribe = null;
    fn?.();
  };
  const markOpen = (): void => {
    if (closed || opened) return;
    opened = true;
    readyState = WS_OPEN;
    socket.onopen?.({});
  };
  const markClosed = (code?: number, reason?: string): void => {
    if (closed) return;
    closed = true;
    readyState = WS_CLOSED;
    stopListener();
    socket.onclose?.({
      ...(code !== undefined ? { code } : {}),
      ...(reason !== undefined ? { reason } : {}),
    });
  };

  const socket: WebSocketLike = {
    get readyState() {
      return readyState;
    },
    get binaryType() {
      return binaryType;
    },
    set binaryType(val: string) {
      binaryType = val;
    },
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    send(data: string | Uint8Array | ArrayBuffer) {
      if (!closed && readyState === WS_OPEN) bridge.sendPeerFrame(peerSlot, data);
    },
    close(code?: number, reason?: string) {
      if (closed) return;
      const closeCode = code ?? 1000;
      const closeReason = reason ?? 'client_close';
      try {
        bridge.closePeerSocket(peerSlot, closeCode, closeReason);
      } catch {
        // Ignore IPC close errors during shutdown.
      }
      markClosed(closeCode, closeReason);
    },
  };

  unsubscribe = bridge.onPeerEvent((ev) => {
    if (closed || ev.peerSlot !== peerSlot) return;
    if (ev.kind === 'open') markOpen();
    else if (ev.kind === 'message') {
      if (!opened) markOpen();
      socket.onmessage?.({ data: ev.data });
    } else if (ev.kind === 'error') socket.onerror?.(ev);
    else if (ev.kind === 'close') markClosed(ev.code ?? 1006, ev.reason ?? '');
  });

  queueMicrotask(() => {
    if (closed) return;
    void bridge.openPeerSocket(peerSlot).then(
      () => markOpen(),
      (err: unknown) => {
        if (closed) return;
        socket.onerror?.(err);
        markClosed(1006, err instanceof Error ? err.message : 'local_open_failed');
      },
    );
  });

  return socket;
}

function extractRestPath(input: string): string {
  if (/^https?:\/\//i.test(input)) {
    const u = new URL(input);
    return `${u.pathname}${u.search}`;
  }
  return input.startsWith('/') ? input : `/${input}`;
}

function normalizeRequestHeaders(headersInit?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headersInit) return out;
  if (headersInit instanceof Headers) headersInit.forEach((v, k) => (out[k.toLowerCase()] = v));
  else if (Array.isArray(headersInit)) for (const [k, v] of headersInit) out[k.toLowerCase()] = v;
  else {
    for (const [k, v] of Object.entries(headersInit))
      if (typeof v === 'string') out[k.toLowerCase()] = v;
  }
  return out;
}

/** Adapts Electron IPC `requestLocalRest` into a `FetchLike` for loopback host/guest access. */
export function createDesktopHostLocalFetch(
  bridge: DesktopHostBridge,
  peerSlot: DesktopHostPeerSlot,
): FetchLike {
  return async (input: string, init?: RequestInit): Promise<Response> => {
    if (init?.signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
    const body = typeof init?.body === 'string' ? init.body : undefined;
    const res = await bridge.requestLocalRest(peerSlot, {
      method: (init?.method ?? 'GET').toUpperCase(),
      path: extractRestPath(input),
      headers: normalizeRequestHeaders(init?.headers),
      ...(body !== undefined ? { body } : {}),
    });
    return new Response(res.status === 204 || res.status === 304 ? null : res.body, {
      status: res.status,
      headers: res.headers,
    });
  };
}

export interface HostP2pBridgeStats {
  readonly connectedGuests: number;
  readonly directCount: number;
  readonly relayCount: number;
  readonly signalingConnected: boolean;
}

export function allocateGuestSlot(
  occupied: ReadonlyMap<DesktopHostPeerSlot, unknown>,
  maxPeers: number,
): DesktopHostPeerSlot | null {
  for (let i = 1; i <= maxPeers; i++) {
    const slot: DesktopHostPeerSlot = `guest-${i}`;
    if (!occupied.has(slot)) return slot;
  }
  return null;
}

export function computeHostBridgeStats(
  peers: Iterable<{ readonly connected: boolean; readonly pathType: string }>,
  signalingConnected: boolean,
): HostP2pBridgeStats {
  let connectedGuests = 0;
  let directCount = 0;
  let relayCount = 0;
  for (const p of peers) {
    if (!p.connected) continue;
    connectedGuests += 1;
    if (p.pathType === 'direct') directCount += 1;
    else if (p.pathType === 'relay') relayCount += 1;
  }
  return { connectedGuests, directCount, relayCount, signalingConnected };
}

export type HostChannelSendResult = 'ok' | 'skip' | 'backpressure' | 'error';

export function sendChannelBytesGuarded(
  channels: { readonly reliableCh: RtcDataChannelLike; readonly unreliableCh: RtcDataChannelLike },
  target: RtcDataChannelLike,
  maxBufferedBytes: number,
  framed: Uint8Array,
): HostChannelSendResult {
  const over = (): boolean =>
    channels.reliableCh.bufferedAmount > maxBufferedBytes ||
    channels.unreliableCh.bufferedAmount > maxBufferedBytes;
  if (over()) return 'backpressure';
  if (target.readyState !== 'open') return 'skip';
  try {
    sendDataChannelBytes(target, framed);
  } catch {
    return 'error';
  }
  return over() ? 'backpressure' : 'ok';
}

export type GuestInboundAction =
  | { readonly kind: 'local_frame'; readonly data: string | Uint8Array }
  | { readonly kind: 'rest_rpc'; readonly request: P2pRestRpcRequest }
  | { readonly kind: 'reject'; readonly reason: string }
  | null;

function validateGuestJsonWsFrame(json: string, expectedRoomCode?: string): GuestInboundAction {
  if (expectedRoomCode === undefined) return { kind: 'local_frame', data: json };
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const rec = parsed as Record<string, unknown>;
  if (rec.type === 'JOIN_ROOM') {
    const expected = expectedRoomCode.trim().toUpperCase();
    const actual = typeof rec.roomCode === 'string' ? rec.roomCode.trim().toUpperCase() : '';
    if (!expected || actual !== expected)
      return { kind: 'reject', reason: 'invalid_join_room_code' };
  }
  return { kind: 'local_frame', data: json };
}

/** Decodes an inbound guest DataChannel frame, enforcing `JOIN_ROOM.roomCode` and input ordering. */
export function classifyGuestInboundFrame(
  data: unknown,
  reliableChannel: boolean,
  inputTracker: { lastInputSeq: number },
  expectedRoomCode?: string,
): GuestInboundAction {
  const frame = decodeP2pFrame(data);
  if (!frame || (!reliableChannel && frame.kind !== 'unreliable_bin')) return null;
  if (frame.kind === 'json_ws') return validateGuestJsonWsFrame(frame.json, expectedRoomCode);
  if (frame.kind === 'reliable_bin') return { kind: 'local_frame', data: frame.payload };
  if (frame.kind === 'rest_rpc_req') return { kind: 'rest_rpc', request: frame.request };
  if (frame.kind === 'unreliable_bin') {
    const op = frame.payload[0];
    if (op === BIN_V1_OP_INPUT) {
      if (frame.seq > 0 && frame.seq <= inputTracker.lastInputSeq) return null;
      if (frame.seq > 0) inputTracker.lastInputSeq = frame.seq;
      return { kind: 'local_frame', data: frame.payload };
    }
    if (op === BIN_V1_OP_PING) return { kind: 'local_frame', data: frame.payload };
  }
  return null;
}

/** Routes outbound host-server frames across guest DataChannels with backpressure protection. */
export function sendHostOutboundToGuest(
  channels: { readonly reliableCh: RtcDataChannelLike; readonly unreliableCh: RtcDataChannelLike },
  tracker: HostDualChannelTracker,
  maxBufferedBytes: number,
  data: string | Uint8Array,
): HostChannelSendResult {
  let target = channels.reliableCh;
  let framed: Uint8Array;
  if (typeof data === 'string') {
    framed = encodeP2pJsonWsFrame(data);
  } else {
    const routed = tracker.encodeServerBinaryFrame(data);
    if (!routed) return 'skip';
    framed = routed.framed;
    if (routed.channel === 'unreliable' && channels.unreliableCh.readyState === 'open') {
      target = channels.unreliableCh;
    }
  }
  return sendChannelBytesGuarded(channels, target, maxBufferedBytes, framed);
}
