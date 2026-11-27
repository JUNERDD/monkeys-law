import {
  ClientMessageSchema,
  type LlmStatusMessage,
  type RoomStateMessage,
  type ServerErrorMessage,
  type SnapshotMessage,
  type WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoomCompileCounters } from '../api/quota/roomCompileCounters.js';
import {
  LlmQuotaManager,
  RoomLlmKeyVault,
  createMonkeysLawServer,
  openSharedSqliteDb,
  type MonkeysLawServerInstance,
} from '../index.js';
import { TestWsClient, waitUntil } from './testHelpers.js';

describe('Server ABORT_MATCH, Fast INPUT Routing & RoomCompileCounters Bounds', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeClients: TestWsClient[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    while (activeClients.length > 0) {
      await activeClients.pop()!.close();
    }
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
  });

  it('routes valid 30Hz INPUT frames via isFastValidInputMessage without invoking ClientMessageSchema.safeParse', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const ws1 = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(ws1);
    ws1.send({ type: 'JOIN_ROOM', playerName: 'FastHost', fighterId: 'voltbean' });
    const w1 = await ws1.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const room = server.roomManager.getRoomByCode(w1.roomCode)!;
    room.stopLoop();
    const p1 = room.machine.world.players.find((p) => p.id === w1.playerId)!;

    const safeParseSpy = vi.spyOn(ClientMessageSchema, 'safeParse');

    // 1. Valid INPUT with optional fields bypasses Zod completely
    ws1.send({
      type: 'INPUT',
      seq: 1,
      moveX: 0.75,
      moveY: -0.5,
      jump: true,
      attack: false,
      special: false,
      shield: false,
      downSkill: true,
      ultimate: false,
      throwItem: false,
      aimX: 1,
      aimY: 0,
    });
    await waitUntil(() => p1.lastAckSeq === 1);
    expect(safeParseSpy).not.toHaveBeenCalled();
    expect(p1.input.moveX).toBeCloseTo(0.75, 2);
    expect(p1.input.downSkill).toBe(true);

    // 2. Invalid INPUT (unknown key) falls back to Zod and returns INVALID_MESSAGE
    const errStart = ws1.messages.length;
    ws1.ws.send(
      JSON.stringify({
        type: 'INPUT',
        seq: 2,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
        injectedBadField: true,
      }),
    );
    const err = await ws1.waitFor<ServerErrorMessage>((m) => m.type === 'ERROR', {
      fromIndex: errStart,
    });
    expect(err.code).toBe('INVALID_MESSAGE');
    expect(safeParseSpy).toHaveBeenCalledTimes(1);
    expect(p1.lastAckSeq).toBe(1);
  });

  it('enforces ABORT_MATCH authorization/phase checks and cleanly resets PvP & PvE matches to LOBBY_WARMUP', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    const guestWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs, guestWs);

    hostWs.send({ type: 'JOIN_ROOM', playerName: 'Host', fighterId: 'bramble' });
    const wHost = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    guestWs.send({
      type: 'JOIN_ROOM',
      playerName: 'Guest',
      roomCode: wHost.roomCode,
      fighterId: 'peachy',
    });
    await guestWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const room = server.roomManager.getRoomByCode(wHost.roomCode)!;
    room.stopLoop();

    // 1. Host ABORT_MATCH in LOBBY_WARMUP -> INVALID_PHASE
    const lobbyErrIdx = hostWs.messages.length;
    hostWs.send({ type: 'ABORT_MATCH' });
    const lobbyErr = await hostWs.waitFor<ServerErrorMessage>((m) => m.type === 'ERROR', {
      fromIndex: lobbyErrIdx,
    });
    expect(lobbyErr.code).toBe('INVALID_PHASE');

    // 2. Start PvP match and join a late spectator
    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    const specWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(specWs);
    specWs.send({ type: 'JOIN_ROOM', playerName: 'LateSpec', roomCode: wHost.roomCode });
    const wSpec = await specWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(room.machine.world.players.find((p) => p.id === wSpec.playerId)?.lifecycle).toBe(
      'SPECTATOR_QUEUED',
    );

    // 3. Non-host ABORT_MATCH during ROUND_ACTIVE -> UNAUTHORIZED
    const guestErrIdx = guestWs.messages.length;
    guestWs.send({ type: 'ABORT_MATCH' });
    const guestErr = await guestWs.waitFor<ServerErrorMessage>((m) => m.type === 'ERROR', {
      fromIndex: guestErrIdx,
    });
    expect(guestErr.code).toBe('UNAUTHORIZED');
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    // 4. Host ABORT_MATCH during ROUND_ACTIVE -> resets to LOBBY_WARMUP, promotes spectator, broadcasts SNAPSHOT + ROOM_STATE + LLM_STATUS
    const prevMatchId = room.machine.getMatchId();
    const hostMsgIdx = hostWs.messages.length;
    const guestMsgIdx = guestWs.messages.length;
    hostWs.send({ type: 'ABORT_MATCH' });

    const [hostState, guestSnap, guestLlm] = await Promise.all([
      hostWs.waitFor<RoomStateMessage>(
        (m) => m.type === 'ROOM_STATE' && m.state.phase === 'LOBBY_WARMUP',
        { fromIndex: hostMsgIdx },
      ),
      guestWs.waitFor<SnapshotMessage>(
        (m) => m.type === 'SNAPSHOT' && m.snapshot.phase === 'LOBBY_WARMUP',
        { fromIndex: guestMsgIdx },
      ),
      guestWs.waitFor<LlmStatusMessage>((m) => m.type === 'LLM_STATUS', {
        fromIndex: guestMsgIdx,
      }),
    ]);

    expect(hostState.state.matchId).not.toBe(prevMatchId);
    expect(guestSnap.snapshot.phase).toBe('LOBBY_WARMUP');
    expect(guestLlm.llmStatus).toBeDefined();
    expect(room.machine.world.players.find((p) => p.id === wSpec.playerId)?.lifecycle).toBe(
      'ALIVE',
    );

    // 5. Switch to PvE campaign, enter STORY_BRIEFING, and abort back to LOBBY_WARMUP
    hostWs.send({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { matchMode: 'pve_campaign', campaignMissionId: 'ch1_crownhold_keep' },
    });
    await waitUntil(() => room.machine.getConfig().matchMode === 'pve_campaign');

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');

    const pveAbortIdx = hostWs.messages.length;
    hostWs.send({ type: 'ABORT_MATCH' });
    const pveState = await hostWs.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.phase === 'LOBBY_WARMUP',
      { fromIndex: pveAbortIdx },
    );
    expect(pveState.state.phase).toBe('LOBBY_WARMUP');
    expect(room.machine.world.pve).toBeNull();
  });

  it('clears per-match entries without wiping hourly windows and bounds RoomCompileCounters map growth', () => {
    let now = 1_000_000;
    const counters = new RoomCompileCounters(() => now, 3);

    counters.recordPlatformCompile('r1:m1', 'r1');
    counters.recordPlatformCompile('r1:m1', 'r1');
    counters.recordByokCompile('r1:m1', 'r1');
    expect(counters.getPlatformMatchUsed('r1:m1')).toBe(2);
    expect(counters.getByokMatchUsed('r1:m1')).toBe(1);
    expect(counters.getPlatformHourlyUsed('r1')).toBe(2);
    expect(counters.getByokHourlyUsed('r1')).toBe(1);

    // Clearing m1 frees per-match keys while preserving hourly rate-limit counts
    counters.clearMatch('r1', 'm1');
    expect(counters.getPlatformMatchUsed('r1:m1')).toBe(0);
    expect(counters.getByokMatchUsed('r1:m1')).toBe(0);
    expect(counters.getPlatformHourlyUsed('r1')).toBe(2);
    expect(counters.getByokHourlyUsed('r1')).toBe(1);

    // Recording beyond maxMatchEntries evicts oldest entries cleanly
    counters.recordPlatformCompile('r1:m2', 'r1');
    counters.recordPlatformCompile('r1:m3', 'r1');
    counters.recordPlatformCompile('r1:m4', 'r1');
    counters.recordPlatformCompile('r1:m5', 'r1');

    expect(counters.getMatchCounterSizes().platform).toBe(3);
    expect(counters.getPlatformMatchUsed('r1:m2')).toBe(0);
    expect(counters.getPlatformMatchUsed('r1:m5')).toBe(1);

    now += 1000;
    expect(counters.getPlatformHourlyUsed('r1')).toBe(6);
  });

  it('resets per-match compile counts via LlmQuotaManager.clearMatchRamCounters and live ABORT_MATCH while preserving hourly caps', async () => {
    const stubAdapter = {
      provider: 'gemini' as const,
      model: 'gemini-4-hydrogen',
      generateJson: vi.fn(async () => ({ httpStatus: 200 as const, rawText: '{}' })),
    };

    // 1. Direct LlmQuotaManager.clearMatchRamCounters resets match cap while keeping hourly cap intact
    const db = openSharedSqliteDb(':memory:');
    try {
      const vault = new RoomLlmKeyVault();
      const quota = new LlmQuotaManager({
        db,
        platformProvider: 'gemini',
        platformApiKey: 'test-platform-key-1234',
        platformMatchCap: 2,
        platformRoomHourlyCap: 3,
        platformDailyPerIp: 20,
        platformDailyGlobalCap: 50,
        providerFactory: () => stubAdapter,
      });

      const liveCtx = {
        roomId: 'room_q1',
        matchId: 'match_1',
        getHostIp: () => '127.0.0.1',
        vault,
      };
      const summaryCtx = {
        roomId: 'room_q1',
        matchId: 'match_1',
        hostIp: '127.0.0.1',
        vault,
      };

      const auth1 = quota.createCompileAuthorizer(liveCtx);
      expect(auth1.beforeAttempt?.(1).ok).toBe(true);
      expect(auth1.beforeAttempt?.(1).ok).toBe(true);
      expect(quota.getSafeStatusSummary(summaryCtx).matchCompilesUsed).toBe(2);
      expect(auth1.beforeAttempt?.(1)).toEqual({
        ok: false,
        reason: 'platform_match_compile_cap_reached',
      });

      // Clearing per-match RAM counters frees the match cap but retains the 2 hourly compiles
      quota.clearMatchRamCounters('room_q1', 'match_1');
      expect(quota.getSafeStatusSummary(summaryCtx).matchCompilesUsed).toBe(0);
      expect(auth1.beforeAttempt?.(1).ok).toBe(true);
      expect(quota.getSafeStatusSummary(summaryCtx).matchCompilesUsed).toBe(1);
      // 4th compile within the hour hits the preserved hourly cap (3)
      expect(auth1.beforeAttempt?.(1)).toEqual({
        ok: false,
        reason: 'platform_hourly_compile_cap_reached',
      });
    } finally {
      db.close();
    }

    // 2. Live room ABORT_MATCH triggers quotaManager.clearMatchRamCounters for the aborted matchId
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmProvider: 'gemini',
        llmApiKey: 'test-platform-key-5678',
        platformDailyCompilesPerIp: 20,
        platformDailyCompileCap: 50,
      },
      providerFactory: () => stubAdapter,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'QuotaHost', fighterId: 'bramble' });
    const welcome = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const room = server.roomManager.getRoomByCode(welcome.roomCode)!;
    room.stopLoop();

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');

    const abortedMatchId = room.machine.getMatchId();
    const roomSummaryCtx = {
      roomId: room.roomId,
      matchId: abortedMatchId,
      hostIp: '127.0.0.1',
      vault: room.llmKeyVault,
    };
    const auth = server.quotaManager.createCompileAuthorizer({
      roomId: room.roomId,
      matchId: abortedMatchId,
      getHostIp: () => '127.0.0.1',
      vault: room.llmKeyVault,
    });
    expect(auth.beforeAttempt?.(1).ok).toBe(true);
    expect(server.quotaManager.getSafeStatusSummary(roomSummaryCtx).matchCompilesUsed).toBe(1);

    const clearSpy = vi.spyOn(server.quotaManager, 'clearMatchRamCounters');
    const msgIdx = hostWs.messages.length;
    hostWs.send({ type: 'ABORT_MATCH' });
    await hostWs.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.phase === 'LOBBY_WARMUP',
      { fromIndex: msgIdx },
    );

    expect(clearSpy).toHaveBeenCalledWith(room.roomId, abortedMatchId);
    expect(server.quotaManager.getSafeStatusSummary(roomSummaryCtx).matchCompilesUsed).toBe(0);
  });
});
