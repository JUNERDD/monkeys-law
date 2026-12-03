import {
  GetP2pIceResponseSchema,
  SignalingClientMessageSchema,
  normalizeP2pRoomCode,
  parseSignalingServerMessage,
  type IceServerConfig,
  type P2pSignalingErrorCode,
  type SignalingClientMessage,
  type SignalingServerMessage,
} from '@monkeys-law/shared';
import { ApiClientError, parseErrorResponse, resolveFetch, type FetchLike } from '../httpJson.js';
import {
  closeSocketQuietly,
  wrapBrowserWebSocket,
  type WebSocketFactory,
  type WebSocketLike,
} from '../wsTypes.js';
import { getDesktopHostSignalingUrls } from './desktopHostBridge.js';

// ---------------------------------------------------------------------------
// P2P Signaling REST & Reconnecting WebSocket Client (Independent Peer Lifetime)
// ---------------------------------------------------------------------------

export const DEFAULT_SIGNALING_URL = 'https://signal.monkeyslaw.cc';
const DEFAULT_REST_TIMEOUT_MS = 8_000;
const DEFAULT_WS_BASE_BACKOFF_MS = 500;
const DEFAULT_WS_MAX_BACKOFF_MS = 15_000;
const WS_OPEN = 1;

const TERMINAL_SIGNALING_ERRORS: ReadonlySet<P2pSignalingErrorCode> = new Set([
  'UNAUTHORIZED',
  'ROOM_NOT_FOUND',
  'P2P_ROOM_OFFLINE',
  'ROOM_FULL',
  'HOST_CLOSED',
]);

const isLoopbackHost = (hostname: string): boolean =>
  hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';

function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const okProto =
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname));
    return okProto && !parsed.username && !parsed.password ? parsed.origin : null;
  } catch {
    return null;
  }
}

function readViteSignalingEnv(): string | undefined {
  const env = (import.meta as { readonly env?: Record<string, unknown> }).env;
  return typeof env?.VITE_SIGNALING_URLS === 'string' && env.VITE_SIGNALING_URLS.trim()
    ? env.VITE_SIGNALING_URLS
    : undefined;
}

/** Resolves ordered signaling origins from options, desktop preload, `VITE_SIGNALING_URLS`, or default. */
export function resolveSignalingUrls(configured?: readonly string[] | string): string[] {
  const out: string[] = [];
  const pushUnique = (candidate: string): void => {
    const norm = normalizeOrigin(candidate);
    if (norm && !out.includes(norm)) out.push(norm);
  };
  const collect = (items: readonly string[]): boolean => {
    const before = out.length;
    for (const item of items) if (typeof item === 'string') pushUnique(item);
    return out.length > before;
  };

  let hadExplicit = false;
  if (Array.isArray(configured) && configured.length > 0) {
    hadExplicit = collect(configured);
  } else if (typeof configured === 'string' && configured.trim()) {
    hadExplicit = collect(configured.split(','));
  } else {
    const desktopUrls = getDesktopHostSignalingUrls();
    if (desktopUrls.length > 0) {
      hadExplicit = collect(desktopUrls);
    }
    if (!hadExplicit) {
      const envRaw = readViteSignalingEnv();
      if (envRaw) hadExplicit = collect(envRaw.split(','));
    }
  }

  if (!hadExplicit || out.length === 0) {
    pushUnique(DEFAULT_SIGNALING_URL);
    if (
      typeof window !== 'undefined' &&
      window.location &&
      isLoopbackHost(window.location.hostname)
    ) {
      pushUnique(window.location.origin);
    }
  }
  return out;
}

export function toSignalingWsUrl(origin: string, roomCode: string, role: 'host' | 'guest'): string {
  return `${origin.replace(/^http/i, 'ws').replace(/\/+$/, '')}/ws/p2p/${encodeURIComponent(roomCode)}?role=${role}`;
}

export interface FetchGuestIceOptions {
  readonly signalingUrls?: readonly string[] | string;
  readonly fetchImpl?: FetchLike;
  readonly timeoutMs?: number;
}

export interface GuestIceConfigResult {
  readonly roomCode: string;
  readonly signalingOrigin: string;
  readonly signalingWsUrl: string;
  readonly online: true;
  readonly iceServers: readonly IceServerConfig[];
  readonly expiresAt?: number;
}

export async function fetchGuestIceConfig(
  roomCode: string,
  options: FetchGuestIceOptions = {},
): Promise<GuestIceConfigResult> {
  const normalizedCode = normalizeP2pRoomCode(roomCode);
  if (!normalizedCode) throw new ApiClientError(400, 'BAD_REQUEST', 'Invalid P2P room code.');
  const origins = resolveSignalingUrls(options.signalingUrls);
  const fetchFn = resolveFetch(options.fetchImpl);
  const timeoutMs = Math.max(100, options.timeoutMs ?? DEFAULT_REST_TIMEOUT_MS);

  let offlineError: ApiClientError | null = null;
  const failures: string[] = [];

  for (const origin of origins) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(
        `${origin}/api/p2p/rooms/${encodeURIComponent(normalizedCode)}/ice`,
        { method: 'GET', headers: { Accept: 'application/json' }, signal: controller.signal },
      );
      if (!res.ok) {
        const apiErr = await parseErrorResponse(res);
        if (
          res.status === 404 ||
          apiErr.code === 'P2P_ROOM_OFFLINE' ||
          apiErr.code === 'ROOM_NOT_FOUND'
        ) {
          offlineError = new ApiClientError(404, 'P2P_ROOM_OFFLINE', apiErr.message);
        } else {
          failures.push(`${origin}: HTTP ${res.status} (${apiErr.code})`);
        }
        continue;
      }
      const parsed = GetP2pIceResponseSchema.safeParse(await res.json());
      if (!parsed.success) {
        failures.push(`${origin}: invalid ICE response payload`);
        continue;
      }
      if (!parsed.data.online) {
        offlineError = new ApiClientError(404, 'P2P_ROOM_OFFLINE', 'P2P room is offline.');
        continue;
      }
      return {
        roomCode: normalizedCode,
        signalingOrigin: origin,
        signalingWsUrl: toSignalingWsUrl(origin, normalizedCode, 'guest'),
        online: true,
        iceServers: parsed.data.iceServers,
        ...(parsed.data.expiresAt !== undefined ? { expiresAt: parsed.data.expiresAt } : {}),
      };
    } catch (err) {
      failures.push(`${origin}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      clearTimeout(timer);
    }
  }

  if (offlineError) throw offlineError;
  throw new ApiClientError(
    503,
    'P2P_SIGNALING_FAILED',
    failures.length > 0 ? failures.join('; ') : 'Failed to reach P2P signaling service.',
  );
}

export interface SignalingWsClientOptions {
  readonly role: 'host' | 'guest';
  readonly roomCode: string;
  readonly wsUrl: string;
  readonly hostToken?: string;
  readonly createWebSocket?: WebSocketFactory;
  readonly autoReconnect?: boolean;
  readonly baseBackoffMs?: number;
  readonly maxBackoffMs?: number;
  readonly onMessage?: (msg: SignalingServerMessage) => void;
  readonly onConnectionChange?: (connected: boolean) => void;
}

/** Reconnecting signaling WebSocket client that never closes active `RTCPeerConnection`s on drop. */
export class SignalingWsClient {
  private readonly opts: SignalingWsClientOptions;
  private readonly createWebSocket: WebSocketFactory;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private ws: WebSocketLike | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private connected = false;
  private stopped = false;

  constructor(options: SignalingWsClientOptions) {
    this.opts = options;
    this.createWebSocket =
      options.createWebSocket ?? ((url) => wrapBrowserWebSocket(new WebSocket(url)));
    this.baseBackoffMs = Math.max(
      50,
      Math.trunc(options.baseBackoffMs ?? DEFAULT_WS_BASE_BACKOFF_MS),
    );
    this.maxBackoffMs = Math.max(
      this.baseBackoffMs,
      Math.trunc(options.maxBackoffMs ?? DEFAULT_WS_MAX_BACKOFF_MS),
    );
  }

  isConnected = (): boolean => this.connected;

  start(): void {
    this.stopped = false;
    this.openSocket();
  }

  send(msg: SignalingClientMessage): boolean {
    if (this.stopped || !this.ws || this.ws.readyState !== WS_OPEN) return false;
    const validated = SignalingClientMessageSchema.safeParse(msg);
    if (!validated.success) return false;
    try {
      this.ws.send(JSON.stringify(validated.data));
      return true;
    } catch {
      return false;
    }
  }

  close(sendFinalMessage?: SignalingClientMessage): void {
    if (sendFinalMessage && !this.stopped) this.send(sendFinalMessage);
    this.stopped = true;
    this.clearReconnectTimer();
    const sock = this.ws;
    this.ws = null;
    closeSocketQuietly(sock);
    this.setConnected(false);
  }

  private openSocket(): void {
    if (this.stopped) return;
    this.clearReconnectTimer();
    closeSocketQuietly(this.ws);
    this.ws = null;
    let sock: WebSocketLike;
    try {
      sock = this.createWebSocket(this.opts.wsUrl);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = sock;

    sock.onopen = () => {
      if (this.ws !== sock || this.stopped) return;
      this.reconnectAttempt = 0;
      if (this.opts.role === 'host') {
        if (!this.opts.hostToken) return this.close();
        this.send({
          type: 'HOST_AUTH',
          roomCode: this.opts.roomCode,
          hostToken: this.opts.hostToken,
        });
      } else {
        this.send({ type: 'GUEST_JOIN', roomCode: this.opts.roomCode });
      }
    };

    sock.onmessage = (ev) => {
      if (this.ws !== sock || this.stopped || typeof ev.data !== 'string') return;
      const parsed = parseSignalingServerMessage(ev.data);
      if (!parsed) return;
      if (parsed.type === 'HOST_READY' || parsed.type === 'GUEST_JOINED') this.setConnected(true);
      else if (
        parsed.type === 'ROOM_CLOSED' ||
        (parsed.type === 'SIGNALING_ERROR' && TERMINAL_SIGNALING_ERRORS.has(parsed.code))
      ) {
        this.stopped = true;
        this.clearReconnectTimer();
      }
      this.opts.onMessage?.(parsed);
    };

    sock.onerror = () => {};
    sock.onclose = () => {
      if (this.ws !== sock) return;
      this.ws = null;
      this.setConnected(false);
      if (!this.stopped && (this.opts.autoReconnect ?? true)) this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer !== null) return;
    const delay = Math.min(this.maxBackoffMs, this.baseBackoffMs * 2 ** this.reconnectAttempt);
    this.reconnectAttempt = Math.min(this.reconnectAttempt + 1, 10);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private setConnected(next: boolean): void {
    if (this.connected !== next) {
      this.connected = next;
      this.opts.onConnectionChange?.(next);
    }
  }
}
