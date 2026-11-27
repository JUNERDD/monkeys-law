import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_ROUND_STOCKS,
  MAP_IDS,
  MAP_PROP_KINDS,
  ServerSnapshotSchema,
  getDefaultFighterForSlot,
  type LlmStatusMessage,
  type RoomStateMessage,
  type RuleEvictedMessage,
  type ServerErrorMessage,
  type SnapshotMessage,
  type WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import {
  TestWsClient,
  VALID_MOD_CODE,
  advanceUntilPhase,
  createMockProvider,
  makeValidModCandidate,
  waitUntil,
} from './testHelpers.js';

// ---------------------------------------------------------------------------
// M4: 6-Client Concurrent WebSocket Integration Suite
// Covers: 6-player join & room full, dash/KO, 15s reconnect grace restore,
// host migration BYOK wipe, <2 combatant guard, mid-match spectator join &
// promotion, 6-slot eviction, late compile wishEpoch discard, Play Again
// fresh matchId, and <=10 active rooms per process hard cap.
// ---------------------------------------------------------------------------

describe('M4: 6-Client Concurrent WebSocket Room Integration', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeClients: TestWsClient[] = [];

  afterEach(async () => {
    while (activeClients.length > 0) {
      await activeClients.pop()!.close();
    }
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
  });

  it('handles 6 concurrent clients, dash/KO, 15s reconnect restore, host migration BYOK wipe, 6-slot eviction, late epoch discard & Play Again', async () => {
    const slowGate: { release: (() => void) | null } = { release: null };
    let slowMode = false;
    let modCounter = 0;

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-m4-key',
      },
      providerFactory: () =>
        createMockProvider(async (_callIdx, signal) => {
          modCounter += 1;
          const idx = modCounter;
          if (slowMode) {
            await new Promise<void>((resolve) => {
              const onAbort = (): void => resolve();
              signal?.addEventListener('abort', onAbort, { once: true });
              slowGate.release = () => {
                signal?.removeEventListener('abort', onAbort);
                resolve();
              };
            });
          }
          return {
            httpStatus: 200,
            rawText: JSON.stringify(makeValidModCandidate(`m4_${idx}`)),
          };
        }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Create room via REST POST /api/rooms
    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ playerName: 'P1' }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { roomCode: string; roomId: string };

    // Connect 6 concurrent WS clients
    const clients: TestWsClient[] = [];
    const welcomes: WelcomeMessage[] = [];
    for (let i = 0; i < 6; i++) {
      const c = await TestWsClient.connect(bound.wsUrl);
      activeClients.push(c);
      clients.push(c);
      c.send({ type: 'JOIN_ROOM', playerName: `Fighter${i + 1}`, roomCode: created.roomCode });
      const w = await c.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
      welcomes.push(w);
    }

    expect(welcomes[0]!.isHost).toBe(true);
    expect(welcomes.slice(1).every((w) => !w.isHost)).toBe(true);

    // 7th client rejected with ROOM_FULL
    const seventh = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(seventh);
    seventh.send({ type: 'JOIN_ROOM', playerName: 'Extra7', roomCode: created.roomCode });
    const fullErr = await seventh.waitFor<ServerErrorMessage>((m) => m.type === 'ERROR');
    expect(fullErr.code).toBe('ROOM_FULL');
    await seventh.close();

    const room = server.roomManager.getRoomByCode(created.roomCode)!;
    room.stopLoop(); // deterministic tick control while keeping real WS fan-out!
    const initialMatchId = room.machine.getMatchId();

    // Configure 2-round match & start match as Host
    clients[0]!.send({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { totalRounds: 2, autoFillBots: false },
    });
    await waitUntil(() => room.machine.getConfig().totalRounds === 2);

    clients[0]!.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');

    // Advance 3s ROUND_INTRO -> ROUND_ACTIVE
    room.stepTicks(3 * 30 + 1);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    // Client 0 jumps and attacks, verify real SNAPSHOT arrives
    const snapStartIdx = clients[0]!.messages.length;
    clients[0]!.send({
      type: 'INPUT',
      seq: 1,
      moveX: 1,
      moveY: 0,
      jump: true,
      attack: true,
      special: false,
      shield: false,
      aimX: 1,
      aimY: 0,
    });
    await new Promise((r) => setTimeout(r, 20));
    room.stepTicks(5);

    const actionSnap = await clients[0]!.waitFor<SnapshotMessage>((m) => m.type === 'SNAPSHOT', {
      fromIndex: snapStartIdx,
    });
    expect(actionSnap.snapshot.players).toHaveLength(6);

    // -----------------------------------------------------------------------
    // 15s reconnect grace & seamless reconnectToken restore for Player 2
    // -----------------------------------------------------------------------
    const p2Id = welcomes[1]!.playerId;
    const p2Token = welcomes[1]!.reconnectToken;
    const p2OriginalColor = room.machine.world.players.find((p) => p.id === p2Id)!.color;
    room.machine.world.players.find((p) => p.id === p2Id)!.score = 7;

    await clients[1]!.close();
    await waitUntil(
      () => room.machine.world.players.find((p) => p.id === p2Id)?.connected === false,
    );
    // Advance 5 seconds (< 15s grace): player still exists on island!
    room.stepTicks(5 * 30);
    expect(room.machine.world.players.find((p) => p.id === p2Id)).toBeDefined();

    // Reconnect with reconnectToken -> exact playerId, color, and score restored!
    const p2Reconnected = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(p2Reconnected);
    clients[1] = p2Reconnected;
    p2Reconnected.send({
      type: 'JOIN_ROOM',
      playerName: 'Fighter2',
      roomCode: created.roomCode,
      reconnectToken: p2Token,
    });
    const p2WelcomeAgain = await p2Reconnected.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(p2WelcomeAgain.playerId).toBe(p2Id);
    const restoredP2 = room.machine.world.players.find((p) => p.id === p2Id)!;
    expect(restoredP2.connected).toBe(true);
    expect(restoredP2.color).toBe(p2OriginalColor);
    expect(restoredP2.score).toBe(7);

    // -----------------------------------------------------------------------
    // Host BYOK injection + Host migration BYOK wipe (host leaves -> P2 becomes host)
    // -----------------------------------------------------------------------
    const byokPost = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(created.roomCode)}/llm-config`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${welcomes[0]!.reconnectToken}`,
        },
        body: JSON.stringify({ provider: 'gemini', apiKey: 'sk-m4-host-mig-wipe' }),
      },
    );
    expect(byokPost.status).toBe(200);
    expect(room.llmKeyVault.hasKey()).toBe(true);

    const p2MsgIdx = clients[1]!.messages.length;
    clients[0]!.send({ type: 'LEAVE_ROOM' });
    await waitUntil(() => room.machine.getHostPlayerId() === p2Id);
    expect(room.llmKeyVault.hasKey()).toBe(false);

    const wipeBroadcast = await clients[1]!.waitFor<LlmStatusMessage>(
      (m) => m.type === 'LLM_STATUS' && m.llmStatus.hasHostKey === false,
      { fromIndex: p2MsgIdx },
    );
    expect(wipeBroadcast.notice).toMatch(/wiped/i);

    // -----------------------------------------------------------------------
    // KO scoring: knock player 6 past the right blast zone on their last stock
    // -----------------------------------------------------------------------
    const p6 = room.machine.world.players.find((p) => p.id === welcomes[5]!.playerId)!;
    p6.stocks = 1;
    p6.lastHitBy = p2Id;
    p6.lastHitTick = room.machine.world.matchTick;
    p6.x = room.machine.world.arena.blastZone.right + 60;
    p6.y = 0;
    room.stepTicks(5);
    expect(p6.lifecycle).toBe('ELIMINATED');
    expect(restoredP2.score).toBeGreaterThan(7);

    // Pre-load 6 rules so the upcoming WISH_PHASE triggers 6-slot rolling eviction!
    room.machine.loadDeck({
      schemaVersion: 1,
      deckId: 'va_6slots',
      createdAt: new Date().toISOString(),
      rules: Array.from({ length: 6 }, (_, idx) => ({
        meta: {
          id: `existing_rule_${idx}`,
          title: `Existing Rule ${idx}`,
          monkeyPawNote: 'Pre-existing rule waiting to be evicted in 6-slot rotation!',
          category: 'physics' as const,
          iconEmoji: '🎲',
          fairnessMode: 'symmetric' as const,
        },
        code: VALID_MOD_CODE,
      })),
    });

    // Finish Round 1 -> ROUND_END -> WISH_PHASE
    advanceUntilPhase(room, 'ROUND_END', 4500);
    expect(room.machine.getPhase()).toBe('ROUND_END');
    room.stepTicks(4 * 30 + 2);
    expect(room.machine.getPhase()).toBe('WISH_PHASE');

    const wishEpoch = room.machine.getWishEpoch();
    const wishSlots = room.machine.getWishSlotStatuses();
    expect(wishSlots).toHaveLength(2);

    // Non-wisher votes to evict existing_rule_3
    const wisherIds = new Set(wishSlots.map((s) => s.playerId));
    const voterIdx = welcomes.findIndex((w, idx) => idx > 0 && !wisherIds.has(w.playerId));
    expect(voterIdx).toBeGreaterThan(0);
    clients[voterIdx]!.send({ type: 'VOTE_EVICT', ruleId: 'existing_rule_3' });
    await waitUntil(
      () =>
        room.machine.getActiveRules().find((r) => r.rule.id === 'existing_rule_3')?.evictVotes ===
        1,
    );

    // -----------------------------------------------------------------------
    // Late compile discarded by wishEpoch fencing + 6-slot eviction
    // -----------------------------------------------------------------------
    const evictIdxBefore = clients[1]!.messages.length;
    const wisher0Idx = welcomes.findIndex((w) => w.playerId === wishSlots[0]!.playerId);
    const wisher1Idx = welcomes.findIndex((w) => w.playerId === wishSlots[1]!.playerId);

    // Submit wish 1 normally (fast)
    clients[wisher0Idx]!.send({
      type: 'SUBMIT_WISH',
      text: 'bouncy mega balloons',
      wishEpoch,
    });
    await waitUntil(() => room.machine.getWishSlotStatuses()[0]!.status === 'ready');

    // Submit wish 2 slowly so COMPILING budget expires -> fallback takes slot, then late compile resolves AFTER epoch moved!
    slowMode = true;
    clients[wisher1Idx]!.send({
      type: 'SUBMIT_WISH',
      text: 'ultra slow wish that arrives late',
      wishEpoch,
    });
    await waitUntil(() => room.machine.getPhase() === 'COMPILING');

    // Expire 8s COMPILING budget -> CARD_REVEAL with 6-slot eviction of voted rule!
    room.stepTicks(8 * 30 + 2);
    expect(room.machine.getPhase()).toBe('CARD_REVEAL');

    const evictedMsg = await clients[1]!.waitFor<RuleEvictedMessage>(
      (m) => m.type === 'RULE_EVICTED' && m.ruleId === 'existing_rule_3',
      { fromIndex: evictIdxBefore },
    );
    expect(evictedMsg.reason).toBe('slot_limit');
    expect(room.machine.getActiveRules()).toHaveLength(6);

    // Release slow compile AFTER phase moved to CARD_REVEAL -> discarded by epoch/phase fence!
    const ruleIdsBeforeLate = room.machine.getActiveRules().map((r) => r.rule.id);
    slowGate.release?.();
    await room.waitForInFlightCompiles();
    expect(room.machine.getActiveRules().map((r) => r.rule.id)).toEqual(ruleIdsBeforeLate);

    // Finish Round 2 -> MATCH_AWARDS -> PLAY_AGAIN refreshes matchId
    advanceUntilPhase(room, 'MATCH_AWARDS', 4500);
    expect(room.machine.getPhase()).toBe('MATCH_AWARDS');

    const newHostIdx = welcomes.findIndex((w) => w.playerId === room.machine.getHostPlayerId());
    clients[newHostIdx]!.send({ type: 'PLAY_AGAIN', mode: 'replay' });
    await waitUntil(() => room.machine.getPhase() === 'LOBBY_WARMUP');
    expect(room.machine.getMatchId()).not.toBe(initialMatchId);
  }, 15_000);

  it('handles mid-match spectator join & promotion, <2 combatant guard, and <=10 active room cap', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
      maxRoomCreatesPerIpPerMinute: 20,
      maxPendingUnjoinedRoomsPerIp: 20,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Room 1: 2 humans, autoFillBots=false
    const c1 = await TestWsClient.connect(bound.wsUrl);
    const c2 = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(c1, c2);

    c1.send({ type: 'JOIN_ROOM', playerName: 'Alpha' });
    const w1 = await c1.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    c2.send({ type: 'JOIN_ROOM', playerName: 'Beta', roomCode: w1.roomCode });
    await c2.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const room = server.roomManager.getRoomByCode(w1.roomCode)!;
    room.stopLoop();

    c1.send({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { autoFillBots: false, totalRounds: 3, chaosBotEnabled: false },
    });
    await waitUntil(() => room.machine.getConfig().autoFillBots === false);

    c1.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');

    // Client 3 joins mid-match -> enters SPECTATOR_QUEUED
    const c3 = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(c3);
    c3.send({ type: 'JOIN_ROOM', playerName: 'SpectatorGamma', roomCode: w1.roomCode });
    const w3 = await c3.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const stateMid = await c3.waitFor<RoomStateMessage>((m) => m.type === 'ROOM_STATE');
    expect(stateMid.state.players.find((p) => p.id === w3.playerId)?.lifecycle).toBe(
      'SPECTATOR_QUEUED',
    );

    // Advance Round 1 -> Round 2 ROUND_INTRO -> spectator auto-promoted to ALIVE!
    advanceUntilPhase(room, 'WISH_PHASE', 4500);
    room.stepTicks(25 * 30 + 2); // AFK skip -> ROUND_INTRO (Round 2)
    expect(room.machine.getPhase()).toBe('ROUND_INTRO');
    expect(room.machine.world.players.find((p) => p.id === w3.playerId)?.lifecycle).toBe('ALIVE');

    // <2 combatant guard: c2 and c3 leave mid-round -> only 1 human remains with autoFillBots=false -> next transition goes straight to MATCH_AWARDS!
    c2.send({ type: 'LEAVE_ROOM' });
    c3.send({ type: 'LEAVE_ROOM' });
    await waitUntil(() => room.machine.world.players.length === 1);

    room.stepTicks(3 * 30 + 2); // ROUND_ACTIVE
    room.stepTicks(4 * 30 + 2); // <=1 alive + 2s KO beat -> ROUND_END
    expect(room.machine.getPhase()).toBe('ROUND_END');
    room.stepTicks(4 * 30 + 2); // WISH_PHASE
    room.stepTicks(25 * 30 + 2); // Attempts ROUND_INTRO -> <2 combatants -> MATCH_AWARDS!
    expect(room.machine.getPhase()).toBe('MATCH_AWARDS');

    // <= 10 active rooms per process cap (Room 1 is already active, create 9 more = 10 total)
    for (let i = 0; i < 9; i++) {
      const res = await fetch(`${bound.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      expect(res.status).toBe(201);
    }
    expect(server.roomManager.getRoomCount()).toBe(10);

    // 11th room MUST fail with 503 ROOM_LIMIT_REACHED
    const eleventh = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(eleventh.status).toBe(503);
    const errBody = (await eleventh.json()) as { error: { code: string } };
    expect(errBody.error.code).toBe('ROOM_LIMIT_REACHED');

    // Health endpoint & unknown /api/* JSON 404 (never hijacked by SPA fallback)
    const healthRes = await fetch(`${bound.baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean; rooms: number; maxRooms: number };
    expect(healthJson).toEqual({ ok: true, rooms: 10, maxRooms: 10 });

    const unknownApi = await fetch(`${bound.baseUrl}/api/nonexistent`);
    expect(unknownApi.status).toBe(404);
    expect(unknownApi.headers.get('content-type')).toContain('application/json');
  });

  it('supports arena SELECT_FIGHTER, JOIN_ROOM fighterId, stocks config, legacy mapId normalization, and 4-button INPUT', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. POST /api/rooms rejects out-of-range stocks (0 or 6) and bogus mapId with HTTP 400
    const badStocksLow = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stocks: 0 }),
    });
    expect(badStocksLow.status).toBe(400);

    const badStocksHigh = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stocks: 6 }),
    });
    expect(badStocksHigh.status).toBe(400);

    const bogusMapHttp = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mapId: 'bogus_map' }),
    });
    expect(bogusMapHttp.status).toBe(400);

    // 2. POST /api/rooms normalizes legacy mapId ('porcelain_court' -> 'crownhold_keep') and applies stocks=4
    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mapId: 'porcelain_court', stocks: 4 }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { roomCode: string; roomId: string };
    const room = server.roomManager.getRoomByCode(created.roomCode)!;
    room.stopLoop();
    expect(room.machine.getConfig().mapId).toBe('crownhold_keep');
    expect(room.machine.getConfig().stocks).toBe(4);

    // 3. Default room creation without stocks uses DEFAULT_ROUND_STOCKS (3) and normalizes 'glacier_rink' -> 'sky_citadel'
    const defaultRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mapId: 'glacier_rink' }),
    });
    expect(defaultRes.status).toBe(201);
    const defaultCreated = (await defaultRes.json()) as { roomCode: string; roomId: string };
    const defaultRoom = server.roomManager.getRoomByCode(defaultCreated.roomCode)!;
    expect(defaultRoom.machine.getConfig().mapId).toBe('sky_citadel');
    expect(defaultRoom.machine.getConfig().stocks).toBe(DEFAULT_ROUND_STOCKS);

    // 4. JOIN_ROOM with explicit fighterId='aubergoliath'; 2nd player omits fighterId -> getDefaultFighterForSlot(1)
    const ws1 = await TestWsClient.connect(bound.wsUrl);
    const ws2 = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(ws1, ws2);

    ws1.send({
      type: 'JOIN_ROOM',
      playerName: 'HeavyHost',
      roomCode: created.roomCode,
      fighterId: 'aubergoliath',
    });
    const w1 = await ws1.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const st1 = await ws1.waitFor<RoomStateMessage>((m) => m.type === 'ROOM_STATE');
    expect(st1.state.players.find((p) => p.id === w1.playerId)?.fighterId).toBe('aubergoliath');

    ws2.send({
      type: 'JOIN_ROOM',
      playerName: 'AutoSlotTwo',
      roomCode: created.roomCode,
    });
    const w2 = await ws2.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const st2 = await ws2.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.players.length === 2,
    );
    expect(st2.state.players.find((p) => p.id === w2.playerId)?.fighterId).toBe(
      getDefaultFighterForSlot(1),
    );

    // 5. SELECT_FIGHTER updates fighter in lobby and broadcasts updated ROOM_STATE + SNAPSHOT
    const ws1StateIdx = ws1.messages.length;
    ws2.send({ type: 'SELECT_FIGHTER', fighterId: 'peachy' });
    const updatedLobbyState = await ws1.waitFor<RoomStateMessage>(
      (m) =>
        m.type === 'ROOM_STATE' &&
        m.state.players.find((p) => p.id === w2.playerId)?.fighterId === 'peachy',
      { fromIndex: ws1StateIdx },
    );
    expect(updatedLobbyState.state.players.find((p) => p.id === w2.playerId)?.fighterId).toBe(
      'peachy',
    );
    const fighterSnap = await ws1.waitFor<SnapshotMessage>(
      (m) =>
        m.type === 'SNAPSHOT' &&
        m.snapshot.players.find((p) => p.id === w2.playerId)?.fighterId === 'peachy',
      { fromIndex: ws1StateIdx },
    );
    expect(fighterSnap.snapshot.players.find((p) => p.id === w2.playerId)?.stocks).toBe(4);

    // 6. UPDATE_ROOM_CONFIG rejects bogus mapId, supports stocks (1..5), and normalizes legacy mapId ('obsidian_foundry' -> 'magma_foundry')
    const bogusCfgIdx = ws1.messages.length;
    ws1.ws.send(
      JSON.stringify({
        type: 'UPDATE_ROOM_CONFIG',
        patch: { mapId: 'bogus_map' },
      }),
    );
    const bogusMapWsErr = await ws1.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'INVALID_MESSAGE',
      { fromIndex: bogusCfgIdx },
    );
    expect(bogusMapWsErr.code).toBe('INVALID_MESSAGE');

    const cfgIdx = ws1.messages.length;
    ws1.ws.send(
      JSON.stringify({
        type: 'UPDATE_ROOM_CONFIG',
        patch: { stocks: 2, mapId: 'obsidian_foundry', autoFillBots: false },
      }),
    );
    const updatedCfgState = await ws1.waitFor<RoomStateMessage>(
      (m) =>
        m.type === 'ROOM_STATE' &&
        m.state.config.mapId === 'magma_foundry' &&
        m.state.config.stocks === 2,
      { fromIndex: cfgIdx },
    );
    expect(updatedCfgState.state.config.mapId).toBe('magma_foundry');
    expect(updatedCfgState.state.config.stocks).toBe(2);

    const magmaSnap = await ws1.waitFor<SnapshotMessage>(
      (m) => m.type === 'SNAPSHOT' && m.snapshot.arena.mapId === 'magma_foundry',
      { fromIndex: cfgIdx },
    );
    expect(magmaSnap.snapshot.arena.lavaY).not.toBeNull();
    expect(magmaSnap.snapshot.players.every((p) => p.stocks === 2)).toBe(true);

    // 7. Start match -> SELECT_FIGHTER rejected with INVALID_PHASE during active match
    ws1.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    const errIdx = ws2.messages.length;
    ws2.send({ type: 'SELECT_FIGHTER', fighterId: 'gilded' });
    const phaseErr = await ws2.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'INVALID_PHASE',
      { fromIndex: errIdx },
    );
    expect(phaseErr.code).toBe('INVALID_PHASE');
    expect(room.machine.world.players.find((p) => p.id === w2.playerId)?.fighterId).toBe('peachy');

    // 7b. Mid-match disconnect & JOIN_ROOM reconnect with reconnectToken preserves selected fighterId ('peachy')
    //     and cannot mutate fighterId even if a different fighterId is supplied in JOIN_ROOM!
    await ws2.close();
    await waitUntil(
      () => room.machine.world.players.find((p) => p.id === w2.playerId)?.connected === false,
    );
    const ws2Reconnected = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(ws2Reconnected);
    ws2Reconnected.send({
      type: 'JOIN_ROOM',
      playerName: 'AutoSlotTwo',
      roomCode: created.roomCode,
      reconnectToken: w2.reconnectToken,
      fighterId: 'gilded',
    });
    const w2Again = await ws2Reconnected.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(w2Again.playerId).toBe(w2.playerId);
    const reconState = await ws2Reconnected.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE',
    );
    expect(reconState.state.players.find((p) => p.id === w2.playerId)?.fighterId).toBe('peachy');
    expect(room.machine.world.players.find((p) => p.id === w2.playerId)?.fighterId).toBe('peachy');

    const reconErrIdx = ws2Reconnected.messages.length;
    ws2Reconnected.send({ type: 'SELECT_FIGHTER', fighterId: 'zestlock' });
    const reconPhaseErr = await ws2Reconnected.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'INVALID_PHASE',
      { fromIndex: reconErrIdx },
    );
    expect(reconPhaseErr.code).toBe('INVALID_PHASE');
    expect(room.machine.world.players.find((p) => p.id === w2.playerId)?.fighterId).toBe('peachy');

    // 8. Arena 4-button INPUT (jump: true) launches fighter upward (vy < 0)
    const p1Before = room.machine.world.players.find((p) => p.id === w1.playerId)!;
    expect(p1Before.grounded).toBe(true);
    ws1.send({
      type: 'INPUT',
      seq: 1,
      moveX: 0.5,
      moveY: 0,
      jump: true,
      attack: false,
      special: false,
      shield: false,
    });
    await new Promise((r) => setTimeout(r, 20));
    const jumpSnap = room.stepOneTick()!;
    const p1After = jumpSnap.players.find((p) => p.id === w1.playerId)!;
    expect(p1After.vy).toBeLessThan(0);
    expect(p1After.grounded).toBe(false);
  });

  it('broadcasts valid mega-stage SNAPSHOTs with >=20 platforms, destructibility fields, and interactive props on all 8 stages', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'StageInspector' });
    const welcome = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const room = server.roomManager.getRoomByCode(welcome.roomCode)!;
    room.stopLoop();

    const allowedPropKinds = new Set<string>(MAP_PROP_KINDS);
    const observedPropKindsAcrossStages = new Set<string>();
    let configUpdatesSent = 0;

    for (const mapId of MAP_IDS) {
      const fromIndex = hostWs.messages.length;
      if (room.machine.getConfig().mapId !== mapId) {
        // Respect UPDATE_ROOM_CONFIG token bucket (burst 4, refill 5/s) when cycling all 8 maps
        if (configUpdatesSent >= 3) {
          await new Promise((r) => setTimeout(r, 220));
        }
        configUpdatesSent += 1;
        hostWs.send({
          type: 'UPDATE_ROOM_CONFIG',
          patch: { mapId },
        });
      } else {
        room.stepOneTick();
      }

      const snapMsg = await hostWs.waitFor<SnapshotMessage>(
        (m) => m.type === 'SNAPSHOT' && m.snapshot.arena.mapId === mapId,
        { fromIndex },
      );

      // Must pass strict ServerSnapshotSchema validation over the wire
      const validated = ServerSnapshotSchema.safeParse(snapMsg.snapshot);
      expect(validated.success).toBe(true);

      const { arena } = snapMsg.snapshot;
      expect(arena.blastZone.right - arena.blastZone.left).toBeGreaterThanOrEqual(4000);
      expect(arena.blastZone.bottom - arena.blastZone.top).toBeGreaterThanOrEqual(2100);
      expect(arena.platforms.length).toBeGreaterThanOrEqual(20);

      // Every mega-stage has destructible scenery with hp/maxHp/material metadata
      const destructiblePlatforms = arena.platforms.filter((p) => p.destructible === true);
      expect(destructiblePlatforms.length).toBeGreaterThanOrEqual(3);
      for (const dp of destructiblePlatforms) {
        expect(dp.hp).toBeGreaterThan(0);
        expect(dp.maxHp).toBeGreaterThan(0);
        expect(dp.material).toBeDefined();
      }

      // Every mega-stage broadcasts live interactive destructible props
      expect(arena.props.length).toBeGreaterThanOrEqual(8);
      for (const prop of arena.props) {
        expect(allowedPropKinds.has(prop.kind)).toBe(true);
        expect(prop.hp).toBeGreaterThan(0);
        expect(prop.maxHp).toBeGreaterThanOrEqual(prop.hp);
        observedPropKindsAcrossStages.add(prop.kind);
      }
    }

    // All 4 PvP stage prop kinds (crate, barrel, pillar, crystal) appear across the 8 PvP stages
    // (PvE belt-scroll props — treasure_chest, castle_gate, catapult — spawn only in PvE belt-scroll stages)
    for (const kind of ['crate', 'barrel', 'pillar', 'crystal'] as const) {
      expect(observedPropKindsAcrossStages.has(kind)).toBe(true);
    }
  });

  it('forwards downSkill, ultimate, and throwItem InputFrame fields, propagates bilingual RULE_EVICTED fields, and serves static weapon/event/zh-audio paths', async () => {
    const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-static-'));
    try {
      fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>Vibe</title>');
      fs.mkdirSync(path.join(staticDir, 'art', 'weapons'), { recursive: true });
      fs.mkdirSync(path.join(staticDir, 'art', 'events'), { recursive: true });
      fs.mkdirSync(path.join(staticDir, 'audio', 'announcer', 'zh'), { recursive: true });
      fs.writeFileSync(
        path.join(staticDir, 'art', 'weapons', 'katana.png'),
        Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      );
      fs.writeFileSync(
        path.join(staticDir, 'art', 'events', 'meteor_shower.png'),
        Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      );
      fs.writeFileSync(
        path.join(staticDir, 'audio', 'announcer', 'zh', 'ultimate.mp3'),
        Buffer.from('ID3'),
      );

      const server = createMonkeysLawServer({
        config: { port: 0, decksDbPath: ':memory:', staticWebDir: staticDir },
      });
      activeServers.push(server);
      const bound = await server.listen(0);

      // 1. Verify static asset serving for new art/weapons, art/events, and audio/announcer/zh paths
      const weaponRes = await fetch(`${bound.baseUrl}/art/weapons/katana.png`);
      expect(weaponRes.status).toBe(200);
      expect(weaponRes.headers.get('content-type')).toBe('image/png');

      const eventRes = await fetch(`${bound.baseUrl}/art/events/meteor_shower.png`);
      expect(eventRes.status).toBe(200);
      expect(eventRes.headers.get('content-type')).toBe('image/png');

      const zhAudioRes = await fetch(`${bound.baseUrl}/audio/announcer/zh/ultimate.mp3`);
      expect(zhAudioRes.status).toBe(200);
      expect(zhAudioRes.headers.get('content-type')).toBe('audio/mpeg');

      // 2. Connect host + rival, start match, and test downSkill, throwItem, and ultimate InputFrame forwarding
      const hostWs = await TestWsClient.connect(bound.wsUrl);
      const p2Ws = await TestWsClient.connect(bound.wsUrl);
      activeClients.push(hostWs, p2Ws);

      hostWs.send({ type: 'JOIN_ROOM', playerName: 'SkillTester', fighterId: 'bramble' });
      const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
      p2Ws.send({
        type: 'JOIN_ROOM',
        playerName: 'RivalTester',
        roomCode: hostW.roomCode,
        fighterId: 'peachy',
      });
      await p2Ws.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

      const room = server.roomManager.getRoomByCode(hostW.roomCode)!;
      room.stopLoop();

      hostWs.send({
        type: 'UPDATE_ROOM_CONFIG',
        patch: { totalRounds: 2, autoFillBots: false, chaosBotEnabled: false },
      });
      await waitUntil(() => room.machine.getConfig().totalRounds === 2);

      hostWs.send({ type: 'START_MATCH' });
      await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
      room.stepTicks(3 * 30 + 2);
      expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

      const hostPlayer = room.machine.world.players.find((p) => p.id === hostW.playerId)!;

      // 2a. Dedicated downSkill -> triggers down_special!
      hostWs.send({
        type: 'INPUT',
        seq: 1,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
        downSkill: true,
        ultimate: false,
        throwItem: false,
      });
      await new Promise((r) => setTimeout(r, 20));
      const downSkillSnap = room.stepOneTick()!;
      expect(downSkillSnap.players.find((p) => p.id === hostW.playerId)?.actionState).toBe(
        'down_special',
      );

      // Finish down_special recovery cleanly
      room.stepTicks(30);

      // 2b. throwItem -> throws held katana as a thrown_weapon projectile!
      hostPlayer.heldItem = 'katana';
      hostPlayer.heldItemUses = 4;
      hostPlayer.heldItemMaxUses = 6;
      hostWs.send({
        type: 'INPUT',
        seq: 2,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
        downSkill: false,
        ultimate: false,
        throwItem: true,
      });
      await new Promise((r) => setTimeout(r, 20));
      const throwSnap = room.stepOneTick()!;
      expect(throwSnap.players.find((p) => p.id === hostW.playerId)?.heldItem).toBeNull();
      expect(throwSnap.entities.some((e) => e.visualKind === 'thrown_weapon')).toBe(true);

      // Finish throw recovery cleanly
      room.stepTicks(15);

      // 2c. ultimate -> triggers fighter Ultimate when ultimateCharge === 100!
      hostPlayer.ultimateCharge = 100;
      hostWs.send({
        type: 'INPUT',
        seq: 3,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
        downSkill: false,
        ultimate: true,
        throwItem: false,
      });
      await new Promise((r) => setTimeout(r, 20));
      const ultSnap = room.stepOneTick()!;
      expect(ultSnap.players.find((p) => p.id === hostW.playerId)?.actionState).toBe('ultimate');

      // 3. Bilingual RULE_EVICTED broadcast propagates titleZh & monkeyPawNoteZh
      room.machine.loadDeck({
        schemaVersion: 1,
        deckId: 'va_bilingual_evict',
        createdAt: new Date().toISOString(),
        rules: Array.from({ length: 6 }, (_, idx) => ({
          meta: {
            id: `zh_rule_${idx}`,
            title: `Bilingual Rule ${idx}`,
            titleZh: `双语规则 ${idx}`,
            monkeyPawNote: 'A bilingual rule waiting for 6-slot eviction!',
            monkeyPawNoteZh: `等待第 ${idx} 号槽位淘汰的中文猴爪说明！`,
            category: 'physics' as const,
            iconEmoji: '🎲',
            fairnessMode: 'symmetric' as const,
          },
          code: VALID_MOD_CODE,
        })),
      });

      advanceUntilPhase(room, 'WISH_PHASE', 4500);
      const evictStartIdx = hostWs.messages.length;
      const wishEpoch = room.machine.getWishEpoch();
      const wishSlots = room.machine.getWishSlotStatuses();
      // Submit wishes via both sockets (fallback_only mode resolves synchronously/fast)
      for (const slot of wishSlots) {
        const ws = slot.playerId === hostW.playerId ? hostWs : p2Ws;
        ws.send({ type: 'SUBMIT_WISH', text: 'make everyone bounce high', wishEpoch });
      }
      await waitUntil(() => room.machine.getPhase() === 'CARD_REVEAL');

      const evictedMsg = await hostWs.waitFor<RuleEvictedMessage>(
        (m) => m.type === 'RULE_EVICTED' && m.ruleId.startsWith('zh_rule_'),
        { fromIndex: evictStartIdx },
      );
      expect(evictedMsg.titleZh).toMatch(/^双语规则 \d+$/);
      expect(evictedMsg.monkeyPawNoteZh).toContain('中文猴爪说明');
    } finally {
      fs.rmSync(staticDir, { recursive: true, force: true });
    }
  });
});
