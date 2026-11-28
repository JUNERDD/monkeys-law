import http, { type IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { redactSecrets, type TransportFetchFn } from '@monkeys-law/compiler';
import { WebSocketServer } from 'ws';
import type { DeckStore } from '../api/deckStore.js';
import type { EpochStore } from '../api/epochStore.js';
import { extractClientNetworkContext, type ServerConfig } from '../config.js';
import type { ProviderService } from '../providers/providerService.js';
import type { RoomManager } from '../rooms/roomManager.js';
import {
  WsConnectionGuard,
  rejectWsUpgrade,
  type WsConnectionStats,
} from './ws/connectionGuard.js';
import { createHttpRequestHandler } from './ws/httpRoutes.js';
import { sendApiError } from './ws/httpUtils.js';
import { WS_MAX_PAYLOAD_BYTES, attachWsConnection } from './ws/socketSession.js';

// ---------------------------------------------------------------------------
// Native Node HTTP API, desktop invitation redirects and authoritative /ws connections
// ---------------------------------------------------------------------------

export type { WsConnectionStats } from './ws/connectionGuard.js';

export interface HttpWsServerDeps {
  readonly config: ServerConfig;
  readonly roomManager: RoomManager;
  readonly deckStore: DeckStore;
  readonly epochStore?: EpochStore;
  readonly providerService?: ProviderService;
  readonly nowMs?: () => number;
  readonly fetchImpl?: TransportFetchFn;
  readonly logger?: (line: string) => void;
}

export function createHttpAndWsServer(deps: HttpWsServerDeps): {
  readonly httpServer: http.Server;
  readonly wss: WebSocketServer;
  readonly getWsConnectionStats: () => WsConnectionStats;
} {
  const handleHttpRequest = createHttpRequestHandler(deps);

  const httpServer = http.createServer((req, res) => {
    void handleHttpRequest(req, res).catch((err: unknown) => {
      const cleanMsg = redactSecrets(err instanceof Error ? err.message : String(err));
      deps.logger?.(`[http] unhandled error: ${cleanMsg}`);
      if (!res.headersSent) {
        sendApiError(res, 500, 'INTERNAL_ERROR', 'Internal server error.');
      } else if (!res.writableEnded) {
        res.end();
      }
    });
  });

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: WS_MAX_PAYLOAD_BYTES,
  });

  const wsGuard = new WsConnectionGuard({
    maxConnections: deps.config.wsMaxConnections,
    maxConnectionsPerIp: deps.config.wsMaxConnectionsPerIp,
    heartbeatIntervalMs: deps.config.wsHeartbeatIntervalMs,
  });
  wsGuard.startHeartbeat();
  wss.once('close', () => {
    wsGuard.dispose();
  });

  httpServer.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (socket.destroyed) {
      return;
    }

    let pathname = '/';
    try {
      pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/ws') {
      rejectWsUpgrade(socket, 404, 'Not Found');
      return;
    }

    const netCtx = extractClientNetworkContext(req, deps.config.trustProxyHops);
    const admission = wsGuard.tryAcquire(netCtx.clientIp);
    if (!admission.ok) {
      if (admission.reason === 'ip_limit') {
        rejectWsUpgrade(socket, 429, 'Too Many Requests', 5);
      } else {
        rejectWsUpgrade(socket, 503, 'Service Unavailable', 5);
      }
      return;
    }

    let released = false;
    const releaseSlot = (): void => {
      if (released) {
        return;
      }
      released = true;
      wsGuard.release(admission.ipKey);
    };
    socket.once('close', releaseSlot);

    try {
      wss.handleUpgrade(req, socket, head, (ws) => {
        if (ws.readyState !== 1) {
          releaseSlot();
          return;
        }
        ws.once('close', releaseSlot);
        wsGuard.trackSocket(ws);
        attachWsConnection(ws, netCtx.clientIp, deps, {
          onActivity: () => wsGuard.markAlive(ws),
        });
      });
    } catch {
      releaseSlot();
      if (!socket.destroyed) {
        socket.destroy();
      }
    }
  });

  return {
    httpServer,
    wss,
    getWsConnectionStats: () => wsGuard.getStats(),
  };
}
