import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  HOST_RECONNECT_GRACE_MS,
  MAX_GUESTS_PER_ROOM,
  MAX_ICE_CANDIDATE_CHARS,
  MAX_PAYLOAD_BYTES,
  MAX_SDP_CHARS,
  ROOM_TTL_MS,
  SignalingRoomDO,
} from './roomDo.mjs';
import {
  DEFAULT_STUN_URLS,
  MAX_WS_CLOSE_REASON_BYTES,
  buildIceServers,
  generateTurnCredential,
  parseIceUrlList,
  safeCloseWs,
} from './turnCredentials.mjs';
import worker, { handleRequest } from './worker.mjs';

const START_MS = Date.parse('2026-12-03T12:00:00Z');

class MockSocketEndpoint {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  constructor() {
    this.peer = null;
    this.sent = [];
    this.readyState = MockSocketEndpoint.OPEN;
    this.halfOpen = false;
    this.closeCode = null;
    this.closeReason = null;
    this.attachmentJson = null;
    this.onServerMessage = null;
    this.onServerClose = null;
  }

  get closed() {
    return this.readyState === MockSocketEndpoint.CLOSED;
  }

  serializeAttachment(value) {
    if (this.readyState !== MockSocketEndpoint.OPEN) {
      throw new Error('Cannot serialize attachment on non-open WebSocket.');
    }
    // Round-trip through JSON to verify WebSocket Hibernation serializability.
    this.attachmentJson = JSON.stringify(value);
  }

  deserializeAttachment() {
    return this.attachmentJson === null ? null : JSON.parse(this.attachmentJson);
  }

  send(data) {
    if (this.readyState !== MockSocketEndpoint.OPEN) throw new Error('socket_closed');
    if (this.onServerMessage) {
      return this.onServerMessage(data);
    }
    if (this.halfOpen || !this.peer || this.peer.readyState !== MockSocketEndpoint.OPEN) {
      return;
    }
    this.peer.sent.push(typeof data === 'string' ? JSON.parse(data) : data);
  }

  close(code = 1000, reason = '') {
    const reasonStr = reason === undefined ? '' : String(reason);
    if (Buffer.byteLength(reasonStr, 'utf8') > MAX_WS_CLOSE_REASON_BYTES) {
      throw new SyntaxError('WebSocket close reason must not exceed 123 UTF-8 bytes.');
    }
    if (
      this.readyState === MockSocketEndpoint.CLOSING ||
      this.readyState === MockSocketEndpoint.CLOSED
    ) {
      return;
    }
    this.readyState = MockSocketEndpoint.CLOSING;
    this.closeCode = code;
    this.closeReason = reasonStr;
    if (this.halfOpen || this.peer?.halfOpen) {
      return;
    }
    return this.finalizeClose(code, reasonStr);
  }

  finalizeClose(code = this.closeCode ?? 1000, reason = this.closeReason ?? '') {
    if (this.readyState === MockSocketEndpoint.CLOSED) return;
    this.readyState = MockSocketEndpoint.CLOSED;
    this.closeCode = code;
    this.closeReason = reason;
    if (this.peer && this.peer.readyState !== MockSocketEndpoint.CLOSED) {
      this.peer.readyState = MockSocketEndpoint.CLOSED;
      this.peer.closeCode = code;
      this.peer.closeReason = reason;
    }
    const cb = this.onServerClose ?? this.peer?.onServerClose ?? null;
    if (cb) {
      return cb(code, reason);
    }
  }
}

class MockWebSocketPair {
  constructor() {
    const client = new MockSocketEndpoint();
    const server = new MockSocketEndpoint();
    client.peer = server;
    server.peer = client;
    this[0] = client;
    this[1] = server;
  }
}

function createRoomDoFixture(envOverrides = {}) {
  let now = START_MS;
  const db = new DatabaseSync(':memory:');
  const sockets = new Set();
  const socketTags = new Map();
  let alarmAt = null;
  let blockConcurrencyCalls = 0;

  const ctx = {
    blockConcurrencyWhile(fn) {
      blockConcurrencyCalls += 1;
      return fn();
    },
    storage: {
      sql: {
        exec(sql, ...params) {
          const stmt = db.prepare(sql);
          const trimmed = sql.trim().toUpperCase();
          if (trimmed.startsWith('SELECT')) {
            const rows = stmt.all(...params);
            return { toArray: () => rows };
          }
          stmt.run(...params);
          return { toArray: () => [] };
        },
      },
      async setAlarm(ts) {
        alarmAt = ts;
      },
      async deleteAlarm() {
        alarmAt = null;
      },
    },
    acceptWebSocket(server, tags = []) {
      sockets.add(server);
      socketTags.set(server, new Set(tags));
      const client = server.peer;
      client.onServerMessage = async (payload) => {
        await roomDo.webSocketMessage(server, payload);
      };
      let closeHandled = false;
      const handleClose = async () => {
        if (closeHandled) return;
        closeHandled = true;
        sockets.delete(server);
        socketTags.delete(server);
        await roomDo.webSocketClose(server);
      };
      client.onServerClose = handleClose;
      server.onServerClose = handleClose;
    },
    getWebSockets(tag) {
      const list = [];
      for (const sock of sockets) {
        if (!tag || socketTags.get(sock)?.has(tag)) list.push(sock);
      }
      return list;
    },
  };

  const env = {
    nowMs: () => now,
    ...envOverrides,
  };
  const roomDo = new SignalingRoomDO(ctx, env);
  return {
    roomDo,
    db,
    getAlarm: () => alarmAt,
    getBlockConcurrencyCalls: () => blockConcurrencyCalls,
    setNow: (ms) => {
      now = ms;
    },
    advanceMs: (delta) => {
      now += delta;
    },
  };
}

function createWorkerHarness(envOverrides = {}) {
  let now = START_MS;
  const instances = new Map();
  const getByNameCalls = [];
  const env = {
    nowMs: () => now,
    ...envOverrides,
    SIGNALING_ROOMS: {
      getByName(name) {
        getByNameCalls.push(name);
        if (!instances.has(name)) {
          instances.set(name, createRoomDoFixture({ ...envOverrides, nowMs: () => now }));
        }
        const entry = instances.get(name);
        return {
          fetch(input, init) {
            const req = input instanceof Request ? input : new Request(input, init);
            return entry.roomDo.fetch(req);
          },
        };
      },
    },
  };

  return {
    env,
    instances,
    getByNameCalls,
    advanceMs(delta) {
      now += delta;
    },
    req(path, init = {}) {
      return handleRequest(new Request(`https://signal.monkeyslaw.cc${path}`, init), env);
    },
  };
}

test('turnCredentials generates coturn-compatible HMAC-SHA1 ephemeral TURN credentials and parses ICE lists', async () => {
  const secret = 'test-coturn-static-auth-secret-0123';
  const nowMs = Date.parse('2026-12-03T12:00:00Z');
  const ttlSec = 3600;
  const cred = await generateTurnCredential({
    secret,
    peerId: 'guest:spoof/1_ok-2',
    nowMs,
    ttlSec,
  });

  const expectedExpiry = Math.floor(nowMs / 1000) + ttlSec;
  assert.equal(cred.expiresAtSec, expectedExpiry);
  assert.equal(cred.username, `${expectedExpiry}:guestspoof1_ok-2`);

  const expectedHmac = createHmac('sha1', secret).update(cred.username).digest('base64');
  assert.equal(cred.credential, expectedHmac);

  // Default STUN when unset; TURN omitted when TURN_SHARED_SECRET missing
  const stunOnly = await buildIceServers({ TURN_URLS: '["turn:203.0.113.10:3478"]' });
  assert.deepEqual(stunOnly, [{ urls: [...DEFAULT_STUN_URLS] }]);

  // Pure-IP TURN included when both TURN_URLS and TURN_SHARED_SECRET are present
  const withTurn = await buildIceServers(
    {
      STUN_URLS: 'stun:stun.miwifi.com:3478, https://invalid.example, stun:stun.qq.com:3478',
      TURN_URLS: '["turn:203.0.113.10:3478?transport=udp","turn:203.0.113.10:3478?transport=tcp"]',
      TURN_SHARED_SECRET: secret,
    },
    { peerId: 'host', nowMs, ttlSec },
  );
  assert.equal(withTurn.length, 2);
  assert.deepEqual(withTurn[0], {
    urls: ['stun:stun.miwifi.com:3478', 'stun:stun.qq.com:3478'],
  });
  assert.deepEqual(withTurn[1].urls, [
    'turn:203.0.113.10:3478?transport=udp',
    'turn:203.0.113.10:3478?transport=tcp',
  ]);
  assert.equal(withTurn[1].username, `${expectedExpiry}:host`);
  assert.equal(
    withTurn[1].credential,
    createHmac('sha1', secret).update(withTurn[1].username).digest('base64'),
  );
  assert.deepEqual(parseIceUrlList('["javascript:alert(1)","turn:198.51.100.7:3478"]'), [
    'turn:198.51.100.7:3478',
  ]);
});

test('worker routes /healthz, /room/:code deep-link redirects (preserving ?spectate=1), CORS, and room creation', async () => {
  assert.equal(typeof worker.fetch, 'function');
  const h = createWorkerHarness({
    SIGNALING_ALLOWED_ORIGINS: '["https://monkeyslaw.cc"]',
    TURN_URLS: '["turn:203.0.113.10:3478"]',
    TURN_SHARED_SECRET: 'turn-secret-key',
  });

  const health = await h.req('/healthz');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ok, true);

  // Deep-link redirects
  const redirect = await h.req('/room/p2p-8f3k9a');
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get('Location'), 'monkeyslaw://game/room/P2P-8F3K9A');

  const spectateRedirect = await h.req('/room/P2P-8F3K9A?spectate=1');
  assert.equal(spectateRedirect.status, 302);
  assert.equal(
    spectateRedirect.headers.get('Location'),
    'monkeyslaw://game/room/P2P-8F3K9A?spectate=1',
  );

  const badRedirect = await h.req('/room/INVALID123');
  assert.equal(badRedirect.status, 404);

  // CORS preflight & origin rejection
  const okPreflight = await h.req('/api/p2p/rooms', {
    method: 'OPTIONS',
    headers: { Origin: 'https://monkeyslaw.cc' },
  });
  assert.equal(okPreflight.status, 204);
  assert.equal(okPreflight.headers.get('Access-Control-Allow-Origin'), 'https://monkeyslaw.cc');

  const badOrigin = await h.req('/api/p2p/rooms', {
    method: 'POST',
    headers: { Origin: 'https://evil.example' },
  });
  assert.equal(badOrigin.status, 403);

  // Room creation routes deterministically via SIGNALING_ROOMS.getByName(roomCode)
  const createdRes = await h.req('/api/p2p/rooms', {
    method: 'POST',
    headers: { Origin: 'https://monkeyslaw.cc' },
  });
  assert.equal(createdRes.status, 201);
  assert.equal(createdRes.headers.get('Access-Control-Allow-Origin'), 'https://monkeyslaw.cc');
  const created = await createdRes.json();
  assert.match(created.roomCode, /^P2P-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  assert.ok(created.hostToken.length >= 32);
  assert.equal(created.wsUrl, `wss://signal.monkeyslaw.cc/ws/p2p/${created.roomCode}?role=host`);
  assert.equal(created.expiresAt, START_MS + ROOM_TTL_MS);
  assert.equal(created.iceServers.length, 2);
  assert.ok(h.getByNameCalls.includes(created.roomCode));

  // ICE endpoint returns online=false with empty iceServers before host connects (never leaks TURN)
  const iceBefore = await h.req(`/api/p2p/rooms/${created.roomCode}/ice`);
  assert.equal(iceBefore.status, 200);
  const iceBeforeBody = await iceBefore.json();
  assert.equal(iceBeforeBody.online, false);
  assert.deepEqual(iceBeforeBody.iceServers, []);

  // Unknown room returns 404 P2P_ROOM_OFFLINE
  const missingIce = await h.req('/api/p2p/rooms/P2P-AAAAAA/ice');
  assert.equal(missingIce.status, 404);
  assert.equal((await missingIce.json()).error.code, 'P2P_ROOM_OFFLINE');
});

test('SignalingRoomDO enforces SQLite init, timingSafeEqual host auth, strict guest<->host isolation, caps, and TTL alarms', async () => {
  const prevWsPair = globalThis.WebSocketPair;
  const prevTimingSafe = crypto.subtle.timingSafeEqual;
  let timingSafeCalls = 0;

  globalThis.WebSocketPair = MockWebSocketPair;
  crypto.subtle.timingSafeEqual = (a, b) => {
    timingSafeCalls += 1;
    if (a.byteLength !== b.byteLength) return false;
    let diff = 0;
    for (let i = 0; i < a.byteLength; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  };

  try {
    const h = createWorkerHarness({
      TURN_URLS: '["turn:203.0.113.10:3478"]',
      TURN_SHARED_SECRET: 'turn-secret-key',
    });

    const createdRes = await h.req('/api/p2p/rooms', { method: 'POST' });
    const { roomCode, hostToken } = await createdRes.json();
    const doFixture = h.instances.get(roomCode);
    assert.equal(doFixture.getBlockConcurrencyCalls(), 1);

    // SQLite never stores plaintext hostToken
    const rawRow = doFixture.db.prepare('SELECT host_token_hash FROM room_meta WHERE id = 1').get();
    assert.notEqual(rawRow.host_token_hash, hostToken);
    assert.equal(rawRow.host_token_hash.length, 64);

    // Guest cannot connect while host is offline
    const offlineGuest = await h.req(`/ws/p2p/${roomCode}?role=guest`, {
      headers: { Upgrade: 'websocket' },
    });
    assert.equal(offlineGuest.status, 404);

    // Unauthenticated host message or wrong token is rejected
    const badHostRes = await h.req(`/ws/p2p/${roomCode}?role=host`, {
      headers: { Upgrade: 'websocket' },
    });
    assert.equal(badHostRes.status, 101);
    const badHostWs = badHostRes.webSocket;
    await badHostWs.send(
      JSON.stringify({ type: 'HOST_AUTH', roomCode, hostToken: 'wrong-host-token-value-1234' }),
    );
    assert.equal(badHostWs.sent.at(-1).type, 'SIGNALING_ERROR');
    assert.equal(badHostWs.sent.at(-1).code, 'UNAUTHORIZED');
    assert.equal(badHostWs.closed, true);
    assert.ok(timingSafeCalls >= 1);

    // Legitimate host authenticates
    const hostRes = await h.req(`/ws/p2p/${roomCode}?role=host`, {
      headers: { Upgrade: 'websocket' },
    });
    assert.equal(hostRes.status, 101);
    const hostWs = hostRes.webSocket;
    await hostWs.send(JSON.stringify({ type: 'HOST_AUTH', roomCode, hostToken }));
    assert.equal(hostWs.sent.at(-1).type, 'HOST_READY');
    assert.equal(hostWs.sent.at(-1).roomCode, roomCode);
    assert.equal(doFixture.getAlarm(), START_MS + ROOM_TTL_MS);

    // ICE endpoint now returns online=true with signed TURN credentials
    const iceOnline = await (await h.req(`/api/p2p/rooms/${roomCode}/ice`)).json();
    assert.equal(iceOnline.online, true);
    assert.equal(iceOnline.iceServers.length, 2);

    // Attacker opening another host socket with wrong token must NOT displace active host
    const attackerRes = await h.req(`/ws/p2p/${roomCode}?role=host`, {
      headers: { Upgrade: 'websocket' },
    });
    await attackerRes.webSocket.send(JSON.stringify({ type: 'HOST_CLOSE' }));
    assert.equal(attackerRes.webSocket.closed, true);
    assert.equal(hostWs.closed, false);

    // Connect Guest A and Guest B
    const guestARes = await h.req(`/ws/p2p/${roomCode}?role=guest`, {
      headers: { Upgrade: 'websocket' },
    });
    const guestBRes = await h.req(`/ws/p2p/${roomCode}?role=guest`, {
      headers: { Upgrade: 'websocket' },
    });
    assert.equal(guestARes.status, 101);
    assert.equal(guestBRes.status, 101);
    const guestA = guestARes.webSocket;
    const guestB = guestBRes.webSocket;

    await guestA.send(JSON.stringify({ type: 'GUEST_JOIN', roomCode }));
    const joinA = guestA.sent.at(-1);
    assert.equal(joinA.type, 'GUEST_JOINED');
    assert.equal(hostWs.sent.at(-1).peerId, joinA.peerId);
    assert.equal(guestB.sent.length, 0); // Guest B receives NOTHING from Guest A

    await guestB.send(JSON.stringify({ type: 'GUEST_JOIN', roomCode }));
    const joinB = guestB.sent.at(-1);
    assert.equal(joinB.type, 'GUEST_JOINED');
    assert.notEqual(joinA.peerId, joinB.peerId);

    // Guest A attempts to spoof Guest B's peerId in GUEST_OFFER and ICE_CANDIDATE
    const guestBCountBefore = guestB.sent.length;
    await guestA.send(
      JSON.stringify({ type: 'GUEST_OFFER', peerId: joinB.peerId, sdp: 'v=0\r\ns=offerA\r\n' }),
    );
    assert.equal(hostWs.sent.at(-1).type, 'GUEST_OFFER');
    assert.equal(hostWs.sent.at(-1).peerId, joinA.peerId); // Authoritative peerId stamped!
    assert.equal(guestB.sent.length, guestBCountBefore);

    await guestA.send(
      JSON.stringify({
        type: 'ICE_CANDIDATE',
        peerId: joinB.peerId,
        candidate: {
          candidate: 'candidate:1 1 udp 2122260223 198.51.100.42 54400 typ host',
          sdpMid: '0',
          sdpMLineIndex: 0,
        },
      }),
    );
    assert.equal(hostWs.sent.at(-1).type, 'ICE_CANDIDATE');
    assert.equal(hostWs.sent.at(-1).peerId, joinA.peerId);
    assert.equal(guestB.sent.length, guestBCountBefore); // Zero IP/candidate leakage to Guest B!

    // Guest A cannot issue host-only control messages
    await guestA.send(JSON.stringify({ type: 'HOST_CLOSE' }));
    assert.equal(guestA.sent.at(-1).code, 'UNAUTHORIZED');
    assert.equal(hostWs.closed, false);

    // Host sends HOST_ANSWER & ICE_CANDIDATE targeted strictly to Guest A (Guest B receives nothing)
    await hostWs.send(
      JSON.stringify({ type: 'HOST_ANSWER', peerId: joinA.peerId, sdp: 'v=0\r\ns=answerA\r\n' }),
    );
    assert.equal(guestA.sent.at(-1).type, 'HOST_ANSWER');
    assert.equal(guestA.sent.at(-1).sdp, 'v=0\r\ns=answerA\r\n');
    assert.equal(guestB.sent.length, guestBCountBefore);

    await hostWs.send(
      JSON.stringify({
        type: 'ICE_CANDIDATE',
        peerId: joinA.peerId,
        candidate: { candidate: 'candidate:2 1 udp 1 203.0.113.5 40000 typ srflx', sdpMid: '0' },
      }),
    );
    assert.equal(guestA.sent.at(-1).type, 'ICE_CANDIDATE');
    assert.equal(guestB.sent.length, guestBCountBefore);

    // Payload size caps: oversized SDP, oversized ICE candidate, and >16 KiB raw frame rejected
    await guestA.send(JSON.stringify({ type: 'GUEST_OFFER', sdp: 'x'.repeat(MAX_SDP_CHARS + 1) }));
    assert.equal(guestA.sent.at(-1).code, 'INVALID_MESSAGE');

    await guestA.send(
      JSON.stringify({
        type: 'ICE_CANDIDATE',
        candidate: { candidate: 'y'.repeat(MAX_ICE_CANDIDATE_CHARS + 1) },
      }),
    );
    assert.equal(guestA.sent.at(-1).code, 'INVALID_MESSAGE');

    await guestA.send(' '.repeat(MAX_PAYLOAD_BYTES + 1));
    assert.equal(guestA.sent.at(-1).code, 'PAYLOAD_TOO_LARGE');

    // Enforce <= 16 concurrent guest cap
    const extraGuests = [];
    for (let i = 2; i < MAX_GUESTS_PER_ROOM; i++) {
      const r = await h.req(`/ws/p2p/${roomCode}?role=guest`, {
        headers: { Upgrade: 'websocket' },
      });
      assert.equal(r.status, 101);
      extraGuests.push(r.webSocket);
    }
    const seventeenth = await h.req(`/ws/p2p/${roomCode}?role=guest`, {
      headers: { Upgrade: 'websocket' },
    });
    assert.equal(seventeenth.status, 409);
    assert.equal((await seventeenth.json()).error.code, 'ROOM_FULL');

    // Closing one guest notifies host only and frees a slot
    await extraGuests[0].close();
    assert.equal(hostWs.sent.at(-1).type, 'PEER_LEFT');
    assert.equal(guestB.sent.length, guestBCountBefore);
    const replacement = await h.req(`/ws/p2p/${roomCode}?role=guest`, {
      headers: { Upgrade: 'websocket' },
    });
    assert.equal(replacement.status, 101);

    // Host disconnects unexpectedly -> schedules 90s reconnect grace alarm
    await hostWs.close();
    assert.equal(doFixture.getAlarm(), START_MS + HOST_RECONNECT_GRACE_MS);

    // Host reconnects within 90s -> keeps room alive and refreshes 6h TTL
    h.advanceMs(30_000);
    const hostReconnectRes = await h.req(`/ws/p2p/${roomCode}?role=host`, {
      headers: { Upgrade: 'websocket' },
    });
    const hostWs2 = hostReconnectRes.webSocket;
    await hostWs2.send(JSON.stringify({ type: 'HOST_AUTH', roomCode, hostToken }));
    assert.equal(hostWs2.sent.at(-1).type, 'HOST_READY');
    assert.equal(doFixture.getAlarm(), START_MS + 30_000 + ROOM_TTL_MS);

    // Explicit HOST_CLOSE notifies all guests, closes sockets, removes SQLite row & deletes alarm
    await hostWs2.send(JSON.stringify({ type: 'HOST_CLOSE', reason: 'match_finished' }));
    assert.equal(guestA.sent.at(-1).type, 'ROOM_CLOSED');
    assert.equal(guestA.sent.at(-1).code, 'HOST_CLOSED');
    assert.equal(guestB.sent.at(-1).type, 'ROOM_CLOSED');
    assert.equal(guestA.closed, true);
    assert.equal(doFixture.getAlarm(), null);
    assert.equal(doFixture.db.prepare('SELECT * FROM room_meta').all().length, 0);
  } finally {
    globalThis.WebSocketPair = prevWsPair;
    crypto.subtle.timingSafeEqual = prevTimingSafe;
  }
});

test('SignalingRoomDO alarm cleans up expired rooms and unrecovered host disconnects', async () => {
  const prevWsPair = globalThis.WebSocketPair;
  globalThis.WebSocketPair = MockWebSocketPair;
  try {
    const h = createWorkerHarness();
    const { roomCode, hostToken } = await (
      await h.req('/api/p2p/rooms', { method: 'POST' })
    ).json();
    const doFixture = h.instances.get(roomCode);

    // Host connects, authenticates, then drops without returning
    const hostWs = (
      await h.req(`/ws/p2p/${roomCode}?role=host`, { headers: { Upgrade: 'websocket' } })
    ).webSocket;
    await hostWs.send(JSON.stringify({ type: 'HOST_AUTH', roomCode, hostToken }));
    const guestWs = (
      await h.req(`/ws/p2p/${roomCode}?role=guest`, { headers: { Upgrade: 'websocket' } })
    ).webSocket;

    await hostWs.close();
    assert.equal(doFixture.getAlarm(), START_MS + HOST_RECONNECT_GRACE_MS);

    // Alarm firing early (45s) keeps room alive and reschedules for end of 90s grace
    h.advanceMs(45_000);
    await doFixture.roomDo.alarm();
    assert.equal(guestWs.closed, false);
    assert.equal(doFixture.getAlarm(), START_MS + HOST_RECONNECT_GRACE_MS);

    // Alarm firing at 90s expires the room, notifies remaining guests, and clears SQLite
    h.advanceMs(45_000);
    await doFixture.roomDo.alarm();
    assert.equal(guestWs.sent.at(-1).type, 'ROOM_CLOSED');
    assert.equal(guestWs.sent.at(-1).code, 'P2P_ROOM_OFFLINE');
    assert.equal(guestWs.closed, true);
    assert.equal(doFixture.db.prepare('SELECT * FROM room_meta').all().length, 0);
  } finally {
    globalThis.WebSocketPair = prevWsPair;
  }
});

test('SignalingRoomDO skips half-open CLOSING host and guest sockets across relays, grace alarms, and capacity checks (B3)', async () => {
  const prevWsPair = globalThis.WebSocketPair;
  globalThis.WebSocketPair = MockWebSocketPair;
  try {
    const h = createWorkerHarness();
    const { roomCode, hostToken } = await (
      await h.req('/api/p2p/rooms', { method: 'POST' })
    ).json();
    const doFixture = h.instances.get(roomCode);

    // Host 1 connects and authenticates, then its TCP path stalls half-open
    const hostWs1 = (
      await h.req(`/ws/p2p/${roomCode}?role=host`, { headers: { Upgrade: 'websocket' } })
    ).webSocket;
    await hostWs1.send(JSON.stringify({ type: 'HOST_AUTH', roomCode, hostToken }));
    assert.equal(hostWs1.sent.at(-1).type, 'HOST_READY');
    hostWs1.halfOpen = true;

    // Host 2 reconnects and authenticates while Host 1's server socket remains at index 0 in CLOSING (2)
    h.advanceMs(5_000);
    const hostWs2 = (
      await h.req(`/ws/p2p/${roomCode}?role=host`, { headers: { Upgrade: 'websocket' } })
    ).webSocket;
    await hostWs2.send(JSON.stringify({ type: 'HOST_AUTH', roomCode, hostToken }));
    assert.equal(hostWs2.sent.at(-1).type, 'HOST_READY');
    assert.equal(hostWs1.peer.readyState, MockSocketEndpoint.CLOSING);
    assert.throws(() => hostWs1.peer.serializeAttachment({ role: 'host' }), /non-open/);
    assert.equal(hostWs1.peer.deserializeAttachment().authed, false);
    assert.equal(doFixture.roomDo.ctx.getWebSockets('host')[0], hostWs1.peer);
    assert.equal(doFixture.roomDo.ctx.getWebSockets('host').length, 2);

    // Guest joins and sends GUEST_OFFER: must route to active Host 2, never swallowed by CLOSING Host 1
    const guest1 = (
      await h.req(`/ws/p2p/${roomCode}?role=guest`, { headers: { Upgrade: 'websocket' } })
    ).webSocket;
    await guest1.send(JSON.stringify({ type: 'GUEST_JOIN', roomCode }));
    const join1 = guest1.sent.at(-1);
    assert.equal(join1.type, 'GUEST_JOINED');
    assert.equal(hostWs2.sent.at(-1).type, 'GUEST_JOINED');
    assert.equal(hostWs2.sent.at(-1).peerId, join1.peerId);

    await guest1.send(
      JSON.stringify({ type: 'GUEST_OFFER', sdp: 'v=0\r\ns=reconnected-host\r\n' }),
    );
    assert.equal(hostWs2.sent.at(-1).type, 'GUEST_OFFER');
    assert.equal(hostWs2.sent.at(-1).peerId, join1.peerId);

    // Fill room to MAX_GUESTS_PER_ROOM, then half-open kick guest1 via PEER_LEAVE -> CLOSING guest must not block slot
    const otherGuests = [];
    for (let i = 1; i < MAX_GUESTS_PER_ROOM; i++) {
      const res = await h.req(`/ws/p2p/${roomCode}?role=guest`, {
        headers: { Upgrade: 'websocket' },
      });
      assert.equal(res.status, 101);
      otherGuests.push(res.webSocket);
    }
    guest1.halfOpen = true;
    await hostWs2.send(JSON.stringify({ type: 'PEER_LEAVE', peerId: join1.peerId }));
    assert.equal(guest1.peer.readyState, MockSocketEndpoint.CLOSING);
    assert.equal(doFixture.roomDo.ctx.getWebSockets('guest').length, MAX_GUESTS_PER_ROOM);

    const replacementGuestRes = await h.req(`/ws/p2p/${roomCode}?role=guest`, {
      headers: { Upgrade: 'websocket' },
    });
    assert.equal(replacementGuestRes.status, 101);

    // Active Host 2 drops unexpectedly while Host 1 is STILL stuck in CLOSING -> must schedule 90s grace alarm
    h.advanceMs(10_000);
    const dropMs = START_MS + 15_000;
    await hostWs2.close();
    assert.equal(doFixture.getAlarm(), dropMs + HOST_RECONNECT_GRACE_MS);
    const iceWhileOffline = await (await h.req(`/api/p2p/rooms/${roomCode}/ice`)).json();
    assert.equal(iceWhileOffline.online, false);

    // Host 3 reconnects within grace, then Host 1's delayed TCP close finally completes -> must NOT clobber Host 3's TTL alarm
    h.advanceMs(20_000);
    const reconnectMs = dropMs + 20_000;
    const hostWs3 = (
      await h.req(`/ws/p2p/${roomCode}?role=host`, { headers: { Upgrade: 'websocket' } })
    ).webSocket;
    await hostWs3.send(JSON.stringify({ type: 'HOST_AUTH', roomCode, hostToken }));
    assert.equal(hostWs3.sent.at(-1).type, 'HOST_READY');
    assert.equal(doFixture.getAlarm(), reconnectMs + ROOM_TTL_MS);

    await hostWs1.peer.finalizeClose();
    await guest1.peer.finalizeClose();
    assert.equal(doFixture.getAlarm(), reconnectMs + ROOM_TTL_MS);
    const metaAfterOldClose = doFixture.db
      .prepare('SELECT host_connected FROM room_meta WHERE id = 1')
      .get();
    assert.equal(metaAfterOldClose.host_connected, 1);

    // Half-open webSocketError on Host 3 leaves Host 3 in CLOSING with authed=false, and Host 4 can still authenticate
    h.advanceMs(5_000);
    const errorMs = reconnectMs + 5_000;
    hostWs3.halfOpen = true;
    await doFixture.roomDo.webSocketError(hostWs3.peer);
    assert.equal(hostWs3.peer.readyState, MockSocketEndpoint.CLOSING);
    assert.equal(hostWs3.peer.deserializeAttachment().authed, false);
    assert.equal(doFixture.getAlarm(), errorMs + HOST_RECONNECT_GRACE_MS);

    const hostWs4 = (
      await h.req(`/ws/p2p/${roomCode}?role=host`, { headers: { Upgrade: 'websocket' } })
    ).webSocket;
    await hostWs4.send(JSON.stringify({ type: 'HOST_AUTH', roomCode, hostToken }));
    assert.equal(hostWs4.sent.at(-1).type, 'HOST_READY');
    await hostWs3.peer.finalizeClose();
    assert.equal(doFixture.getAlarm(), errorMs + ROOM_TTL_MS);
  } finally {
    globalThis.WebSocketPair = prevWsPair;
  }
});

test('HOST_CLOSE and safeCloseWs truncate >123 UTF-8 byte reasons on code-point boundaries and close all sockets (B12)', async () => {
  // Verify MockSocketEndpoint strictly enforces RFC 6455 <= 123 UTF-8 byte close reason limit
  assert.throws(
    () => new MockSocketEndpoint().close(1000, 'a'.repeat(MAX_WS_CLOSE_REASON_BYTES + 1)),
    SyntaxError,
  );

  // Verify safeCloseWs fallback when close(code, reason) throws for any reason
  let bareCloseCode = null;
  safeCloseWs(
    {
      close(code, reason) {
        if (reason !== undefined) throw new Error('reject_reason');
        bareCloseCode = code;
      },
    },
    1000,
    'custom_reason',
  );
  assert.equal(bareCloseCode, 1000);

  const prevWsPair = globalThis.WebSocketPair;
  globalThis.WebSocketPair = MockWebSocketPair;
  try {
    const h = createWorkerHarness();

    for (const { reason, expectedCloseReason } of [
      { reason: 'a'.repeat(128), expectedCloseReason: 'a'.repeat(123) },
      { reason: '局'.repeat(60), expectedCloseReason: '局'.repeat(41) },
      { reason: '🚀'.repeat(40), expectedCloseReason: '🚀'.repeat(30) },
      { reason: '\uD800'.repeat(50), expectedCloseReason: '\uFFFD'.repeat(41) },
      { reason: 'ok_\uD800_end', expectedCloseReason: 'ok_\uFFFD_end' },
    ]) {
      const { roomCode, hostToken } = await (
        await h.req('/api/p2p/rooms', { method: 'POST' })
      ).json();
      const doFixture = h.instances.get(roomCode);

      const hostWs = (
        await h.req(`/ws/p2p/${roomCode}?role=host`, { headers: { Upgrade: 'websocket' } })
      ).webSocket;
      await hostWs.send(JSON.stringify({ type: 'HOST_AUTH', roomCode, hostToken }));
      const guestWs = (
        await h.req(`/ws/p2p/${roomCode}?role=guest`, { headers: { Upgrade: 'websocket' } })
      ).webSocket;

      await hostWs.send(JSON.stringify({ type: 'HOST_CLOSE', reason }));
      assert.equal(guestWs.sent.at(-1).type, 'ROOM_CLOSED');
      assert.equal(guestWs.sent.at(-1).code, 'HOST_CLOSED');
      assert.equal(guestWs.sent.at(-1).reason, reason);
      assert.equal(hostWs.closed, true);
      assert.equal(guestWs.closed, true);
      assert.equal(guestWs.closeReason, expectedCloseReason);
      assert.ok(Buffer.byteLength(guestWs.closeReason, 'utf8') <= MAX_WS_CLOSE_REASON_BYTES);
      assert.equal(doFixture.roomDo.ctx.getWebSockets().length, 0);
      assert.equal(doFixture.getAlarm(), null);
      assert.equal(doFixture.db.prepare('SELECT * FROM room_meta').all().length, 0);
    }
  } finally {
    globalThis.WebSocketPair = prevWsPair;
  }
});
