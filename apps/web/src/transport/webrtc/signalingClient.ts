import {
  SignalingClientMessageSchema,
  parseSignalingServerMessage,
  type P2pSignalingErrorCode,
  type SignalingClientMessage,
  type SignalingServerMessage,
} from '@monkeys-law/shared';
import type { FetchLike } from '../httpJson.js';
import {
  closeSocketQuietly,
  wrapBrowserWebSocket,
  type WebSocketFactory,
  type WebSocketLike,
} from '../wsTypes.js';
import { probeHostRoomExpired } from './signalingRestClient.js';

export {
  DEFAULT_SIGNALING_URL,
  fetchGuestIceConfig,
  probeHostRoomExpired,
  resolveSignalingUrls,
  toSignalingHttpOrigin,
  toSignalingWsUrl,
  type FetchGuestIceOptions,
  type GuestIceConfigResult,
} from './signalingRestClient.js';

// ---------------------------------------------------------------------------
// Reconnecting P2P Signaling WebSocket Client (Independent Peer Lifetime)
// ---------------------------------------------------------------------------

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

export interface SignalingWsClientOptions {
  readonly role: 'host' | 'guest';
  readonly roomCode: string;
  readonly wsUrl: string;
  readonly hostToken?: string;
  readonly fetchImpl?: FetchLike;
  readonly createWebSocket?: WebSocketFactory;
  readonly autoReconnect?: boolean;
  readonly baseBackoffMs?: number;
  readonly maxBackoffMs?: number;
  readonly onMessage?: (msg: SignalingServerMessage) => void;
  readonly onConnectionChange?: (connected: boolean) => void;
  readonly onRoomExpired?: (reason: string) => void;
}

/** Reconnecting signaling WebSocket client that never closes active `RTCPeerConnection`s on drop. */
export class SignalingWsClient {
  private readonly opts: SignalingWsClientOptions;
  private readonly createWebSocket: WebSocketFactory;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private ws: WebSocketLike | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private probeAbort: AbortController | null = null;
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
    if (this.opts.role === 'host' && msg.type !== 'HOST_AUTH' && !this.connected) return false;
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
    this.abortExpiryProbe();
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
    let authedThisSocket = false;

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
      let hostTerminalErrorCode: P2pSignalingErrorCode | null = null;
      if (parsed.type === 'HOST_READY' || parsed.type === 'GUEST_JOINED') {
        authedThisSocket = true;
        this.abortExpiryProbe();
        this.setConnected(true);
      } else if (
        parsed.type === 'ROOM_CLOSED' ||
        (parsed.type === 'SIGNALING_ERROR' && TERMINAL_SIGNALING_ERRORS.has(parsed.code)) ||
        (this.opts.role === 'guest' && parsed.type === 'PEER_LEFT')
      ) {
        this.stopped = true;
        this.clearReconnectTimer();
        this.abortExpiryProbe();
        if (this.opts.role === 'host' && parsed.type === 'SIGNALING_ERROR') {
          hostTerminalErrorCode = parsed.code;
        }
      }
      this.opts.onMessage?.(parsed);
      if (hostTerminalErrorCode !== null) {
        this.setConnected(false);
        this.opts.onRoomExpired?.(hostTerminalErrorCode);
      }
    };

    sock.onerror = () => {};
    sock.onclose = () => {
      if (this.ws !== sock) return;
      this.ws = null;
      this.setConnected(false);
      if (this.stopped || !(this.opts.autoReconnect ?? true)) return;
      this.scheduleReconnect();
      if (this.opts.role === 'host' && !authedThisSocket) {
        this.startHostExpiryProbe();
      }
    };
  }

  private startHostExpiryProbe(): void {
    if (this.stopped || this.probeAbort !== null) return;
    const controller = new AbortController();
    this.probeAbort = controller;
    void probeHostRoomExpired(this.opts.wsUrl, this.opts.roomCode, {
      ...(this.opts.fetchImpl ? { fetchImpl: this.opts.fetchImpl } : {}),
      signal: controller.signal,
    }).then((expired) => {
      if (this.probeAbort === controller) this.probeAbort = null;
      if (!expired || this.stopped || controller.signal.aborted) return;
      this.stopped = true;
      this.clearReconnectTimer();
      const activeSock = this.ws;
      this.ws = null;
      closeSocketQuietly(activeSock);
      this.setConnected(false);
      this.opts.onRoomExpired?.('P2P_ROOM_OFFLINE');
    });
  }

  private abortExpiryProbe(): void {
    if (this.probeAbort !== null) {
      const controller = this.probeAbort;
      this.probeAbort = null;
      controller.abort();
    }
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
