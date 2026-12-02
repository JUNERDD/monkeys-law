import { GeminiFlashAdapter, ProviderRequestError, compileWish } from '@monkeys-law/compiler';
import {
  RECONNECT_GRACE_LOBBY_SEC,
  TICK_RATE,
  type LlmStatusMessage,
  type WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import {
  TestWsClient,
  createMockProvider,
  createTempDbPath,
  makeInvalidModCandidate,
  makeValidModCandidate,
  readAllSqliteFilesAsText,
  removeTempDir,
  waitUntil,
} from './testHelpers.js';

// ---------------------------------------------------------------------------
// T-TOK-02: Zero-Key Worker Isolation (`{ env: {} }`), Immediate BYOK Wipe &
// Abort (DELETE / Rotation / Host Migration / 60s Idle / Shutdown),
// 401 Non-Self-Heal + Secret Redaction, Zero Residue in SQLite / WS / Logs
// ---------------------------------------------------------------------------

describe('T-TOK-02: Worker Env Isolation, BYOK Immediate Wipe/Abort & Zero Secret Residue', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
    while (tempDirs.length > 0) {
      removeTempDir(tempDirs.pop()!);
    }
  });

  it('spawns compileWorker strictly with { env: {} } so LLM_API_KEY is absent inside Worker', async () => {
    const prevEnvKey = process.env['LLM_API_KEY'];
    process.env['LLM_API_KEY'] = 'MAIN_THREAD_SECRET_KEY_SHOULD_NOT_ENTER_WORKER';
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);

    try {
      const envDiag = await server.compileQueue.inspectWorkerEnv();
      expect(envDiag.isMainThread).toBe(false);
      expect(envDiag.hasEnvLlmKey).toBe(false);
      expect(envDiag.envKeyCount).toBe(0);

      // Even if a dirty object carrying apiKey is passed to verifyCandidate, worker sanitizes it
      const verifyRes = await server.compileQueue.verifyCandidate({
        ...makeValidModCandidate('iso'),
        apiKey: 'SHOULD_BE_STRIPPED',
      });
      expect(verifyRes.ok).toBe(true);
    } finally {
      if (prevEnvKey === undefined) {
        delete process.env['LLM_API_KEY'];
      } else {
        process.env['LLM_API_KEY'] = prevEnvKey;
      }
    }
  });

  it('immediately aborts in-flight & blocks Attempt 2 on DELETE, key rotation, and host migration with zero key leakage', async () => {
    const temp = createTempDbPath('tok02');
    tempDirs.push(temp.dir);

    const SECRET_KEY_1 = 'sk-byok-secret-alpha-99887766';
    const SECRET_KEY_2 = 'sk-byok-secret-beta-55443322';
    const capturedLogs: string[] = [];

    const callsByKey = new Map<string, number>();
    let releaseAttempt1Gate: (() => void) | null = null;
    let onAttempt1Started: (() => void) | null = null;
    let attempt1AbortedCount = 0;

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        llmApiKey: 'platform-fallback-pool-key',
        trustProxyHops: 0,
      },
      logger: (line) => capturedLogs.push(line),
      providerFactory: (cfg) =>
        createMockProvider(async (_callIdx, signal) => {
          callsByKey.set(cfg.apiKey, (callsByKey.get(cfg.apiKey) ?? 0) + 1);
          if (onAttempt1Started) {
            const notify = onAttempt1Started;
            onAttempt1Started = null;
            notify();
          }

          if (releaseAttempt1Gate) {
            await new Promise<void>((resolve, reject) => {
              const onAbort = (): void => {
                attempt1AbortedCount += 1;
                reject(new Error('aborted'));
              };
              if (signal?.aborted) {
                onAbort();
                return;
              }
              signal?.addEventListener('abort', onAbort, { once: true });
              const prevGate = releaseAttempt1Gate!;
              releaseAttempt1Gate = () => {
                signal?.removeEventListener('abort', onAbort);
                prevGate();
                resolve();
              };
            });
          }

          // Return invalid code on Attempt 1 so Attempt 2 WOULD run if not wiped/rotated!
          return {
            httpStatus: 200,
            rawText: JSON.stringify(makeInvalidModCandidate()),
          };
        }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Join Host (p1) and Player 2 (p2)
    const hostWs = await TestWsClient.connect(bound.wsUrl);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'HostAlice' });
    const hostWelcome = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const p2Ws = await TestWsClient.connect(bound.wsUrl);
    p2Ws.send({ type: 'JOIN_ROOM', playerName: 'GuestBob', roomCode: hostWelcome.roomCode });
    await p2Ws.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const room = server.roomManager.getRoomByCode(hostWelcome.roomCode)!;
    room.stopLoop();

    // Inject BYOK Key #1 via HTTP POST
    const postRes1 = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostWelcome.roomCode)}/llm-config`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${hostWelcome.reconnectToken}`,
        },
        body: JSON.stringify({ provider: 'gemini', apiKey: SECRET_KEY_1 }),
      },
    );
    expect(postRes1.status).toBe(200);
    expect(room.llmKeyVault.hasKey()).toBe(true);

    // -----------------------------------------------------------------------
    // Case A: DELETE /llm-config while Attempt 1 is in-flight -> immediate abort + no Attempt 2
    // -----------------------------------------------------------------------
    const byokSig1 = room.llmKeyVault.getAbortSignal();
    const authA = server.quotaManager.createCompileAuthorizer({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      getHostIp: () => room.getHostIp(),
      vault: room.llmKeyVault,
    });

    const attempt1StartedA = new Promise<void>((resolve) => {
      onAttempt1Started = resolve;
    });
    releaseAttempt1Gate = () => {};

    const jobA = server.compileQueue.enqueueWishCompile({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      round: 1,
      wishEpoch: `${room.machine.getMatchId()}:1`,
      playerId: hostWelcome.playerId,
      wishText: 'wish aborted by delete',
      beforeAttempt: authA.beforeAttempt,
      byokSignal: authA.byokSignal,
    });

    await attempt1StartedA;
    const delRes = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostWelcome.roomCode)}/llm-config`,
      {
        method: 'DELETE',
        headers: { authorization: `Bearer ${hostWelcome.reconnectToken}` },
      },
    );
    expect(delRes.status).toBe(200);
    expect(byokSig1.aborted).toBe(true);
    expect(room.llmKeyVault.hasKey()).toBe(false);

    const outcomeA = await jobA;
    expect(outcomeA.result.aborted).toBe(true);
    expect(attempt1AbortedCount).toBe(1);
    expect(callsByKey.get(SECRET_KEY_1)).toBe(1); // Attempt 2 NEVER fired!

    // -----------------------------------------------------------------------
    // Case B: Key rotation right before Attempt 2 -> old key NEVER billed on Attempt 2
    // -----------------------------------------------------------------------
    const postRes2 = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostWelcome.roomCode)}/llm-config`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${hostWelcome.reconnectToken}`,
        },
        body: JSON.stringify({ provider: 'gemini', apiKey: SECRET_KEY_1 }),
      },
    );
    expect(postRes2.status).toBe(200);
    const sigBeforeRotate = room.llmKeyVault.getAbortSignal();
    releaseAttempt1Gate = null;

    const authB = server.quotaManager.createCompileAuthorizer({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      getHostIp: () => room.getHostIp(),
      vault: room.llmKeyVault,
    });

    // Rotate key via POST before Attempt 2 can run
    let rotated = false;
    const outcomeB = await server.compileQueue.enqueueWishCompile({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      round: 2,
      wishEpoch: `${room.machine.getMatchId()}:2`,
      playerId: hostWelcome.playerId,
      wishText: 'wish during key rotation',
      beforeAttempt: async (attempt) => {
        if (attempt === 2 && !rotated) {
          rotated = true;
          await fetch(
            `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostWelcome.roomCode)}/llm-config`,
            {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                authorization: `Bearer ${hostWelcome.reconnectToken}`,
              },
              body: JSON.stringify({ provider: 'gemini', apiKey: SECRET_KEY_2 }),
            },
          );
        }
        return authB.beforeAttempt!(attempt);
      },
      byokSignal: authB.byokSignal,
    });

    expect(sigBeforeRotate.aborted).toBe(true);
    expect(outcomeB.result.status).toBe('fallback');
    // SECRET_KEY_1 called only once more (Attempt 1 of job B), NEVER for Attempt 2!
    expect(callsByKey.get(SECRET_KEY_1)).toBe(2);
    expect(callsByKey.get(SECRET_KEY_2) ?? 0).toBe(0);

    // -----------------------------------------------------------------------
    // Case C: Save a playable deck while BYOK key #2 is active -> ZERO key in SQLite!
    // -----------------------------------------------------------------------
    expect(room.llmKeyVault.hasKey()).toBe(true);
    room.machine.loadDeck({
      schemaVersion: 1,
      deckId: 'va_seedtmp',
      createdAt: new Date().toISOString(),
      rules: [
        {
          meta: {
            id: 'mod_seed_1',
            title: 'Bounce Fiesta Seed',
            monkeyPawNote: 'Every dash leaves sparks and everyone bounces extra far!',
            category: 'physics',
            iconEmoji: '🎈',
            fairnessMode: 'symmetric',
          },
          code: makeValidModCandidate('seed').code,
        },
      ],
    });

    const saveDeckRes = await fetch(`${bound.baseUrl}/api/decks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roomId: room.roomId, matchId: room.machine.getMatchId() }),
    });
    expect(saveDeckRes.status).toBe(201);
    const savedDeckJson = await saveDeckRes.text();
    expect(savedDeckJson).not.toContain(SECRET_KEY_1);
    expect(savedDeckJson).not.toContain(SECRET_KEY_2);

    // -----------------------------------------------------------------------
    // Case D: Host disconnects in lobby -> vault stays in RAM during 45s grace ->
    // 45s grace expires -> migration immediately aborts in-flight BYOK compile,
    // wipes BYOK vault, updates hostIp & recomputes LlmStatusSummary
    // -----------------------------------------------------------------------
    const sigBeforeMigrate = room.llmKeyVault.getAbortSignal();
    const callsKey2BeforeMigrate = callsByKey.get(SECRET_KEY_2) ?? 0;

    // Start an in-flight BYOK compile with Key #2 right before host disconnects
    const authD = server.quotaManager.createCompileAuthorizer({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      getHostIp: () => room.getHostIp(),
      isHostConnected: () => room.isHostConnected(),
      vault: room.llmKeyVault,
    });
    const attempt1StartedD = new Promise<void>((resolve) => {
      onAttempt1Started = resolve;
    });
    releaseAttempt1Gate = () => {};

    const jobD = server.compileQueue.enqueueWishCompile({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      round: 3,
      wishEpoch: `${room.machine.getMatchId()}:3`,
      playerId: hostWelcome.playerId,
      wishText: 'wish interrupted by host disconnect migration',
      beforeAttempt: authD.beforeAttempt,
      byokSignal: authD.byokSignal,
    });
    await attempt1StartedD;

    const p2MsgStart = p2Ws.messages.length;
    await hostWs.close();
    await waitUntil(
      () =>
        room.machine.world.players.find((p) => p.id === hostWelcome.playerId)?.connected === false,
    );

    // At 15s (450 ticks) in LOBBY_WARMUP, 45s grace has NOT expired yet: vault remains in RAM
    room.stepTicks(15 * TICK_RATE);
    expect(room.isHostConnected()).toBe(false);
    expect(room.llmKeyVault.hasKey()).toBe(true);
    expect(sigBeforeMigrate.aborted).toBe(false);

    // Advance remaining lobby grace past 45s (1350 ticks + margin) -> HOST_MIGRATED wipes vault
    room.stepTicks((RECONNECT_GRACE_LOBBY_SEC - 15) * TICK_RATE + 5);

    expect(sigBeforeMigrate.aborted).toBe(true);
    expect(room.llmKeyVault.hasKey()).toBe(false);
    expect(room.machine.getHostPlayerId()).not.toBe(hostWelcome.playerId);

    const outcomeD = await jobD;
    expect(outcomeD.result.aborted).toBe(true);
    expect(callsByKey.get(SECRET_KEY_2)).toBe(callsKey2BeforeMigrate + 1); // Attempt 2 NEVER billed old key!

    const migrateLlmStatus = await p2Ws.waitFor<LlmStatusMessage>(
      (m) => m.type === 'LLM_STATUS' && m.llmStatus.hasHostKey === false,
      { fromIndex: p2MsgStart },
    );
    expect(migrateLlmStatus.llmStatus.llmMode).toBe('platform_free');
    expect(migrateLlmStatus.notice).toMatch(/wiped/i);

    // -----------------------------------------------------------------------
    // Case E: Exhaustive ZERO-LEAK residue scan across SQLite, WS frames, logs
    // -----------------------------------------------------------------------
    const sqliteRaw = readAllSqliteFilesAsText(temp.dbPath);
    const allWsFrames = [...hostWs.rawFrames, ...p2Ws.rawFrames].join('\n');
    const allLogs = capturedLogs.join('\n');

    for (const secret of [SECRET_KEY_1, SECRET_KEY_2]) {
      expect(sqliteRaw).not.toContain(secret);
      expect(allWsFrames).not.toContain(secret);
      expect(allLogs).not.toContain(secret);
      expect(JSON.stringify(room.llmKeyVault)).not.toContain(secret);
    }

    await p2Ws.close();
  });

  it('never self-heals on upstream 401 or network error and scrubs Gemini header/URL secrets', async () => {
    const SECRET_GEMINI = 'AIzaSy-TestSecret-NeverLeak-12345';
    let fetchCount = 0;
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};

    const adapter = new GeminiFlashAdapter({
      apiKey: SECRET_GEMINI,
      fetchImpl: async (url, init) => {
        fetchCount += 1;
        capturedUrl = url;
        capturedHeaders = (init.headers as Record<string, string>) ?? {};
        return new Response(
          JSON.stringify({ error: { message: `Invalid API key ${SECRET_GEMINI}` } }),
          { status: 401 },
        ) as never;
      },
    });

    const result401 = await compileWish({
      wishText: 'make floor bouncy',
      wisherId: 'p1',
      wishEpoch: 'm1:1',
      provider: adapter,
    });

    // Strictly GA Interactions API with x-goog-api-key header, NEVER ?key= query param or :generateContent
    expect(capturedUrl).toContain('/v1/interactions');
    expect(capturedUrl).not.toContain(':generateContent');
    expect(capturedUrl).not.toContain('?key=');
    expect(capturedUrl).not.toContain(SECRET_GEMINI);
    expect(capturedHeaders['x-goog-api-key']).toBe(SECRET_GEMINI);

    // Upstream 401 NEVER triggers Attempt 2 self-heal and scrubs secret from errors
    expect(fetchCount).toBe(1);
    expect(result401.status).toBe('fallback');
    expect(result401.attempts).toBe(1);
    expect(result401.errors.join(' ')).not.toContain(SECRET_GEMINI);

    // Network error also NEVER triggers self-heal and scrubs secret from error text
    let netCalls = 0;
    const netAdapter = new GeminiFlashAdapter({
      apiKey: SECRET_GEMINI,
      fetchImpl: async () => {
        netCalls += 1;
        throw new Error(
          `ECONNREFUSED https://generativelanguage.googleapis.com?key=${SECRET_GEMINI}`,
        );
      },
    });
    const resultNet = await compileWish({
      wishText: 'make floor icy',
      wisherId: 'p1',
      wishEpoch: 'm1:2',
      provider: netAdapter,
    });
    expect(netCalls).toBe(1);
    expect(resultNet.status).toBe('fallback');
    expect(resultNet.errors.join(' ')).not.toContain(SECRET_GEMINI);

    // Verify ProviderRequestError itself redacts secrets
    const err = new ProviderRequestError({
      kind: 'HTTP_ERROR',
      httpStatus: 401,
      message: `Failed with Bearer ${SECRET_GEMINI} at https://example.com/v1?key=${SECRET_GEMINI}`,
      secretsToRedact: [SECRET_GEMINI],
    });
    expect(err.message).not.toContain(SECRET_GEMINI);
    expect(err.selfHealEligible).toBe(false);
  });

  it('wipes BYOK vault and evicts room on idle GC (60s policy) and on server shutdown', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        idleRoomGcMs: 120,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Room 1: idle eviction test (LEAVE_ROOM -> zero humans -> immediate wipe -> GC after idleRoomGcMs)
    const ws1 = await TestWsClient.connect(bound.wsUrl);
    ws1.send({ type: 'JOIN_ROOM', playerName: 'IdleHost' });
    const w1 = await ws1.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const room1 = server.roomManager.getRoomByCode(w1.roomCode)!;
    room1.setHostLlmConfig({ provider: 'gemini', apiKey: 'sk-idle-wipe-key' });
    const sig1 = room1.llmKeyVault.getAbortSignal();
    expect(room1.llmKeyVault.hasKey()).toBe(true);

    ws1.send({ type: 'LEAVE_ROOM' });
    await waitUntil(() => room1.llmKeyVault.hasKey() === false);
    expect(sig1.aborted).toBe(true);
    expect(room1.isLoopRunning()).toBe(false);

    // Wait for idle eviction timer
    await waitUntil(() => server.roomManager.getRoomByCode(w1.roomCode) === undefined, 2000);
    expect(room1.isDisposed()).toBe(true);
    await ws1.close();

    // Room 2: server shutdown wipes active BYOK vault immediately
    const ws2 = await TestWsClient.connect(bound.wsUrl);
    ws2.send({ type: 'JOIN_ROOM', playerName: 'ShutdownHost' });
    const w2 = await ws2.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const room2 = server.roomManager.getRoomByCode(w2.roomCode)!;
    room2.setHostLlmConfig({ provider: 'gemini', apiKey: 'sk-shutdown-wipe-key' });
    const sig2 = room2.llmKeyVault.getAbortSignal();
    expect(room2.llmKeyVault.hasKey()).toBe(true);

    await server.close();
    activeServers.pop();

    expect(sig2.aborted).toBe(true);
    expect(room2.llmKeyVault.hasKey()).toBe(false);
    expect(room2.isDisposed()).toBe(true);
    await ws2.close();
  });

  it('recomputes hostIp and platformRemainingToday strictly for the new host IP upon host migration', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-mig-ip-key',
        platformDailyCompilesPerIp: 24,
        trustProxyHops: 1,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Seed old host IP with 24/24 exhausted, new host IP with 4/24 used (20 remaining)
    server.quotaManager.seedDailyUsageForTest({ ip: '203.0.113.1', ipUsed: 24, globalUsed: 28 });
    server.quotaManager.seedDailyUsageForTest({ ip: '203.0.113.2', ipUsed: 4, globalUsed: 28 });

    const hostWs = await TestWsClient.connect(bound.wsUrl, {
      'x-forwarded-for': '203.0.113.1',
      'x-forwarded-proto': 'https',
    });
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'OldHost' });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const nextHostWs = await TestWsClient.connect(bound.wsUrl, {
      'x-forwarded-for': '203.0.113.2',
      'x-forwarded-proto': 'https',
    });
    nextHostWs.send({ type: 'JOIN_ROOM', playerName: 'NewHost', roomCode: hostW.roomCode });
    await nextHostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const room = server.roomManager.getRoomByCode(hostW.roomCode)!;
    expect(room.getHostIp()).toBe('203.0.113.1');
    expect(room.getLlmStatusSummary().llmMode).toBe('fallback_only');

    // Old host sets BYOK then leaves -> new host does NOT inherit BYOK and sees 20 remaining for 203.0.113.2!
    room.setHostLlmConfig({ provider: 'gemini', apiKey: 'sk-old-host-ephemeral' });
    expect(room.getLlmStatusSummary().llmMode).toBe('byok');

    const idxBefore = nextHostWs.messages.length;
    hostWs.send({ type: 'LEAVE_ROOM' });

    const migratedStatus = await nextHostWs.waitFor<LlmStatusMessage>(
      (m) => m.type === 'LLM_STATUS' && m.llmStatus.llmMode === 'platform_free',
      { fromIndex: idxBefore },
    );
    expect(room.getHostIp()).toBe('203.0.113.2');
    expect(room.llmKeyVault.hasKey()).toBe(false);
    expect(migratedStatus.llmStatus.hasHostKey).toBe(false);
    expect(migratedStatus.llmStatus.platformRemainingToday).toBe(20);

    await hostWs.close();
    await nextHostWs.close();
  });

  it('blocks disconnected-host BYOK billing across guest-delegated PvE, WISH_PHASE, and beforeAttempt while keeping RAM vault for reconnect resume', async () => {
    const BYOK_SECRET = 'sk-byok-disconnect-guard-776655';
    const callsByKey = new Map<string, number>();

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-pool-key-guard',
        trustProxyHops: 0,
      },
      providerFactory: (cfg) =>
        createMockProvider(async () => {
          callsByKey.set(cfg.apiKey, (callsByKey.get(cfg.apiKey) ?? 0) + 1);
          return {
            httpStatus: 200,
            rawText: JSON.stringify(makeValidModCandidate('host_resume')),
          };
        }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Create a PvE campaign room with Host + Guest
    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { roomCode: string };

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'HostVault', roomCode: created.roomCode });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const guestWs = await TestWsClient.connect(bound.wsUrl);
    guestWs.send({ type: 'JOIN_ROOM', playerName: 'GuestDelegated', roomCode: created.roomCode });
    await guestWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const room = server.roomManager.getRoomByCode(created.roomCode)!;
    room.stopLoop();

    // Configure Host BYOK key & sync world-map progress so crossroads node is unlocked
    room.setHostLlmConfig({ provider: 'gemini', apiKey: BYOK_SECRET });
    expect(room.llmKeyVault.hasKey()).toBe(true);
    expect(room.isHostConnected()).toBe(true);

    hostWs.send({
      type: 'SYNC_CAMPAIGN_PROGRESS',
      completedChapters: ['ch1_crownhold_keep'],
      completedSideQuests: [],
      discoveredSecrets: [],
      schemaVersion: 2,
      partyGold: 250,
      unlockedNodeIds: ['node_ch1_keep', 'node_crossroads_1'],
      completedNodeIds: ['node_ch1_keep'],
    });
    await waitUntil(
      () =>
        room.machine.getRoomStatePayload(room.getLlmStatusSummary()).pveState?.partyGold === 250,
    );

    // Enter PvE campaign -> jump to WORLD_MAP intermission
    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();
    const callsWhileConnected = callsByKey.get(BYOK_SECRET) ?? 0;
    expect(callsWhileConnected).toBeGreaterThanOrEqual(1);

    room.machine.world.phase = 'WORLD_MAP';

    // Capture an authorizer BEFORE host disconnects to verify beforeAttempt(1/2) guard too
    const preDisconnectAuth = server.quotaManager.createCompileAuthorizer({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      getHostIp: () => room.getHostIp(),
      isHostConnected: () => room.isHostConnected(),
      vault: room.llmKeyVault,
    });
    expect(preDisconnectAuth.tier).toBe('byok');
    expect(preDisconnectAuth.fallbackOnly).toBe(false);

    // Host disconnects -> enters 45s intermission grace; vault stays in RAM!
    await hostWs.close();
    await waitUntil(() => !room.isHostConnected());
    expect(room.llmKeyVault.hasKey()).toBe(true);

    // 1. Direct entry check blocks BYOK while host is disconnected
    const disconnectedAuth = server.quotaManager.createCompileAuthorizer({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      getHostIp: () => room.getHostIp(),
      isHostConnected: () => room.isHostConnected(),
      vault: room.llmKeyVault,
    });
    expect(disconnectedAuth.tier).toBe('fallback_only');
    expect(disconnectedAuth.fallbackOnly).toBe(true);
    expect(disconnectedAuth.fallbackReason).toBe('host_disconnected');

    // 2. Pre-created authorizer beforeAttempt(1) & (2) reject when host is now disconnected
    expect(preDisconnectAuth.beforeAttempt?.(1)).toEqual({
      ok: false,
      reason: 'host_disconnected',
    });
    expect(preDisconnectAuth.beforeAttempt?.(2)).toEqual({
      ok: false,
      reason: 'host_disconnected',
    });

    // 3. Guest-delegated PvE ENTER_MAP_NODE + SUBMIT_CROSSROADS_BARGAIN runs cleanly with ZERO BYOK calls!
    guestWs.send({ type: 'ENTER_MAP_NODE', nodeId: 'node_crossroads_1' });
    await waitUntil(() => room.machine.getPhase() === 'PVE_CROSSROADS');
    guestWs.send({
      type: 'SUBMIT_CROSSROADS_BARGAIN',
      customWishText: 'Turn the whole fortress into bouncy jelly!',
    });
    await waitUntil(() => room.machine.world.pve?.crossroads?.status === 'resolved');
    await room.waitForInFlightCompiles();
    expect(room.machine.world.pve?.crossroads?.resolution?.source).toBe('fallback');
    expect(callsByKey.get(BYOK_SECRET)).toBe(callsWhileConnected);

    // 3b. Boss mutator requested while host is disconnected also falls back with ZERO BYOK calls!
    room.machine.world.phase = 'ROUND_ACTIVE';
    room.machine.world.pve!.waveIndex = 1;
    room.machine.world.pve!.pendingEffects.push({
      type: 'PVE_BOSS_MUTATOR_REQUESTED',
      bossId: 'warden_crag',
      bossName: 'Warden Crag',
    });
    room.stepTicks(1);
    await room.waitForInFlightCompiles();
    expect(callsByKey.get(BYOK_SECRET)).toBe(callsWhileConnected);

    // 4. Host reconnects within 45s grace with original reconnectToken -> BYOK resumes seamlessly!
    const reconnectedHostWs = await TestWsClient.connect(bound.wsUrl);
    reconnectedHostWs.send({
      type: 'JOIN_ROOM',
      playerName: 'HostVault',
      roomCode: created.roomCode,
      reconnectToken: hostW.reconnectToken,
    });
    await reconnectedHostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    room.stopLoop();

    expect(room.isHostConnected()).toBe(true);
    expect(room.llmKeyVault.hasKey()).toBe(true);

    const resumedAuth = server.quotaManager.createCompileAuthorizer({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      getHostIp: () => room.getHostIp(),
      isHostConnected: () => room.isHostConnected(),
      vault: room.llmKeyVault,
    });
    expect(resumedAuth.tier).toBe('byok');
    expect(resumedAuth.fallbackOnly).toBe(false);

    const resumedOutcome = await server.compileQueue.enqueueWishCompile({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      round: 9,
      wishEpoch: `${room.machine.getMatchId()}:9`,
      playerId: hostW.playerId,
      wishText: 'Resume host BYOK after reconnect',
      beforeAttempt: resumedAuth.beforeAttempt,
      byokSignal: resumedAuth.byokSignal,
    });
    expect(resumedOutcome.result.status).toBe('compiled');
    expect(callsByKey.get(BYOK_SECRET)).toBe(callsWhileConnected + 1);

    await reconnectedHostWs.close();
    await guestWs.close();
  }, 15_000);
});
