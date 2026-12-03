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
import {
  createMockHostIpcHarness,
  probeRawWsJoinError,
  runQuickJsAndSqliteProbe,
  spawnStagedHostChild,
} from './hostServerTestHelpers.mjs';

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
  assert.deepEqual(env, {
    PATH: '/usr/bin',
    HOME: '/Users/tester',
    HOST: '127.0.0.1',
    PORT: '0',
    TRUST_PROXY: '1',
    DECKS_DB_PATH: path.join('/tmp/ml-host-userdata', 'host-decks.sqlite'),
    MONKEYS_LAW_CREDENTIAL_BACKEND: 'memory',
    COMPILE_WORKER_COUNT: '1',
    WS_MAX_CONNECTIONS_PER_IP: '32',
  });
  assert.deepEqual(
    ['host', 'guest-1', 'guest-16', 'guest-0', 'guest-17'].map((s) => isValidPeerSlot(s)),
    [true, true, true, false, false],
  );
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

  const createRoom = (requestedRoomCode) =>
    hostProc.sendCommand({ type: 'create_room', input: { requestedRoomCode } });
  const created = await createRoom('P2P-8F3K9A');
  assert.equal(created.ok, true);
  assert.equal(created.roomCode, 'P2P-8F3K9A');
  assert.ok(typeof created.roomId === 'string' && created.roomId.startsWith('room_'));
  assert.equal((await createRoom('P2P-8F3K9A')).code, 'ROOM_CODE_CONFLICT');
  assert.equal((await createRoom('P2P-2B4C6D')).code, 'ROOM_LIMIT_REACHED');

  let resolveWelcome;
  let resolveGuestWelcome;
  const welcomePromise = new Promise((r) => (resolveWelcome = r));
  const guestWelcomePromise = new Promise((r) => (resolveGuestWelcome = r));
  const closeEvents = [];
  const peerBridge = createPeerSocketBridge({
    getWsUrl: () => ready.wsUrl,
    getActiveRoomCode: () => created.roomCode,
    emitEvent(ev) {
      if (ev.kind === 'close') closeEvents.push(ev);
      if (ev.kind === 'message' && typeof ev.data === 'string') {
        const parsed = JSON.parse(ev.data);
        if (ev.peerSlot === 'host' && parsed.type === 'WELCOME') resolveWelcome(parsed);
        if (ev.peerSlot === 'guest-1' && parsed.type === 'WELCOME') resolveGuestWelcome(parsed);
      }
    },
  });
  t.after(() => peerBridge.closeAll(1000, 'test_done'));

  const sendJson = (slot, obj) => peerBridge.sendPeerFrame(slot, JSON.stringify(obj));
  await peerBridge.openPeerSocket('host');
  assert.equal(
    sendJson('host', { type: 'JOIN_ROOM', roomCode: 'P2P-8F3K9A', playerName: 'LocalHost' }),
    true,
  );
  const welcome = await welcomePromise;
  assert.equal(welcome.roomCode, 'P2P-8F3K9A');
  assert.equal(welcome.isHost, true);
  assert.ok(typeof welcome.reconnectToken === 'string' && welcome.reconnectToken.length > 0);

  // Guest JOIN_ROOM without matching roomCode is blocked at peerBridge (and maxRooms: 1 on server).
  await peerBridge.openPeerSocket('guest-1');
  assert.equal(sendJson('guest-1', { type: 'JOIN_ROOM', playerName: 'ShadowRoomAttacker' }), false);
  assert.equal(
    sendJson('guest-1', { type: 'JOIN_ROOM', roomCode: 'OTHER1', playerName: 'ShadowAttacker' }),
    false,
  );
  assert.equal(peerBridge.sendPeerFrame('guest-1', '{not-json'), false);
  assert.equal(
    sendJson('guest-1', { type: 'JOIN_ROOM', roomCode: '  p2p-8f3k9a ', playerName: 'GuestOne' }),
    true,
  );
  const guestWelcome = await guestWelcomePromise;
  assert.equal(guestWelcome.roomCode, 'P2P-8F3K9A');
  assert.equal(guestWelcome.isHost, false);

  // Even bypassing peerBridge directly, maxRooms: 1 prevents shadow room creation.
  const bypassError = await probeRawWsJoinError(
    ready.wsUrl,
    { type: 'JOIN_ROOM', playerName: 'BypassAttacker' },
    { 'x-forwarded-for': '198.18.0.2', 'x-forwarded-proto': 'https' },
  );
  assert.equal(bypassError.code, 'ROOM_LIMIT_REACHED');

  const localRest = (peerSlot, req) =>
    executeLocalRestRequest({ baseUrl: ready.baseUrl, peerSlot, req });
  const authHeaders = {
    'content-type': 'application/json',
    authorization: `Bearer ${welcome.reconnectToken}`,
  };
  for (const req of [
    {
      method: 'POST',
      path: '/api/rooms/P2P-8F3K9A/llm-config',
      headers: authHeaders,
      body: JSON.stringify({ provider: 'gemini', apiKey: 'AIzaTestGuestBlocked1234567890' }),
    },
    { method: 'DELETE', path: '/api/rooms/P2P-8F3K9A/llm-config' },
    { method: 'GET', path: '/api/providers/status' },
    { method: 'POST', path: '/api/rooms', body: '{}' },
    { method: 'GET', path: '/api/decks/../rooms/P2P-8F3K9A/llm-config' },
    { method: 'GET', path: '/api/decks/ml_valid?extra=1' },
  ]) {
    const denied = await localRest('guest-1', req);
    assert.equal(denied.status, 403, `Expected 403 for guest ${req.method} ${req.path}`);
    assert.equal(denied.headers['content-type'], 'application/json');
    assert.deepEqual(JSON.parse(denied.body), {
      error: { code: 'FORBIDDEN', message: 'Host-only endpoint.' },
    });
  }

  const guestMissingDeck = await localRest('guest-1', {
    method: 'GET',
    path: '/api/decks/ml_missing123',
  });
  assert.equal(guestMissingDeck.status, 404);
  assert.equal(JSON.parse(guestMissingDeck.body).error.code, 'DECK_NOT_FOUND');

  const guestPostDeck = await localRest('guest-1', {
    method: 'POST',
    path: '/api/decks',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ roomId: created.roomId, matchId: 'missing_match' }),
  });
  assert.equal(guestPostDeck.status, 404);
  assert.equal(JSON.parse(guestPostDeck.body).error.code, 'MATCH_NOT_FOUND');

  // Direct loopback BYOK without X-Forwarded-Proto: https is rejected under TRUST_PROXY=1.
  const directInsecureByok = await fetch(`${ready.baseUrl}/api/rooms/P2P-8F3K9A/llm-config`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ provider: 'gemini', apiKey: 'AIzaTestDirectBlocked1234567890' }),
  });
  assert.equal(directInsecureByok.status, 403);
  assert.equal((await directInsecureByok.json()).error.code, 'INSECURE_TRANSPORT');

  const hostByokSet = await localRest('host', {
    method: 'POST',
    path: '/api/rooms/P2P-8F3K9A/llm-config',
    headers: authHeaders,
    body: JSON.stringify({ provider: 'gemini', apiKey: 'AIzaTestHostByokKey1234567890' }),
  });
  assert.equal(hostByokSet.status, 200, `Host BYOK failed: ${hostByokSet.body}`);

  const hostByokClear = await localRest('host', {
    method: 'DELETE',
    path: '/api/rooms/P2P-8F3K9A/llm-config',
    headers: { authorization: `Bearer ${welcome.reconnectToken}` },
  });
  assert.equal(hostByokClear.status, 200);

  // Terminal unexpected-exit close emits 4004 HOST_CLOSED for host and guests immediately.
  peerBridge.closeAll(4004, 'HOST_CLOSED');
  assert.deepEqual(
    closeEvents.map((ev) => ({ peerSlot: ev.peerSlot, code: ev.code, reason: ev.reason })),
    [
      { peerSlot: 'host', code: 4004, reason: 'HOST_CLOSED' },
      { peerSlot: 'guest-1', code: 4004, reason: 'HOST_CLOSED' },
    ],
  );
  await hostProc.stop();

  const deckDbPath = path.join(userDataDir, 'quickjs-decks.sqlite');
  const { deckId, ...summaryRest } = await runQuickJsAndSqliteProbe(
    hostServerPath,
    userDataDir,
    deckDbPath,
  );
  assert.deepEqual(summaryRest, {
    hasPlatformKey: false,
    trustProxyHops: 1,
    maxRooms: 1,
    secondRoomBlockedCode: 'ROOM_LIMIT_REACHED',
    envDiag: { hasEnvLlmKey: false, envKeyCount: 0, isMainThread: false },
    verifiedOk: true,
    previewStatus: 200,
    previewRuleCount: 1,
    reloadedRoomCode: 'P2P-7Q2W4E',
    deckStaticGateChecks: 1,
    deckIsolation: {
      guest1Save1Status: 201,
      guest1Save2Status: 201,
      guest1Save3Status: 429,
      guest1Save3Code: 'RATE_LIMITED',
      hostSaveStatus: 201,
      guest2SaveStatus: 201,
    },
  });
  assert.match(deckId, /^ml_/);
  assert.ok((await stat(deckDbPath)).size > 0, 'SQLite deck database must be persisted on disk.');
});

test('hostServerIpc enforces desktop-host:stop owner check and emits 4004 HOST_CLOSED on unexpected exit', async (t) => {
  const { enableDesktopHost, handles, children, activeBlockers, makeWin } =
    await createMockHostIpcHarness(t);
  const win1 = makeWin('https://monkeyslaw.cc/');
  const win2 = makeWin('https://monkeyslaw.cc/');
  enableDesktopHost(
    new WeakMap([
      [win1, 'https://monkeyslaw.cc'],
      [win2, 'https://monkeyslaw.cc'],
    ]),
    { signalingOrigins: ['https://signal.monkeyslaw.cc'] },
  );

  const startHandler = handles.get('desktop-host:start');
  const stopHandler = handles.get('desktop-host:stop');
  const openSocketHandler = handles.get('desktop-host:open-peer-socket');

  const session = await startHandler({ sender: win1, senderFrame: win1.mainFrame }, {});
  assert.equal(session.roomCode, 'P2P-8F3K9A');
  assert.equal(children.length, 1);
  assert.equal(activeBlockers.size, 1);

  // Window 2 cannot stop Window 1's active host session.
  await stopHandler({ sender: win2, senderFrame: win2.mainFrame });
  assert.equal(children[0].killed, false);
  assert.equal(activeBlockers.size, 1);

  // Unexpected host server exit notifies owner with terminal 4004 HOST_CLOSED and stops power blocker.
  children[0].emit('exit', 1);
  assert.equal(activeBlockers.size, 0);
  const terminalClose = {
    channel: 'desktop-host:peer-event',
    payload: { peerSlot: 'host', kind: 'close', code: 4004, reason: 'HOST_CLOSED' },
  };
  assert.deepEqual(win1.sent.at(-1), terminalClose);

  // Subsequent reconnect attempt after unexpected exit also receives terminal 4004 HOST_CLOSED.
  await assert.rejects(
    async () => openSocketHandler({ sender: win1, senderFrame: win1.mainFrame }, 'host'),
    /HOST_CLOSED/,
  );
  assert.deepEqual(win1.sent.at(-1), terminalClose);

  // Owner stop cleans up a running session cleanly.
  await startHandler({ sender: win1, senderFrame: win1.mainFrame }, {});
  assert.equal(children.length, 2);
  assert.equal(activeBlockers.size, 1);
  await stopHandler({ sender: win1, senderFrame: win1.mainFrame });
  assert.equal(activeBlockers.size, 0);
});
