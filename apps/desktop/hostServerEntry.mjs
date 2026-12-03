import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { createMonkeysLawServer } from '../server/dist/app/serverFactory.js';

// ---------------------------------------------------------------------------
// Embedded Desktop Host Server Child Entrypoint (Zero Platform Secrets)
// ---------------------------------------------------------------------------

const STRIPPED_ENV_KEYS = [
  'LLM_API_KEY',
  'OPENCODE_API_KEY',
  'LLM_PROVIDER',
  'LLM_MODEL',
  'LLM_BASE_URL',
  'PROVIDER_ADMIN_TOKEN',
  'PROVIDER_MASTER_KEY',
  'PROVIDERS_DATA_DIR',
  'ALLOW_LOCAL_OLLAMA',
  'ALLOW_LOCAL_LLM_PROVIDERS',
  'ALLOW_CUSTOM_LLM_BASE_URL',
];

export function buildSanitizedServerEnv(sourceEnv = process.env) {
  const env = { ...sourceEnv };
  for (const key of STRIPPED_ENV_KEYS) {
    delete env[key];
  }
  env.HOST = '127.0.0.1';
  env.PORT = '0';
  // Loopback-only embedded host trusts 1 hop from Main process synthetic peer headers.
  env.TRUST_PROXY = '1';
  env.MONKEYS_LAW_CREDENTIAL_BACKEND = 'memory';
  env.COMPILE_WORKER_COUNT = '1';
  env.WS_MAX_CONNECTIONS_PER_IP = '32';
  env.ALLOW_LOCAL_OLLAMA = 'false';
  env.ALLOW_LOCAL_LLM_PROVIDERS = 'false';
  env.ALLOW_CUSTOM_LLM_BASE_URL = 'false';
  if (!env.DECKS_DB_PATH || !env.DECKS_DB_PATH.trim()) {
    env.DECKS_DB_PATH = ':memory:';
  }
  return env;
}

export function createEmbeddedHostServer(options = {}) {
  const env = buildSanitizedServerEnv(options.env ?? process.env);
  const compileWorkerUrl =
    options.compileWorkerUrl ?? new URL('./compileWorker.mjs', import.meta.url);
  return createMonkeysLawServer({
    env,
    config: {
      host: '127.0.0.1',
      port: 0,
      trustProxyHops: 1,
      credentialBackendMode: 'memory',
      llmApiKey: undefined,
      providerAdminToken: undefined,
      providerMasterKey: undefined,
      allowLocalOllama: false,
      allowLocalLlmProviders: false,
      allowCustomLlmBaseUrl: false,
      compileWorkerCount: 1,
      wsMaxConnectionsPerIp: 32,
      unjoinedRoomGcMs: 60_000,
      ...options.config,
    },
    compileWorkerUrl,
    maxRooms: options.maxRooms ?? 1,
    maxPendingUnjoinedRoomsPerIp: options.maxPendingUnjoinedRoomsPerIp ?? 4,
    maxRoomCreatesPerIpPerMinute: options.maxRoomCreatesPerIpPerMinute ?? 30,
    ...(options.deckMaxCreatesPerIpPerHour !== undefined
      ? { deckMaxCreatesPerIpPerHour: options.deckMaxCreatesPerIpPerHour }
      : {}),
    ...(options.deckMaxCreatesPerRoomPerHour !== undefined
      ? { deckMaxCreatesPerRoomPerHour: options.deckMaxCreatesPerRoomPerHour }
      : {}),
    logger: options.logger ?? ((line) => console.error(line)),
  });
}

function sanitizeRoomInput(raw) {
  if (!raw || typeof raw !== 'object') {
    return { clientIp: '127.0.0.1' };
  }
  const input = { clientIp: '127.0.0.1' };
  if (typeof raw.requestedRoomCode === 'string') input.requestedRoomCode = raw.requestedRoomCode;
  if (typeof raw.matchMode === 'string') input.matchMode = raw.matchMode;
  if (typeof raw.campaignMissionId === 'string') input.campaignMissionId = raw.campaignMissionId;
  if (typeof raw.mapId === 'string') input.mapId = raw.mapId;
  if (typeof raw.stocks === 'number' && Number.isFinite(raw.stocks)) input.stocks = raw.stocks;
  if (typeof raw.difficulty === 'number' && Number.isFinite(raw.difficulty)) {
    input.difficulty = raw.difficulty;
  }
  if (typeof raw.deckId === 'string' && raw.deckId.trim()) input.deckId = raw.deckId.trim();
  return input;
}

function createControlChannel(onMessage, onDisconnect) {
  if (process.parentPort) {
    const send = (payload) => process.parentPort.postMessage(payload);
    process.parentPort.on('message', (event) => {
      void onMessage(event?.data);
    });
    process.parentPort.start?.();
    return { send, close() {} };
  }

  if (typeof process.send === 'function') {
    const send = (payload) => {
      if (process.connected) process.send(payload);
    };
    process.on('message', (payload) => {
      void onMessage(payload);
    });
    process.once('disconnect', onDisconnect);
    return { send, close() {} };
  }

  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  const send = (payload) => {
    process.stdout.write(`${JSON.stringify(payload)}\n`);
  };
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      void onMessage(JSON.parse(trimmed));
    } catch (error) {
      send({
        type: 'error',
        message: error instanceof Error ? error.message : 'Invalid JSON control frame.',
      });
    }
  });
  rl.once('close', onDisconnect);
  return { send, close: () => rl.close() };
}

export async function runEmbeddedHostServer() {
  const server = createEmbeddedHostServer();
  let shuttingDown = false;
  let channel = null;

  const shutdown = async (exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    channel?.close();
    try {
      await server.close();
    } catch {
      // Ignore cleanup errors during shutdown.
    }
    process.exit(exitCode);
  };

  const handleControlMessage = async (msg) => {
    if (!msg || typeof msg !== 'object') return;
    const id = msg.id;
    try {
      switch (msg.type) {
        case 'create_room': {
          const created = await server.roomManager.createRoom(sanitizeRoomInput(msg.input));
          if (!created.ok) {
            channel.send({ id, ok: false, code: created.code, message: created.message });
            return;
          }
          channel.send({
            id,
            ok: true,
            roomCode: created.roomCode,
            roomId: created.roomId,
          });
          return;
        }
        case 'close_room': {
          const reason = typeof msg.reason === 'string' ? msg.reason : 'host_closed';
          if (typeof msg.roomId === 'string' && msg.roomId.length > 0) {
            const evicted = server.roomManager.evictRoom(msg.roomId, reason);
            channel.send({ id, ok: true, evicted });
            return;
          }
          let evictedCount = 0;
          for (const room of server.roomManager.listRooms()) {
            if (server.roomManager.evictRoom(room.roomId, reason)) {
              evictedCount += 1;
            }
          }
          channel.send({ id, ok: true, evicted: evictedCount > 0, evictedCount });
          return;
        }
        case 'shutdown': {
          channel.send({ id, ok: true });
          await shutdown(0);
          return;
        }
        default: {
          channel.send({ id, ok: false, code: 'UNKNOWN_COMMAND', message: 'Unsupported command.' });
        }
      }
    } catch (error) {
      channel.send({
        id,
        ok: false,
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  channel = createControlChannel(handleControlMessage, () => {
    void shutdown(0);
  });

  process.once('SIGINT', () => void shutdown(0));
  process.once('SIGTERM', () => void shutdown(0));

  try {
    const bound = await server.listen(0, '127.0.0.1');
    channel.send({
      type: 'ready',
      host: bound.host,
      port: bound.port,
      baseUrl: bound.baseUrl,
      wsUrl: bound.wsUrl,
    });
  } catch (error) {
    channel.send({
      type: 'fatal',
      message: error instanceof Error ? error.message : String(error),
    });
    await shutdown(1);
  }
}

function isDirectHostEntry(entryUrl) {
  if (process.parentPort) return true;
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return fs.realpathSync(path.resolve(entry)) === fs.realpathSync(fileURLToPath(entryUrl));
  } catch {
    return path.resolve(entry) === path.resolve(fileURLToPath(entryUrl));
  }
}

if (isDirectHostEntry(import.meta.url)) {
  void runEmbeddedHostServer();
}
