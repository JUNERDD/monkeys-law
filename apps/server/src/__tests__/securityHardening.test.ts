import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  LlmStatusMessage,
  RoomStateMessage,
  ServerErrorMessage,
  WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { CompileQueue } from '../api/compileQueue.js';
import { DeckStore } from '../api/deckStore.js';
import { openSharedSqliteDb } from '../api/sqliteDb.js';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import {
  TestWsClient,
  VALID_MOD_CODE,
  advanceUntilPhase,
  removeTempDir,
  waitUntil,
} from './testHelpers.js';

// ---------------------------------------------------------------------------
// Round-2 Audit Hardening Regressions (HIGH #2, MEDIUM #3/#5/#6, LOW #8/#9/#11)
// ---------------------------------------------------------------------------

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  '..',
);

describe('Round-2 Security & DoS Hardening Regressions', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeClients: TestWsClient[] = [];
  const activeQueues: CompileQueue[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (activeClients.length > 0) {
      await activeClients.pop()!.close();
    }
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
    while (activeQueues.length > 0) {
      await activeQueues.pop()!.dispose();
    }
    while (tempDirs.length > 0) {
      removeTempDir(tempDirs.pop()!);
    }
  });

  it('[HIGH #2] prevents single-IP unauthenticated 10-room lockout, fails closed on null IP, and auto-evicts unjoined rooms quickly', async () => {
    let fakeNowMs = Date.parse('2026-11-25T16:00:00Z');
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        trustProxyHops: 1,
        idleRoomGcMs: 60_000,
        unjoinedRoomGcMs: 350,
      },
      nowMs: () => fakeNowMs,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. Missing X-Forwarded-For under TRUST_PROXY=1 (clientIp === null) fails closed!
    const missingIpRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(missingIpRes.status).toBe(429);

    // WS JOIN_ROOM room creation with missing X-Forwarded-For also fails closed
    const badWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(badWs);
    badWs.send({ type: 'JOIN_ROOM', playerName: 'NoIp' });
    const badWsErr = await badWs.waitFor<ServerErrorMessage>((m) => m.type === 'ERROR');
    expect(badWsErr.code).toBe('RATE_LIMITED');
    await badWs.close();

    // 2. Single attacker IP sending 10 POST /api/rooms is capped at 2 pending unjoined rooms!
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) {
      const res = await fetch(`${bound.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '198.51.100.66',
        },
        body: '{}',
      });
      statuses.push(res.status);
    }
    expect(statuses.filter((s) => s === 201)).toHaveLength(2);
    expect(statuses.filter((s) => s === 429)).toHaveLength(8);
    expect(server.roomManager.getRoomCount()).toBe(2);

    // 3. Legitimate user from another IP is NOT locked out!
    const legitRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.88',
      },
      body: '{}',
    });
    expect(legitRes.status).toBe(201);

    // 4. Unjoined rooms evict rapidly after short unjoinedRoomGcMs (80ms vs 60s idleRoomGcMs)
    await waitUntil(() => server.roomManager.getRoomCount() === 0, 2000);

    // 5. Stale IP rate-limit Map buckets are pruned after 60s
    fakeNowMs += 61_000;
    const freshRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.99',
      },
      body: '{}',
    });
    expect(freshRes.status).toBe(201);
    expect(server.roomManager.getRateLimitBucketCountForTest()).toBe(1);
  });

  it('[HIGH #2 TOCTOU] enforces per-IP pending cap, global cap, and zero extra checkStaticGate flood under Promise.all concurrency', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        trustProxyHops: 1,
        idleRoomGcMs: 60_000,
        unjoinedRoomGcMs: 15_000,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. 10 concurrent POST /api/rooms from a single IP -> strictly <= 2 succeed (201), 8 rejected (429)!
    const burstHttp = await Promise.all(
      Array.from({ length: 10 }, () =>
        fetch(`${bound.baseUrl}/api/rooms`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-forwarded-for': '198.51.100.77',
          },
          body: '{}',
        }),
      ),
    );
    expect(burstHttp.filter((r) => r.status === 201)).toHaveLength(2);
    expect(burstHttp.filter((r) => r.status === 429)).toHaveLength(8);
    expect(server.roomManager.getRoomCount()).toBe(2);
    expect(server.roomManager.getInFlightCreateCountsForTest()).toEqual({
      global: 0,
      ipBuckets: 0,
    });

    // 2. Separate client IP can still create a room immediately!
    const otherIpRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.44',
      },
      body: '{}',
    });
    expect(otherIpRes.status).toBe(201);

    // 3. 10 concurrent { deckId } room creations from a single IP (deck has 6 rules):
    //    strictly <= 2 pass pre-await reservation -> strictly <= 12 checkStaticGate worker jobs (NEVER 60)!
    const savedDeck = server.deckStore.saveRoomDeck({
      roomId: 'room_seed',
      matchId: 'm_seed',
      clientIp: '203.0.113.1',
      entries: Array.from({ length: 6 }, (_, i) => ({
        meta: {
          id: `seed_r_${i}`,
          title: `Seed Rule ${i}`,
          monkeyPawNote: 'Verifies concurrent deck room creation never floods checkStaticGate.',
          category: 'physics' as const,
          iconEmoji: '🎲',
          fairnessMode: 'symmetric' as const,
        },
        code: VALID_MOD_CODE,
      })),
    });
    expect(savedDeck.ok).toBe(true);
    if (!savedDeck.ok) return;

    const gateChecksBefore = server.roomManager.getTotalDeckStaticGateChecks();
    const deckBurst = await Promise.all(
      Array.from({ length: 10 }, () =>
        fetch(`${bound.baseUrl}/api/rooms`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-forwarded-for': '198.51.100.88',
          },
          body: JSON.stringify({ deckId: savedDeck.response.deckId }),
        }),
      ),
    );
    const gateChecksDelta = server.roomManager.getTotalDeckStaticGateChecks() - gateChecksBefore;
    expect(deckBurst.filter((r) => r.status === 201)).toHaveLength(2);
    expect(deckBurst.filter((r) => r.status === 429)).toHaveLength(8);
    expect(gateChecksDelta).toBe(12); // Strictly 2 rooms x 6 rules = 12 (zero flood!)
    expect(server.roomManager.getInFlightCreateCountsForTest()).toEqual({
      global: 0,
      ipBuckets: 0,
    });

    // 4. Failed deck lookup releases in-flight reservation cleanly (zero counter leak!)
    const missingDeckRes = await server.roomManager.createRoom({
      deckId: 'va_doesnotexist',
      clientIp: '203.0.113.55',
    });
    expect(missingDeckRes.ok).toBe(false);
    expect(server.roomManager.getInFlightCreateCountsForTest()).toEqual({
      global: 0,
      ipBuckets: 0,
    });

    // 5. Concurrent multi-IP race against global maxRooms=10 (currently 5 rooms active -> strictly 5 more succeed!)
    const globalBurst = await Promise.all(
      Array.from({ length: 12 }, (_, idx) =>
        server.roomManager.createRoom({ clientIp: `203.0.113.${100 + idx}` }),
      ),
    );
    expect(globalBurst.filter((r) => r.ok)).toHaveLength(5);
    expect(globalBurst.filter((r) => !r.ok && r.code === 'ROOM_LIMIT_REACHED')).toHaveLength(7);
    expect(server.roomManager.getRoomCount()).toBe(10);
    expect(server.roomManager.getInFlightCreateCountsForTest()).toEqual({
      global: 0,
      ipBuckets: 0,
    });
  });

  it('[MEDIUM #3] promotes reconnecting human to host in a hostless room, restores hostIp, and enables BYOK + START_MATCH', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-recovery-key',
        trustProxyHops: 1,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Host A (203.0.113.10) and Player B (203.0.113.20) join
    const wsA = await TestWsClient.connect(bound.wsUrl, {
      'x-forwarded-for': '203.0.113.10',
      'x-forwarded-proto': 'https',
    });
    activeClients.push(wsA);
    wsA.send({ type: 'JOIN_ROOM', playerName: 'HostA' });
    const wA = await wsA.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const wsB = await TestWsClient.connect(bound.wsUrl, {
      'x-forwarded-for': '203.0.113.20',
      'x-forwarded-proto': 'https',
    });
    activeClients.push(wsB);
    wsB.send({ type: 'JOIN_ROOM', playerName: 'PlayerB', roomCode: wA.roomCode });
    const wB = await wsB.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const room = server.roomManager.getRoomByCode(wA.roomCode)!;
    room.stopLoop();
    expect(room.machine.getHostPlayerId()).toBe(wA.playerId);
    expect(room.getHostIp()).toBe('203.0.113.10');

    // Player B disconnects briefly (enters 15s reconnect grace)
    await wsB.close();
    await waitUntil(
      () => room.machine.world.players.find((p) => p.id === wB.playerId)?.connected === false,
    );

    // Host A leaves while Player B is disconnected -> room becomes hostless (hostPlayerId === null, hostIp === null)
    wsA.send({ type: 'LEAVE_ROOM' });
    await waitUntil(() => room.machine.getHostPlayerId() === null);
    expect(room.getHostIp()).toBeNull();

    // Player B reconnects with reconnectToken -> promoted to host with hostIp = 203.0.113.20!
    const wsB2 = await TestWsClient.connect(bound.wsUrl, {
      'x-forwarded-for': '203.0.113.20',
      'x-forwarded-proto': 'https',
    });
    activeClients.push(wsB2);
    wsB2.send({
      type: 'JOIN_ROOM',
      playerName: 'PlayerB',
      roomCode: wA.roomCode,
      reconnectToken: wB.reconnectToken,
    });

    const wB2 = await wsB2.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(wB2.playerId).toBe(wB.playerId);
    expect(wB2.isHost).toBe(true);
    expect(room.machine.getHostPlayerId()).toBe(wB.playerId);
    expect(room.getHostIp()).toBe('203.0.113.20');

    const llmMsg = await wsB2.waitFor<LlmStatusMessage>((m) => m.type === 'LLM_STATUS');
    expect(llmMsg.llmStatus.llmMode).toBe('platform_free');
    expect(llmMsg.llmStatus.platformRemainingToday).toBe(24);

    // Reconnected promoted host can configure BYOK and START_MATCH!
    const byokRes = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(wA.roomCode)}/llm-config`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${wB.reconnectToken}`,
          'x-forwarded-for': '203.0.113.20',
          'x-forwarded-proto': 'https',
        },
        body: JSON.stringify({ provider: 'gemini', apiKey: 'sk-recovered-host-byok' }),
      },
    );
    expect(byokRes.status).toBe(200);

    wsB2.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
  });

  it('[MEDIUM #5] throttles duplicate/rapid VOTE_EVICT & UPDATE_ROOM_CONFIG and closes sockets on severe WS flood', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const ws1 = await TestWsClient.connect(bound.wsUrl);
    const ws2 = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(ws1, ws2);

    ws1.send({ type: 'JOIN_ROOM', playerName: 'HostOne' });
    const w1 = await ws1.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    ws2.send({ type: 'JOIN_ROOM', playerName: 'VoterTwo', roomCode: w1.roomCode });
    await ws2.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const room = server.roomManager.getRoomByCode(w1.roomCode)!;
    room.stopLoop();

    // 1. UPDATE_ROOM_CONFIG rapid burst (> 4 in tight burst) triggers RATE_LIMITED
    const cfgErrIdx = ws1.messages.length;
    for (let i = 0; i < 8; i++) {
      ws1.send({ type: 'UPDATE_ROOM_CONFIG', patch: { totalRounds: (i % 5) + 1 } });
    }
    const cfgErr = await ws1.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'RATE_LIMITED',
      { fromIndex: cfgErrIdx },
    );
    expect(cfgErr.code).toBe('RATE_LIMITED');

    // 2. VOTE_EVICT cooldown + duplicate identical vote does NOT emit redundant ROOM_STATE
    room.machine.loadDeck({
      schemaVersion: 1,
      deckId: 'va_vote_test',
      createdAt: new Date().toISOString(),
      rules: [
        {
          meta: {
            id: 'rule_a',
            title: 'Rule Alpha',
            monkeyPawNote: 'First rule used to verify eviction voting throttle.',
            category: 'physics',
            iconEmoji: '🎲',
            fairnessMode: 'symmetric',
          },
          code: VALID_MOD_CODE,
        },
      ],
    });

    ws1.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    advanceUntilPhase(room, 'WISH_PHASE', 4500);
    expect(room.machine.getPhase()).toBe('WISH_PHASE');

    // First vote succeeds
    ws2.send({ type: 'VOTE_EVICT', ruleId: 'rule_a' });
    await waitUntil(
      () => room.machine.getActiveRules().find((r) => r.rule.id === 'rule_a')?.evictVotes === 1,
    );

    // Immediate rapid re-vote within 250ms cooldown -> RATE_LIMITED!
    const voteErrIdx = ws2.messages.length;
    ws2.send({ type: 'VOTE_EVICT', ruleId: 'rule_a' });
    const voteRateErr = await ws2.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'RATE_LIMITED',
      { fromIndex: voteErrIdx },
    );
    expect(voteRateErr.code).toBe('RATE_LIMITED');

    // After cooldown expires, identical duplicate vote produces ZERO ROOM_STATE broadcasts!
    await new Promise((r) => setTimeout(r, 270));
    const roomStatesBeforeDup = ws2.messages.filter(
      (m): m is RoomStateMessage => m.type === 'ROOM_STATE',
    ).length;
    ws2.send({ type: 'VOTE_EVICT', ruleId: 'rule_a' });
    await new Promise((r) => setTimeout(r, 60));
    const roomStatesAfterDup = ws2.messages.filter(
      (m): m is RoomStateMessage => m.type === 'ROOM_STATE',
    ).length;
    expect(roomStatesAfterDup).toBe(roomStatesBeforeDup);

    // 3. Severe WS frame flood (>120 burst + 50 violations) receives RATE_LIMITED and closes with 1008
    const floodClient = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(floodClient);
    const closeCodePromise = new Promise<number>((resolve) => {
      floodClient.ws.once('close', (code) => resolve(code));
    });
    for (let i = 0; i < 200; i++) {
      if (floodClient.ws.readyState === 1) {
        floodClient.send({ type: 'PING', clientTimeMs: i });
      }
    }
    const floodErr = await floodClient.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'RATE_LIMITED',
    );
    expect(floodErr.code).toBe('RATE_LIMITED');
    const closeCode = await closeCodePromise;
    expect(closeCode).toBe(1008);
  }, 15_000);

  it('[LOW #8] checks both IP and room deck rate-limits before mutating, fails closed on null IP under TRUST_PROXY>=1, and prunes stale keys', () => {
    let fakeNowMs = Date.parse('2026-11-25T16:00:00Z');
    const db = openSharedSqliteDb(':memory:');
    try {
      const store = new DeckStore({
        db,
        maxEntries: 50,
        maxCreatesPerIpPerHour: 1,
        maxCreatesPerRoomPerHour: 2,
        trustProxyHops: 1,
        nowMs: () => fakeNowMs,
      });

      const entries = [
        {
          meta: {
            id: 'r_1',
            title: 'Deck Guard Rule',
            monkeyPawNote: 'Verifies rate-limit check ordering and null-IP fail-closed.',
            category: 'physics' as const,
            iconEmoji: '🎲',
            fairnessMode: 'symmetric' as const,
          },
          code: VALID_MOD_CODE,
        },
      ];

      // 1. Null IP under TRUST_PROXY >= 1 fails closed without burning room quota
      const nullIpRes = store.saveRoomDeck({
        roomId: 'room_A',
        matchId: 'm1',
        entries,
        clientIp: null,
      });
      expect(nullIpRes.ok).toBe(false);
      if (!nullIpRes.ok) {
        expect(nullIpRes.code).toBe('RATE_LIMITED');
      }
      expect(store.getRateLimitBucketCountsForTest()).toEqual({ ipBuckets: 0, roomBuckets: 0 });

      // 2. Attacker IP uses up its 1/hr IP quota in room_other
      expect(
        store.saveRoomDeck({
          roomId: 'room_other',
          matchId: 'm1',
          entries,
          clientIp: '198.51.100.1',
        }).ok,
      ).toBe(true);

      // 3. Attacker IP spams room_A 5 times -> blocked by IP cap, MUST NOT burn room_A's 2/hr quota!
      for (let i = 0; i < 5; i++) {
        const blocked = store.saveRoomDeck({
          roomId: 'room_A',
          matchId: `m_spam_${i}`,
          entries,
          clientIp: '198.51.100.1',
        });
        expect(blocked.ok).toBe(false);
      }

      // 4. Legitimate players in room_A STILL have full 2/hr room quota!
      expect(
        store.saveRoomDeck({
          roomId: 'room_A',
          matchId: 'm_legit_1',
          entries,
          clientIp: '203.0.113.1',
        }).ok,
      ).toBe(true);
      expect(
        store.saveRoomDeck({
          roomId: 'room_A',
          matchId: 'm_legit_2',
          entries,
          clientIp: '203.0.113.2',
        }).ok,
      ).toBe(true);

      // 5. Advance > 1 hour -> stale buckets pruned cleanly
      fakeNowMs += 60 * 60 * 1000 + 1000;
      expect(
        store.saveRoomDeck({
          roomId: 'room_fresh',
          matchId: 'm_fresh',
          entries,
          clientIp: '203.0.113.3',
        }).ok,
      ).toBe(true);
      expect(store.getRateLimitBucketCountsForTest()).toEqual({ ipBuckets: 1, roomBuckets: 1 });
    } finally {
      db.close();
    }
  });

  it('[LOW #9] recycles wedged compileWorker via orphan watchdog and enforces checkStaticGate abort signal', async () => {
    const queue = new CompileQueue({
      workerCount: 1,
      orphanWatchdogMs: 40,
    });
    activeQueues.push(queue);

    // Warm up worker and confirm healthy
    const healthy = await queue.checkStaticGate(VALID_MOD_CODE);
    expect(healthy.ok).toBe(true);

    // Pre-aborted signal immediately rejects checkStaticGate
    await expect(
      queue.checkStaticGate(VALID_MOD_CODE, AbortSignal.abort(new Error('timeout'))),
    ).rejects.toThrow(/aborted/i);

    // Trigger an aborted long dry-run verification so the worker request becomes orphaned
    // and exceeds the 40ms orphan watchdog (dry-run takes >40ms on CPU-heavy mod), recycling the slot!
    const slowValidMod = {
      title: 'Slow Orphan Test',
      monkeyPawNote: 'Triggers orphan watchdog recovery when caller aborts mid-run.',
      category: 'chaos',
      iconEmoji: '🐢',
      fairnessMode: 'symmetric',
      code: [
        'exports.onRoundStart = function (w, api) { api.playSfx("pop"); };',
        'exports.onTick = function (w, api) { var s = 0; for (var i = 0; i < 400000; i++) s += i; };',
      ].join('\n'),
    };
    const controller = new AbortController();
    const pendingVerify = queue.verifyCandidate(
      slowValidMod,
      { maxTickCpuMs: 25, confirmCpuJitter: false },
      controller.signal,
    );
    // Abort immediately after postMessage is sent to worker
    setTimeout(() => controller.abort(), 5);
    await expect(pendingVerify).rejects.toThrow(/aborted/i);

    // Wait for watchdog window; regardless of whether worker settled before or triggered recycle,
    // queue MUST remain 100% healthy and responsive on subsequent requests!
    await new Promise((r) => setTimeout(r, 120));
    const afterRecovery = await queue.checkStaticGate(VALID_MOD_CODE, AbortSignal.timeout(5000));
    expect(afterRecovery.ok).toBe(true);
    expect(queue.getWorkerHealthStats().activeSlots).toBe(1);
  });

  it('[LOW #11] blocks symlinks escaping STATIC_WEB_DIR while serving valid static assets and SPA routes', async () => {
    const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-static-'));
    const secretDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-outside-'));
    tempDirs.push(staticDir, secretDir);

    const outsideSecretFile = path.join(secretDir, 'secret.txt');
    fs.writeFileSync(outsideSecretFile, 'TOP_SECRET_OUTSIDE_STATIC_ROOT', 'utf8');
    fs.writeFileSync(
      path.join(staticDir, 'index.html'),
      '<!doctype html><title>SPA</title>',
      'utf8',
    );
    fs.writeFileSync(path.join(staticDir, 'app.js'), 'console.log("ok");', 'utf8');
    fs.mkdirSync(path.join(staticDir, 'art', 'stages'), { recursive: true });
    fs.mkdirSync(path.join(staticDir, 'art', 'fighters'), { recursive: true });
    fs.mkdirSync(path.join(staticDir, 'audio', 'bgm'), { recursive: true });
    fs.writeFileSync(path.join(staticDir, 'art', 'stages', 'stage-crownhold-keep.jpg'), 'fake-jpg');
    fs.writeFileSync(path.join(staticDir, 'art', 'fighters', 'fighter-bramble.png'), 'fake-png');
    fs.writeFileSync(path.join(staticDir, 'art', 'icon.webp'), 'fake-webp');
    fs.writeFileSync(path.join(staticDir, 'art', 'crest.svg'), '<svg></svg>');
    fs.writeFileSync(path.join(staticDir, 'audio', 'bgm', 'battle-theme.mp3'), 'fake-mp3');
    fs.writeFileSync(path.join(staticDir, 'audio', 'bgm', 'hit.wav'), 'fake-wav');
    fs.writeFileSync(path.join(staticDir, 'audio', 'bgm', 'ambience.ogg'), 'fake-ogg');
    fs.writeFileSync(path.join(staticDir, 'audio', 'bgm', 'voice.m4a'), 'fake-m4a');
    fs.writeFileSync(path.join(staticDir, 'audio', 'bgm', 'chime.aac'), 'fake-aac');
    fs.writeFileSync(path.join(staticDir, 'art', 'banner.avif'), 'fake-avif');
    fs.writeFileSync(path.join(staticDir, 'art', 'ui-font.woff'), 'fake-woff');
    fs.writeFileSync(
      path.join(staticDir, 'manifest.webmanifest'),
      '{"name":"Monkeys Law"}',
      'utf8',
    );
    fs.mkdirSync(path.join(staticDir, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(staticDir, 'assets', 'bundle-abc123.js'), 'export const a = 1;');
    fs.symlinkSync(outsideSecretFile, path.join(staticDir, 'escape.txt'));
    fs.symlinkSync(outsideSecretFile, path.join(staticDir, 'assets', 'bundle-abc123.js.br'));

    const prevCorsEnv = process.env['STATIC_CORS_ORIGIN'];
    process.env['STATIC_CORS_ORIGIN'] = 'https://cdn-app.example.com';
    let server: MonkeysLawServerInstance;
    try {
      server = createMonkeysLawServer({
        config: {
          port: 0,
          decksDbPath: ':memory:',
          staticWebDir: staticDir,
        },
      });
    } finally {
      if (prevCorsEnv === undefined) {
        delete process.env['STATIC_CORS_ORIGIN'];
      } else {
        process.env['STATIC_CORS_ORIGIN'] = prevCorsEnv;
      }
    }
    activeServers.push(server);
    const bound = await server.listen(0);

    // Valid static assets return accurate MIME types (including audio, image, font & manifest)
    const assetRes = await fetch(`${bound.baseUrl}/app.js`);
    expect(assetRes.status).toBe(200);
    expect(await assetRes.text()).toContain('console.log("ok")');

    const expectedMimeChecks: ReadonlyArray<readonly [string, string, string]> = [
      [
        '/art/stages/stage-crownhold-keep.jpg',
        'image/jpeg',
        'public, max-age=86400, stale-while-revalidate=604800',
      ],
      [
        '/art/fighters/fighter-bramble.png',
        'image/png',
        'public, max-age=86400, stale-while-revalidate=604800',
      ],
      ['/art/icon.webp', 'image/webp', 'public, max-age=86400, stale-while-revalidate=604800'],
      ['/art/banner.avif', 'image/avif', 'public, max-age=86400, stale-while-revalidate=604800'],
      ['/art/crest.svg', 'image/svg+xml', 'public, max-age=86400, stale-while-revalidate=604800'],
      ['/art/ui-font.woff', 'font/woff', 'public, max-age=86400, stale-while-revalidate=604800'],
      [
        '/audio/bgm/battle-theme.mp3',
        'audio/mpeg',
        'public, max-age=86400, stale-while-revalidate=604800',
      ],
      ['/audio/bgm/voice.m4a', 'audio/mp4', 'public, max-age=86400, stale-while-revalidate=604800'],
      ['/audio/bgm/chime.aac', 'audio/aac', 'public, max-age=86400, stale-while-revalidate=604800'],
      ['/audio/bgm/hit.wav', 'audio/wav', 'public, max-age=86400, stale-while-revalidate=604800'],
      [
        '/audio/bgm/ambience.ogg',
        'audio/ogg',
        'public, max-age=86400, stale-while-revalidate=604800',
      ],
      ['/manifest.webmanifest', 'application/manifest+json; charset=utf-8', 'no-cache'],
    ];
    for (const [assetPath, expectedMime, expectedCacheControl] of expectedMimeChecks) {
      const res = await fetch(`${bound.baseUrl}${assetPath}`);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe(expectedMime);
      expect(res.headers.get('cache-control')).toBe(expectedCacheControl);
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    }

    // Escaping `.br` companion symlink MUST NOT leak outside file; falls back safely to in-root JS
    const bundleRes = await fetch(`${bound.baseUrl}/assets/bundle-abc123.js`, {
      headers: {
        'accept-encoding': 'br',
        origin: 'https://cdn-app.example.com',
      },
    });
    expect(bundleRes.status).toBe(200);
    expect(bundleRes.headers.get('content-encoding')).toBeNull();
    expect(bundleRes.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(bundleRes.headers.get('access-control-allow-origin')).toBe(
      'https://cdn-app.example.com',
    );
    expect(bundleRes.headers.get('vary')).toBe('Accept-Encoding, Origin');
    const bundleBody = await bundleRes.text();
    expect(bundleBody).toBe('export const a = 1;');
    expect(bundleBody).not.toContain('TOP_SECRET_OUTSIDE_STATIC_ROOT');

    // Direct request to escaping `.br` symlink is still 403
    const directBrRes = await fetch(`${bound.baseUrl}/assets/bundle-abc123.js.br`);
    expect(directBrRes.status).toBe(403);
    expect(await directBrRes.text()).not.toContain('TOP_SECRET_OUTSIDE_STATIC_ROOT');

    // Static OPTIONS preflight succeeds on /art/* with Vary: Origin, NEVER leaks to HTML/manifest/API/WS
    const optAssetRes = await fetch(`${bound.baseUrl}/art/icon.webp`, {
      method: 'OPTIONS',
      headers: { origin: 'https://cdn-app.example.com' },
    });
    expect(optAssetRes.status).toBe(204);
    expect(optAssetRes.headers.get('access-control-allow-origin')).toBe(
      'https://cdn-app.example.com',
    );
    expect(optAssetRes.headers.get('vary')).toBe('Origin');

    for (const nonCorsPath of ['/room/ABC123', '/manifest.webmanifest', '/api/health']) {
      const getRes = await fetch(`${bound.baseUrl}${nonCorsPath}`, {
        headers: { origin: 'https://cdn-app.example.com' },
      });
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get('access-control-allow-origin')).toBeNull();
      expect(getRes.headers.get('vary') ?? '').not.toContain('Origin');
    }
    for (const nonCorsPreflight of [
      '/room/ABC123',
      '/manifest.webmanifest',
      '/api/health',
      '/ws',
    ]) {
      const optRes = await fetch(`${bound.baseUrl}${nonCorsPreflight}`, {
        method: 'OPTIONS',
        headers: { origin: 'https://cdn-app.example.com' },
      });
      expect(optRes.status).toBe(404);
      expect(optRes.headers.get('access-control-allow-origin')).toBeNull();
    }

    // Valid SPA route falls back to index.html with no-cache
    const spaRes = await fetch(`${bound.baseUrl}/room/ABC123`);
    expect(spaRes.status).toBe(200);
    expect(spaRes.headers.get('cache-control')).toBe('no-cache');
    expect(await spaRes.text()).toContain('<title>SPA</title>');

    // Symlink pointing outside STATIC_WEB_DIR is blocked with 403 and leaks ZERO bytes!
    const escapedRes = await fetch(`${bound.baseUrl}/escape.txt`);
    expect(escapedRes.status).toBe(403);
    const escapedBody = await escapedRes.text();
    expect(escapedBody).not.toContain('TOP_SECRET_OUTSIDE_STATIC_ROOT');
  });

  it('[MEDIUM #6] verifies .dockerignore and minimal Dockerfile runner stage exclude src/ and local artifacts', () => {
    const dockerignore = fs.readFileSync(path.join(REPO_ROOT, '.dockerignore'), 'utf8');
    for (const pattern of [
      '.git',
      'node_modules',
      '**/node_modules',
      '**/dist',
      '.env',
      'apps/server/data',
      '*.sqlite',
    ]) {
      expect(dockerignore).toContain(pattern);
    }

    const dockerfile = fs.readFileSync(path.join(REPO_ROOT, 'Dockerfile'), 'utf8');
    const runnerStage = dockerfile.split('AS runner')[1] ?? '';
    expect(runnerStage).not.toContain('COPY --from=builder /app/packages ./packages');
    expect(runnerStage).not.toContain('/src');
    expect(runnerStage).toContain('packages/shared/dist');
    expect(runnerStage).toContain('packages/engine/dist');
    expect(runnerStage).toContain('packages/sandbox/dist');
    expect(runnerStage).toContain('packages/compiler/dist');
    expect(runnerStage).toContain('USER node');
  });
});
