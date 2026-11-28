import type { MatchMachine } from '@monkeys-law/engine';
import {
  LOCAL_TOWN_RESIDENT_IDS,
  PVE_WORLD_MAP_NODES,
  createInitialEpochState,
  type ConservedEpochState,
  type ServerMessage,
} from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import {
  EpochStore,
  VESPER_SKETCH_BRAWL_UNLOCK_THRESHOLD,
  isValidEpochProfileId,
} from '../api/epochStore.js';
import { openSharedSqliteDb } from '../api/sqliteDb.js';
import { createMonkeysLawServer } from '../app/serverFactory.js';
import { validateConnectionConfig } from '../providers/service/validation.js';
import { isFullRateSnapshotPhase } from '../rooms/instance/clientStreamPacer.js';
import {
  applyMachineEpochState,
  hydrateRoomEpochProfile,
  persistRoomEpochState,
  readMachineEpochState,
  recordRoomSketchBrawlCompletion,
} from '../rooms/instance/epochPersistenceBridge.js';
import type { MessageRouterContext } from '../rooms/instance/messageRouter.js';
import {
  bridgeTalkTownNpc,
  routePveCutsceneAndTownMessage,
} from '../rooms/instance/pveCutsceneAndTownRouter.js';
import { TestWsClient, advanceUntilPhase, waitUntil } from './testHelpers.js';

describe('EpochStore (SQLite WAL Epoch Persistence & Security Boundaries)', () => {
  it('persists schema-validated ConservedEpochState and rejects secret/unknown fields and bad profile IDs', () => {
    const db = openSharedSqliteDb(':memory:');
    try {
      const store = new EpochStore({ db, maxEntries: 3 });

      expect(isValidEpochProfileId('ab')).toBe(false);
      expect(isValidEpochProfileId('../etc/passwd')).toBe(false);
      expect(isValidEpochProfileId('room_abc123')).toBe(true);

      const state: ConservedEpochState = {
        ...createInitialEpochState(),
        cycle: 'chronicle_2',
        rewindCount: 1,
        chronometerAnchorSource: 'gorim_backup_casing',
        oracleRememberedHeroIds: ['bramble', 'gilded'],
        plantedSeals: ['seal_crownlands_quarantine'],
        blindSpotFlags: ['evacuated_flooded_valley'],
      };

      // Rejects payloads attempting to smuggle BYOK API keys or unknown fields
      const rejectedWithSecret = store.saveEpochState('profile_clean', {
        ...state,
        apiKey: 'AIzaSyDoNotPersistThisSecret',
      });
      expect(rejectedWithSecret).toBeNull();
      expect(store.getProfile('profile_clean')).toBeNull();

      const saved = store.saveEpochState('profile_clean', state);
      expect(saved).not.toBeNull();
      expect(saved!.epochState.cycle).toBe('chronicle_2');
      expect(saved!.sketchBrawlMatches).toBe(0);

      const loaded = store.getProfile('profile_clean');
      expect(loaded).not.toBeNull();
      expect(loaded!.epochState).toEqual(state);

      // LRU eviction respects maxEntries = 3
      store.saveEpochState('profile_2', state);
      store.saveEpochState('profile_3', state);
      store.saveEpochState('profile_4', state);
      expect(store.count()).toBe(3);
      expect(store.getProfile('profile_clean')).toBeNull();
      expect(store.getProfile('profile_4')).not.toBeNull();
    } finally {
      db.close();
    }
  });

  it('tracks sketch_brawl_matches and unlocks vesper_playable at >= 5 matches', () => {
    const db = openSharedSqliteDb(':memory:');
    try {
      const store = new EpochStore({ db });
      for (let i = 1; i < VESPER_SKETCH_BRAWL_UNLOCK_THRESHOLD; i++) {
        const rec = store.recordSketchBrawlMatch('profile_sketch');
        expect(rec).not.toBeNull();
        expect(rec!.sketchBrawlMatches).toBe(i);
        expect(rec!.epochState.unlockedChallengerIds).not.toContain('vesper_playable');
      }

      const fifth = store.recordSketchBrawlMatch('profile_sketch');
      expect(fifth).not.toBeNull();
      expect(fifth!.sketchBrawlMatches).toBe(5);
      expect(fifth!.epochState.unlockedChallengerIds).toContain('vesper_playable');
    } finally {
      db.close();
    }
  });
});

describe('Authoritative Cutscene, Walkable Town & Epoch Bridge Wiring', () => {
  it('routes SKIP_STAGE_CUTSCENE, INTERACT_TOWN_PROP, TOWN_MOVE_INTENT and AllTownNpcId to MatchMachine', () => {
    const stageActions: Array<{ clientId: string; msg: unknown }> = [];
    const talkedNpcs: Array<{ clientId: string; npcId: string }> = [];
    let currentEpoch = createInitialEpochState();

    const fakeMachine = {
      handlePveStageAction(clientId: string, msg: unknown): boolean {
        stageActions.push({ clientId, msg });
        return true;
      },
      talkTownNpc(clientId: string, npcId: string): boolean {
        talkedNpcs.push({ clientId, npcId });
        return true;
      },
      getEpochState(): ConservedEpochState {
        return currentEpoch;
      },
      setEpochState(next: ConservedEpochState): void {
        currentEpoch = next;
      },
      recordSketchBrawlCompletion(): ConservedEpochState {
        return currentEpoch;
      },
      drainPendingSideEffects: () => [],
      world: { pve: null },
    } as unknown as MatchMachine;

    const sentErrors: Array<{ code: string; msg: string }> = [];
    const broadcastSnapshotAndRoomState = vi.fn();
    const ctx = {
      roomId: 'room_test_1',
      machine: fakeMachine,
      clients: {
        sendError: (_s: WebSocket, code: string, msg: string) => {
          sentErrors.push({ code, msg });
        },
      },
      dispatchSideEffects: vi.fn(),
      broadcastSnapshotAndRoomState,
    } as unknown as MessageRouterContext;

    const dummySocket = {} as WebSocket;

    routePveCutsceneAndTownMessage(ctx, dummySocket, 'p1', {
      type: 'SKIP_STAGE_CUTSCENE',
      scriptId: 'beat_ch1_intro',
    });
    routePveCutsceneAndTownMessage(ctx, dummySocket, 'p1', {
      type: 'INTERACT_TOWN_PROP',
      propId: 'oakhaven_rift_gate',
    });
    routePveCutsceneAndTownMessage(ctx, dummySocket, 'p1', {
      type: 'TOWN_MOVE_INTENT',
      targetX: 640,
      targetZ: 12,
    });

    expect(stageActions).toHaveLength(3);
    expect(broadcastSnapshotAndRoomState).toHaveBeenCalledTimes(2);
    expect(sentErrors).toHaveLength(0);

    for (const npcId of LOCAL_TOWN_RESIDENT_IDS) {
      const talkRes = bridgeTalkTownNpc(fakeMachine, 'p1', npcId);
      expect(talkRes.ok).toBe(true);
    }
    expect(talkedNpcs).toHaveLength(LOCAL_TOWN_RESIDENT_IDS.length);

    // Epoch persistence bridge & sketch_brawl unlock sync
    const db = openSharedSqliteDb(':memory:');
    try {
      const store = new EpochStore({ db });
      const nextEpoch: ConservedEpochState = {
        ...createInitialEpochState(),
        cycle: 'chronicle_2',
        rewindCount: 1,
      };
      expect(applyMachineEpochState(fakeMachine, nextEpoch)).toBe(true);
      expect(readMachineEpochState(fakeMachine)).toEqual(nextEpoch);
      persistRoomEpochState(fakeMachine, store, 'room_test_1');
      expect(store.getProfile('room_test_1')?.epochState.cycle).toBe('chronicle_2');

      for (let i = 0; i < 5; i++) {
        recordRoomSketchBrawlCompletion(fakeMachine, store, 'room_test_1');
      }
      expect(readMachineEpochState(fakeMachine)?.unlockedChallengerIds).toContain(
        'vesper_playable',
      );
      expect(store.getProfile('room_test_1')?.sketchBrawlMatches).toBe(5);
    } finally {
      db.close();
    }
  });

  it('serves read-only GET /api/epoch/:profileId without exposing credentials', async () => {
    const server = createMonkeysLawServer({
      config: { decksDbPath: ':memory:', compileWorkerCount: 1 },
    });
    const { baseUrl } = await server.listen(0, '127.0.0.1');
    try {
      const badRes = await fetch(`${baseUrl}/api/epoch/x`);
      expect(badRes.status).toBe(400);

      const missingRes = await fetch(`${baseUrl}/api/epoch/profile_missing`);
      expect(missingRes.status).toBe(404);

      const postRes = await fetch(`${baseUrl}/api/epoch/profile_live`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(postRes.status).toBe(404);

      const state: ConservedEpochState = {
        ...createInitialEpochState(),
        cycle: 'convergence_act5',
        rewindCount: 1,
        chronometerMainspringSnapped: true,
        plantedSeals: [
          'seal_crownlands_quarantine',
          'seal_highpeaks_bridge_oath',
          'seal_sunspire_true_ledger',
          'seal_ironcrypt_20tick_audit',
          'seal_brassharbor_ark_manifest',
          'seal_astral_blindfold_shard',
        ],
      };
      server.epochStore.saveEpochState('profile_live', state);

      const okRes = await fetch(`${baseUrl}/api/epoch/profile_live`);
      expect(okRes.status).toBe(200);
      const body = (await okRes.json()) as {
        profileId: string;
        epochState: ConservedEpochState;
        sketchBrawlMatches: number;
      };
      expect(body.profileId).toBe('profile_live');
      expect(body.epochState.cycle).toBe('convergence_act5');
      expect(body.epochState.plantedSeals).toHaveLength(6);
      expect(body.sketchBrawlMatches).toBe(0);
      expect(JSON.stringify(body)).not.toContain('apiKey');
    } finally {
      await server.close();
    }
  });
});

// Keep unused ServerMessage type reference clean
export type _UnusedServerMsgCheck = ServerMessage['type'];

describe('Real RoomInstance + MatchMachine + WebSocket + SQLite EpochStore E2E', () => {
  it('executes real WS SKIP_STAGE_CUTSCENE, INTERACT_TOWN_PROP, TOWN_MOVE_INTENT, LocalTownResidentId TOWN_TALK_NPC, and v4 epoch persistence', async () => {
    const server = createMonkeysLawServer({
      config: { decksDbPath: ':memory:', compileWorkerCount: 1 },
    });
    const { baseUrl, wsUrl } = await server.listen(0, '127.0.0.1');
    let client: TestWsClient | null = null;
    try {
      const oakhavenNode = PVE_WORLD_MAP_NODES.find(
        (n) => n.kind === 'town' && n.townId === 'town_oakhaven',
      );
      expect(oakhavenNode).toBeDefined();

      // 1. Create a real PvE campaign room & connect host over real WebSocket
      const createRes = await fetch(`${baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          matchMode: 'pve_campaign',
          campaignMissionId: 'ch1_crownhold_keep',
          difficulty: 'normal',
        }),
      });
      expect(createRes.status).toBe(201);
      const { roomCode, roomId } = (await createRes.json()) as {
        roomCode: string;
        roomId: string;
      };
      const room = server.roomManager.getRoomById(roomId)!;
      expect(room).toBeDefined();

      client = await TestWsClient.connect(wsUrl);
      client.send({
        type: 'JOIN_ROOM',
        roomCode,
        playerName: 'ChronicleHost',
        fighterId: 'bramble',
        wireEncoding: 'json',
      });
      await client.waitFor((m) => m.type === 'WELCOME');
      room.stopLoop();

      // 2. Sync v4 campaign progress with Chronicle II epochState & unlocked Oakhaven town node
      const syncedEpoch: ConservedEpochState = {
        ...createInitialEpochState(),
        cycle: 'chronicle_2',
        rewindCount: 1,
        chronometerAnchorSource: 'gorim_backup_casing',
        oracleRememberedHeroIds: ['bramble'],
      };
      client.send({
        type: 'SYNC_CAMPAIGN_PROGRESS',
        schemaVersion: 4,
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        unlockedNodeIds: [oakhavenNode!.id],
        partyGold: 250,
        epochState: syncedEpoch,
      });
      await waitUntil(
        () => server.epochStore.getProfile(roomId)?.epochState.cycle === 'chronicle_2',
      );
      expect(room.machine.getEpochState().cycle).toBe('chronicle_2');

      const epochHttpRes = await fetch(`${baseUrl}/api/epoch/${roomId}`);
      expect(epochHttpRes.status).toBe(200);
      const epochHttpBody = (await epochHttpRes.json()) as {
        epochState: ConservedEpochState;
        sketchBrawlMatches: number;
      };
      expect(epochHttpBody.epochState.cycle).toBe('chronicle_2');
      expect(epochHttpBody.epochState.rewindCount).toBe(1);

      // 3. Enter Walkable Sanctuary Town -> TOWN_MOVE_INTENT -> INTERACT_TOWN_PROP -> LocalTownResidentId TOWN_TALK_NPC
      client.send({ type: 'ENTER_MAP_NODE', nodeId: oakhavenNode!.id });
      await waitUntil(() => room.machine.getPhase() === 'PVE_TOWN');
      expect(room.machine.world.pve?.stageStyle).toBe('walkable_town');

      client.send({ type: 'TOWN_MOVE_INTENT', targetX: 420, targetZ: -20 });
      await waitUntil(() => {
        room.stepOneTick();
        const hero = room.machine.world.players.find((p) => p.team === 'heroes');
        return hero !== undefined && Math.abs(hero.x - 420) < 90;
      });

      const errorCountBeforeInteract = client.messages.filter((m) => m.type === 'ERROR').length;
      const snapCountBeforeInteract = client.messages.filter((m) => m.type === 'SNAPSHOT').length;
      client.send({ type: 'INTERACT_TOWN_PROP', propId: 'oak_bounty' });
      await waitUntil(
        () =>
          client!.messages.filter((m) => m.type === 'SNAPSHOT').length > snapCountBeforeInteract,
      );
      expect(client.messages.filter((m) => m.type === 'ERROR').length).toBe(
        errorCountBeforeInteract,
      );

      client.send({ type: 'TOWN_TALK_NPC', npcId: 'npc_oakhaven_maren' });
      await waitUntil(
        () => room.machine.world.pve?.talkedNpcIds.includes('npc_oakhaven_maren') === true,
      );

      // 4. Leave town -> enter Ch 1 stage -> skip live 30Hz StageBeatScript cutscene via real WS SKIP_STAGE_CUTSCENE
      client.send({ type: 'LEAVE_TOWN' });
      await waitUntil(() => room.machine.getPhase() === 'WORLD_MAP');
      client.send({ type: 'ENTER_MAP_NODE', nodeId: 'node_ch1_keep' });
      await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
      client.send({ type: 'SKIP_STORY' });
      await waitUntil(() => room.machine.getPhase() !== 'STORY_BRIEFING');
      advanceUntilPhase(room, 'ROUND_ACTIVE', 600);
      expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

      // Step ticks until stage_enter cutscene is active
      for (let t = 0; t < 10 && !room.machine.world.pve?.activeCutscene; t++) {
        room.stepOneTick();
      }
      const activeScriptId = room.machine.world.pve?.activeCutscene?.scriptId;
      expect(activeScriptId).toBeTruthy();

      client.send({ type: 'SKIP_STAGE_CUTSCENE', scriptId: activeScriptId });
      await waitUntil(() => room.machine.world.pve?.activeCutscene === null);
    } finally {
      if (client) {
        await client.close();
      }
      await server.close();
    }
  });

  it('persists real sketch_brawl match completions in SQLite and unlocks vesper_playable on the 5th match', async () => {
    const server = createMonkeysLawServer({
      config: { decksDbPath: ':memory:', compileWorkerCount: 1 },
    });
    const { baseUrl, wsUrl } = await server.listen(0, '127.0.0.1');
    let client: TestWsClient | null = null;
    try {
      const createRes = await fetch(`${baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          matchMode: 'sketch_brawl',
          stocks: 1,
        }),
      });
      expect(createRes.status).toBe(201);
      const { roomCode, roomId } = (await createRes.json()) as {
        roomCode: string;
        roomId: string;
      };
      const room = server.roomManager.getRoomById(roomId)!;

      client = await TestWsClient.connect(wsUrl);
      client.send({
        type: 'JOIN_ROOM',
        roomCode,
        playerName: 'InkBrawler',
        fighterId: 'bramble',
        wireEncoding: 'json',
      });
      await client.waitFor((m) => m.type === 'WELCOME');
      room.stopLoop();

      for (let matchNum = 1; matchNum <= VESPER_SKETCH_BRAWL_UNLOCK_THRESHOLD; matchNum++) {
        if (matchNum === 1) {
          client.send({ type: 'START_MATCH' });
        } else {
          const prevMatchId = room.machine.getMatchId();
          client.send({ type: 'PLAY_AGAIN', mode: 'replay' });
          await waitUntil(() => room.machine.getMatchId() !== prevMatchId);
          if (room.machine.getPhase() === 'LOBBY_WARMUP') {
            client.send({ type: 'START_MATCH' });
          }
        }
        await waitUntil(
          () =>
            room.machine.getPhase() !== 'LOBBY_WARMUP' &&
            room.machine.getPhase() !== 'MATCH_AWARDS',
        );
        advanceUntilPhase(room, 'ROUND_ACTIVE', 600);
        expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');
        // Fast-forward to the final round so knocking out bots completes the match cleanly into MATCH_AWARDS
        room.machine.world.round = room.machine.getConfig().totalRounds;

        // KO all bots so the host wins the 1-round sketch_brawl match cleanly
        for (const p of room.machine.world.players) {
          if (p.isBot) {
            p.stocks = 1;
            p.x = room.machine.world.arena.blastZone.right + 120;
            p.y = 0;
          }
        }
        advanceUntilPhase(room, 'MATCH_AWARDS', 600);
        expect(room.machine.getPhase()).toBe('MATCH_AWARDS');

        const profile = server.epochStore.getProfile(roomId);
        expect(profile).not.toBeNull();
        expect(profile!.sketchBrawlMatches).toBe(matchNum);
        if (matchNum < VESPER_SKETCH_BRAWL_UNLOCK_THRESHOLD) {
          expect(profile!.epochState.unlockedChallengerIds).not.toContain('vesper_playable');
        } else {
          expect(profile!.epochState.unlockedChallengerIds).toContain('vesper_playable');
          expect(room.machine.getEpochState().unlockedChallengerIds).toContain('vesper_playable');
        }
      }

      const apiRes = await fetch(`${baseUrl}/api/epoch/${roomId}`);
      expect(apiRes.status).toBe(200);
      const apiBody = (await apiRes.json()) as {
        sketchBrawlMatches: number;
        epochState: ConservedEpochState;
      };
      expect(apiBody.sketchBrawlMatches).toBe(5);
      expect(apiBody.epochState.unlockedChallengerIds).toContain('vesper_playable');
    } finally {
      if (client) {
        await client.close();
      }
      await server.close();
    }
  }, 20_000);

  it('rejects deprecated Gemini models on BYOK & provider validation, enforces monotonic epoch sync, and paces PVE_TOWN at 30Hz', async () => {
    expect(isFullRateSnapshotPhase('PVE_TOWN')).toBe(true);
    expect(() =>
      validateConnectionConfig(
        {
          protocol: 'gemini',
          authType: 'api_key',
          baseUrl: '',
          defaultModel: 'gemini-2.5-flash',
          customModels: [],
        },
        {},
      ),
    ).toThrow(/gemini-4-hydrogen/);
    expect(() =>
      validateConnectionConfig(
        {
          protocol: 'gemini',
          authType: 'api_key',
          baseUrl: '',
          defaultModel: 'gemini-4-hydrogen',
          customModels: ['gemini-2.0-flash'],
        },
        {},
      ),
    ).toThrow(/gemini-4-hydrogen/);

    const server = createMonkeysLawServer({
      config: { decksDbPath: ':memory:', compileWorkerCount: 1 },
    });
    const { baseUrl, wsUrl } = await server.listen(0, '127.0.0.1');
    let client: TestWsClient | null = null;
    try {
      const createRes = await fetch(`${baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          matchMode: 'pve_campaign',
          campaignMissionId: 'ch1_crownhold_keep',
          difficulty: 'normal',
        }),
      });
      const { roomCode, roomId } = (await createRes.json()) as {
        roomCode: string;
        roomId: string;
      };
      const room = server.roomManager.getRoomById(roomId)!;
      client = await TestWsClient.connect(wsUrl);
      client.send({
        type: 'JOIN_ROOM',
        roomCode,
        playerName: 'AuditHost',
        fighterId: 'bramble',
        wireEncoding: 'json',
      });
      const welcome = await client.waitFor((m) => m.type === 'WELCOME');
      const token = welcome.type === 'WELCOME' ? welcome.reconnectToken : '';
      room.stopLoop();

      // Deprecated Gemini model rejected with 400 on BYOK route
      const byokRes = await fetch(`${baseUrl}/api/rooms/${roomCode}/llm-config`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          apiKey: 'AIzaSyByokDeprecatedTestKey12345',
        }),
      });
      expect(byokRes.status).toBe(400);
      const byokBody = (await byokRes.json()) as { error?: { code?: string; message?: string } };
      expect(byokBody.error?.code).toBe('INVALID_LLM_CONFIG');
      expect(byokBody.error?.message).toContain('gemini-4-hydrogen');

      // Monotonic EpochStore + SYNC_CAMPAIGN_PROGRESS never rolls back convergence_act5 -> chronicle_1
      const act5State: ConservedEpochState = {
        ...createInitialEpochState(),
        cycle: 'convergence_act5',
        rewindCount: 1,
        chronometerAnchorSource: 'sq_harbor_automaton',
        chronometerMainspringSnapped: true,
        plantedSeals: [
          'seal_crownlands_quarantine',
          'seal_highpeaks_bridge_oath',
          'seal_sunspire_true_ledger',
          'seal_ironcrypt_20tick_audit',
          'seal_brassharbor_ark_manifest',
          'seal_astral_blindfold_shard',
        ],
        unlockedChallengerIds: ['vesper_playable'],
      };
      server.epochStore.saveEpochState('shared_profile_01', act5State);
      expect(hydrateRoomEpochProfile(room.machine, server.epochStore, 'shared_profile_01')).toBe(
        true,
      );
      expect(room.machine.getEpochState().cycle).toBe('convergence_act5');

      // Stale chronicle_1 save into EpochStore does NOT roll back SQLite
      const staleSaved = server.epochStore.saveEpochState(
        'shared_profile_01',
        createInitialEpochState(),
      );
      expect(staleSaved?.epochState.cycle).toBe('convergence_act5');
      expect(staleSaved?.epochState.plantedSeals).toHaveLength(6);
      expect(staleSaved?.epochState.chronometerMainspringSnapped).toBe(true);

      // Stale chronicle_1 WS SYNC_CAMPAIGN_PROGRESS does NOT roll back live MatchMachine or SQLite
      client.send({
        type: 'SYNC_CAMPAIGN_PROGRESS',
        schemaVersion: 4,
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        epochState: createInitialEpochState(),
      });
      await waitUntil(() => client!.messages.filter((m) => m.type === 'SNAPSHOT').length >= 2);
      expect(room.machine.getEpochState().cycle).toBe('convergence_act5');
      expect(room.machine.getEpochState().plantedSeals).toHaveLength(6);
      expect(server.epochStore.getProfile(roomId)?.epochState.cycle).toBe('convergence_act5');
    } finally {
      if (client) {
        await client.close();
      }
      await server.close();
    }
  });
});
