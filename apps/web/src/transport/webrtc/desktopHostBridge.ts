import type { CreateRoomRequest, IceServerConfig } from '@monkeys-law/shared';
import type { FetchLike } from '../httpJson.js';
import type { WebSocketLike } from '../wsTypes.js';
import type { DesktopHostPeerSlot } from './hostP2pBridgeHelpers.js';

export {
  allocateGuestSlot,
  classifyGuestInboundFrame,
  computeHostBridgeStats,
  sameHostBridgeStats,
  sendChannelBytesGuarded,
  sendHostOutboundToGuest,
} from './hostP2pBridgeHelpers.js';
export type {
  DesktopHostPeerSlot,
  GuestInboundAction,
  HostChannelSendResult,
  HostP2pBridgeStats,
} from './hostP2pBridgeHelpers.js';

// Typed Preload Bridge Wrapper for Electron Embedded Host (`window.desktopHost`)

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
  let openRequested = false;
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
    if (closed || !openRequested || ev.peerSlot !== peerSlot) return;
    if (ev.kind === 'open') markOpen();
    else if (ev.kind === 'message') {
      if (!opened) markOpen();
      socket.onmessage?.({ data: ev.data });
    } else if (ev.kind === 'error') socket.onerror?.(ev);
    else if (ev.kind === 'close') markClosed(ev.code ?? 1006, ev.reason ?? '');
  });

  queueMicrotask(() => {
    if (closed) return;
    openRequested = true;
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
