import type { Duplex } from 'node:stream';
import type { WebSocket } from 'ws';

// ---------------------------------------------------------------------------
// WebSocket Upgrade Admission Guard (Global + Per-IP) & Ping/Pong Heartbeat
// ---------------------------------------------------------------------------

const WS_OPEN = 1;
const UNVERIFIED_IP_BUCKET = '__unverified_ip__';
const REJECT_SOCKET_DESTROY_FALLBACK_MS = 1_000;

export interface WsConnectionGuardOptions {
  readonly maxConnections: number;
  readonly maxConnectionsPerIp: number;
  readonly heartbeatIntervalMs: number;
}

export type WsAdmissionResult =
  | { readonly ok: true; readonly ipKey: string }
  | { readonly ok: false; readonly reason: 'ip_limit' | 'global_limit' };

export interface WsConnectionStats {
  readonly total: number;
  readonly ipBuckets: number;
  readonly maxConnections: number;
  readonly maxConnectionsPerIp: number;
}

/**
 * Enforces synchronous pre-upgrade WebSocket concurrency ceilings (per-IP and global)
 * and periodically sweeps half-open TCP zombies via RFC 6455 ping/pong frames.
 */
export class WsConnectionGuard {
  readonly maxConnections: number;
  readonly maxConnectionsPerIp: number;
  readonly heartbeatIntervalMs: number;

  private totalConnections = 0;
  private readonly connectionsByIp = new Map<string, number>();
  private readonly trackedSockets = new Map<WebSocket, { alive: boolean }>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: WsConnectionGuardOptions) {
    this.maxConnections = Math.max(1, Math.trunc(options.maxConnections));
    this.maxConnectionsPerIp = Math.max(1, Math.trunc(options.maxConnectionsPerIp));
    this.heartbeatIntervalMs = Math.max(0, Math.trunc(options.heartbeatIntervalMs));
  }

  getStats(): WsConnectionStats {
    return {
      total: this.totalConnections,
      ipBuckets: this.connectionsByIp.size,
      maxConnections: this.maxConnections,
      maxConnectionsPerIp: this.maxConnectionsPerIp,
    };
  }

  tryAcquire(clientIp: string | null): WsAdmissionResult {
    const ipKey = clientIp ?? UNVERIFIED_IP_BUCKET;
    const currentForIp = this.connectionsByIp.get(ipKey) ?? 0;
    if (currentForIp >= this.maxConnectionsPerIp) {
      return { ok: false, reason: 'ip_limit' };
    }
    if (this.totalConnections >= this.maxConnections) {
      return { ok: false, reason: 'global_limit' };
    }

    this.totalConnections += 1;
    this.connectionsByIp.set(ipKey, currentForIp + 1);
    return { ok: true, ipKey };
  }

  release(ipKey: string): void {
    this.totalConnections = Math.max(0, this.totalConnections - 1);
    const remaining = (this.connectionsByIp.get(ipKey) ?? 0) - 1;
    if (remaining <= 0) {
      this.connectionsByIp.delete(ipKey);
    } else {
      this.connectionsByIp.set(ipKey, remaining);
    }
  }

  trackSocket(ws: WebSocket): void {
    const state = { alive: true };
    this.trackedSockets.set(ws, state);

    ws.on('pong', () => {
      state.alive = true;
    });
    ws.on('ping', () => {
      state.alive = true;
    });
    ws.once('close', () => {
      this.trackedSockets.delete(ws);
    });
  }

  markAlive(ws: WebSocket): void {
    const state = this.trackedSockets.get(ws);
    if (state) {
      state.alive = true;
    }
  }

  startHeartbeat(): void {
    if (this.heartbeatIntervalMs <= 0 || this.heartbeatTimer !== null) {
      return;
    }
    this.heartbeatTimer = setInterval(() => {
      this.sweepHeartbeat();
    }, this.heartbeatIntervalMs);
    this.heartbeatTimer.unref();
  }

  sweepHeartbeat(): void {
    for (const [ws, state] of Array.from(this.trackedSockets.entries())) {
      if (ws.readyState !== WS_OPEN) {
        continue;
      }
      if (!state.alive) {
        this.trackedSockets.delete(ws);
        try {
          ws.terminate();
        } catch {
          // Ignore terminate errors on dead sockets
        }
        continue;
      }
      state.alive = false;
      try {
        ws.ping();
      } catch {
        this.trackedSockets.delete(ws);
        try {
          ws.terminate();
        } catch {
          // Ignore terminate errors on failed ping
        }
      }
    }
  }

  dispose(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.trackedSockets.clear();
    this.connectionsByIp.clear();
    this.totalConnections = 0;
  }
}

/**
 * Cleanly rejects an HTTP upgrade request before WebSocket framing begins and guarantees
 * the underlying TCP socket is destroyed even if a malicious peer withholds FIN.
 */
export function rejectWsUpgrade(
  socket: Duplex,
  statusCode: number,
  statusText: string,
  retryAfterSec?: number,
): void {
  if (socket.destroyed) {
    return;
  }
  const lines = [
    `HTTP/1.1 ${statusCode} ${statusText}`,
    'Connection: close',
    'Content-Length: 0',
    ...(retryAfterSec !== undefined ? [`Retry-After: ${retryAfterSec}`] : []),
    '',
    '',
  ];
  const fallbackTimer = setTimeout(() => {
    if (!socket.destroyed) {
      socket.destroy();
    }
  }, REJECT_SOCKET_DESTROY_FALLBACK_MS);
  fallbackTimer.unref();

  const clearFallback = (): void => {
    clearTimeout(fallbackTimer);
  };
  socket.once('close', clearFallback);
  socket.once('error', () => {
    clearFallback();
    if (!socket.destroyed) {
      socket.destroy();
    }
  });

  try {
    socket.end(lines.join('\r\n'));
  } catch {
    clearFallback();
    if (!socket.destroyed) {
      socket.destroy();
    }
  }
}
