import type { FetchLike } from '../httpJson.js';
import type { DesktopHostBridge, DesktopHostPeerSlot } from './desktopHostBridge.js';
import {
  encodeP2pRestRpcRequest,
  encodeP2pRestRpcResponse,
  type P2pRestRpcRequest,
  type P2pRestRpcResponse,
} from './dualChannelCodec.js';

// ---------------------------------------------------------------------------
// Guest-Safe REST-over-DataChannel RPC Client & FetchLike Adapter
// ---------------------------------------------------------------------------

export const DEFAULT_GUEST_RPC_TIMEOUT_MS = 10_000;
export const MAX_GUEST_RPC_INFLIGHT = 16;
export const MAX_GUEST_RPC_BODY_BYTES = 16 * 1024;
export const MAX_GUEST_RPC_RESPONSE_BYTES = 256 * 1024;

const GUEST_GET_DECK_PATH_RE = /^\/api\/decks\/[A-Za-z0-9_-]{3,64}\/?$/;
const ENCODED_TRAVERSAL_RE = /%2f|%5c|%2e|%00/i;
const ALLOWED_GUEST_HEADERS = new Set(['content-type', 'accept']);

const textEncoder = new TextEncoder();

export interface GuestRestRpcTransport {
  sendRestRpcRequest(req: P2pRestRpcRequest): Promise<P2pRestRpcResponse>;
}

export interface GuestRestRpcClientOptions {
  readonly timeoutMs?: number;
  readonly maxInflight?: number;
}

export interface WebRtcGuestFetchOptions {
  readonly timeoutMs?: number;
}

interface PendingRpcEntry {
  readonly timer: ReturnType<typeof setTimeout>;
  readonly resolve: (res: P2pRestRpcResponse) => void;
}

function makeJsonRpcError(
  id: string,
  status: number,
  code: string,
  message: string,
): P2pRestRpcResponse {
  return {
    id,
    status,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: { code, message } }),
  };
}

function makeJsonHttpResponse(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function utf8ByteLength(text: string): number {
  return textEncoder.encode(text).byteLength;
}

/**
 * Validates that a guest REST request strictly matches the host-side allowlist:
 * `GET /api/decks/:id` or `POST /api/decks` with zero path traversal or query params.
 */
export function normalizeAllowedGuestRestRequest(
  rawMethod: string,
  input: string,
):
  | { readonly allowed: true; readonly method: 'GET' | 'POST'; readonly path: string }
  | { readonly allowed: false } {
  const method = rawMethod.trim().toUpperCase();
  if (method !== 'GET' && method !== 'POST') return { allowed: false };

  let rawPath = input;
  if (/^https?:\/\//i.test(input)) {
    try {
      const parsedUrl = new URL(input);
      rawPath = `${parsedUrl.pathname}${parsedUrl.search}`;
    } catch {
      return { allowed: false };
    }
  }
  if (
    !rawPath.startsWith('/') ||
    rawPath.startsWith('//') ||
    /[\\\0\r\n]/.test(rawPath) ||
    ENCODED_TRAVERSAL_RE.test(rawPath)
  ) {
    return { allowed: false };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawPath, 'http://127.0.0.1');
  } catch {
    return { allowed: false };
  }
  const rawSegments = rawPath.split('?')[0]?.split('/') ?? [];
  if (parsed.origin !== 'http://127.0.0.1' || rawSegments.includes('..') || parsed.search !== '') {
    return { allowed: false };
  }

  const isGetDeck = method === 'GET' && GUEST_GET_DECK_PATH_RE.test(parsed.pathname);
  const isPostDeck = method === 'POST' && parsed.pathname === '/api/decks';
  if (!isGetDeck && !isPostDeck) return { allowed: false };

  return { allowed: true, method, path: parsed.pathname };
}

function sanitizeGuestHeaders(headersInit?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headersInit) return out;
  const recordEntry = (key: string, value: string): void => {
    const normalized = key.trim().toLowerCase();
    if (!ALLOWED_GUEST_HEADERS.has(normalized)) return;
    if (/[\r\n\0]/.test(value)) return;
    out[normalized] = value;
  };
  if (headersInit instanceof Headers) {
    headersInit.forEach((value, key) => recordEntry(key, value));
    return out;
  }
  if (Array.isArray(headersInit)) {
    for (const [key, value] of headersInit) recordEntry(key, value);
    return out;
  }
  for (const [key, value] of Object.entries(headersInit)) {
    if (typeof value === 'string') recordEntry(key, value);
  }
  return out;
}

/**
 * Tracks inflight `0x10`/`0x11` guest REST RPC calls over `ml-reliable` with
 * bounded concurrency, timeout settlement, and response size enforcement.
 */
export class GuestRestRpcClient implements GuestRestRpcTransport {
  private readonly sendEncodedFrame: (bytes: Uint8Array) => boolean;
  private readonly timeoutMs: number;
  private readonly maxInflight: number;
  private readonly pending = new Map<string, PendingRpcEntry>();

  constructor(
    sendEncodedFrame: (bytes: Uint8Array) => boolean,
    options: GuestRestRpcClientOptions = {},
  ) {
    this.sendEncodedFrame = sendEncodedFrame;
    this.timeoutMs = Math.max(100, Math.trunc(options.timeoutMs ?? DEFAULT_GUEST_RPC_TIMEOUT_MS));
    this.maxInflight = Math.max(1, Math.trunc(options.maxInflight ?? MAX_GUEST_RPC_INFLIGHT));
  }

  sendRestRpcRequest(req: P2pRestRpcRequest): Promise<P2pRestRpcResponse> {
    if (this.pending.size >= this.maxInflight) {
      return Promise.resolve(
        makeJsonRpcError(req.id, 429, 'RATE_LIMITED', 'Too many concurrent P2P REST requests.'),
      );
    }
    let encoded: Uint8Array;
    try {
      encoded = encodeP2pRestRpcRequest(req);
    } catch {
      return Promise.resolve(
        makeJsonRpcError(req.id, 413, 'PAYLOAD_TOO_LARGE', 'Guest REST request exceeded cap.'),
      );
    }
    if (!this.sendEncodedFrame(encoded)) {
      return Promise.resolve(
        makeJsonRpcError(req.id, 503, 'P2P_DISCONNECTED', 'P2P reliable channel is not open.'),
      );
    }

    return new Promise<P2pRestRpcResponse>((resolve) => {
      const timer = setTimeout(() => {
        if (!this.pending.delete(req.id)) return;
        resolve(makeJsonRpcError(req.id, 504, 'REQUEST_TIMEOUT', 'Guest REST RPC timed out.'));
      }, this.timeoutMs);
      this.pending.set(req.id, { timer, resolve });
    });
  }

  handleResponse(res: P2pRestRpcResponse): boolean {
    const entry = this.pending.get(res.id);
    if (!entry) return false;
    this.pending.delete(res.id);
    clearTimeout(entry.timer);
    if (utf8ByteLength(res.body) > MAX_GUEST_RPC_RESPONSE_BYTES) {
      entry.resolve(
        makeJsonRpcError(res.id, 502, 'RESPONSE_TOO_LARGE', 'Host REST response exceeded cap.'),
      );
      return true;
    }
    entry.resolve(res);
    return true;
  }

  abortAll(reason = 'P2P reliable channel closed.'): void {
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.resolve(makeJsonRpcError(id, 503, 'P2P_DISCONNECTED', reason));
    }
    this.pending.clear();
  }
}

/**
 * Creates a `FetchLike` adapter that tunnels strictly guest-safe REST paths
 * (`GET /api/decks/:id`, `POST /api/decks`) over the P2P `ml-reliable` channel.
 */
export function createWebRtcGuestFetch(
  rpcTransport: GuestRestRpcTransport,
  options: WebRtcGuestFetchOptions = {},
): FetchLike {
  let seq = 0;
  const timeoutMs = options.timeoutMs;

  return async (input: string, init?: RequestInit): Promise<Response> => {
    if (init?.signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }

    const access = normalizeAllowedGuestRestRequest(init?.method ?? 'GET', input);
    if (!access.allowed) {
      return makeJsonHttpResponse(403, 'FORBIDDEN', 'Host-only endpoint.');
    }

    const body = access.method === 'POST' && typeof init?.body === 'string' ? init.body : undefined;
    if (body !== undefined && utf8ByteLength(body) > MAX_GUEST_RPC_BODY_BYTES) {
      return makeJsonHttpResponse(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds guest limit.');
    }

    seq += 1;
    const req: P2pRestRpcRequest = {
      id: `rpc_${seq}`,
      method: access.method,
      path: access.path,
      headers: sanitizeGuestHeaders(init?.headers),
      ...(body !== undefined ? { body } : {}),
    };

    const rpcPromise = rpcTransport.sendRestRpcRequest(req);
    let rpcRes: P2pRestRpcResponse;

    if (timeoutMs !== undefined && timeoutMs > 0) {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const timeoutPromise = new Promise<P2pRestRpcResponse>((resolve) => {
        timer = setTimeout(() => {
          resolve(makeJsonRpcError(req.id, 504, 'REQUEST_TIMEOUT', 'Guest REST RPC timed out.'));
        }, timeoutMs);
      });
      try {
        rpcRes = await Promise.race([rpcPromise, timeoutPromise]);
      } finally {
        if (timer !== null) clearTimeout(timer);
      }
    } else {
      rpcRes = await rpcPromise;
    }

    if (utf8ByteLength(rpcRes.body) > MAX_GUEST_RPC_RESPONSE_BYTES) {
      return makeJsonHttpResponse(502, 'RESPONSE_TOO_LARGE', 'Host REST response exceeded cap.');
    }

    const responseBody = rpcRes.status === 204 || rpcRes.status === 304 ? null : rpcRes.body;
    return new Response(responseBody, {
      status: rpcRes.status,
      headers: rpcRes.headers,
    });
  };
}

export function encodeHostRpcError(
  id: string,
  status: number,
  code: string,
  message: string,
): Uint8Array {
  return encodeP2pRestRpcResponse(makeJsonRpcError(id, status, code, message));
}

/** Executes a guest REST RPC against the host IPC allowlist and encodes its `0x11` reply. */
export async function executeHostGuestRestRpc(
  bridge: DesktopHostBridge,
  slot: DesktopHostPeerSlot,
  req: P2pRestRpcRequest,
): Promise<Uint8Array> {
  try {
    const res = await bridge.requestLocalRest(slot, {
      method: req.method,
      path: req.path,
      ...(req.headers !== undefined ? { headers: req.headers } : {}),
      ...(req.body !== undefined ? { body: req.body } : {}),
    });
    return encodeP2pRestRpcResponse({ id: req.id, ...res });
  } catch {
    return encodeHostRpcError(req.id, 502, 'HOST_ERROR', 'Local REST failed.');
  }
}
