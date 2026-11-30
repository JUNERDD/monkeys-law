import { readFile } from 'node:fs/promises';
import {
  BOSS_MUTATOR_SYSTEM_PROMPT,
  DEFAULT_GEMINI_MODEL,
  ORACLE_PROPHECY_JSON_SCHEMA,
  STORY_BRIEFING_JSON_SCHEMA,
  type LlmProviderAdapter,
} from '@monkeys-law/compiler';
import { finalizePveEnemyDefeat } from '@monkeys-law/engine';
import {
  MAX_PLAYERS,
  PHASE_DURATIONS,
  RoomStatePayloadSchema,
  ServerSnapshotSchema,
  TICK_RATE,
  getCampaignMission,
  getPveScrollStage,
  getPveSpawnCount,
  isMainChapterId,
  type LlmStatusMessage,
  type RoomStateMessage,
  type RuleRevealMessage,
  type ServerErrorMessage,
  type SnapshotMessage,
  type WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import { RoomInstance } from '../rooms/roomInstance.js';
import {
  TestWsClient,
  VALID_MOD_CODE,
  createTempDbPath,
  makeInvalidModCandidate,
  makeValidModCandidate,
  readAllSqliteFilesAsText,
  removeTempDir,
  waitUntil,
} from './testHelpers.js';

// ---------------------------------------------------------------------------
// Online Co-op PvE Campaign, Story Director, Oracle Prophecy & Boss Mutator
// Integration Test Suite
// ---------------------------------------------------------------------------

function clearPveMissionToPhase(
  room: RoomInstance,
  targetPhase: 'CHAPTER_COMPLETE' | 'CAMPAIGN_VICTORY',
  opts?: { readonly assertUntimed?: boolean },
): { readonly sawGoArrowAdvance: boolean } {
  let sawGoArrowAdvance = false;
  for (let guard = 0; guard < 60 && room.machine.getPhase() !== targetPhase; guard++) {
    const phase = room.machine.getPhase();
    if (phase === 'ROUND_ACTIVE') {
      const pve = room.machine.world.pve;
      const curBeltZone =
        pve && pve.stageStyle === 'belt_scroll' && isMainChapterId(pve.missionId)
          ? getPveScrollStage(pve.missionId).zones[pve.scrollZoneIndex]
          : undefined;
      if (opts?.assertUntimed) {
        expect(room.machine.world.phaseTimeLeftSec).toBe(0);
        if (pve && curBeltZone?.kind !== 'outpost_defense') {
          expect(pve.waveTimeLeftSec).toBeNull();
        }
      }
      if (pve && pve.stageStyle === 'belt_scroll' && isMainChapterId(pve.missionId)) {
        const spec = getPveScrollStage(pve.missionId);
        if (!pve.scrollZoneActive) {
          if (pve.scrollBounds?.goArrow) {
            sawGoArrowAdvance = true;
          }
          const nextZone = spec.zones[pve.scrollZoneIndex];
          const hero = room.machine.world.players.find(
            (p) => p.team === 'heroes' && p.lifecycle === 'ALIVE',
          );
          if (nextZone && hero) {
            hero.x = nextZone.triggerX + 30;
            hero.y = spec.beltPlane.groundY - hero.radius;
            hero.z = 0;
          }
          room.stepTicks(3);
          continue;
        }
        const curZone = spec.zones[pve.scrollZoneIndex];
        for (let i = room.machine.world.arena.props.length - 1; i >= 0; i--) {
          const pr = room.machine.world.arena.props[i];
          if (
            pr &&
            (pr.corrupted || pr.kind === 'castle_gate') &&
            (!curZone || (pr.x >= curZone.lockMinX - 80 && pr.x <= curZone.lockMaxX + 120))
          ) {
            room.machine.world.arena.props.splice(i, 1);
          }
        }
        pve.scrollZoneHoldoutRemainingSec = 0;
        pve.scrollZoneTriggeredReinforcements.fill(true);
      } else {
        for (let i = room.machine.world.arena.props.length - 1; i >= 0; i--) {
          if (room.machine.world.arena.props[i]?.corrupted) {
            room.machine.world.arena.props.splice(i, 1);
          }
        }
      }
      if (pve) {
        pve.pendingSpawns.length = 0;
      }
      for (const p of room.machine.world.players) {
        if (p.team === 'enemies' && p.lifecycle === 'ALIVE') {
          p.hp = 0;
          p.lifecycle = 'ELIMINATED';
          p.stocks = 0;
        }
      }
      room.stepTicks(6);
    } else if (phase === 'ROUND_INTRO') {
      room.stepTicks(3 * 30 + 5);
    } else {
      room.stepTicks(10);
    }
  }
  return { sawGoArrowAdvance };
}

describe('Online Co-op PvE Multiplayer & Gemini Story/Boss Director Integration', () => {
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

  it('creates PvE rooms via POST /api/rooms with mission map auto-sync, supports lobby config patching & solo 1P start offline', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. POST /api/rooms with matchMode, difficulty, campaignMissionId (no explicit mapId -> auto-syncs to mission map!)
    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        difficulty: 'hard',
        campaignMissionId: 'ch2_emerald_canopy',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { roomCode: string; roomId: string };
    const room = server.roomManager.getRoomByCode(created.roomCode)!;
    room.stopLoop();

    expect(room.machine.getConfig().matchMode).toBe('pve_campaign');
    expect(room.machine.getConfig().autoFillBots).toBe(false);
    expect(room.machine.getConfig().difficulty).toBe('hard');
    expect(room.machine.getConfig().campaignMissionId).toBe('ch2_emerald_canopy');
    expect(room.machine.getConfig().mapId).toBe('emerald_canopy');
    expect(room.machine.world.arena.mapId).toBe('emerald_canopy');
    expect(room.machine.world.difficulty).toBe('hard');

    // 2. Solo 1P joins and patches difficulty + mission in LOBBY_WARMUP
    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({
      type: 'JOIN_ROOM',
      playerName: 'SoloHero',
      roomCode: created.roomCode,
      fighterId: 'bramble',
    });
    const hostWelcome = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(hostWelcome.isHost).toBe(true);

    const cfgIdx = hostWs.messages.length;
    hostWs.send({
      type: 'UPDATE_ROOM_CONFIG',
      patch: {
        difficulty: 'nightmare',
        campaignMissionId: 'ch4_frostpeak_glacier',
        autoFillBots: false,
      },
    });
    const updatedState = await hostWs.waitFor<RoomStateMessage>(
      (m) =>
        m.type === 'ROOM_STATE' &&
        m.state.config.difficulty === 'nightmare' &&
        m.state.config.campaignMissionId === 'ch4_frostpeak_glacier',
      { fromIndex: cfgIdx },
    );
    expect(updatedState.state.config.mapId).toBe('frostpeak_glacier');
    const updatedSnap = await hostWs.waitFor<SnapshotMessage>(
      (m) => m.type === 'SNAPSHOT' && m.snapshot.arena.mapId === 'frostpeak_glacier',
      { fromIndex: cfgIdx },
    );
    expect(ServerSnapshotSchema.safeParse(updatedSnap.snapshot).success).toBe(true);

    // 3. Solo 1P START_MATCH succeeds (even with autoFillBots=false) and offline Story Director runs cleanly with zero ERRORs
    const startIdx = hostWs.messages.length;
    hostWs.send({ type: 'START_MATCH' });
    const briefingState = await hostWs.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.phase === 'STORY_BRIEFING',
      { fromIndex: startIdx },
    );
    expect(RoomStatePayloadSchema.safeParse(briefingState.state).success).toBe(true);
    expect(briefingState.state.pveState?.missionId).toBe('ch4_frostpeak_glacier');
    expect(briefingState.state.pveState?.difficulty).toBe('nightmare');

    await room.waitForInFlightCompiles();
    expect(room.machine.world.pve?.storySource).toBe('fallback');
    expect(hostWs.messages.some((m) => m.type === 'ERROR')).toBe(false);

    // 4. ADVANCE_STORY -> increments dialogueIndex; SKIP_STORY -> enters ROUND_INTRO -> ROUND_ACTIVE with enemies
    const initialDialogueIdx = room.machine.world.pve?.dialogueIndex ?? 0;
    const advIdx = hostWs.messages.length;
    hostWs.send({ type: 'ADVANCE_STORY' });
    await hostWs.waitFor<RoomStateMessage>(
      (m) =>
        m.type === 'ROOM_STATE' &&
        (m.state.pveState?.dialogueIndex ?? 0) === initialDialogueIdx + 1,
      { fromIndex: advIdx },
    );

    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    const combatSnap = room.stepOneTick()!;
    expect(ServerSnapshotSchema.safeParse(combatSnap).success).toBe(true);
    expect(combatSnap.phaseTimeLeftSec).toBe(0);
    expect(combatSnap.pveState?.objective?.timeLeftSec).toBeUndefined();
    expect(combatSnap.players.some((p) => p.team === 'enemies')).toBe(true);
    expect(combatSnap.players.length).toBeGreaterThan(1);
    const roomStateNow = room.machine.getRoomStatePayload(room.getLlmStatusSummary());
    expect(RoomStatePayloadSchema.safeParse(roomStateNow).success).toBe(true);
    expect(roomStateNow.players).toHaveLength(1);
    expect(roomStateNow.players.length).toBeLessThanOrEqual(MAX_PLAYERS);
  });

  it('streams consecutive sanctuary waves and held combat input to both heroes, then grants the relic once', async () => {
    const server = createMonkeysLawServer({ config: { port: 0, decksDbPath: ':memory:' } });
    activeServers.push(server);
    const { wsUrl } = await server.listen(0);
    const created = await server.roomManager.createRoom({
      matchMode: 'pve_side_quest',
      campaignMissionId: 'sq_sprite_sanctuary',
      difficulty: 'normal',
    });
    if (!created.ok) throw new Error(created.message);
    const { room, roomCode } = created;
    room.stopLoop();
    const peers = [];
    for (const name of ['Host', 'Ally']) {
      const ws = await TestWsClient.connect(wsUrl);
      activeClients.push(ws);
      ws.send({ type: 'JOIN_ROOM', roomCode, playerName: name });
      const welcome = await ws.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
      peers.push({ ws, id: welcome.playerId });
    }
    peers[0]!.ws.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();
    peers[0]!.ws.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(PHASE_DURATIONS.ROUND_INTRO * TICK_RATE);

    const world = room.machine.world;
    const pve = world.pve!;
    const heroes = peers.map(({ id }) => world.players.find((p) => p.id === id)!);
    for (let wave = 1; wave <= 3; wave++) {
      for (const [i, { ws }] of peers.entries()) {
        ws.send({
          type: 'INPUT',
          seq: wave,
          moveX: i === 0 ? 0.5 : -0.5,
          moveY: 0,
          attack: true,
          jump: false,
          special: false,
          shield: false,
        });
      }
      await waitUntil(() => heroes.every((hero) => hero.lastAckSeq === wave));
      // Bring scheduled reinforcements forward so every authored enemy is defeated.
      for (const spawn of pve.pendingSpawns) spawn.delayRemainingSec = 0;
      const before = room.stepOneTick()!;
      expect(before).toMatchObject({ round: wave, phase: 'ROUND_ACTIVE' });
      for (const enemy of world.players.filter((p) => p.team === 'enemies')) {
        finalizePveEnemyDefeat(world, enemy, heroes[0]!, 'hp');
      }
      const boundary = room.stepOneTick()!;
      const round = Math.min(3, wave + 1);
      const phase = wave === 3 ? 'CHAPTER_COMPLETE' : 'ROUND_ACTIVE';
      for (const { ws } of peers) {
        const { snapshot } = await ws.waitFor<SnapshotMessage>(
          (m) =>
            m.type === 'SNAPSHOT' &&
            m.snapshot.tick === boundary.tick &&
            m.snapshot.phase === phase,
        );
        expect(snapshot).toMatchObject({
          round,
          tick: before.tick + 1,
          pveState: { waveIndex: round },
        });
        for (const hero of heroes) {
          const packed = snapshot.players.find((p) => p.id === hero.id)!;
          expect(packed.lastAckSeq).toBe(wave);
          if (wave === 1) {
            const previous = before.players.find((p) => p.id === hero.id)!;
            expect(packed.actionState).toBe(previous.actionState);
            expect(packed.actionTick).toBe(previous.actionTick + 1);
            expect(packed.x).not.toBe(previous.x);
          }
        }
        if (wave < 3) {
          expect(snapshot.players.some((p) => p.team === 'enemies')).toBe(true);
          expect(snapshot.pveState!.activeRelicIds).not.toContain('relic_canopy_grace');
        }
        if (wave === 2) expect(snapshot.players.some((p) => p.role === 'boss')).toBe(true);
        const { state } = await ws.waitFor<RoomStateMessage>(
          (m) => m.type === 'ROOM_STATE' && m.state.round === round && m.state.phase === phase,
        );
        expect(state.pveState?.waveIndex).toBe(round);
      }
      expect(heroes.map((p) => [p.input.moveX, p.input.attack])).toEqual([
        [0.5, true],
        [-0.5, true],
      ]);
    }
    room.stepTicks(5);
    const expectedDefeats = getCampaignMission('sq_sprite_sanctuary')
      .waves.flatMap((wave) => wave.spawns)
      .reduce((count, group) => count + getPveSpawnCount(group, 'normal'), 0);
    expect(pve.enemiesDefeatedTotal).toBe(expectedDefeats);
    expect(pve.activeRelicIds).toEqual(['relic_canopy_grace']);
    expect(pve.completedSideQuests).toEqual(['sq_sprite_sanctuary']);
    expect(
      pve.chronicleEvents.filter((line) => line === `Cleared ${pve.chapterTitle}`),
    ).toHaveLength(1);
  });

  it('enforces host-only auth on all 6 PvE commands, syncs 2-client co-op state, relic picking, next chapter, retry & Play Again', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        difficulty: 'normal',
        campaignMissionId: 'ch1_crownhold_keep',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { roomCode: string; roomId: string };
    const room = server.roomManager.getRoomByCode(created.roomCode)!;
    room.stopLoop();

    // 2 co-op clients join
    const hostWs = await TestWsClient.connect(bound.wsUrl);
    const guestWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs, guestWs);

    hostWs.send({
      type: 'JOIN_ROOM',
      playerName: 'CoopHost',
      roomCode: created.roomCode,
      fighterId: 'bramble',
    });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(hostW.isHost).toBe(true);

    guestWs.send({
      type: 'JOIN_ROOM',
      playerName: 'CoopAlly',
      roomCode: created.roomCode,
      fighterId: 'peachy',
    });
    const guestW = await guestWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(guestW.isHost).toBe(false);

    await waitUntil(() => room.machine.world.players.length === 2);

    // Non-host rejected with UNAUTHORIZED on ALL 6 new PvE commands
    const nonHostCommands = [
      { type: 'ADVANCE_STORY' as const },
      { type: 'SKIP_STORY' as const },
      { type: 'PICK_RELIC' as const, relicId: 'relic_titan_heart' as const },
      { type: 'NEXT_CHAPTER' as const },
      { type: 'RETRY_CHAPTER' as const },
      {
        type: 'SYNC_CAMPAIGN_PROGRESS' as const,
        completedChapters: ['ch1_crownhold_keep' as const],
        completedSideQuests: [],
        discoveredSecrets: ['easter_golden_paw' as const],
      },
    ];
    for (const cmd of nonHostCommands) {
      const errFrom = guestWs.messages.length;
      guestWs.send(cmd);
      const errMsg = await guestWs.waitFor<ServerErrorMessage>(
        (m) => m.type === 'ERROR' && m.code === 'UNAUTHORIZED',
        { fromIndex: errFrom },
      );
      expect(errMsg.code).toBe('UNAUTHORIZED');
    }

    // Host SYNC_CAMPAIGN_PROGRESS succeeds in LOBBY_WARMUP
    const syncIdx = guestWs.messages.length;
    hostWs.send({
      type: 'SYNC_CAMPAIGN_PROGRESS',
      completedChapters: ['ch1_crownhold_keep'],
      completedSideQuests: ['sq_sprite_sanctuary'],
      discoveredSecrets: ['easter_golden_paw'],
    });
    await guestWs.waitFor<RoomStateMessage>((m) => m.type === 'ROOM_STATE', { fromIndex: syncIdx });

    // Host starts match -> both clients sync into STORY_BRIEFING
    const guestStartIdx = guestWs.messages.length;
    hostWs.send({ type: 'START_MATCH' });
    const guestBriefing = await guestWs.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.phase === 'STORY_BRIEFING',
      { fromIndex: guestStartIdx },
    );
    expect(guestBriefing.state.pveState?.completedChapters).toContain('ch1_crownhold_keep');
    expect(guestBriefing.state.pveState?.discoveredSecrets).toContain('easter_golden_paw');
    // Default PvE autoFillBots=false keeps the exact 2 human heroes with zero unsolicited bot allies
    expect(guestBriefing.state.config.autoFillBots).toBe(false);
    const squadHeroCount = guestBriefing.state.players.length;
    expect(squadHeroCount).toBe(2);
    expect(guestBriefing.state.players.every((p) => !p.isBot)).toBe(true);
    await room.waitForInFlightCompiles();

    // Host skips story -> enters Wave 1 combat
    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    // Verify RoomStatePayload.players <= 6 while ServerSnapshot.players includes enemies
    const snapInCombat = room.stepOneTick()!;
    const enemyActors = snapInCombat.players.filter((p) => p.team === 'enemies');
    expect(enemyActors.length).toBeGreaterThan(0);
    expect(snapInCombat.players.length).toBe(squadHeroCount + enemyActors.length);
    const stateInCombat = room.machine.getRoomStatePayload(room.getLlmStatusSummary());
    expect(stateInCombat.players).toHaveLength(squadHeroCount);
    expect(stateInCombat.players.length).toBeLessThanOrEqual(MAX_PLAYERS);

    // Clear all seamless belt-scroll zones of Chapter 1 ("GO! ➔" in ROUND_ACTIVE -> Boss -> CHAPTER_COMPLETE)
    const ch1Clear = clearPveMissionToPhase(room, 'CHAPTER_COMPLETE');
    expect(ch1Clear.sawGoArrowAdvance).toBe(true);
    expect(room.machine.getPhase()).toBe('CHAPTER_COMPLETE');

    const choices = room.machine.world.pve!.relicChoices;
    expect(choices.length).toBeGreaterThanOrEqual(1);

    // Invalid relic choice (a legendary side-quest relic not in choices) -> ERROR with INVALID_RELIC
    const badRelicIdx = hostWs.messages.length;
    hostWs.send({ type: 'PICK_RELIC', relicId: 'relic_astral_aegis' });
    const badRelicErr = await hostWs.waitFor<ServerErrorMessage>((m) => m.type === 'ERROR', {
      fromIndex: badRelicIdx,
    });
    expect(badRelicErr.message).toContain('INVALID_RELIC');

    // Valid relic pick -> broadcasts ROOM_STATE & SNAPSHOT to both clients
    const chosenRelic = choices[0]!;
    const pickIdx = guestWs.messages.length;
    hostWs.send({ type: 'PICK_RELIC', relicId: chosenRelic });
    const guestPicked = await guestWs.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.pveState?.relicPickedId === chosenRelic,
      { fromIndex: pickIdx },
    );
    expect(guestPicked.state.pveState?.activeRelicIds).toContain(chosenRelic);

    // Duplicate PICK_RELIC -> ALREADY_PICKED error
    const dupPickIdx = hostWs.messages.length;
    hostWs.send({ type: 'PICK_RELIC', relicId: chosenRelic });
    const dupErr = await hostWs.waitFor<ServerErrorMessage>((m) => m.type === 'ERROR', {
      fromIndex: dupPickIdx,
    });
    expect(dupErr.message).toContain('ALREADY_PICKED');

    // Host advances to Chapter 2 (ch_1b_river_rapids in the 12-chapter campaign) via NEXT_CHAPTER
    const nextIdx = guestWs.messages.length;
    hostWs.send({ type: 'NEXT_CHAPTER' });
    const ch2State = await guestWs.waitFor<RoomStateMessage>(
      (m) =>
        m.type === 'ROOM_STATE' &&
        m.state.phase === 'STORY_BRIEFING' &&
        m.state.pveState?.missionId === 'ch_1b_river_rapids',
      { fromIndex: nextIdx },
    );
    expect(ch2State.state.config.mapId).toBe('emerald_canopy');
    expect(ch2State.state.pveState?.activeRelicIds).toContain(chosenRelic);
    await room.waitForInFlightCompiles();

    // Enter combat in Ch2, simulate team wipe -> CAMPAIGN_DEFEAT -> RETRY_CHAPTER preserves relics
    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    for (const p of room.machine.world.players) {
      if (p.team === 'heroes') {
        p.stocks = 0;
        p.lifecycle = 'ELIMINATED';
      }
    }
    room.stepTicks(5);
    expect(room.machine.getPhase()).toBe('CAMPAIGN_DEFEAT');

    const retryIdx = guestWs.messages.length;
    hostWs.send({ type: 'RETRY_CHAPTER' });
    const retryState = await guestWs.waitFor<RoomStateMessage>(
      (m) =>
        m.type === 'ROOM_STATE' &&
        m.state.phase === 'STORY_BRIEFING' &&
        m.state.pveState?.missionId === 'ch_1b_river_rapids',
      { fromIndex: retryIdx },
    );
    expect(retryState.state.pveState?.activeRelicIds).toContain(chosenRelic);
    await room.waitForInFlightCompiles();

    // Wipe again and test PLAY_AGAIN from CAMPAIGN_DEFEAT returns cleanly to LOBBY_WARMUP
    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    for (const p of room.machine.world.players) {
      if (p.team === 'heroes') {
        p.stocks = 0;
        p.lifecycle = 'ELIMINATED';
      }
    }
    room.stepTicks(5);
    expect(room.machine.getPhase()).toBe('CAMPAIGN_DEFEAT');

    hostWs.send({ type: 'PLAY_AGAIN', mode: 'replay' });
    await waitUntil(() => room.machine.getPhase() === 'LOBBY_WARMUP');
  }, 15_000);

  it('wires Gemini Story Briefing, Oracle Prophecy & Boss Mutator both offline (fallback) and with mocked BYOK provider + zero key leakage', async () => {
    const temp = createTempDbPath('pve-director');
    tempDirs.push(temp.dir);

    const SECRET_PVE_BYOK_KEY = 'sk-pve-director-secret-99887766';
    const capturedLogs: string[] = [];
    let storyCalls = 0;
    let oracleCalls = 0;
    let bossMutatorCalls = 0;
    const observedKeys: string[] = [];

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        trustProxyHops: 0,
      },
      logger: (line) => capturedLogs.push(line),
      providerFactory: (cfg): LlmProviderAdapter => {
        observedKeys.push(cfg.apiKey);
        return {
          provider: cfg.provider,
          model: cfg.model ?? DEFAULT_GEMINI_MODEL,
          async generateJson(req) {
            if (req.responseJsonSchema === STORY_BRIEFING_JSON_SCHEMA) {
              storyCalls += 1;
              return {
                httpStatus: 200,
                rawText: JSON.stringify({
                  lines: [
                    {
                      speaker: 'Arena Referee',
                      speakerZh: '竞技场裁判',
                      portraitId: 'referee',
                      text: 'Gemini briefing live for DirectorHost and Ally!',
                      textZh: '双子星动态简报已上线，全员准备迎战！',
                    },
                    {
                      speaker: 'Glitch Nine',
                      speakerZh: '故障九号',
                      portraitId: 'glitch_nine',
                      text: 'Your inputs belong to the Neon Arcade now!',
                      textZh: '你们的按键现在归霓虹电玩厅接管了！',
                    },
                  ],
                }),
              };
            }
            if (req.responseJsonSchema === ORACLE_PROPHECY_JSON_SCHEMA) {
              oracleCalls += 1;
              return {
                httpStatus: 200,
                rawText: JSON.stringify({
                  title: 'Gemini Starlight Omen',
                  titleZh: '星穹双子神谕',
                  text: 'DirectorHost and Ally shall shatter Glitch Nine under neon thunder!',
                  textZh: '双雄将在霓虹雷霆之下击碎故障九号的伪装！',
                }),
              };
            }
            if (req.systemPrompt === BOSS_MUTATOR_SYSTEM_PROMPT) {
              bossMutatorCalls += 1;
              return {
                httpStatus: 200,
                rawText: JSON.stringify({
                  ...makeValidModCandidate('boss_gemini'),
                  title: 'Neon Surge Decree',
                  titleZh: '霓虹狂潮敕令',
                  monkeyPawNote: 'Boss enrage supercharges every bounce across the arcade!',
                  monkeyPawNoteZh: '首领狂暴让整座电玩厅的弹跳力全面暴走！',
                }),
              };
            }
            return {
              httpStatus: 200,
              rawText: JSON.stringify(makeValidModCandidate('generic')),
            };
          },
        };
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Verify isolated compileWorker has ZERO env keys
    const workerDiag = await server.compileQueue.inspectWorkerEnv();
    expect(workerDiag.isMainThread).toBe(false);
    expect(workerDiag.hasEnvLlmKey).toBe(false);
    expect(workerDiag.envKeyCount).toBe(0);

    // -----------------------------------------------------------------------
    // Part A: Offline (fallback_only) Oracle Prophecy & Boss Mutator execution
    // -----------------------------------------------------------------------
    const offRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        difficulty: 'hard',
        campaignMissionId: 'ch6_neon_arcade',
      }),
    });
    expect(offRes.status).toBe(201);
    const offCreated = (await offRes.json()) as { roomCode: string; roomId: string };
    const offRoom = server.roomManager.getRoomByCode(offCreated.roomCode)!;
    offRoom.stopLoop();

    const offWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(offWs);
    offWs.send({ type: 'JOIN_ROOM', playerName: 'OfflineLead', roomCode: offCreated.roomCode });
    await offWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    offWs.send({ type: 'START_MATCH' });
    await waitUntil(() => offRoom.machine.getPhase() === 'STORY_BRIEFING');
    await offRoom.waitForInFlightCompiles();
    expect(offRoom.machine.world.pve?.storySource).toBe('fallback');

    offWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => offRoom.machine.getPhase() === 'ROUND_INTRO');
    offRoom.stepTicks(3 * 30 + 2);
    expect(offRoom.machine.getPhase()).toBe('ROUND_ACTIVE');

    // Queue offline Oracle + Boss Mutator runtime side effects and step 1 tick to dispatch them
    const offOracleIdx = offWs.messages.length;
    offRoom.machine.world.pve!.pendingEffects.push(
      { type: 'PVE_ORACLE_TRIGGERED' },
      { type: 'PVE_BOSS_MUTATOR_REQUESTED', bossId: 'glitch_nine', bossName: 'Glitch Nine' },
    );
    offRoom.stepOneTick();
    await offRoom.waitForInFlightCompiles();

    expect(offRoom.machine.world.pve?.oracleProphecy?.source).toBe('fallback');
    expect(offRoom.machine.getActiveRules()).toHaveLength(1);
    expect(offRoom.machine.getActiveRules()[0]!.rule.origin).toBe('fallback');
    const offReveal = await offWs.waitFor<RuleRevealMessage>((m) => m.type === 'RULE_REVEAL', {
      fromIndex: offOracleIdx,
    });
    expect(offReveal.cards).toHaveLength(1);
    expect(storyCalls).toBe(0);
    expect(oracleCalls).toBe(0);
    expect(bossMutatorCalls).toBe(0);

    // -----------------------------------------------------------------------
    // Part B: Mocked BYOK Gemini Provider (Story + Oracle + Boss Mutator + Zero Leak)
    // -----------------------------------------------------------------------
    const liveRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        difficulty: 'hard',
        campaignMissionId: 'ch6_neon_arcade',
      }),
    });
    expect(liveRes.status).toBe(201);
    const liveCreated = (await liveRes.json()) as { roomCode: string; roomId: string };
    const liveRoom = server.roomManager.getRoomByCode(liveCreated.roomCode)!;
    liveRoom.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    const allyWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs, allyWs);

    hostWs.send({
      type: 'JOIN_ROOM',
      playerName: 'DirectorHost',
      roomCode: liveCreated.roomCode,
      fighterId: 'voltbean',
    });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    allyWs.send({
      type: 'JOIN_ROOM',
      playerName: 'DirectorAlly',
      roomCode: liveCreated.roomCode,
      fighterId: 'gilded',
    });
    await allyWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    // Host injects RAM-only BYOK key
    const byokRes = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(liveCreated.roomCode)}/llm-config`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${hostW.reconnectToken}`,
        },
        body: JSON.stringify({ provider: 'gemini', apiKey: SECRET_PVE_BYOK_KEY }),
      },
    );
    expect(byokRes.status).toBe(200);
    expect(liveRoom.llmKeyVault.hasKey()).toBe(true);

    // 1. START_MATCH -> PVE_STORY_BRIEFING_REQUESTED invokes Gemini Story Director
    const liveStoryIdx = allyWs.messages.length;
    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => liveRoom.machine.getPhase() === 'STORY_BRIEFING');
    await liveRoom.waitForInFlightCompiles();

    expect(storyCalls).toBe(1);
    const allyGeminiStory = await allyWs.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.pveState?.storySource === 'gemini',
      { fromIndex: liveStoryIdx },
    );
    expect(allyGeminiStory.state.pveState?.dialogueLines?.[0]?.text).toContain('Gemini briefing');

    // 2. Skip story into ROUND_ACTIVE, trigger Oracle Prophecy & Boss Chaos Mutator via mocked BYOK
    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => liveRoom.machine.getPhase() === 'ROUND_INTRO');
    liveRoom.stepTicks(3 * 30 + 2);
    expect(liveRoom.machine.getPhase()).toBe('ROUND_ACTIVE');

    const liveCombatIdx = allyWs.messages.length;
    liveRoom.machine.world.pve!.pendingEffects.push(
      { type: 'PVE_ORACLE_TRIGGERED' },
      { type: 'PVE_BOSS_MUTATOR_REQUESTED', bossId: 'glitch_nine', bossName: 'Glitch Nine' },
    );
    liveRoom.stepOneTick();
    await liveRoom.waitForInFlightCompiles();

    expect(oracleCalls).toBe(1);
    expect(bossMutatorCalls).toBe(1);
    expect(liveRoom.machine.world.pve?.oracleProphecy?.source).toBe('gemini');
    expect(liveRoom.machine.world.pve?.oracleProphecy?.title).toBe('Gemini Starlight Omen');

    const liveReveal = await allyWs.waitFor<RuleRevealMessage>((m) => m.type === 'RULE_REVEAL', {
      fromIndex: liveCombatIdx,
    });
    expect(liveReveal.cards).toHaveLength(1);
    expect(liveReveal.cards[0]!.rule.title).toBe('Neon Surge Decree');
    expect(liveReveal.cards[0]!.rule.origin).toBe('compiled');
    expect(observedKeys.every((k) => k === SECRET_PVE_BYOK_KEY)).toBe(true);

    // 3. Host leaves -> BYOK vault wiped immediately on HOST_MIGRATED!
    hostWs.send({ type: 'LEAVE_ROOM' });
    await waitUntil(() => liveRoom.llmKeyVault.hasKey() === false);

    // 4. Exhaustive ZERO-LEAK verification across WS frames, SQLite, logs, and vault serialization
    const sqliteRaw = readAllSqliteFilesAsText(temp.dbPath);
    const allWsFrames = [...offWs.rawFrames, ...hostWs.rawFrames, ...allyWs.rawFrames].join('\n');
    const allLogs = capturedLogs.join('\n');
    expect(sqliteRaw).not.toContain(SECRET_PVE_BYOK_KEY);
    expect(allWsFrames).not.toContain(SECRET_PVE_BYOK_KEY);
    expect(allLogs).not.toContain(SECRET_PVE_BYOK_KEY);
    expect(JSON.stringify(liveRoom.llmKeyVault)).not.toContain(SECRET_PVE_BYOK_KEY);
  }, 15_000);

  it('silently discards stale async Gemini story/oracle/boss responses after phase change or room disposal', async () => {
    let releaseStory: (() => void) | null = null;
    const storyStarted = new Promise<void>((resolve) => {
      releaseStory = resolve;
    });
    const storyGate: { release: (() => void) | null } = { release: null };

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-stale-test-key',
      },
      providerFactory: (): LlmProviderAdapter => ({
        provider: 'gemini',
        model: DEFAULT_GEMINI_MODEL,
        async generateJson(req) {
          releaseStory?.();
          await new Promise<void>((resolve) => {
            const onAbort = (): void => resolve();
            req.signal?.addEventListener('abort', onAbort, { once: true });
            storyGate.release = () => {
              req.signal?.removeEventListener('abort', onAbort);
              resolve();
            };
          });
          return {
            httpStatus: 200,
            rawText: JSON.stringify({
              lines: [
                {
                  speaker: 'Late Referee',
                  speakerZh: '迟到的裁判',
                  portraitId: 'referee',
                  text: 'This stale briefing must be silently discarded!',
                  textZh: '这条过期的简报必须被静默丢弃！',
                },
                {
                  speaker: 'Late Boss',
                  speakerZh: '迟到的首领',
                  portraitId: 'warden_crag',
                  text: 'Too late!',
                  textZh: '太晚了！',
                },
              ],
            }),
          };
        },
      }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        difficulty: 'normal',
        campaignMissionId: 'ch1_crownhold_keep',
      }),
    });
    const created = (await createRes.json()) as { roomCode: string; roomId: string };
    const room = server.roomManager.getRoomByCode(created.roomCode)!;
    room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'FastSkipper', roomCode: created.roomCode });
    await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    // Start match -> triggers async story briefing, wait for provider call to begin
    hostWs.send({ type: 'START_MATCH' });
    await storyStarted;

    // Immediately skip story BEFORE Gemini resolves -> phase moves to ROUND_INTRO
    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');

    // Release delayed Gemini response -> MUST be silently discarded (phase stays ROUND_INTRO, storySource stays fallback)
    storyGate.release?.();
    await room.waitForInFlightCompiles();
    expect(room.machine.getPhase()).toBe('ROUND_INTRO');
    expect(room.machine.world.pve?.storySource).toBe('fallback');
    expect(room.machine.world.pve?.dialogueLines.some((l) => l.speaker === 'Late Referee')).toBe(
      false,
    );
  });

  it('canonicalizes PvE POST /api/rooms configs (side-quest defaults, mode/mission sync, mismatched mapId override) and handles PLAY_AGAIN replay/remix from CAMPAIGN_VICTORY', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
      maxRoomCreatesPerIpPerMinute: 20,
      maxPendingUnjoinedRoomsPerIp: 20,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. matchMode: 'pve_side_quest' without campaignMissionId -> sq_monkey_archive + neon_arcade
    const sqRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ matchMode: 'pve_side_quest' }),
    });
    expect(sqRes.status).toBe(201);
    const sqRoom = server.roomManager.getRoomByCode(
      ((await sqRes.json()) as { roomCode: string }).roomCode,
    )!;
    expect(sqRoom.machine.getConfig().matchMode).toBe('pve_side_quest');
    expect(sqRoom.machine.getConfig().campaignMissionId).toBe('sq_monkey_archive');
    expect(sqRoom.machine.getConfig().mapId).toBe('neon_arcade');
    expect(sqRoom.machine.world.arena.mapId).toBe('neon_arcade');

    // 2. matchMode: 'pve_campaign' with mismatched mapId overrides mapId to mission's canonical map
    const mismatchRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch2_emerald_canopy',
        mapId: 'magma_foundry',
      }),
    });
    expect(mismatchRes.status).toBe(201);
    const mismatchRoom = server.roomManager.getRoomByCode(
      ((await mismatchRes.json()) as { roomCode: string }).roomCode,
    )!;
    expect(mismatchRoom.machine.getConfig().mapId).toBe('emerald_canopy');
    expect(mismatchRoom.machine.world.arena.mapId).toBe('emerald_canopy');

    // 3. matchMode: 'pve_campaign' + side-quest missionId syncs matchMode -> 'pve_side_quest' + mapId -> 'magma_foundry'
    const sqSyncRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'sq_forge_trials',
      }),
    });
    expect(sqSyncRes.status).toBe(201);
    const sqSyncRoom = server.roomManager.getRoomByCode(
      ((await sqSyncRes.json()) as { roomCode: string }).roomCode,
    )!;
    expect(sqSyncRoom.machine.getConfig().matchMode).toBe('pve_side_quest');
    expect(sqSyncRoom.machine.getConfig().campaignMissionId).toBe('sq_forge_trials');
    expect(sqSyncRoom.machine.getConfig().mapId).toBe('magma_foundry');

    // 4. PLAY_AGAIN ('remix' AND 'replay') from CAMPAIGN_VICTORY on ch8_astral_colosseum
    const ch8Res = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch8_astral_colosseum',
        difficulty: 'casual',
      }),
    });
    expect(ch8Res.status).toBe(201);
    const ch8Code = ((await ch8Res.json()) as { roomCode: string }).roomCode;
    const ch8Room = server.roomManager.getRoomByCode(ch8Code)!;
    ch8Room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'FinalHero', roomCode: ch8Code });
    await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const clearToCampaignVictory = async (): Promise<void> => {
      hostWs.send({ type: 'SKIP_STORY' });
      await waitUntil(() => ch8Room.machine.getPhase() === 'ROUND_INTRO');
      const res = clearPveMissionToPhase(ch8Room, 'CAMPAIGN_VICTORY', { assertUntimed: true });
      expect(res.sawGoArrowAdvance).toBe(true);
      expect(ch8Room.machine.getPhase()).toBe('CAMPAIGN_VICTORY');
    };

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => ch8Room.machine.getPhase() === 'STORY_BRIEFING');
    await ch8Room.waitForInFlightCompiles();
    await clearToCampaignVictory();

    // PLAY_AGAIN('remix') launches fresh Chapter 1 STORY_BRIEFING on crownhold_keep!
    const remixIdx = hostWs.messages.length;
    hostWs.send({ type: 'PLAY_AGAIN', mode: 'remix' });
    const remixState = await hostWs.waitFor<RoomStateMessage>(
      (m) =>
        m.type === 'ROOM_STATE' &&
        m.state.phase === 'STORY_BRIEFING' &&
        m.state.pveState?.missionId === 'ch1_crownhold_keep',
      { fromIndex: remixIdx },
    );
    expect(remixState.state.config.mapId).toBe('crownhold_keep');
    expect(remixState.state.pveState?.activeRelicIds).toEqual([]);
    await ch8Room.waitForInFlightCompiles();

    // Also verify PLAY_AGAIN('replay') from CAMPAIGN_VICTORY returns to LOBBY_WARMUP
    const replayRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch8_astral_colosseum',
      }),
    });
    const replayCode = ((await replayRes.json()) as { roomCode: string }).roomCode;
    const replayRoom = server.roomManager.getRoomByCode(replayCode)!;
    replayRoom.stopLoop();
    const ws2 = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(ws2);
    ws2.send({ type: 'JOIN_ROOM', playerName: 'ReplayHero', roomCode: replayCode });
    await ws2.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    ws2.send({ type: 'START_MATCH' });
    await waitUntil(() => replayRoom.machine.getPhase() === 'STORY_BRIEFING');
    await replayRoom.waitForInFlightCompiles();
    ws2.send({ type: 'SKIP_STORY' });
    await waitUntil(() => replayRoom.machine.getPhase() === 'ROUND_INTRO');
    const replayClear = clearPveMissionToPhase(replayRoom, 'CAMPAIGN_VICTORY', {
      assertUntimed: true,
    });
    expect(replayClear.sawGoArrowAdvance).toBe(true);
    expect(replayRoom.machine.getPhase()).toBe('CAMPAIGN_VICTORY');

    ws2.send({ type: 'PLAY_AGAIN', mode: 'replay' });
    await waitUntil(() => replayRoom.machine.getPhase() === 'LOBBY_WARMUP');
  }, 15_000);

  it('compiles and installs BOTH concurrent Boss Mutators in sq_monkey_archive Wave 2 with onRoundStart executing on each', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_side_quest',
        campaignMissionId: 'sq_monkey_archive',
        difficulty: 'normal',
      }),
    });
    expect(createRes.status).toBe(201);
    const code = ((await createRes.json()) as { roomCode: string }).roomCode;
    const room = server.roomManager.getRoomByCode(code)!;
    room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'ArchiveHero', roomCode: code });
    await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();

    // Wave 1 (1 mutator) -> clear Wave 1 -> enter Wave 2 (mutatorCount: 2!)
    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');
    await room.waitForInFlightCompiles();
    const w1RuleIds = new Set(room.machine.getActiveRules().map((r) => r.rule.id));
    const w1Rules = w1RuleIds.size;
    expect(w1Rules).toBeGreaterThanOrEqual(1);

    // Clear Wave 1 cleanly
    const pve = room.machine.world.pve!;
    pve.pendingSpawns.length = 0;
    for (const p of room.machine.world.players) {
      if (p.team === 'enemies' && p.lifecycle === 'ALIVE') {
        p.hp = 0;
        p.lifecycle = 'ELIMINATED';
        p.stocks = 0;
      }
    }
    const w2RevealStart = hostWs.messages.length;
    room.stepOneTick();
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(room.machine.world.pve?.waveIndex).toBe(2);

    await room.waitForInFlightCompiles();

    // Both Wave-2 mutators installed alongside Wave-1 mutator with strictly distinct IDs & titles (B3)
    const activeAfterW2 = room.machine.getActiveRules();
    expect(activeAfterW2.length).toBe(w1Rules + 2);
    const newlyInstalledW2 = activeAfterW2.filter((r) => !w1RuleIds.has(r.rule.id));
    expect(newlyInstalledW2).toHaveLength(2);
    expect(newlyInstalledW2[0]!.rule.id).not.toBe(newlyInstalledW2[1]!.rule.id);
    expect(newlyInstalledW2[0]!.rule.title).not.toBe(newlyInstalledW2[1]!.rule.title);
    expect(new Set(activeAfterW2.map((r) => r.rule.title)).size).toBe(activeAfterW2.length);
    await waitUntil(
      () =>
        hostWs.messages
          .slice(w2RevealStart)
          .filter((m): m is RuleRevealMessage => m.type === 'RULE_REVEAL').length >= 2,
    );
    const w2Reveals = hostWs.messages
      .slice(w2RevealStart)
      .filter((m): m is RuleRevealMessage => m.type === 'RULE_REVEAL');
    expect(w2Reveals.length).toBeGreaterThanOrEqual(2);

    // Verify onRoundStart actually ran for the installed mutators (observable arena/mod/zone/entity mutations!)
    const hasObservableEffect =
      room.machine.world.arena.themeTint !== null ||
      room.machine.world.zones.length > 0 ||
      room.machine.world.entities.length > 0 ||
      room.machine.world.arena.bumpBorder === true ||
      room.machine.world.arena.frictionMult !== 1;
    expect(hasObservableEffect).toBe(true);
  }, 15_000);

  it('aborts Oracle and Boss Mutator requests on arena wave changes, squad wipes and disconnects without stale reveals or extra charges', async () => {
    let bossCalls = 0;
    let oracleCalls = 0;
    let abortedSignals = 0;
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-abort-guard-key',
        platformDailyCompilesPerIp: 20,
      },
      providerFactory: (): LlmProviderAdapter => ({
        provider: 'gemini',
        model: DEFAULT_GEMINI_MODEL,
        async generateJson(req) {
          if (req.responseJsonSchema === STORY_BRIEFING_JSON_SCHEMA) {
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                lines: [
                  {
                    speaker: 'Referee',
                    speakerZh: '裁判',
                    portraitId: 'referee',
                    text: 'Briefing line one for AbortHero.',
                    textZh: '简报第一行。',
                  },
                  {
                    speaker: 'Referee',
                    speakerZh: '裁判',
                    portraitId: 'referee',
                    text: 'Briefing line two for AbortHero.',
                    textZh: '简报第二行。',
                  },
                ],
              }),
            };
          }
          if (req.responseJsonSchema === ORACLE_PROPHECY_JSON_SCHEMA) {
            oracleCalls += 1;
            await new Promise<void>((resolve) => {
              if (req.signal?.aborted) {
                abortedSignals += 1;
                resolve();
                return;
              }
              req.signal?.addEventListener(
                'abort',
                () => {
                  abortedSignals += 1;
                  resolve();
                },
                { once: true },
              );
            });
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                title: 'Stale Oracle',
                titleZh: '过期神谕',
                text: 'Must never appear after retry!',
                textZh: '绝不能在重试后出现！',
              }),
            };
          }
          if (req.systemPrompt === BOSS_MUTATOR_SYSTEM_PROMPT) {
            bossCalls += 1;
            await new Promise<void>((resolve) => {
              if (req.signal?.aborted) {
                abortedSignals += 1;
                resolve();
                return;
              }
              req.signal?.addEventListener(
                'abort',
                () => {
                  abortedSignals += 1;
                  resolve();
                },
                { once: true },
              );
            });
            // Return invalid mod candidate so Attempt 2 WOULD burn a 2nd quota unit if not aborted!
            return {
              httpStatus: 200,
              rawText: JSON.stringify(makeInvalidModCandidate()),
            };
          }
          return { httpStatus: 200, rawText: JSON.stringify(makeValidModCandidate('x')) };
        },
      }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_side_quest',
        campaignMissionId: 'sq_sprite_sanctuary',
        difficulty: 'hard',
      }),
    });
    const code = ((await createRes.json()) as { roomCode: string }).roomCode;
    const room = server.roomManager.getRoomByCode(code)!;
    room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'AbortHero', roomCode: code });
    await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();

    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    const usageBeforeEffects = server.quotaManager.getDailyUsage(room.getHostIp()).ipUsed;
    const revealIdxBefore = hostWs.messages.length;

    for (const [index, defeatedTeam] of (['enemies', 'heroes'] as const).entries()) {
      const calls = index + 1;
      room.machine.world.pve!.pendingEffects.push(
        { type: 'PVE_ORACLE_TRIGGERED' },
        { type: 'PVE_BOSS_MUTATOR_REQUESTED', bossId: 'thornveil', bossName: 'Thornveil' },
      );
      room.stepOneTick();
      await waitUntil(() => oracleCalls === calls && bossCalls === calls);
      for (const p of room.machine.world.players) {
        if (p.team === defeatedTeam) {
          p.stocks = 0;
          p.lifecycle = 'ELIMINATED';
        }
      }
      room.stepOneTick();
      if (defeatedTeam === 'enemies') {
        expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');
        expect(room.machine.world.pve?.waveIndex).toBe(2);
      } else {
        expect(room.machine.getPhase()).toBe('CAMPAIGN_DEFEAT');
      }
      await room.waitForInFlightCompiles();
      expect(oracleCalls).toBe(calls);
      expect(bossCalls).toBe(calls);
      expect(abortedSignals).toBe(2 * calls);
      expect(server.quotaManager.getDailyUsage(room.getHostIp()).ipUsed).toBe(
        usageBeforeEffects + 2 * calls,
      );
      expect(room.machine.getActiveRules()).toHaveLength(0);
      expect(room.machine.world.pve?.oracleProphecy).toBeNull();
      expect(hostWs.messages.slice(revealIdxBefore).some((m) => m.type === 'RULE_REVEAL')).toBe(
        false,
      );
    }

    // Now test zero_humans aborting an in-flight Boss Mutator when last human leaves!
    hostWs.send({ type: 'RETRY_CHAPTER' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();
    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);

    room.machine.world.pve!.pendingEffects.push({
      type: 'PVE_BOSS_MUTATOR_REQUESTED',
      bossId: 'thornveil',
      bossName: 'Thornveil',
    });
    room.stepOneTick();
    await waitUntil(() => bossCalls === 3);

    const abortsBeforeLeave = abortedSignals;
    hostWs.send({ type: 'LEAVE_ROOM' });
    await waitUntil(() => room.machine.getHumanCount() === 0);
    await room.waitForInFlightCompiles();
    expect(abortedSignals).toBe(abortsBeforeLeave + 1);
  }, 15_000);

  it('aborts in-flight platform_free Story/Oracle/Boss Mutator calls on HOST_MIGRATED with zero Host B quota burn and clean deterministic Boss Mutator fallback', async () => {
    const HOST_A_IP = '203.0.113.10';
    const HOST_B_IP = '198.51.100.22';

    let storyCalls = 0;
    let oracleCalls = 0;
    let bossCalls = 0;
    let storyAborted = false;
    let oracleAborted = false;
    let bossAborted = false;
    let blockStory = true;
    let blockBoss = true;

    const storyStartedGate: { resolve: (() => void) | null } = { resolve: null };
    const storyStarted = new Promise<void>((r) => {
      storyStartedGate.resolve = r;
    });
    const oracleStartedGate: { resolve: (() => void) | null } = { resolve: null };
    const oracleStarted = new Promise<void>((r) => {
      oracleStartedGate.resolve = r;
    });
    const bossStartedGate: { resolve: (() => void) | null } = { resolve: null };
    const bossStarted = new Promise<void>((r) => {
      bossStartedGate.resolve = r;
    });

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-host-migration-test-key',
        trustProxyHops: 1,
        platformDailyCompilesPerIp: 20,
      },
      maxRoomCreatesPerIpPerMinute: 20,
      maxPendingUnjoinedRoomsPerIp: 20,
      providerFactory: (): LlmProviderAdapter => ({
        provider: 'gemini',
        model: DEFAULT_GEMINI_MODEL,
        async generateJson(req) {
          if (req.responseJsonSchema === STORY_BRIEFING_JSON_SCHEMA) {
            storyCalls += 1;
            if (blockStory) {
              storyStartedGate.resolve?.();
              await new Promise<void>((resolve) => {
                if (req.signal?.aborted) {
                  storyAborted = true;
                  resolve();
                  return;
                }
                req.signal?.addEventListener(
                  'abort',
                  () => {
                    storyAborted = true;
                    resolve();
                  },
                  { once: true },
                );
              });
            }
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                lines: [
                  {
                    speaker: 'Stale Host A Referee',
                    speakerZh: '旧房主裁判',
                    portraitId: 'referee',
                    text: 'This briefing from Host A must not apply after migration.',
                    textZh: '旧房主的简报不应在房主迁移后生效。',
                  },
                  {
                    speaker: 'Cryovex',
                    speakerZh: '冰川领主',
                    portraitId: 'cryovex',
                    text: 'Too slow!',
                    textZh: '太慢了！',
                  },
                ],
              }),
            };
          }

          if (req.responseJsonSchema === ORACLE_PROPHECY_JSON_SCHEMA) {
            oracleCalls += 1;
            oracleStartedGate.resolve?.();
            await new Promise<void>((resolve) => {
              if (req.signal?.aborted) {
                oracleAborted = true;
                resolve();
                return;
              }
              req.signal?.addEventListener(
                'abort',
                () => {
                  oracleAborted = true;
                  resolve();
                },
                { once: true },
              );
            });
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                title: 'Stale Host A Oracle',
                titleZh: '旧房主神谕',
                text: 'This oracle prophecy from Host A must be aborted on host migration.',
                textZh: '旧房主的神谕应在房主迁移时立即中止。',
              }),
            };
          }

          if (req.systemPrompt === BOSS_MUTATOR_SYSTEM_PROMPT) {
            bossCalls += 1;
            if (blockBoss) {
              bossStartedGate.resolve?.();
              await new Promise<void>((resolve) => {
                if (req.signal?.aborted) {
                  bossAborted = true;
                  resolve();
                  return;
                }
                req.signal?.addEventListener(
                  'abort',
                  () => {
                    bossAborted = true;
                    resolve();
                  },
                  { once: true },
                );
              });
              // Return invalid candidate so Attempt 2 WOULD burn Host B's IP quota if not aborted!
              return {
                httpStatus: 200,
                rawText: JSON.stringify(makeInvalidModCandidate()),
              };
            }
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                ...makeValidModCandidate('host_b_boss'),
                title: 'Host B Glacial Decree',
                titleZh: '新房主极寒敕令',
                monkeyPawNote: 'Host B gets a fresh non-aborted session after migration!',
                monkeyPawNoteZh: '房主迁移后新房主拥有全新的未中止会话！',
              }),
            };
          }

          return { httpStatus: 200, rawText: JSON.stringify(makeValidModCandidate('default')) };
        },
      }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // -----------------------------------------------------------------------
    // Part 1: In-flight platform_free Story Briefing aborted on HOST_MIGRATED
    // -----------------------------------------------------------------------
    const storyRoomRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': HOST_A_IP },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch4_frostpeak_glacier',
        difficulty: 'hard',
      }),
    });
    expect(storyRoomRes.status).toBe(201);
    const storyCode = ((await storyRoomRes.json()) as { roomCode: string }).roomCode;
    const storyRoom = server.roomManager.getRoomByCode(storyCode)!;
    storyRoom.stopLoop();

    const hostA1 = await TestWsClient.connect(bound.wsUrl, { 'x-forwarded-for': HOST_A_IP });
    const hostB1 = await TestWsClient.connect(bound.wsUrl, { 'x-forwarded-for': HOST_B_IP });
    activeClients.push(hostA1, hostB1);

    hostA1.send({ type: 'JOIN_ROOM', playerName: 'HostA1', roomCode: storyCode });
    await hostA1.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    hostB1.send({ type: 'JOIN_ROOM', playerName: 'HostB1', roomCode: storyCode });
    await hostB1.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(storyRoom.getHostIp()).toBe(HOST_A_IP);

    hostA1.send({ type: 'START_MATCH' });
    await storyStarted;
    expect(storyCalls).toBe(1);

    // Host A leaves mid-Story-Briefing -> HOST_MIGRATED promotes Host B
    hostA1.send({ type: 'LEAVE_ROOM' });
    await waitUntil(() => storyRoom.getHostIp() === HOST_B_IP);
    await storyRoom.waitForInFlightCompiles();

    expect(storyAborted).toBe(true);
    expect(storyRoom.machine.world.pve?.storySource).toBe('fallback');
    expect(
      storyRoom.machine.world.pve?.dialogueLines.some((l) => l.speaker === 'Stale Host A Referee'),
    ).toBe(false);
    expect(server.quotaManager.getDailyUsage(HOST_B_IP).ipUsed).toBe(0);

    // -----------------------------------------------------------------------
    // Part 2: In-flight platform_free Boss Mutator & Oracle Prophecy on HOST_MIGRATED
    // -----------------------------------------------------------------------
    blockStory = false;
    const bossRoomRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': HOST_A_IP },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch4_frostpeak_glacier',
        difficulty: 'hard',
      }),
    });
    expect(bossRoomRes.status).toBe(201);
    const bossCode = ((await bossRoomRes.json()) as { roomCode: string }).roomCode;
    const bossRoom = server.roomManager.getRoomByCode(bossCode)!;
    bossRoom.stopLoop();

    const hostA2 = await TestWsClient.connect(bound.wsUrl, { 'x-forwarded-for': HOST_A_IP });
    const hostB2 = await TestWsClient.connect(bound.wsUrl, { 'x-forwarded-for': HOST_B_IP });
    activeClients.push(hostA2, hostB2);

    hostA2.send({ type: 'JOIN_ROOM', playerName: 'HostA2', roomCode: bossCode });
    await hostA2.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    hostB2.send({ type: 'JOIN_ROOM', playerName: 'HostB2', roomCode: bossCode });
    await hostB2.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(bossRoom.getHostIp()).toBe(HOST_A_IP);

    hostA2.send({ type: 'START_MATCH' });
    await waitUntil(() => bossRoom.machine.getPhase() === 'STORY_BRIEFING');
    await bossRoom.waitForInFlightCompiles();

    hostA2.send({ type: 'SKIP_STORY' });
    await waitUntil(() => bossRoom.machine.getPhase() === 'ROUND_INTRO');
    bossRoom.stepTicks(3 * 30 + 2);
    expect(bossRoom.machine.getPhase()).toBe('ROUND_ACTIVE');

    const hostBRevealIdx = hostB2.messages.length;
    bossRoom.machine.world.pve!.pendingEffects.push(
      { type: 'PVE_ORACLE_TRIGGERED' },
      { type: 'PVE_BOSS_MUTATOR_REQUESTED', bossId: 'cryovex', bossName: 'Cryovex' },
    );
    bossRoom.stepOneTick();
    await Promise.all([oracleStarted, bossStarted]);

    expect(oracleCalls).toBe(1);
    expect(bossCalls).toBe(1);
    expect(server.quotaManager.getDailyUsage(HOST_B_IP).ipUsed).toBe(0);

    // Host A disconnects/leaves -> HOST_MIGRATED promotes Host B (198.51.100.22)
    hostA2.send({ type: 'LEAVE_ROOM' });
    await waitUntil(() => bossRoom.getHostIp() === HOST_B_IP);
    await bossRoom.waitForInFlightCompiles();

    // 1. Host A's in-flight Oracle & Boss Mutator LLM calls were aborted immediately
    expect(oracleAborted).toBe(true);
    expect(bossAborted).toBe(true);
    // 2. Attempt 2 NEVER fired and Host B's daily_quota_ip usage stays strictly 0!
    expect(bossCalls).toBe(1);
    expect(server.quotaManager.getDailyUsage(HOST_B_IP).ipUsed).toBe(0);
    // 3. Stale Oracle was discarded, while the ongoing co-op Boss wave cleanly installed a deterministic fallback mutator!
    expect(bossRoom.machine.world.pve?.oracleProphecy).toBeNull();
    expect(bossRoom.machine.getActiveRules()).toHaveLength(1);
    expect(bossRoom.machine.getActiveRules()[0]!.rule.origin).toBe('fallback');
    const hostBReveal = await hostB2.waitFor<RuleRevealMessage>((m) => m.type === 'RULE_REVEAL', {
      fromIndex: hostBRevealIdx,
    });
    expect(hostBReveal.cards).toHaveLength(1);
    expect(hostBReveal.cards[0]!.rule.origin).toBe('fallback');

    // 4. Promoted Host B has a fresh non-aborted hostSessionAbortController for subsequent Boss Mutators
    blockBoss = false;
    bossRoom.machine.world.pve!.pendingEffects.push({
      type: 'PVE_BOSS_MUTATOR_REQUESTED',
      bossId: 'cryovex',
      bossName: 'Cryovex',
    });
    bossRoom.stepOneTick();
    await bossRoom.waitForInFlightCompiles();
    expect(bossCalls).toBe(2);
    expect(server.quotaManager.getDailyUsage(HOST_B_IP).ipUsed).toBe(1);
    expect(
      bossRoom.machine.getActiveRules().some((r) => r.rule.title === 'Host B Glacial Decree'),
    ).toBe(true);
  }, 15_000);

  it('delegates PvE intermission commands to lowest-joined connected hero when host is disconnected, while enforcing strict retryChapter/nextChapter guards', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
      }),
    });
    const code = ((await createRes.json()) as { roomCode: string }).roomCode;
    const room = server.roomManager.getRoomByCode(code)!;
    room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    const ally1Ws = await TestWsClient.connect(bound.wsUrl);
    const ally2Ws = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs, ally1Ws, ally2Ws);

    hostWs.send({ type: 'JOIN_ROOM', playerName: 'OrigHost', roomCode: code });
    await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    ally1Ws.send({ type: 'JOIN_ROOM', playerName: 'ActingLead', roomCode: code });
    await ally1Ws.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    ally2Ws.send({ type: 'JOIN_ROOM', playerName: 'ThirdHero', roomCode: code });
    await ally2Ws.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    await waitUntil(() => room.machine.world.players.length === 3);

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();
    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');

    // Clear Chapter 1 seamless belt-scroll zones -> CHAPTER_COMPLETE
    clearPveMissionToPhase(room, 'CHAPTER_COMPLETE');
    expect(room.machine.getPhase()).toBe('CHAPTER_COMPLETE');

    const choices = room.machine.world.pve!.relicChoices;
    expect(choices.length).toBeGreaterThanOrEqual(1);

    // 1. Connected host: retryChapter in CHAPTER_COMPLETE -> INVALID_PHASE; arbitrary skipped missionId -> INVALID_MISSION
    const retryErrIdx = hostWs.messages.length;
    hostWs.send({ type: 'RETRY_CHAPTER' });
    const retryErr = await hostWs.waitFor<ServerErrorMessage>((m) => m.type === 'ERROR', {
      fromIndex: retryErrIdx,
    });
    expect(retryErr.code).toBe('INVALID_PHASE');
    expect(retryErr.message).toContain('INVALID_PHASE');

    const skipMissionIdx = hostWs.messages.length;
    hostWs.send({ type: 'NEXT_CHAPTER', missionId: 'ch7_sunken_abyss' });
    const skipErr = await hostWs.waitFor<ServerErrorMessage>((m) => m.type === 'ERROR', {
      fromIndex: skipMissionIdx,
    });
    expect(skipErr.message).toContain('INVALID_MISSION');

    // Connected host: non-host ally1 gets UNAUTHORIZED on PICK_RELIC
    const ally1UnauthIdx = ally1Ws.messages.length;
    ally1Ws.send({ type: 'PICK_RELIC', relicId: choices[0]! });
    const ally1Unauth = await ally1Ws.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'UNAUTHORIZED',
      { fromIndex: ally1UnauthIdx },
    );
    expect(ally1Unauth.code).toBe('UNAUTHORIZED');

    // 2. Host disconnects (still within 15s reconnect grace — hostPlayerId has NOT migrated yet!)
    await hostWs.close();
    await waitUntil(() => {
      const hostId = room.machine.getHostPlayerId();
      const host = room.machine.world.players.find((p) => p.id === hostId);
      return host?.connected === false;
    });

    // ThirdHero (higher join order) STILL gets UNAUTHORIZED
    const ally2UnauthIdx = ally2Ws.messages.length;
    ally2Ws.send({ type: 'PICK_RELIC', relicId: choices[0]! });
    const ally2Unauth = await ally2Ws.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'UNAUTHORIZED',
      { fromIndex: ally2UnauthIdx },
    );
    expect(ally2Unauth.code).toBe('UNAUTHORIZED');

    // ActingLead (lowest-joined connected human) SUCCEEDS on PICK_RELIC and NEXT_CHAPTER!
    const pickIdx = ally2Ws.messages.length;
    ally1Ws.send({ type: 'PICK_RELIC', relicId: choices[0]! });
    await ally2Ws.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.pveState?.relicPickedId === choices[0],
      { fromIndex: pickIdx },
    );

    const nextIdx = ally2Ws.messages.length;
    ally1Ws.send({ type: 'NEXT_CHAPTER' });
    await ally2Ws.waitFor<RoomStateMessage>(
      (m) =>
        m.type === 'ROOM_STATE' &&
        m.state.phase === 'STORY_BRIEFING' &&
        m.state.pveState?.missionId === 'ch_1b_river_rapids',
      { fromIndex: nextIdx },
    );
    await room.waitForInFlightCompiles();

    // ActingLead skips story, wipes squad -> CAMPAIGN_DEFEAT, and SUCCEEDS on RETRY_CHAPTER!
    ally1Ws.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    for (const p of room.machine.world.players) {
      if (p.team === 'heroes') {
        p.stocks = 0;
        p.lifecycle = 'ELIMINATED';
      }
    }
    room.stepTicks(5);
    expect(room.machine.getPhase()).toBe('CAMPAIGN_DEFEAT');

    ally1Ws.send({ type: 'RETRY_CHAPTER' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    expect(room.machine.world.pve?.missionId).toBe('ch_1b_river_rapids');
  }, 15_000);

  it('serves the official site alongside multiplayer and desktop invitations', async () => {
    const server = createMonkeysLawServer({ config: { port: 0, decksDbPath: ':memory:' } });
    activeServers.push(server);
    const { baseUrl } = await server.listen(0);
    const home = await fetch(baseUrl + '/?lang=zh-CN');
    expect(home.status).toBe(200);
    expect(home.headers.get('content-type')).toContain('text/html');
    const html = await home.text();
    expect(html).toContain('https://downloads.monkeyslaw.cc/latest/');
    // The site is one screen: the recording reel, its viewer and the download chooser.
    expect(html.match(/<section\b/g)).toHaveLength(1);
    expect(html).toMatch(/<section\b[^>]*\bid="cinema"/);
    expect(html).toMatch(/<dialog\b[^>]*\bid="media-viewer"/);
    expect(html).toMatch(/<div\b[^>]*\bid="get-game-menu"[^>]*\bpopover\b/);
    expect(html).not.toMatch(/<!-- (?:site|recordings):/);
    const homeFrames = [...html.matchAll(/<a\b[^>]*\bclass="reel-frame"[^>]*>/g)].map(([tag]) => ({
      cell: Number(/data-cell="(\d+)"/.exec(tag)?.[1]),
      slug: /data-frame="([a-z0-9-]+)"/.exec(tag)?.[1],
    }));
    expect(homeFrames.map(({ cell }) => cell).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 16 }, (_, index) => index),
    );
    // Each frame carries everything the viewer shows for its recording, in both languages.
    for (const [tag] of html.matchAll(/<a\b[^>]*\bclass="reel-frame"[^>]*>/g)) {
      for (const field of ['kind', 'caption', 'place', 'mode']) {
        expect(tag).toMatch(new RegExp(`data-${field}-en="[^"]+" data-${field}-zh="[^"]+"`));
      }
      expect(tag).toMatch(/data-poster="\/site\/posters\/[a-z0-9-]+\.webp/);
    }
    expect(new Set(homeFrames.map(({ slug }) => slug)).size).toBe(homeFrames.length);
    const previews = [
      '/site/motion/reel-wide.mp4',
      '/site/motion/reel-small.mp4',
      ...homeFrames.map(({ slug }) => '/site/clips/' + slug + '.mp4'),
    ];
    for (const path of previews) {
      const preview = await fetch(baseUrl + path, { method: 'HEAD' });
      expect(preview.status, path).toBe(200);
      expect(preview.headers.get('content-type')).toBe('video/mp4');
    }
    const assets = [...html.matchAll(/(?:src|href|data-poster)="(\/site\/[^"]+)"/g)].map(
      (match) => match[1]!,
    );
    expect(assets.some((path) => new URL(path, baseUrl).pathname.endsWith('.css'))).toBe(true);
    for (const path of new Set(assets)) {
      const asset = await fetch(baseUrl + path, { method: 'HEAD' });
      expect(asset.status, path).toBe(200);
      expect(Number(asset.headers.get('content-length')), path).toBeGreaterThan(0);
      expect(await asset.text()).toBe('');
    }
    const etag = home.headers.get('etag');
    expect(etag).toBeTruthy();
    const head = await fetch(baseUrl + '/', { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(head.headers.get('content-length')).toBe(String(Buffer.byteLength(html)));
    expect(head.headers.get('etag')).toBe(etag);
    expect(await head.text()).toBe('');
    const cached = await fetch(baseUrl + '/', { headers: { 'if-none-match': etag! } });
    expect(cached.status).toBe(304);
    for (const route of [
      '/?deck=',
      '/site/missing.webp',
      '/art/story/start-crownhold.webp',
      '/audio/bgm/bgm-battle.mp3',
      '/assets/game.js',
      '/site/reel.html',
      '/site/frame.html',
      '/site/index.html',
    ]) {
      expect((await fetch(baseUrl + route)).status).toBe(404);
    }
    for (const route of ['/room/ORCHRD', '/?deck=dk_284']) {
      const res = await fetch(baseUrl + route, { redirect: 'manual' });
      expect(res.status).toBe(302);
      const invitation = new URL(res.headers.get('location')!);
      expect(invitation.searchParams.get('server')).toBe(baseUrl);
      invitation.searchParams.delete('server');
      expect(invitation.href).toBe('monkeyslaw://game' + route);
    }
    expect((await fetch(baseUrl + '/api/health')).status).toBe(200);
  });

  it('serves seekable official site video with byte ranges', async () => {
    const server = createMonkeysLawServer({ config: { port: 0, decksDbPath: ':memory:' } });
    activeServers.push(server);
    const { baseUrl } = await server.listen(0);
    const html = await (await fetch(baseUrl + '/')).text();
    const movie = /["'](\/site\/[a-z0-9_/-]+\.mp4(?:\?[^"']*)?)["']/i.exec(html)?.[1];
    if (!movie) throw new Error('The official homepage must link its gameplay film.');
    const head = await fetch(baseUrl + movie, { method: 'HEAD' });
    const size = Number(head.headers.get('content-length'));
    expect(head.status).toBe(200);
    expect(head.headers.get('content-type')).toBe('video/mp4');
    expect(head.headers.get('accept-ranges')).toBe('bytes');
    expect(size).toBeGreaterThan(2);
    expect(await head.text()).toBe('');
    const movieFile = await readFile(
      new URL(`../../public${new URL(movie, baseUrl).pathname}`, import.meta.url),
    );
    expect(size).toBe(movieFile.length);
    for (const [range, start, end] of [
      ['bytes=0-1', 0, 1],
      ['bytes=-2', size - 2, size - 1],
      [`bytes=${size - 2}-`, size - 2, size - 1],
      [`bytes=${size - 2}-${size + 6}`, size - 2, size - 1],
    ] as const) {
      const response = await fetch(baseUrl + movie, { headers: { range } });
      expect(response.status).toBe(206);
      expect(response.headers.get('content-range')).toBe(`bytes ${start}-${end}/${size}`);
      expect(response.headers.get('content-length')).toBe(String(end - start + 1));
      expect(Buffer.from(await response.arrayBuffer())).toEqual(movieFile.subarray(start, end + 1));
    }
    for (const range of [`bytes=${size}-`, 'bytes=-0', 'bytes=5-3']) {
      const response = await fetch(baseUrl + movie, { headers: { range } });
      expect(response.status).toBe(416);
      expect(response.headers.get('content-range')).toBe(`bytes */${size}`);
      expect(await response.text()).toBe('');
    }
    const cached = await fetch(baseUrl + movie, {
      headers: { 'if-none-match': head.headers.get('etag')!, range: 'bytes=0-1' },
    });
    expect(cached.status).toBe(304);
  });

  it('[B1/F12] rejects conflicting deckId + PvE matchMode across HTTP, RoomManager, and RoomInstance without overwriting PvE mode', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
      maxRoomCreatesPerIpPerMinute: 20,
      maxPendingUnjoinedRoomsPerIp: 20,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const saved = server.deckStore.saveRoomDeck({
      roomId: 'room_deck_src',
      matchId: 'match_deck_src',
      clientIp: '127.0.0.1',
      entries: [
        {
          meta: {
            id: 'deck_rule_1',
            title: 'Bouncy Deck Rule',
            monkeyPawNote: 'Saved PvP deck rule used to verify mutual exclusion with PvE modes.',
            category: 'physics',
            iconEmoji: '🎲',
            fairnessMode: 'symmetric',
          },
          code: VALID_MOD_CODE,
        },
      ],
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const deckId = saved.response.deckId;

    // 1. HTTP POST /api/rooms rejects deckId + pve_campaign and deckId + pve_side_quest with HTTP 400
    for (const matchMode of ['pve_campaign', 'pve_side_quest'] as const) {
      const res = await fetch(`${bound.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deckId, matchMode }),
      });
      expect(res.status).toBe(400);
      const errBody = (await res.json()) as { error: { code: string; message: string } };
      expect(errBody.error.code).toBe('INVALID_REQUEST');
      expect(errBody.error.message).toMatch(/deckId/i);
    }
    expect(server.roomManager.getRoomCount()).toBe(0);

    // 2. Programmatic RoomManager.createRoom rejects conflicting deckId + PvE matchMode
    const mgrRes = await server.roomManager.createRoom({
      deckId,
      matchMode: 'pve_campaign',
      clientIp: '127.0.0.1',
    });
    expect(mgrRes.ok).toBe(false);
    if (!mgrRes.ok) {
      expect(mgrRes.code).toBe('INVALID_DECK');
    }
    expect(server.roomManager.getRoomCount()).toBe(0);

    // 3. Direct RoomInstance.create rejects initialDeck combined with PvE matchMode
    const deckSnapshot = server.deckStore.getDeckSnapshot(deckId)!;
    await expect(
      RoomInstance.create({
        roomId: 'room_pve_deck_guard',
        roomCode: 'GUARD1',
        quotaManager: server.quotaManager,
        compileQueue: server.compileQueue,
        matchMode: 'pve_campaign',
        initialDeck: deckSnapshot,
      }),
    ).rejects.toThrow(/PvE/i);

    // 4. Valid PvP deck room creation succeeds and syncs world.matchMode === 'deck'
    const okRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deckId }),
    });
    expect(okRes.status).toBe(201);
    const okBody = (await okRes.json()) as { roomCode: string };
    const deckRoom = server.roomManager.getRoomByCode(okBody.roomCode)!;
    expect(deckRoom.machine.getConfig().matchMode).toBe('deck');
    expect(deckRoom.machine.world.matchMode).toBe('deck');
  });

  it('[B3] prevents concurrent same-tick Boss Mutators for a single-affinity boss from colliding on duplicate fallback cards', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch4_frostpeak_glacier',
        difficulty: 'normal',
      }),
    });
    expect(createRes.status).toBe(201);
    const code = ((await createRes.json()) as { roomCode: string }).roomCode;
    const room = server.roomManager.getRoomByCode(code)!;
    room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'SingleAffinityTester', roomCode: code });
    await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();
    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    // Queue 2 concurrent Boss Mutators for Cryovex (1 affinity card -> previously 100% duplicate!)
    room.machine.world.pve!.pendingEffects.push(
      { type: 'PVE_BOSS_MUTATOR_REQUESTED', bossId: 'cryovex', bossName: 'Cryovex' },
      { type: 'PVE_BOSS_MUTATOR_REQUESTED', bossId: 'cryovex', bossName: 'Cryovex' },
    );
    room.stepOneTick();
    await room.waitForInFlightCompiles();

    const rules = room.machine.getActiveRules();
    expect(rules).toHaveLength(2);
    expect(rules[0]!.rule.id).not.toBe(rules[1]!.rule.id);
    expect(rules[0]!.rule.title).not.toBe(rules[1]!.rule.title);
    const deckEntries = room.machine.getActiveRuleDeckEntries();
    expect(deckEntries).toHaveLength(2);
    expect(deckEntries[0]!.code).not.toBe(deckEntries[1]!.code);
  });

  it('[B14] broadcasts updated LLM_STATUS quota exhaustion when an in-flight Boss Mutator is aborted by phase transition', async () => {
    const bossStartedGate: { resolve: (() => void) | null } = { resolve: null };
    const bossStarted = new Promise<void>((r) => {
      bossStartedGate.resolve = r;
    });

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-b14-quota-key',
        platformDailyCompilesPerIp: 2,
      },
      providerFactory: (): LlmProviderAdapter => ({
        provider: 'gemini',
        model: DEFAULT_GEMINI_MODEL,
        async generateJson(req) {
          if (req.responseJsonSchema === STORY_BRIEFING_JSON_SCHEMA) {
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                lines: [
                  {
                    speaker: 'Referee',
                    speakerZh: '裁判',
                    portraitId: 'referee',
                    text: 'One quota unit left after briefing.',
                    textZh: '简报后仅剩一次配额。',
                  },
                  {
                    speaker: 'Cryovex',
                    speakerZh: '冰川领主',
                    portraitId: 'cryovex',
                    text: 'Bring it on!',
                    textZh: '放马过来！',
                  },
                ],
              }),
            };
          }
          if (req.systemPrompt === BOSS_MUTATOR_SYSTEM_PROMPT) {
            bossStartedGate.resolve?.();
            await new Promise<void>((resolve) => {
              if (req.signal?.aborted) {
                resolve();
                return;
              }
              req.signal?.addEventListener('abort', () => resolve(), { once: true });
            });
            return { httpStatus: 200, rawText: JSON.stringify(makeValidModCandidate('b14_late')) };
          }
          return { httpStatus: 200, rawText: JSON.stringify(makeValidModCandidate('b14_other')) };
        },
      }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch4_frostpeak_glacier',
        difficulty: 'hard',
      }),
    });
    const code = ((await createRes.json()) as { roomCode: string }).roomCode;
    const room = server.roomManager.getRoomByCode(code)!;
    room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'QuotaWatcher', roomCode: code });
    await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();
    expect(server.quotaManager.getDailyUsage(room.getHostIp()).ipUsed).toBe(1);

    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    // Launch Boss Mutator -> reserves the 2nd (final!) daily quota unit and blocks on provider
    room.machine.world.pve!.pendingEffects.push({
      type: 'PVE_BOSS_MUTATOR_REQUESTED',
      bossId: 'cryovex',
      bossName: 'Cryovex',
    });
    room.stepOneTick();
    await bossStarted;
    expect(server.quotaManager.getDailyUsage(room.getHostIp()).ipUsed).toBe(2);

    const msgIdxBeforeAbort = hostWs.messages.length;
    // Wipe squad -> CAMPAIGN_DEFEAT aborts transitionController mid-flight
    for (const p of room.machine.world.players) {
      if (p.team === 'heroes') {
        p.stocks = 0;
        p.lifecycle = 'ELIMINATED';
      }
    }
    room.stepTicks(5);
    expect(room.machine.getPhase()).toBe('CAMPAIGN_DEFEAT');
    await room.waitForInFlightCompiles();

    // Connected client MUST receive updated LLM_STATUS with remaining=0 & fallback_only, and zero RULE_REVEAL
    const statusMsg = await hostWs.waitFor<LlmStatusMessage>(
      (m) =>
        m.type === 'LLM_STATUS' &&
        m.llmStatus.llmMode === 'fallback_only' &&
        m.llmStatus.platformRemainingToday === 0,
      { fromIndex: msgIdxBeforeAbort },
    );
    expect(statusMsg.notice).toMatch(/exhausted/i);
    expect(hostWs.messages.slice(msgIdxBeforeAbort).some((m) => m.type === 'RULE_REVEAL')).toBe(
      false,
    );
    expect(room.machine.getActiveRules()).toHaveLength(0);
  }, 15_000);

  it('[B15] skips Oracle Prophecy and Boss Mutator quota reservation on same-tick wave clear or squad wipe', async () => {
    let oracleCalls = 0;
    let bossCalls = 0;

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-b15-quota-key',
        platformDailyCompilesPerIp: 20,
      },
      providerFactory: (): LlmProviderAdapter => ({
        provider: 'gemini',
        model: DEFAULT_GEMINI_MODEL,
        async generateJson(req) {
          if (req.responseJsonSchema === STORY_BRIEFING_JSON_SCHEMA) {
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                lines: [
                  {
                    speaker: 'Referee',
                    speakerZh: '裁判',
                    portraitId: 'referee',
                    text: 'Briefing line 1.',
                    textZh: '简报一。',
                  },
                  {
                    speaker: 'Referee',
                    speakerZh: '裁判',
                    portraitId: 'referee',
                    text: 'Briefing line 2.',
                    textZh: '简报二。',
                  },
                ],
              }),
            };
          }
          if (req.responseJsonSchema === ORACLE_PROPHECY_JSON_SCHEMA) {
            oracleCalls += 1;
          }
          if (req.systemPrompt === BOSS_MUTATOR_SYSTEM_PROMPT) {
            bossCalls += 1;
          }
          return { httpStatus: 200, rawText: JSON.stringify(makeValidModCandidate('b15')) };
        },
      }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_side_quest',
        campaignMissionId: 'sq_sprite_sanctuary',
        difficulty: 'normal',
      }),
    });
    const code = ((await createRes.json()) as { roomCode: string }).roomCode;
    const room = server.roomManager.getRoomByCode(code)!;
    room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'SameTickHero', roomCode: code });
    await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();

    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    // Case 1: Same-tick wave clear alongside PVE_ORACLE_TRIGGERED + PVE_BOSS_MUTATOR_REQUESTED
    const usageBeforeWaveClear = server.quotaManager.getDailyUsage(room.getHostIp()).ipUsed;
    const pve = room.machine.world.pve!;
    pve.pendingEffects.push(
      { type: 'PVE_ORACLE_TRIGGERED' },
      { type: 'PVE_BOSS_MUTATOR_REQUESTED', bossId: 'warden_crag', bossName: 'Warden Crag' },
    );
    pve.pendingSpawns.length = 0;
    for (let i = room.machine.world.arena.props.length - 1; i >= 0; i--) {
      if (room.machine.world.arena.props[i]?.corrupted) {
        room.machine.world.arena.props.splice(i, 1);
      }
    }
    for (const p of room.machine.world.players) {
      if (p.team === 'enemies' && p.lifecycle === 'ALIVE') {
        p.hp = 0;
        p.lifecycle = 'ELIMINATED';
        p.stocks = 0;
      }
    }
    room.stepOneTick();
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(room.machine.world.pve?.waveIndex).toBe(2);
    await room.waitForInFlightCompiles();

    expect(oracleCalls).toBe(0);
    expect(bossCalls).toBe(0);
    expect(server.quotaManager.getDailyUsage(room.getHostIp()).ipUsed).toBe(usageBeforeWaveClear);

    // Case 2: Same-tick Wave 2 squad wipe alongside Oracle + Boss Mutator
    const usageBeforeWipe = server.quotaManager.getDailyUsage(room.getHostIp()).ipUsed;
    room.machine.world.pve!.pendingEffects.push(
      { type: 'PVE_ORACLE_TRIGGERED' },
      { type: 'PVE_BOSS_MUTATOR_REQUESTED', bossId: 'warden_crag', bossName: 'Warden Crag' },
    );
    for (const p of room.machine.world.players) {
      if (p.team === 'heroes') {
        p.stocks = 0;
        p.lifecycle = 'ELIMINATED';
      }
    }
    room.stepOneTick();
    expect(room.machine.getPhase()).toBe('CAMPAIGN_DEFEAT');
    await room.waitForInFlightCompiles();

    expect(oracleCalls).toBe(0);
    expect(bossCalls).toBe(0);
    expect(server.quotaManager.getDailyUsage(room.getHostIp()).ipUsed).toBe(usageBeforeWipe);
  }, 15_000);
});
