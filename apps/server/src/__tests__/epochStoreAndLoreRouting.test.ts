import type { MatchMachine } from '@monkeys-law/engine';
import {
  LOCAL_TOWN_RESIDENT_IDS,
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
import {
  applyMachineEpochState,
  persistRoomEpochState,
  readMachineEpochState,
  recordRoomSketchBrawlCompletion,
} from '../rooms/instance/epochPersistenceBridge.js';
import type { MessageRouterContext } from '../rooms/instance/messageRouter.js';
import {
  bridgeTalkTownNpc,
  routePveCutsceneAndTownMessage,
} from '../rooms/instance/pveCutsceneAndTownRouter.js';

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
