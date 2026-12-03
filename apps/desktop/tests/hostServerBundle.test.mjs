import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createPeerSocketBridge } from '../hostServerPeerBridge.mjs';
import {
  buildHostProcessEnv,
  executeLocalRestRequest,
  isValidPeerSlot,
  registerP2pSignalingRoom,
  syntheticIpForPeerSlot,
} from '../hostServerPolicy.mjs';
import { EXPECTED_STAGED_FILES, stageHostServer } from '../scripts/stageHostServer.mjs';
import { runQuickJsAndSqliteProbe, spawnStagedHostChild } from './hostServerTestHelpers.mjs';

test('buildHostProcessEnv strips secrets and enforces loopback zero-secret defaults', () => {
  const env = buildHostProcessEnv('/tmp/ml-host-userdata', {
    PATH: '/usr/bin',
    HOME: '/Users/tester',
    LLM_API_KEY: 'sk-secret-platform-key',
    OPENCODE_API_KEY: 'oc-secret-key',
    PROVIDER_ADMIN_TOKEN: 'admin-token',
    PROVIDER_MASTER_KEY: 'master-key',
    NODE_OPTIONS: '--inspect',
    OPENAI_API_KEY: 'sk-openai-secret',
  });
  assert.equal(env.HOST, '127.0.0.1');
  assert.equal(env.PORT, '0');
  assert.equal(env.TRUST_PROXY, '0');
  assert.equal(env.DECKS_DB_PATH, path.join('/tmp/ml-host-userdata', 'host-decks.sqlite'));
  assert.equal(env.MONKEYS_LAW_CREDENTIAL_BACKEND, 'memory');
  assert.equal(env.COMPILE_WORKER_COUNT, '1');
  assert.equal(env.WS_MAX_CONNECTIONS_PER_IP, '32');
  assert.equal(env.LLM_API_KEY, undefined);
  assert.equal(env.OPENCODE_API_KEY, undefined);
  assert.equal(env.PROVIDER_ADMIN_TOKEN, undefined);
  assert.equal(env.PROVIDER_MASTER_KEY, undefined);
  assert.equal(env.NODE_OPTIONS, undefined);
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(isValidPeerSlot('host'), true);
  assert.equal(isValidPeerSlot('guest-1'), true);
  assert.equal(isValidPeerSlot('guest-16'), true);
  assert.equal(isValidPeerSlot('guest-0'), false);
  assert.equal(isValidPeerSlot('guest-17'), false);
  assert.equal(syntheticIpForPeerSlot('host'), '127.0.0.1');
  assert.equal(syntheticIpForPeerSlot('guest-7'), '198.18.0.7');
});

test('registerP2pSignalingRoom falls back across ordered signaling origins and validates response', async () => {
  const attempted = [];
  const res = await registerP2pSignalingRoom({
    signalingOrigins: ['https://primary.invalid', 'https://backup.monkeyslaw.cc'],
    fetchImpl: async (url) => {
      attempted.push(url);
      if (url.startsWith('https://primary.invalid')) {
        return new Response('down', { status: 503 });
      }
      return Response.json(
        {
          roomCode: 'P2P-8F3K9A',
          hostToken: 'tok_host_secret_123',
          wsUrl: 'wss://backup.monkeyslaw.cc/ws/p2p/P2P-8F3K9A?role=host',
          iceServers: [{ urls: ['stun:stun.example.net:3478'] }],
        },
        { status: 201 },
      );
    },
  });
  assert.deepEqual(attempted, [
    'https://primary.invalid/api/p2p/rooms',
    'https://backup.monkeyslaw.cc/api/p2p/rooms',
  ]);
  assert.equal(res.roomCode, 'P2P-8F3K9A');
  assert.equal(res.hostToken, 'tok_host_secret_123');
  assert.equal(res.signalingWsUrl, 'wss://backup.monkeyslaw.cc/ws/p2p/P2P-8F3K9A?role=host');
  assert.deepEqual(res.iceServers, [{ urls: ['stun:stun.example.net:3478'] }]);
});

test('staged 3-file host-server bundle runs in Electron runtime with zero secrets, QuickJS 20-tick dry-run, SQLite decks, and guest 403 isolation', async (t) => {
  const tempRoot = await mkdtemp(path.join(tmpdir(), 'ml-host-stage-test-'));
  t.after(() => rm(tempRoot, { recursive: true, force: true }));

  const stageDir = path.join(tempRoot, 'host-server');
  const userDataDir = path.join(tempRoot, 'userdata');
  const staged = await stageHostServer(stageDir);

  assert.deepEqual(staged.files, [...EXPECTED_STAGED_FILES]);
  const diskFiles = (await readdir(stageDir)).sort();
  assert.deepEqual(diskFiles, [...EXPECTED_STAGED_FILES]);

  for (const name of diskFiles) {
    assert.ok(!name.includes('.env'), `Unexpected env file in staged bundle: ${name}`);
    assert.ok(!name.endsWith('.sqlite'), `Unexpected sqlite file in staged bundle: ${name}`);
  }
  const hostBundleText = await readFile(path.join(stageDir, 'hostServer.mjs'), 'utf8');
  const workerBundleText = await readFile(path.join(stageDir, 'compileWorker.mjs'), 'utf8');
  assert.ok(
    !hostBundleText.includes('loadEnvFile'),
    'Embedded hostServer.mjs must not bundle CLI .env loading.',
  );
  for (const secretPattern of [
    /AIzaSy[0-9A-Za-z_-]{20,}/,
    /sk-[A-Za-z0-9_-]{24,}/,
    /sk-ant-[A-Za-z0-9_-]{20,}/,
  ]) {
    assert.doesNotMatch(hostBundleText, secretPattern);
    assert.doesNotMatch(workerBundleText, secretPattern);
  }
  const wasmStat = await stat(path.join(stageDir, 'emscripten-module.wasm'));
  assert.ok(wasmStat.size > 100_000, 'QuickJS WASM binary must be staged.');

  const hostServerPath = path.join(stageDir, 'hostServer.mjs');
  const hostProc = spawnStagedHostChild(hostServerPath, userDataDir, {
    LLM_API_KEY: 'sk-must-never-leak-into-host-server',
  });
  t.after(() => hostProc.stop());

  const ready = await hostProc.readyPromise;
  assert.equal(ready.host, '127.0.0.1');
  assert.ok(ready.port > 0);

  const created = await hostProc.sendCommand({
    type: 'create_room',
    input: { requestedRoomCode: 'P2P-8F3K9A' },
  });
  assert.equal(created.ok, true);
  assert.equal(created.roomCode, 'P2P-8F3K9A');
  assert.ok(typeof created.roomId === 'string' && created.roomId.startsWith('room_'));

  const conflict = await hostProc.sendCommand({
    type: 'create_room',
    input: { requestedRoomCode: 'P2P-8F3K9A' },
  });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.code, 'ROOM_CODE_CONFLICT');

  let resolveWelcome;
  const welcomePromise = new Promise((resolve) => {
    resolveWelcome = resolve;
  });
  const peerBridge = createPeerSocketBridge({
    getWsUrl: () => ready.wsUrl,
    emitEvent(ev) {
      if (ev.peerSlot === 'host' && ev.kind === 'message' && typeof ev.data === 'string') {
        const parsed = JSON.parse(ev.data);
        if (parsed.type === 'WELCOME') resolveWelcome(parsed);
      }
    },
  });
  t.after(() => peerBridge.closeAll(1000, 'test_done'));

  await peerBridge.openPeerSocket('host');
  peerBridge.sendPeerFrame(
    'host',
    JSON.stringify({ type: 'JOIN_ROOM', roomCode: 'P2P-8F3K9A', playerName: 'LocalHost' }),
  );
  const welcome = await welcomePromise;
  assert.equal(welcome.roomCode, 'P2P-8F3K9A');
  assert.equal(welcome.isHost, true);
  assert.ok(typeof welcome.reconnectToken === 'string' && welcome.reconnectToken.length > 0);

  const guestBlockedTargets = [
    {
      method: 'POST',
      path: '/api/rooms/P2P-8F3K9A/llm-config',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${welcome.reconnectToken}`,
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'AIzaTestGuestBlocked1234567890' }),
    },
    { method: 'DELETE', path: '/api/rooms/P2P-8F3K9A/llm-config' },
    { method: 'GET', path: '/api/providers/status' },
    { method: 'POST', path: '/api/rooms', body: '{}' },
    { method: 'GET', path: '/api/decks/../rooms/P2P-8F3K9A/llm-config' },
    { method: 'GET', path: '/api/decks/ml_valid?extra=1' },
  ];

  for (const req of guestBlockedTargets) {
    const denied = await executeLocalRestRequest({
      baseUrl: ready.baseUrl,
      peerSlot: 'guest-1',
      req,
    });
    assert.equal(denied.status, 403, `Expected 403 for guest ${req.method} ${req.path}`);
    assert.equal(denied.headers['content-type'], 'application/json');
    assert.deepEqual(JSON.parse(denied.body), {
      error: { code: 'FORBIDDEN', message: 'Host-only endpoint.' },
    });
  }

  const guestMissingDeck = await executeLocalRestRequest({
    baseUrl: ready.baseUrl,
    peerSlot: 'guest-1',
    req: { method: 'GET', path: '/api/decks/ml_missing123' },
  });
  assert.equal(guestMissingDeck.status, 404);
  assert.equal(JSON.parse(guestMissingDeck.body).error.code, 'DECK_NOT_FOUND');

  const guestPostDeck = await executeLocalRestRequest({
    baseUrl: ready.baseUrl,
    peerSlot: 'guest-1',
    req: {
      method: 'POST',
      path: '/api/decks',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roomId: created.roomId, matchId: 'missing_match' }),
    },
  });
  assert.equal(guestPostDeck.status, 404);
  assert.equal(JSON.parse(guestPostDeck.body).error.code, 'MATCH_NOT_FOUND');

  const hostByokSet = await executeLocalRestRequest({
    baseUrl: ready.baseUrl,
    peerSlot: 'host',
    req: {
      method: 'POST',
      path: '/api/rooms/P2P-8F3K9A/llm-config',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${welcome.reconnectToken}`,
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'AIzaTestHostByokKey1234567890' }),
    },
  });
  assert.equal(hostByokSet.status, 200, `Host BYOK failed: ${hostByokSet.body}`);

  const hostByokClear = await executeLocalRestRequest({
    baseUrl: ready.baseUrl,
    peerSlot: 'host',
    req: {
      method: 'DELETE',
      path: '/api/rooms/P2P-8F3K9A/llm-config',
      headers: { authorization: `Bearer ${welcome.reconnectToken}` },
    },
  });
  assert.equal(hostByokClear.status, 200);
  await hostProc.stop();

  const deckDbPath = path.join(userDataDir, 'quickjs-decks.sqlite');
  const summary = await runQuickJsAndSqliteProbe(hostServerPath, userDataDir, deckDbPath);
  assert.equal(summary.hasPlatformKey, false);
  assert.equal(summary.envDiag.hasEnvLlmKey, false);
  assert.equal(summary.envDiag.envKeyCount, 0);
  assert.equal(summary.envDiag.isMainThread, false);
  assert.equal(summary.verifiedOk, true);
  assert.match(summary.deckId, /^ml_/);
  assert.equal(summary.previewStatus, 200);
  assert.equal(summary.previewRuleCount, 1);
  assert.equal(summary.reloadedRoomCode, 'P2P-7Q2W4E');
  assert.equal(summary.deckStaticGateChecks, 1);

  const sqliteStat = await stat(deckDbPath);
  assert.ok(sqliteStat.size > 0, 'SQLite deck database must be persisted on disk.');
});
