import type {
  CreateDeckResponse,
  DeckPreview,
  RoomStateMessage,
  RuleRevealMessage,
  WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { HourlyBucketTracker } from '../api/deck/deckValidation.js';
import { DeckStore } from '../api/deckStore.js';
import { openSharedSqliteDb } from '../api/sqliteDb.js';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import {
  TestWsClient,
  VALID_MOD_CODE,
  advanceUntilPhase,
  createMockProvider,
  createTempDbPath,
  makeValidModCandidate,
  readAllSqliteFilesAsText,
  removeTempDir,
  waitUntil,
} from './testHelpers.js';

// ---------------------------------------------------------------------------
// M5: Playable Rule Deck E2E Sharing, Zero JS/Key Leak, compileWorker
// staticGate Re-Check, Round 1 Activation, Pure Deck Replay & LRU Eviction
// ---------------------------------------------------------------------------

describe('M5: Playable Rule Deck Share Loop & LRU Persistence E2E', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeClients: TestWsClient[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (activeClients.length > 0) {
      await activeClients.pop()!.close();
    }
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
    while (tempDirs.length > 0) {
      removeTempDir(tempDirs.pop()!);
    }
  });

  it('snapshots active mods with BYOK active, rejects client JS upload, strips JS/keys, re-checks staticGate in Worker & runs Round 1 + Pure Deck Replay', async () => {
    const temp = createTempDbPath('m5-e2e');
    tempDirs.push(temp.dir);

    const BYOK_SECRET = 'sk-e2e-byok-secret-zero-persist-999';

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        trustProxyHops: 0,
      },
      providerFactory: () =>
        createMockProvider(async () => ({
          httpStatus: 200,
          rawText: JSON.stringify(makeValidModCandidate('e2e')),
        })),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. Play a real 2-round match with BYOK active so activeRules gets populated by compiled mods
    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'DeckMaker' });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const room1 = server.roomManager.getRoomByCode(hostW.roomCode)!;
    room1.stopLoop();

    // Activate host BYOK key
    const byokRes = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostW.roomCode)}/llm-config`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${hostW.reconnectToken}`,
        },
        body: JSON.stringify({ provider: 'gemini', apiKey: BYOK_SECRET }),
      },
    );
    expect(byokRes.status).toBe(200);

    hostWs.send({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { totalRounds: 2, autoFillBots: true, chaosBotEnabled: false },
    });
    await waitUntil(() => room1.machine.getConfig().totalRounds === 2);

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room1.machine.getPhase() === 'ROUND_INTRO');

    // Round 1 -> WISH_PHASE
    advanceUntilPhase(room1, 'WISH_PHASE', 4500);
    expect(room1.machine.getPhase()).toBe('WISH_PHASE');

    hostWs.send({
      type: 'SUBMIT_WISH',
      text: 'everyone bounces like rubber balls',
      wishEpoch: room1.machine.getWishEpoch(),
    });
    await waitUntil(() => room1.machine.getPhase() === 'CARD_REVEAL');

    // Finish Round 2 -> MATCH_AWARDS
    advanceUntilPhase(room1, 'MATCH_AWARDS', 4500);
    expect(room1.machine.getPhase()).toBe('MATCH_AWARDS');
    expect(room1.machine.getActiveRules().length).toBeGreaterThanOrEqual(1);

    const finishedMatchId = room1.machine.getMatchId();

    // 2. Reject client raw JS / arbitrary rule upload on POST /api/decks!
    const rejectRawJs = await fetch(`${bound.baseUrl}/api/decks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roomId: room1.roomId,
        matchId: finishedMatchId,
        code: 'exports.onTick = () => {};',
      }),
    });
    expect(rejectRawJs.status).toBe(400);

    // 3. Valid POST /api/decks { roomId, matchId }
    const saveRes = await fetch(`${bound.baseUrl}/api/decks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roomId: room1.roomId, matchId: finishedMatchId }),
    });
    expect(saveRes.status).toBe(201);
    const createdDeck = (await saveRes.json()) as CreateDeckResponse;
    expect(createdDeck.deckId).toMatch(/^ml_/);
    expect(createdDeck.sharePath).toBe(`/?deck=${createdDeck.deckId}`);
    expect(createdDeck.preview.rules.length).toBeGreaterThanOrEqual(1);

    // 4. Verify SQLite file bytes contain ZERO BYOK secret AND GET /api/decks/:id contains ZERO raw JS / ZERO key
    const sqliteRaw = readAllSqliteFilesAsText(temp.dbPath);
    expect(sqliteRaw).not.toContain(BYOK_SECRET);

    const getRes = await fetch(
      `${bound.baseUrl}/api/decks/${encodeURIComponent(createdDeck.deckId)}`,
    );
    expect(getRes.status).toBe(200);
    const getText = await getRes.text();
    expect(getText).not.toContain(BYOK_SECRET);
    expect(getText).not.toContain('exports.onRoundStart');
    expect(getText).not.toContain('"code"');
    const getBody = JSON.parse(getText) as { preview: DeckPreview };
    expect(getBody.preview.deckId).toBe(createdDeck.deckId);

    // 5. Open a brand-new room with deckId -> verifies compileWorker staticGate re-check + Round 1 activation + pureDeckReplay!
    const checksBefore = server.roomManager.getTotalDeckStaticGateChecks();
    const deckRoomRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deckId: createdDeck.deckId }),
    });
    expect(deckRoomRes.status).toBe(201);
    const deckRoomInfo = (await deckRoomRes.json()) as { roomCode: string; roomId: string };
    expect(server.roomManager.getTotalDeckStaticGateChecks()).toBeGreaterThan(checksBefore);

    const playerWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(playerWs);
    playerWs.send({
      type: 'JOIN_ROOM',
      playerName: 'DeckReplayer',
      roomCode: deckRoomInfo.roomCode,
    });
    await playerWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const stateMsg = await playerWs.waitFor<RoomStateMessage>((m) => m.type === 'ROOM_STATE');
    expect(stateMsg.state.activeRules.length).toBeGreaterThanOrEqual(1);
    expect(stateMsg.state.loadedDeck?.deckId).toBe(createdDeck.deckId);

    const room2 = server.roomManager.getRoomByCode(deckRoomInfo.roomCode)!;
    room2.stopLoop();

    // Enable pureDeckReplay and start match
    playerWs.send({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { totalRounds: 2, pureDeckReplay: true, autoFillBots: true },
    });
    await waitUntil(() => room2.machine.getConfig().pureDeckReplay === true);

    playerWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room2.machine.getPhase() === 'ROUND_INTRO');

    // Enter Round 1 ROUND_ACTIVE -> Mod executes immediately in Round 1 (bounciness boosted to 1.6!)
    room2.stepTicks(3 * 30 + 2);
    expect(room2.machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(room2.machine.world.round).toBe(1);
    expect(room2.machine.world.players[0]!.mods.bounciness).toBeCloseTo(1.6, 2);

    // Finish Round 1 -> pureDeckReplay skips WISH_PHASE directly to Round 2 ROUND_INTRO!
    advanceUntilPhase(room2, 'ROUND_END', 4500);
    expect(room2.machine.getPhase()).toBe('ROUND_END');
    advanceUntilPhase(room2, 'ROUND_INTRO', 300);
    expect(room2.machine.getPhase()).toBe('ROUND_INTRO');
    expect(room2.machine.world.round).toBe(2);

    // 6. Verify staticGate catches a tampered unsafe rule in SQLite on deck load
    server.db.prepare('UPDATE decks SET snapshot_json = ? WHERE deck_id = ?').run(
      JSON.stringify({
        schemaVersion: 1,
        deckId: createdDeck.deckId,
        createdAt: new Date().toISOString(),
        rules: [
          {
            meta: createdDeck.preview.rules[0]!,
            code: 'exports.onTick = function () { return eval("1+1"); };',
          },
        ],
      }),
      createdDeck.deckId,
    );

    const tamperedRoomRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deckId: createdDeck.deckId }),
    });
    expect(tamperedRoomRes.status).toBe(400);
    const tamperedErr = (await tamperedRoomRes.json()) as { error: { code: string } };
    expect(tamperedErr.error.code).toBe('INVALID_DECK');
  }, 15_000);

  it('expires individual deck-creation hits at the window boundary across buckets', () => {
    const tracker = new HourlyBucketTracker();
    tracker.recordHit('room-a', 10);
    tracker.recordHit('room-a', 20);
    tracker.recordHit('room-b', 30);
    tracker.pruneStale(9);
    expect(tracker.isUnderLimit('room-a', 2)).toBe(false);
    tracker.pruneStale(10);
    expect(tracker.isUnderLimit('room-a', 2)).toBe(true);
    expect(tracker.size).toBe(2);
    tracker.recordHit('room-c', 15);
    tracker.pruneStale(15);
    expect(tracker.isUnderLimit('room-c', 1)).toBe(true);
    tracker.pruneStale(20);
    expect(tracker.isUnderLimit('room-b', 1)).toBe(false);
    expect(tracker.size).toBe(1);
    tracker.pruneStale(30);
    expect(tracker.size).toBe(0);
  });

  it('enforces DeckStore LRU eviction by last_accessed_at', () => {
    const db = openSharedSqliteDb(':memory:');
    try {
      let clockMs = 1_700_000_000_000;
      const store = new DeckStore({
        db,
        maxEntries: 3,
        maxCreatesPerIpPerHour: 100,
        maxCreatesPerRoomPerHour: 100,
        nowMs: () => {
          clockMs += 1000;
          return clockMs;
        },
      });

      const makeEntry = (n: number) => [
        {
          meta: {
            id: `r_${n}`,
            title: `Deck Rule ${n}`,
            monkeyPawNote: 'A hilarious verified rule entry for LRU testing!',
            category: 'physics' as const,
            iconEmoji: '🎲',
            fairnessMode: 'symmetric' as const,
          },
          code: VALID_MOD_CODE,
        },
      ];

      const d1 = store.saveRoomDeck({ roomId: 'r1', matchId: 'm1', entries: makeEntry(1) });
      const d2 = store.saveRoomDeck({ roomId: 'r1', matchId: 'm2', entries: makeEntry(2) });
      const d3 = store.saveRoomDeck({ roomId: 'r1', matchId: 'm3', entries: makeEntry(3) });
      expect(d1.ok && d2.ok && d3.ok).toBe(true);
      if (!d1.ok || !d2.ok || !d3.ok) return;

      // Touch d1 so d2 becomes the Least Recently Used entry
      expect(store.getDeckSnapshot(d1.response.deckId)).not.toBeNull();

      // Insert d4 -> exceeds maxEntries=3 -> d2 must be evicted, while d1, d3, d4 survive!
      const d4 = store.saveRoomDeck({ roomId: 'r1', matchId: 'm4', entries: makeEntry(4) });
      expect(d4.ok).toBe(true);
      if (!d4.ok) return;

      expect(store.count()).toBe(3);
      expect(store.getDeckSnapshot(d2.response.deckId)).toBeNull();
      expect(store.getDeckSnapshot(d1.response.deckId)).not.toBeNull();
      expect(store.getDeckSnapshot(d3.response.deckId)).not.toBeNull();
      expect(store.getDeckSnapshot(d4.response.deckId)).not.toBeNull();
    } finally {
      db.close();
    }
  });

  it('persists bilingual titleZh/monkeyPawNoteZh through CompileQueue, RULE_REVEAL, ROOM_STATE, and SQLite deck share while loading legacy EN-only SQLite rows', async () => {
    const temp = createTempDbPath('bilingual-deck');
    tempDirs.push(temp.dir);

    const bilingualCandidate = {
      ...makeValidModCandidate('zh'),
      titleZh: '超级弹跳狂欢',
      monkeyPawNoteZh: '每次命中都会溅出金星，全员弹跳倍率直接拉满！',
    };

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        trustProxyHops: 0,
        llmApiKey: 'platform-bilingual-test-key',
      },
      providerFactory: () =>
        createMockProvider(async () => ({
          httpStatus: 200,
          rawText: JSON.stringify(bilingualCandidate),
        })),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'BilingualHost' });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const room = server.roomManager.getRoomByCode(hostW.roomCode)!;
    room.stopLoop();

    hostWs.send({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { totalRounds: 2, autoFillBots: true, chaosBotEnabled: false },
    });
    await waitUntil(() => room.machine.getConfig().totalRounds === 2);

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');

    advanceUntilPhase(room, 'WISH_PHASE', 4500);
    const revealIdx = hostWs.messages.length;
    hostWs.send({
      type: 'SUBMIT_WISH',
      text: 'everyone gets bouncy turbo boots',
      wishEpoch: room.machine.getWishEpoch(),
    });
    await waitUntil(() => room.machine.getPhase() === 'CARD_REVEAL');

    // 1. RULE_REVEAL and ROOM_STATE preserve titleZh & monkeyPawNoteZh from worker verification
    const revealMsg = await hostWs.waitFor<RuleRevealMessage>((m) => m.type === 'RULE_REVEAL', {
      fromIndex: revealIdx,
    });
    expect(revealMsg.cards[0]?.rule.titleZh).toBe(bilingualCandidate.titleZh);
    expect(revealMsg.cards[0]?.rule.monkeyPawNoteZh).toBe(bilingualCandidate.monkeyPawNoteZh);

    const stateMsg = await hostWs.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.activeRules.length >= 1,
      { fromIndex: revealIdx },
    );
    expect(stateMsg.state.activeRules[0]?.rule.titleZh).toBe(bilingualCandidate.titleZh);
    expect(stateMsg.state.activeRules[0]?.rule.monkeyPawNoteZh).toBe(
      bilingualCandidate.monkeyPawNoteZh,
    );

    // 2. Save deck to SQLite -> GET /api/decks/:id preview preserves bilingual fields
    const saveRes = await fetch(`${bound.baseUrl}/api/decks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roomId: room.roomId, matchId: room.machine.getMatchId() }),
    });
    expect(saveRes.status).toBe(201);
    const savedDeck = (await saveRes.json()) as CreateDeckResponse;
    expect(savedDeck.preview.rules[0]?.titleZh).toBe(bilingualCandidate.titleZh);
    expect(savedDeck.preview.rules[0]?.monkeyPawNoteZh).toBe(bilingualCandidate.monkeyPawNoteZh);

    const getRes = await fetch(
      `${bound.baseUrl}/api/decks/${encodeURIComponent(savedDeck.deckId)}`,
    );
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as { preview: DeckPreview };
    expect(getBody.preview.rules[0]?.titleZh).toBe(bilingualCandidate.titleZh);
    expect(getBody.preview.rules[0]?.monkeyPawNoteZh).toBe(bilingualCandidate.monkeyPawNoteZh);

    // 3. Backward compatibility: a legacy SQLite row without titleZh/monkeyPawNoteZh loads cleanly
    const legacyDeckId = 'va_legacy01';
    const legacySnapshot = {
      schemaVersion: 1,
      deckId: legacyDeckId,
      createdAt: new Date().toISOString(),
      rules: [
        {
          meta: {
            id: 'legacy_r1',
            title: 'Legacy Bounce Rule',
            monkeyPawNote: 'Older saved deck row created before bilingual fields existed!',
            category: 'physics',
            iconEmoji: '🎈',
            fairnessMode: 'symmetric',
          },
          code: VALID_MOD_CODE,
        },
      ],
    };
    server.db
      .prepare(
        'INSERT INTO decks (deck_id, schema_version, created_at, last_accessed_at, title, snapshot_json) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        legacyDeckId,
        1,
        legacySnapshot.createdAt,
        Date.now() * 1000,
        null,
        JSON.stringify(legacySnapshot),
      );

    const legacyPreview = server.deckStore.getDeckPreview(legacyDeckId);
    expect(legacyPreview).not.toBeNull();
    expect(legacyPreview?.rules[0]?.title).toBe('Legacy Bounce Rule');
    expect(legacyPreview?.rules[0]?.titleZh).toBeUndefined();

    const legacyRoomRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deckId: legacyDeckId }),
    });
    expect(legacyRoomRes.status).toBe(201);
  }, 15_000);
});
