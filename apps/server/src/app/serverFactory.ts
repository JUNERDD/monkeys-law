import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import type {
  LlmProviderAdapter,
  ProviderAdapterConfig,
  TransportFetchFn,
} from '@monkeys-law/compiler';
import type { WebSocketServer } from 'ws';
import { CompileQueue } from '../api/compileQueue.js';
import { DeckStore } from '../api/deckStore.js';
import { EpochStore } from '../api/epochStore.js';
import { LlmQuotaManager } from '../api/llmQuota.js';
import { openSharedSqliteDb } from '../api/sqliteDb.js';
import { loadServerConfig, type ServerConfig } from '../config.js';
import { createHttpAndWsServer, type WsConnectionStats } from '../net/wsHandler.js';
import type { CredentialBackend } from '../providers/credentialStore.js';
import { ProviderService } from '../providers/providerService.js';
import { RoomManager } from '../rooms/roomManager.js';

// ---------------------------------------------------------------------------
// Programmatic Monkey's Law Server Factory & Lifecycle Management
// ---------------------------------------------------------------------------

export interface CreateMonkeysLawServerOptions {
  readonly config?: Partial<ServerConfig>;
  readonly env?: Record<string, string | undefined>;
  readonly nowMs?: () => number;
  readonly maxRooms?: number;
  readonly maxRoomCreatesPerIpPerMinute?: number;
  readonly maxPendingUnjoinedRoomsPerIp?: number;
  readonly orphanWatchdogMs?: number;
  readonly compileWorkerUrl?: URL;
  readonly deckMaxEntries?: number;
  readonly deckMaxCreatesPerIpPerHour?: number;
  readonly deckMaxCreatesPerRoomPerHour?: number;
  readonly credentialBackend?: CredentialBackend;
  readonly fetchImpl?: TransportFetchFn;
  readonly providerFactory?: (config: ProviderAdapterConfig) => LlmProviderAdapter;
  readonly logger?: (line: string) => void;
}

export interface MonkeysLawServerInstance {
  readonly config: ServerConfig;
  readonly db: DatabaseSync;
  readonly providerService: ProviderService;
  readonly quotaManager: LlmQuotaManager;
  readonly compileQueue: CompileQueue;
  readonly deckStore: DeckStore;
  readonly epochStore: EpochStore;
  readonly roomManager: RoomManager;
  readonly httpServer: http.Server;
  readonly wss: WebSocketServer;
  getWsConnectionStats(): WsConnectionStats;
  listen(
    port?: number,
    host?: string,
  ): Promise<{
    readonly host: string;
    readonly port: number;
    readonly baseUrl: string;
    readonly wsUrl: string;
  }>;
  close(): Promise<void>;
}

export type CreateVibeArenaServerOptions = CreateMonkeysLawServerOptions;
export type VibeArenaServerInstance = MonkeysLawServerInstance;

export function createMonkeysLawServer(
  options: CreateMonkeysLawServerOptions = {},
): MonkeysLawServerInstance {
  const config = loadServerConfig(options.env ?? process.env, options.config ?? {});
  const db = openSharedSqliteDb(config.decksDbPath);

  const providerService = new ProviderService({
    config,
    ...(options.credentialBackend ? { credentialBackend: options.credentialBackend } : {}),
    ...(options.nowMs ? { nowMs: options.nowMs } : {}),
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(options.logger ? { logger: options.logger } : {}),
  });

  const quotaManager = new LlmQuotaManager({
    db,
    platformProvider: config.llmProvider,
    ...(config.llmApiKey !== undefined ? { platformApiKey: config.llmApiKey } : {}),
    ...(config.llmModel !== undefined ? { platformModel: config.llmModel } : {}),
    ...(config.llmBaseUrl !== undefined ? { platformBaseUrl: config.llmBaseUrl } : {}),
    getActivePlatformProvider: () => providerService.getActivePlatformProvider(),
    platformDailyPerIp: config.platformDailyCompilesPerIp,
    platformDailyGlobalCap: config.platformDailyCompileCap,
    byokMatchCap: config.byokMatchCompileCap,
    security: {
      allowLocalOllama: config.allowLocalOllama,
      allowLocalProviders: config.allowLocalLlmProviders,
      allowCustomBaseUrl: config.allowCustomLlmBaseUrl,
    },
    ...(options.nowMs ? { nowMs: options.nowMs } : {}),
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(options.providerFactory ? { providerFactory: options.providerFactory } : {}),
  });

  const compileQueue = new CompileQueue({
    workerCount: config.compileWorkerCount,
    ...(options.compileWorkerUrl ? { compileWorkerUrl: options.compileWorkerUrl } : {}),
    ...(options.orphanWatchdogMs !== undefined
      ? { orphanWatchdogMs: options.orphanWatchdogMs }
      : {}),
  });

  const deckStore = new DeckStore({
    db,
    trustProxyHops: config.trustProxyHops,
    ...(options.deckMaxEntries !== undefined ? { maxEntries: options.deckMaxEntries } : {}),
    ...(options.deckMaxCreatesPerIpPerHour !== undefined
      ? { maxCreatesPerIpPerHour: options.deckMaxCreatesPerIpPerHour }
      : {}),
    ...(options.deckMaxCreatesPerRoomPerHour !== undefined
      ? { maxCreatesPerRoomPerHour: options.deckMaxCreatesPerRoomPerHour }
      : {}),
    ...(options.nowMs ? { nowMs: options.nowMs } : {}),
  });

  const epochStore = new EpochStore({
    db,
    ...(options.nowMs ? { nowMs: options.nowMs } : {}),
  });

  const roomManager = new RoomManager({
    quotaManager,
    compileQueue,
    deckStore,
    epochStore,
    trustProxyHops: config.trustProxyHops,
    ...(options.maxRooms !== undefined ? { maxRooms: options.maxRooms } : {}),
    ...(options.maxRoomCreatesPerIpPerMinute !== undefined
      ? { maxRoomCreatesPerIpPerMinute: options.maxRoomCreatesPerIpPerMinute }
      : {}),
    ...(options.maxPendingUnjoinedRoomsPerIp !== undefined
      ? { maxPendingUnjoinedRoomsPerIp: options.maxPendingUnjoinedRoomsPerIp }
      : {}),
    idleRoomGcMs: config.idleRoomGcMs,
    unjoinedRoomGcMs: config.unjoinedRoomGcMs,
    ...(options.nowMs ? { nowMs: options.nowMs } : {}),
    ...(options.logger ? { logger: options.logger } : {}),
  });

  providerService.setOnActiveProviderChanged(() => {
    roomManager.broadcastLlmStatusToAllRooms('Server default LLM provider updated.');
  });

  const { httpServer, wss, getWsConnectionStats } = createHttpAndWsServer({
    config,
    roomManager,
    deckStore,
    epochStore,
    providerService,
    ...(options.nowMs ? { nowMs: options.nowMs } : {}),
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(options.logger ? { logger: options.logger } : {}),
  });

  let closed = false;

  const listen = async (
    port: number = config.port,
    host: string = config.host,
  ): Promise<{
    readonly host: string;
    readonly port: number;
    readonly baseUrl: string;
    readonly wsUrl: string;
  }> => {
    await providerService.hydrate();

    await new Promise<void>((resolve, reject) => {
      const onError = (err: Error): void => {
        httpServer.removeListener('listening', onListening);
        reject(err);
      };
      const onListening = (): void => {
        httpServer.removeListener('error', onError);
        resolve();
      };
      httpServer.once('error', onError);
      httpServer.once('listening', onListening);
      httpServer.listen(port, host);
    });

    const address = httpServer.address() as AddressInfo | null;
    const boundPort = address?.port ?? port;
    const displayHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
    return {
      host: displayHost,
      port: boundPort,
      baseUrl: `http://${displayHost}:${boundPort}`,
      wsUrl: `ws://${displayHost}:${boundPort}/ws`,
    };
  };

  const close = async (): Promise<void> => {
    if (closed) {
      return;
    }
    closed = true;

    // 1. Immediately abort all compiles, wipe every volatile BYOK vault & active provider key snapshot, and dispose QuickJS runtimes
    roomManager.disposeAll('server_shutdown');
    providerService.dispose();

    // 2. Terminate isolated worker_threads compile pool
    await compileQueue.dispose();

    // 3. Close WebSocket server & HTTP server cleanly
    await new Promise<void>((resolve) => {
      for (const client of wss.clients) {
        try {
          client.terminate();
        } catch {
          // Ignore close errors
        }
      }
      wss.close(() => resolve());
    });

    if (httpServer.listening) {
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
    }

    // 4. Close shared SQLite database handle
    try {
      db.close();
    } catch {
      // Ignore already closed errors
    }
  };

  return {
    config,
    db,
    providerService,
    quotaManager,
    compileQueue,
    deckStore,
    epochStore,
    roomManager,
    httpServer,
    wss,
    getWsConnectionStats,
    listen,
    close,
  };
}
