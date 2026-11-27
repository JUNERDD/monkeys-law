import http from 'node:http';
import type { WelcomeMessage } from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { CompileQueue } from '../api/compileQueue.js';
import { LlmQuotaManager, RoomLlmKeyVault } from '../api/llmQuota.js';
import { openSharedSqliteDb } from '../api/sqliteDb.js';
import { extractClientNetworkContext, loadServerConfig } from '../config.js';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import {
  TestWsClient,
  VALID_MOD_CODE,
  createMockProvider,
  makeValidModCandidate,
  waitUntil,
} from './testHelpers.js';

// ---------------------------------------------------------------------------
// T-TOK-04: BYOK Auth, Hop-Counted TRUST_PROXY Transport Guards,
// >4 KB Streaming Body Cap, Invalid Key Validation, Shared Access & CPU Caps
// ---------------------------------------------------------------------------

describe('T-TOK-04: BYOK Auth, Transport Guards, 4KB Streaming Cap & CPU Guardrails', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeQueues: CompileQueue[] = [];

  afterEach(async () => {
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
    while (activeQueues.length > 0) {
      await activeQueues.pop()!.dispose();
    }
  });

  it('rejects non-host, invalid/missing tokens, >4KB streaming chunked body, and malformed apiKey under TRUST_PROXY=0', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        trustProxyHops: 0,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'Host' });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const guestWs = await TestWsClient.connect(bound.wsUrl);
    guestWs.send({ type: 'JOIN_ROOM', playerName: 'Guest', roomCode: hostW.roomCode });
    const guestW = await guestWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const endpoint = `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostW.roomCode)}/llm-config`;

    // 1. Missing Authorization header -> 401
    const noAuth = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'valid-key-123' }),
    });
    expect(noAuth.status).toBe(401);

    // 2. Non-host using their own reconnectToken -> 403
    const nonHostPost = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${guestW.reconnectToken}`,
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'valid-key-123' }),
    });
    expect(nonHostPost.status).toBe(403);

    const nonHostDel = await fetch(endpoint, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${guestW.reconnectToken}` },
    });
    expect(nonHostDel.status).toBe(403);

    // 3. Invalid reconnectToken -> 403
    const badToken = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer completely-wrong-token',
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'valid-key-123' }),
    });
    expect(badToken.status).toBe(403);

    // 4. Chunked streaming body > 4 KB (no Content-Length header) -> 413 PAYLOAD_TOO_LARGE
    const oversizeStatus = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          hostname: bound.host,
          port: bound.port,
          path: `/api/rooms/${encodeURIComponent(hostW.roomCode)}/llm-config`,
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${hostW.reconnectToken}`,
            'transfer-encoding': 'chunked',
          },
        },
        (res) => {
          res.resume();
          res.on('end', () => resolve(res.statusCode ?? 0));
        },
      );
      req.on('error', reject);
      req.write('{"provider":"gemini","apiKey":"');
      req.write('a'.repeat(5000));
      req.end('"}');
    });
    expect(oversizeStatus).toBe(413);

    // 5. Invalid apiKeys: empty, CR/LF, non-ASCII, plus disallowed Gemini baseUrl
    const invalidPayloads = [
      { provider: 'gemini', apiKey: '' },
      { provider: 'gemini', apiKey: '   ' },
      { provider: 'gemini', apiKey: 'sk-has\r\nnewline' },
      { provider: 'gemini', apiKey: 'sk-emoji-🔑-bad' },
      { provider: 'gemini', apiKey: 'sk-valid-key', baseUrl: 'https://api.openai.com/v1' },
      {
        provider: 'openai_compat',
        apiKey: 'sk-valid-key',
        baseUrl: 'https://evil.unlisted.example.com/v1',
      },
    ];
    for (const payload of invalidPayloads) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${hostW.reconnectToken}`,
        },
        body: JSON.stringify(payload),
      });
      expect(res.status).toBe(400);
      const errText = await res.text();
      if (payload.apiKey.length > 3) {
        expect(errText).not.toContain(payload.apiKey);
      }
    }

    // 6. Valid direct loopback request under TRUST_PROXY=0 succeeds!
    const validLoopback = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'sk-loopback-ok-123' }),
    });
    expect(validLoopback.status).toBe(200);
    const okJson = (await validLoopback.json()) as { ok: boolean; llmStatus: { llmMode: string } };
    expect(okJson.ok).toBe(true);
    expect(okJson.llmStatus.llmMode).toBe('byok');

    // 7. TRUST_PROXY=0 rejects non-loopback client spoofing X-Forwarded-Proto: https
    const spoofedNonLoopback = extractClientNetworkContext(
      {
        socket: { remoteAddress: '203.0.113.99', encrypted: false },
        headers: { 'x-forwarded-proto': 'https', 'x-forwarded-for': '127.0.0.1' },
      },
      0,
    );
    expect(spoofedNonLoopback.isSecureTransport).toBe(false);
    expect(spoofedNonLoopback.clientIp).toBe('203.0.113.99');

    await hostWs.close();
    await guestWs.close();
  });

  it('rejects plaintext HTTP behind local reverse proxy under TRUST_PROXY=1 (zero loopback exemption) and accepts rightmost HTTPS', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        trustProxyHops: 1,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl, {
      'x-forwarded-for': '127.0.0.1, 203.0.113.5',
      'x-forwarded-proto': 'https',
    });
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'ProxyHost' });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const endpoint = `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostW.roomCode)}/llm-config`;

    // Local proxy 127.0.0.1 forwarding plaintext HTTP even with spoofed X-Forwarded-For: 127.0.0.1, 203.0.113.5 -> 403!
    const plaintextViaProxy = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
        'x-forwarded-for': '127.0.0.1, 203.0.113.5',
        'x-forwarded-proto': 'http',
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'sk-proxy-plain-blocked' }),
    });
    expect(plaintextViaProxy.status).toBe(403);

    // Spoofed multi-value X-Forwarded-Proto: https, http (rightmost is http) -> 403!
    const spoofedProto = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
        'x-forwarded-for': '127.0.0.1, 203.0.113.5',
        'x-forwarded-proto': 'https, http',
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'sk-proxy-spoof-blocked' }),
    });
    expect(spoofedProto.status).toBe(403);

    // Missing X-Forwarded-Proto on loopback under TRUST_PROXY=1 -> 403 (ZERO loopback exemption!)
    const missingProto = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
        'x-forwarded-for': '127.0.0.1',
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'sk-proxy-missing-blocked' }),
    });
    expect(missingProto.status).toBe(403);

    // Valid rightmost X-Forwarded-Proto: https -> 200 OK!
    const validProxyHttps = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
        'x-forwarded-for': '127.0.0.1, 203.0.113.5',
        'x-forwarded-proto': 'http, https',
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'sk-proxy-https-ok' }),
    });
    expect(validProxyHttps.status).toBe(200);
    const body = (await validProxyHttps.json()) as {
      ok: boolean;
      llmStatus: { llmMode: string; hasHostKey: boolean };
    };
    expect(body.ok).toBe(true);
    expect(body.llmStatus.llmMode).toBe('byok');
    expect(body.llmStatus.hasHostKey).toBe(true);

    await hostWs.close();
  });

  it('rejects spoofed X-Forwarded-Proto: https, http under TRUST_PROXY=2 and accepts rightmost https', async () => {
    // Unit-level verification for multi-hop TRUST_PROXY=2
    const spoofedMultiHop = extractClientNetworkContext(
      {
        socket: { remoteAddress: '127.0.0.1', encrypted: false },
        headers: {
          'x-forwarded-for': '198.51.100.7, 203.0.113.5',
          'x-forwarded-proto': 'https, http',
        },
      },
      2,
    );
    expect(spoofedMultiHop.clientIp).toBe('198.51.100.7');
    expect(spoofedMultiHop.isSecureTransport).toBe(false);

    const validMultiHop = extractClientNetworkContext(
      {
        socket: { remoteAddress: '127.0.0.1', encrypted: false },
        headers: {
          'x-forwarded-for': '198.51.100.7, 203.0.113.5',
          'x-forwarded-proto': 'http, https',
        },
      },
      2,
    );
    expect(validMultiHop.clientIp).toBe('198.51.100.7');
    expect(validMultiHop.isSecureTransport).toBe(true);

    // Live HTTP endpoint check with TRUST_PROXY=2
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        trustProxyHops: 2,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl, {
      'x-forwarded-for': '198.51.100.7, 203.0.113.5',
      'x-forwarded-proto': 'https',
    });
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'MultiHopHost' });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const endpoint = `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostW.roomCode)}/llm-config`;

    // Attacker spoofs `X-Forwarded-Proto: https` over plaintext HTTP while proxy appends `, http`
    const rejected = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
        'x-forwarded-for': '198.51.100.7, 203.0.113.5',
        'x-forwarded-proto': 'https, http',
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'sk-multihop-spoof-blocked' }),
    });
    expect(rejected.status).toBe(403);

    // Valid rightmost `https` succeeds
    const accepted = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
        'x-forwarded-for': '198.51.100.7, 203.0.113.5',
        'x-forwarded-proto': 'http, https',
      },
      body: JSON.stringify({ provider: 'gemini', apiKey: 'sk-multihop-https-ok' }),
    });
    expect(accepted.status).toBe(200);

    await hostWs.close();
  });

  it('enforces BYOK shared room access, per-match cap (default <=12, clamped <=20) and <=60/hr CPU guardrail', async () => {
    // Config clamps BYOK_MATCH_COMPILE_CAP > 20 down to 20
    expect(loadServerConfig({ BYOK_MATCH_COMPILE_CAP: '99' }).byokMatchCompileCap).toBe(20);
    expect(loadServerConfig({}).byokMatchCompileCap).toBe(12);

    let fakeNowMs = Date.parse('2026-11-25T12:00:00Z');
    const db = openSharedSqliteDb(':memory:');
    const queue = new CompileQueue({ workerCount: 1 });
    activeQueues.push(queue);

    try {
      let providerCalls = 0;
      const quota = new LlmQuotaManager({
        db,
        byokMatchCap: 12,
        byokRoomHourlyCap: 60,
        nowMs: () => fakeNowMs,
        providerFactory: () =>
          createMockProvider(async () => {
            providerCalls += 1;
            return {
              httpStatus: 200,
              rawText: JSON.stringify(makeValidModCandidate(`byok_${providerCalls}`)),
            };
          }),
      });

      const vault = new RoomLlmKeyVault();
      vault.set({ provider: 'gemini', apiKey: 'sk-shared-room-key' });

      // All 6 players in the room share BYOK up to default per-match cap (12)
      for (let i = 0; i < 13; i++) {
        const playerId = `player_${(i % 6) + 1}`;
        const auth = quota.createCompileAuthorizer({
          roomId: 'room_byok',
          matchId: 'match_1',
          getHostIp: () => '203.0.113.8',
          vault,
        });
        const res = await queue.enqueueWishCompile({
          roomId: 'room_byok',
          matchId: 'match_1',
          round: i + 1,
          wishEpoch: `match_1:${i + 1}`,
          playerId,
          wishText: `shared wish ${i}`,
          beforeAttempt: auth.beforeAttempt,
          byokSignal: auth.byokSignal,
        });

        if (i < 12) {
          expect(res.result.status).toBe('compiled');
        } else {
          // 13th wish hits per-match cap -> fallback without calling provider!
          expect(res.result.status).toBe('fallback');
        }
      }
      expect(providerCalls).toBe(12);

      // Hourly CPU guardrail (<= 60/hr across multiple matches in the same room)
      // Run 4 more matches x 12 wishes = 48 more -> total 60 in this hour!
      const quotaFast = new LlmQuotaManager({
        db,
        byokMatchCap: 20,
        byokRoomHourlyCap: 60,
        nowMs: () => fakeNowMs,
        providerFactory: () =>
          createMockProvider(async () => ({
            httpStatus: 200,
            rawText: JSON.stringify(makeValidModCandidate('hr')),
          })),
      });

      let approvedInHour = 0;
      for (let m = 1; m <= 4; m++) {
        for (let w = 1; w <= 20; w++) {
          const auth = quotaFast.createCompileAuthorizer({
            roomId: 'room_hourly',
            matchId: `match_${m}`,
            getHostIp: () => '203.0.113.8',
            vault,
          });
          const before = auth.beforeAttempt!(1);
          if (before.ok) {
            approvedInHour += 1;
          }
        }
      }
      // Strictly capped at 60/hr even though 4 matches x 20 cap = 80 attempts!
      expect(approvedInHour).toBe(60);

      // Advance > 1 hour -> hourly sliding window opens again!
      fakeNowMs += 60 * 60 * 1000 + 1000;
      const afterHour = quotaFast.createCompileAuthorizer({
        roomId: 'room_hourly',
        matchId: 'match_5',
        getHostIp: () => '203.0.113.8',
        vault,
      }).beforeAttempt!(1);
      expect(afterHour.ok).toBe(true);
    } finally {
      db.close();
    }
  });

  it('[B2] aborts wedged boss-mutator verification on attempt timeout, recycles worker slot, and serves subsequent jobs', async () => {
    const queue = new CompileQueue({
      workerCount: 1,
      orphanWatchdogMs: 35,
    });
    activeQueues.push(queue);

    // Warm up the single worker slot and confirm baseline health
    const warmup = await queue.checkStaticGate(VALID_MOD_CODE);
    expect(warmup.ok).toBe(true);
    expect(queue.getWorkerHealthStats().totalWatchdogRecycles).toBe(0);

    // Heavy candidate whose QuickJS dry-run stays busy longer than totalBudgetMs + orphanWatchdogMs
    const wedgedBossCandidate = {
      title: 'Wedged Boss DryRun',
      monkeyPawNote: 'Triggers verification timeout inside boss mutator pipeline.',
      category: 'chaos' as const,
      iconEmoji: '🧊',
      fairnessMode: 'symmetric' as const,
      code: [
        'exports.onRoundStart = function (w, api) { api.playSfx("pop"); };',
        'exports.onTick = function (w, api) { var s = 0; for (var i = 0; i < 600000; i++) s += i; };',
      ].join('\n'),
    };

    const provider = createMockProvider(async () => {
      // Spend ~55ms on provider so verifyBudget1 (~45ms) expires while the worker is mid-dry-run
      await new Promise((resolve) => setTimeout(resolve, 55));
      return {
        httpStatus: 200,
        rawText: JSON.stringify(wedgedBossCandidate),
      };
    });

    const outcome = await queue.enqueueBossMutatorCompile({
      roomId: 'room_b2_watchdog',
      matchId: 'match_b2',
      round: 2,
      epoch: 'match_b2:bossmut:ch4_frostpeak_glacier:w2:1',
      missionId: 'ch4_frostpeak_glacier',
      bossId: 'cryovex',
      bossName: 'Cryovex',
      chapterTitle: 'Frostpeak Glacier',
      difficulty: 'hard',
      mapId: 'frostpeak_glacier',
      provider,
      totalBudgetMs: 100,
      attempt1TimeoutMs: 100,
    });

    expect(outcome.status).toBe('fallback');
    expect(outcome.aborted).toBe(false);
    expect(outcome.fallbackReason).toBe('verify_error');

    // Orphan watchdog MUST trigger worker recycle when the worker remains busy past orphanWatchdogMs!
    await waitUntil(() => queue.getWorkerHealthStats().totalWatchdogRecycles >= 1, 2000);
    const stats = queue.getWorkerHealthStats();
    expect(stats.activeSlots).toBe(1);
    expect(stats.totalWatchdogRecycles).toBeGreaterThanOrEqual(1);
    expect(stats.totalRespawns).toBeGreaterThanOrEqual(1);

    // Subsequent static-gate & boss-mutator verification jobs MUST succeed without starvation!
    const followUpGate = await queue.checkStaticGate(VALID_MOD_CODE, AbortSignal.timeout(3000));
    expect(followUpGate.ok).toBe(true);

    const healthyProvider = createMockProvider(async () => ({
      httpStatus: 200,
      rawText: JSON.stringify(makeValidModCandidate('b2_recovered')),
    }));
    const followUpBoss = await queue.enqueueBossMutatorCompile({
      roomId: 'room_b2_watchdog',
      matchId: 'match_b2',
      round: 3,
      epoch: 'match_b2:bossmut:ch4_frostpeak_glacier:w3:2',
      missionId: 'ch4_frostpeak_glacier',
      bossId: 'cryovex',
      bossName: 'Cryovex',
      chapterTitle: 'Frostpeak Glacier',
      difficulty: 'hard',
      mapId: 'frostpeak_glacier',
      provider: healthyProvider,
      totalBudgetMs: 5000,
    });
    expect(followUpBoss.status).toBe('compiled');
    expect(followUpBoss.mod.title).toContain('b2_recovered');
  }, 15_000);
});
