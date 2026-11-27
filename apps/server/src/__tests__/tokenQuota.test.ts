import type { LlmStatusMessage, WelcomeMessage } from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { CompileQueue } from '../api/compileQueue.js';
import { LlmQuotaManager, RoomLlmKeyVault } from '../api/llmQuota.js';
import { openSharedSqliteDb } from '../api/sqliteDb.js';
import { extractClientNetworkContext, parseTrustProxy } from '../config.js';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import {
  TestWsClient,
  advanceUntilPhase,
  createMockProvider,
  makeInvalidModCandidate,
  makeValidModCandidate,
  waitUntil,
} from './testHelpers.js';

// ---------------------------------------------------------------------------
// T-TOK-01: Three-Tier Priority, BEGIN IMMEDIATE Race, Chaos Bot hostIp,
// AFK/Fallback 0 Cost, Attempt 2 Skip at 0 Left, UTC Midnight, TRUST_PROXY
// ---------------------------------------------------------------------------

describe('T-TOK-01: Token Tiers, Atomic BEGIN IMMEDIATE Quota & TRUST_PROXY IP Parsing', () => {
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

  it('parses TRUST_PROXY hops and extracts client IPs without spoofing or loopback fallback', () => {
    expect(parseTrustProxy(undefined)).toBe(0);
    expect(parseTrustProxy('0')).toBe(0);
    expect(parseTrustProxy('false')).toBe(0);
    expect(parseTrustProxy(false)).toBe(0);
    expect(parseTrustProxy('true')).toBe(1);
    expect(parseTrustProxy(true)).toBe(1);
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy('2')).toBe(2);
    expect(parseTrustProxy('-5')).toBe(0);

    // TRUST_PROXY=0 ignores spoofed X-Forwarded-For & X-Forwarded-Proto
    const directSpoof = extractClientNetworkContext(
      {
        socket: { remoteAddress: '198.51.100.20', encrypted: false },
        headers: {
          'x-forwarded-for': '127.0.0.1, 203.0.113.5',
          'x-forwarded-proto': 'https',
        },
      },
      0,
    );
    expect(directSpoof.clientIp).toBe('198.51.100.20');
    expect(directSpoof.isSecureTransport).toBe(false);

    // TRUST_PROXY=1 parses strictly rightmost-1 (203.0.113.5), NEVER xff[0] (127.0.0.1)
    const proxy1 = extractClientNetworkContext(
      {
        socket: { remoteAddress: '127.0.0.1', encrypted: false },
        headers: {
          'x-forwarded-for': '127.0.0.1, 203.0.113.5',
          'x-forwarded-proto': 'https',
        },
      },
      1,
    );
    expect(proxy1.clientIp).toBe('203.0.113.5');
    expect(proxy1.isSecureTransport).toBe(true);

    // TRUST_PROXY=1 with missing X-Forwarded-For MUST return clientIp: null (NEVER fall back to 127.0.0.1!)
    const missingXff = extractClientNetworkContext(
      {
        socket: { remoteAddress: '127.0.0.1', encrypted: false },
        headers: { 'x-forwarded-proto': 'https' },
      },
      1,
    );
    expect(missingXff.clientIp).toBeNull();

    // TRUST_PROXY=2 with only 1 entry in XFF -> clientIp: null
    const insufficientXff = extractClientNetworkContext(
      {
        socket: { remoteAddress: '127.0.0.1', encrypted: false },
        headers: { 'x-forwarded-for': '203.0.113.5' },
      },
      2,
    );
    expect(insufficientXff.clientIp).toBeNull();

    // TRUST_PROXY=2 with 3 entries -> strictly xff[xff.length - 2]
    const proxy2 = extractClientNetworkContext(
      {
        socket: { remoteAddress: '127.0.0.1', encrypted: false },
        headers: { 'x-forwarded-for': '192.0.2.1, 198.51.100.42, 203.0.113.5' },
      },
      2,
    );
    expect(proxy2.clientIp).toBe('198.51.100.42');
  });

  it('enforces strict 3-tier priority (byok > platform_free > fallback_only) and refuses null hostIp', () => {
    const db = openSharedSqliteDb(':memory:');
    try {
      const vault = new RoomLlmKeyVault();
      const quota = new LlmQuotaManager({
        db,
        platformApiKey: 'platform-test-key',
        platformDailyPerIp: 24,
        platformDailyGlobalCap: 500,
      });

      // Unverified null hostIp cannot use platform_free
      expect(
        quota.getSafeStatusSummary({ roomId: 'r1', matchId: 'm1', hostIp: null, vault }).llmMode,
      ).toBe('fallback_only');

      // Verified hostIp -> platform_free
      const freeStatus = quota.getSafeStatusSummary({
        roomId: 'r1',
        matchId: 'm1',
        hostIp: '203.0.113.5',
        vault,
      });
      expect(freeStatus.llmMode).toBe('platform_free');
      expect(freeStatus.hasHostKey).toBe(false);
      expect(freeStatus.platformRemainingToday).toBe(24);

      // Adding host BYOK overrides platform_free -> byok
      vault.set({ provider: 'gemini', apiKey: 'byok-test-key' });
      const byokStatus = quota.getSafeStatusSummary({
        roomId: 'r1',
        matchId: 'm1',
        hostIp: '203.0.113.5',
        vault,
      });
      expect(byokStatus.llmMode).toBe('byok');
      expect(byokStatus.hasHostKey).toBe(true);

      // Wiping BYOK drops back to platform_free
      vault.wipe('test');
      expect(
        quota.getSafeStatusSummary({ roomId: 'r1', matchId: 'm1', hostIp: '203.0.113.5', vault })
          .llmMode,
      ).toBe('platform_free');

      // Exhausting IP daily cap switches cleanly to fallback_only
      quota.seedDailyUsageForTest({ ip: '203.0.113.5', ipUsed: 24, globalUsed: 24 });
      const exhausted = quota.getSafeStatusSummary({
        roomId: 'r1',
        matchId: 'm1',
        hostIp: '203.0.113.5',
        vault,
      });
      expect(exhausted.llmMode).toBe('fallback_only');
      expect(exhausted.platformRemainingToday).toBe(0);
    } finally {
      db.close();
    }
  });

  it('allows strictly 1 of 20 concurrent wishes when IP is at 23/24 and when global is at 499/500 (BEGIN IMMEDIATE)', async () => {
    const db = openSharedSqliteDb(':memory:');
    const queue = new CompileQueue({ workerCount: 1 });
    activeQueues.push(queue);

    try {
      let providerCalls = 0;
      const quota = new LlmQuotaManager({
        db,
        platformApiKey: 'platform-race-key',
        platformDailyPerIp: 24,
        platformDailyGlobalCap: 500,
        platformMatchCap: 50,
        platformRoomHourlyCap: 50,
        providerFactory: () =>
          createMockProvider(async () => {
            providerCalls += 1;
            await new Promise((r) => setTimeout(r, 25));
            return {
              httpStatus: 200,
              rawText: JSON.stringify(makeValidModCandidate(String(providerCalls))),
            };
          }),
      });

      const vault = new RoomLlmKeyVault();

      // Case A: IP at 23/24 (1 remaining), 20 concurrent wishes race
      quota.seedDailyUsageForTest({ ip: '203.0.113.10', ipUsed: 23, globalUsed: 23 });
      const ipRaceResults = await Promise.all(
        Array.from({ length: 20 }, (_, i) => {
          const auth = quota.createCompileAuthorizer({
            roomId: 'room_ip_race',
            matchId: `m_ip_${i}`,
            getHostIp: () => '203.0.113.10',
            vault,
          });
          return queue.enqueueWishCompile({
            roomId: 'room_ip_race',
            matchId: `m_ip_${i}`,
            round: 1,
            wishEpoch: `m_ip_${i}:1`,
            playerId: `p_${i}`,
            wishText: `make everyone bounce ${i}`,
            fallbackOnly: auth.fallbackOnly,
            beforeAttempt: auth.beforeAttempt,
          });
        }),
      );

      expect(providerCalls).toBe(1);
      expect(ipRaceResults.filter((r) => r.result.status === 'compiled')).toHaveLength(1);
      expect(ipRaceResults.filter((r) => r.result.status === 'fallback')).toHaveLength(19);
      expect(quota.getDailyUsage('203.0.113.10').ipUsed).toBe(24);
      expect(quota.getDailyUsage('203.0.113.10').remainingToday).toBe(0);

      // Case B: Global at 499/500 (1 remaining) with fresh IP, 20 concurrent wishes race
      providerCalls = 0;
      quota.seedDailyUsageForTest({ ip: '203.0.113.20', ipUsed: 0, globalUsed: 499 });
      const globalRaceResults = await Promise.all(
        Array.from({ length: 20 }, (_, i) => {
          const auth = quota.createCompileAuthorizer({
            roomId: 'room_global_race',
            matchId: `m_glob_${i}`,
            getHostIp: () => '203.0.113.20',
            vault,
          });
          return queue.enqueueWishCompile({
            roomId: 'room_global_race',
            matchId: `m_glob_${i}`,
            round: 1,
            wishEpoch: `m_glob_${i}:1`,
            playerId: `p_${i}`,
            wishText: `giant bowling balls ${i}`,
            fallbackOnly: auth.fallbackOnly,
            beforeAttempt: auth.beforeAttempt,
          });
        }),
      );

      expect(providerCalls).toBe(1);
      expect(globalRaceResults.filter((r) => r.result.status === 'compiled')).toHaveLength(1);
      expect(globalRaceResults.filter((r) => r.result.status === 'fallback')).toHaveLength(19);
      expect(quota.getDailyUsage('203.0.113.20').globalUsed).toBe(500);
      expect(quota.getDailyUsage('203.0.113.20').remainingToday).toBe(0);
    } finally {
      db.close();
    }
  });

  it('skips Attempt 2 self-heal when 0 daily quota remains and resets cleanly across UTC midnight', async () => {
    let fakeClockMs = Date.parse('2026-11-25T23:59:58Z');
    const db = openSharedSqliteDb(':memory:');
    const queue = new CompileQueue({ workerCount: 1 });
    activeQueues.push(queue);

    try {
      let providerCalls = 0;
      const quota = new LlmQuotaManager({
        db,
        platformApiKey: 'platform-midnight-key',
        platformDailyPerIp: 24,
        platformDailyGlobalCap: 500,
        nowMs: () => fakeClockMs,
        providerFactory: () =>
          createMockProvider(async () => {
            providerCalls += 1;
            // Attempt 1 returns invalid code (would normally trigger Attempt 2 self-heal)
            return {
              httpStatus: 200,
              rawText: JSON.stringify(makeInvalidModCandidate()),
            };
          }),
      });

      const vault = new RoomLlmKeyVault();
      // Start at 23/24: Attempt 1 takes the last remaining unit -> 0 left for Attempt 2!
      quota.seedDailyUsageForTest({ ip: '203.0.113.55', ipUsed: 23, globalUsed: 23 });

      const auth = quota.createCompileAuthorizer({
        roomId: 'room_heal_cap',
        matchId: 'm1',
        getHostIp: () => '203.0.113.55',
        vault,
      });

      const res = await queue.enqueueWishCompile({
        roomId: 'room_heal_cap',
        matchId: 'm1',
        round: 1,
        wishEpoch: 'm1:1',
        playerId: 'p1',
        wishText: 'trigger self heal with zero left',
        fallbackOnly: auth.fallbackOnly,
        beforeAttempt: auth.beforeAttempt,
      });

      expect(providerCalls).toBe(1); // Attempt 2 skipped!
      expect(res.result.status).toBe('fallback');
      expect(res.result.attempts).toBe(1);
      expect(quota.getDailyUsage('203.0.113.55').ipUsed).toBe(24);
      expect(
        quota.getSafeStatusSummary({
          roomId: 'room_heal_cap',
          matchId: 'm1',
          hostIp: '203.0.113.55',
          vault,
        }).llmMode,
      ).toBe('fallback_only');

      // Fallback_only compile consumes 0 quota and makes 0 HTTP calls
      const authFallback = quota.createCompileAuthorizer({
        roomId: 'room_heal_cap',
        matchId: 'm1',
        getHostIp: () => '203.0.113.55',
        vault,
      });
      expect(authFallback.fallbackOnly).toBe(true);
      const fbRes = await queue.enqueueWishCompile({
        roomId: 'room_heal_cap',
        matchId: 'm1',
        round: 2,
        wishEpoch: 'm1:2',
        playerId: 'p1',
        wishText: 'fallback only zero cost',
        fallbackOnly: authFallback.fallbackOnly,
        beforeAttempt: authFallback.beforeAttempt,
      });
      expect(fbRes.result.status).toBe('fallback');
      expect(providerCalls).toBe(1);

      // Advance clock across UTC midnight -> 2026-11-26T00:00:01Z
      fakeClockMs = Date.parse('2026-11-26T00:00:01Z');
      const rolledOver = quota.getSafeStatusSummary({
        roomId: 'room_heal_cap',
        matchId: 'm1',
        hostIp: '203.0.113.55',
        vault,
      });
      expect(rolledOver.llmMode).toBe('platform_free');
      expect(rolledOver.platformRemainingToday).toBe(24);
    } finally {
      db.close();
    }
  });

  it('attributes Phase 1 AI Chaos Bot wishes to current hostIp, consumes 0 for AFK wishers, and notifies HUD on exhaustion', async () => {
    let providerCalls = 0;
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-chaos-key',
        platformDailyCompilesPerIp: 1,
        platformDailyCompileCap: 500,
        trustProxyHops: 1,
      },
      providerFactory: () =>
        createMockProvider(async () => {
          providerCalls += 1;
          return {
            httpStatus: 200,
            rawText: JSON.stringify(makeValidModCandidate(`bot_${providerCalls}`)),
          };
        }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Connect host behind TRUST_PROXY=1 with multi-hop X-Forwarded-For -> hostIp MUST be rightmost-1 (203.0.113.5)
    const hostWs = await TestWsClient.connect(bound.wsUrl, {
      'x-forwarded-for': '127.0.0.1, 203.0.113.5',
      'x-forwarded-proto': 'https',
    });
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'SoloHost' });
    const welcome = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const room = server.roomManager.getRoomByCode(welcome.roomCode)!;
    expect(room.getHostIp()).toBe('203.0.113.5');

    // Start solo match (autoFillBots=true, chaosBotEnabled=true)
    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');

    // Fast-forward through ROUND_INTRO -> ROUND_ACTIVE -> ROUND_END -> WISH_PHASE
    room.stopLoop();
    room.stepTicks(3 * 30 + 1);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    advanceUntilPhase(room, 'ROUND_END', 4500);
    expect(room.machine.getPhase()).toBe('ROUND_END');

    room.stepTicks(4 * 30 + 2);
    expect(room.machine.getPhase()).toBe('WISH_PHASE');

    // Chaos Bot wish automatically locked & compiled under hostIp (203.0.113.5), consuming the 1 daily quota unit!
    await room.waitForInFlightCompiles();

    expect(providerCalls).toBe(1);
    expect(server.quotaManager.getDailyUsage('203.0.113.5').ipUsed).toBe(1);
    expect(server.quotaManager.getDailyUsage('127.0.0.1').ipUsed).toBe(0);

    // HUD receives LLM_STATUS switching to fallback_only with exhaustion notice
    const statusMsg = await hostWs.waitFor<LlmStatusMessage>(
      (m) => m.type === 'LLM_STATUS' && m.llmStatus.llmMode === 'fallback_only',
    );
    expect(statusMsg.llmStatus.platformRemainingToday).toBe(0);
    expect(statusMsg.notice).toMatch(/exhausted|fallback/i);

    // Human wisher goes AFK (25s timer expires without submitting) -> 0 additional LLM calls!
    const callsBeforeAfk = providerCalls;
    room.stepTicks(25 * 30 + 2);
    await room.waitForInFlightCompiles();
    expect(providerCalls).toBe(callsBeforeAfk);
    expect(room.machine.getPhase()).toBe('CARD_REVEAL');

    await hostWs.close();
  });
});
