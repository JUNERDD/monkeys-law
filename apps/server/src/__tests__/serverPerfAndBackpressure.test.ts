import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { MatchMachine, buildServerSnapshot } from '@monkeys-law/engine';
import {
  BinarySnapshotDecoder,
  BinarySnapshotEncoder,
  MAX_CATCHUP_STEPS as SHARED_MAX_CATCHUP_STEPS,
  type GamePhase,
  type SensoryEvent,
  type ServerMessage,
  type SnapshotMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import { CompileQueue } from '../api/compileQueue.js';
import { LlmQuotaManager } from '../api/llmQuota.js';
import { openSharedSqliteDb } from '../index.js';
import { DEFAULT_STATIC_ROOT_CACHE_TTL_MS, createStaticSpaHandler } from '../net/ws/staticSpa.js';
import {
  MAX_PENDING_SENSORY_EVENTS,
  RoomClientRegistry,
  SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES,
  SNAPSHOT_PACING_TIER1_BYTES,
  SNAPSHOT_PACING_TIER2_BYTES,
} from '../rooms/instance/clientRegistry.js';
import {
  CLIENT_VISIBILITY_SUSTAINED_HIDDEN_MS,
  CLIENT_VISIBILITY_WAKE_COOLDOWN_MS,
  HIDDEN_CLIENT_PACING_STRIDE,
  applyClientVisibilityTransition,
  broadcastSnapshotFrames,
  bufferSensoryEvents,
  buildEffectiveSnapshotMessage,
  resolveSnapshotPacingStride,
  sendSnapshotToClient,
} from '../rooms/instance/clientStreamPacer.js';
import { MAX_CATCHUP_STEPS, RoomScheduler } from '../rooms/instance/tickLoop.js';
import { STEP_NS, WS_OPEN, type RoomClientRecord } from '../rooms/instance/types.js';
import { RoomInstance, isFullRateSnapshotPhase } from '../rooms/roomInstance.js';
import { removeTempDir } from './testHelpers.js';

interface FakeWsSocket {
  readyState: number;
  bufferedAmount: number;
  readonly sent: Array<string | Uint8Array>;
  send: (payload: string | Uint8Array) => void;
  close: () => void;
}

function createFakeSocket(bufferedAmount = 0): FakeWsSocket {
  const sent: Array<string | Uint8Array> = [];
  return {
    readyState: WS_OPEN,
    bufferedAmount,
    sent,
    send(payload: string | Uint8Array) {
      sent.push(payload);
    },
    close() {
      this.readyState = 3;
    },
  };
}

class FakeServerResponse extends PassThrough {
  statusCode = 0;
  headers: Record<string, string | number | readonly string[]> = {};
  headersSent = false;

  writeHead(
    statusCode: number,
    headers?: Record<string, string | number | readonly string[]>,
  ): this {
    this.statusCode = statusCode;
    if (headers) {
      this.headers = { ...headers };
    }
    this.headersSent = true;
    return this;
  }
}

describe('Server Performance, Backpressure, TickLoop & Async Static SPA', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    while (tempDirs.length > 0) {
      removeTempDir(tempDirs.pop()!);
    }
  });

  describe('RoomClientRegistry WS broadcast backpressure', () => {
    it('skips lossy SNAPSHOT frames for stalled clients while preserving healthy clients and all control messages', () => {
      const registry = new RoomClientRegistry();
      const healthyWs = createFakeSocket(0);
      const stalledWs = createFakeSocket(SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES);

      registry.registerNewClient(
        'p1',
        'tok_healthy',
        healthyWs as unknown as WebSocket,
        '127.0.0.1',
        true,
      );
      registry.registerNewClient(
        'p2',
        'tok_stalled',
        stalledWs as unknown as WebSocket,
        '127.0.0.2',
        false,
      );

      const machine = new MatchMachine({ roomId: 'r_bp', roomCode: 'BP001', matchSeed: 7 });
      const snapshotMsg: ServerMessage = {
        type: 'SNAPSHOT',
        snapshot: buildServerSnapshot(machine.world),
      };
      const roomStateMsg: ServerMessage = {
        type: 'ROOM_STATE',
        state: machine.getRoomStatePayload({ llmMode: 'fallback_only', hasHostKey: false }),
      };
      const errorMsg: ServerMessage = {
        type: 'ERROR',
        code: 'INVALID_PHASE',
        message: 'Must deliver reliable errors even under snapshot backpressure.',
      };
      const llmStatusMsg: ServerMessage = {
        type: 'LLM_STATUS',
        llmStatus: { llmMode: 'fallback_only', hasHostKey: false },
      };

      // 1. Broadcast SNAPSHOT -> healthy receives it, stalled skips it
      registry.broadcast(snapshotMsg, false);
      expect(healthyWs.sent).toHaveLength(1);
      expect(stalledWs.sent).toHaveLength(0);
      expect(registry.getDroppedSnapshotCount()).toBe(1);

      // 2. Reliable control/lifecycle messages MUST NEVER be dropped even while stalled
      registry.broadcast(roomStateMsg, false);
      registry.broadcast(errorMsg, false);
      registry.broadcast(llmStatusMsg, false);

      expect(healthyWs.sent).toHaveLength(4);
      expect(stalledWs.sent).toHaveLength(3);
      expect(
        stalledWs.sent.map((raw) => (JSON.parse(raw as string) as ServerMessage).type),
      ).toEqual(['ROOM_STATE', 'ERROR', 'LLM_STATUS']);
      expect(registry.getDroppedSnapshotCount()).toBe(1);

      // 3. Once stalled client drains below high-water mark, SNAPSHOT delivery resumes
      stalledWs.bufferedAmount = SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES - 1;
      registry.broadcast(snapshotMsg, false);
      expect(healthyWs.sent).toHaveLength(5);
      expect(stalledWs.sent).toHaveLength(4);
      expect((JSON.parse(stalledWs.sent[3] as string) as ServerMessage).type).toBe('SNAPSHOT');
      expect(registry.getDroppedSnapshotCount()).toBe(1);
    });

    it('skips serializing SNAPSHOT when all connected clients are backpressured', () => {
      const registry = new RoomClientRegistry({ snapshotBackpressureHighWaterBytes: 1024 });
      const stalledA = createFakeSocket(2048);
      const stalledB = createFakeSocket(4096);

      registry.registerNewClient('p1', 'tok_a', stalledA as unknown as WebSocket, null, true);
      registry.registerNewClient('p2', 'tok_b', stalledB as unknown as WebSocket, null, false);

      const machine = new MatchMachine({ roomId: 'r_bp2', roomCode: 'BP002', matchSeed: 9 });
      const stringifySpy = vi.spyOn(JSON, 'stringify');

      registry.broadcast({ type: 'SNAPSHOT', snapshot: buildServerSnapshot(machine.world) }, false);

      expect(stalledA.sent).toHaveLength(0);
      expect(stalledB.sent).toHaveLength(0);
      expect(registry.getDroppedSnapshotCount()).toBe(2);
      expect(stringifySpy).not.toHaveBeenCalled();
    });

    it('applies 4-tier adaptive pacing (30Hz / 15Hz / 10Hz / 64KB hard drop) and 1Hz hidden throttling without false drop counts', () => {
      expect(SNAPSHOT_PACING_TIER1_BYTES).toBe(8 * 1024);
      expect(SNAPSHOT_PACING_TIER2_BYTES).toBe(24 * 1024);
      expect(SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES).toBe(64 * 1024);

      const registry = new RoomClientRegistry();
      const wsBin = createFakeSocket(0);
      const record = registry.registerNewClient(
        'p1',
        'tok_pace',
        wsBin as unknown as WebSocket,
        null,
        true,
        'bin_v1',
      );
      const decoder = new BinarySnapshotDecoder();
      const machine = new MatchMachine({ roomId: 'r_pace', roomCode: 'PACE1', matchSeed: 11 });

      // Consume initial keyframe
      registry.broadcast({ type: 'SNAPSHOT', snapshot: buildServerSnapshot(machine.world) }, false);
      expect(wsBin.sent).toHaveLength(1);
      expect(decoder.decode(wsBin.sent[0] as Uint8Array)?.wireMeta).toEqual({
        wireSeq: 1,
        serverDropped: 0,
      });

      // Tier 1 (>= 8KB): stride 2 (15Hz) -> 30 ticks deliver 15 frames, 0 dropped
      wsBin.bufferedAmount = SNAPSHOT_PACING_TIER1_BYTES;
      const beforeTier1 = wsBin.sent.length;
      const encodeSpy = vi.spyOn(record.deltaEncoder, 'encode');
      for (let i = 0; i < 30; i++) {
        registry.broadcast({ type: 'SNAPSHOT', snapshot: machine.tick().snapshot }, false);
      }
      expect(wsBin.sent.length - beforeTier1).toBe(15);
      expect(encodeSpy).toHaveBeenCalledTimes(15);
      expect(registry.getDroppedSnapshotCount()).toBe(0);
      for (let i = beforeTier1; i < wsBin.sent.length; i++) {
        expect(decoder.decode(wsBin.sent[i] as Uint8Array)?.wireMeta?.serverDropped).toBe(0);
      }

      // Tier 2 (>= 24KB): stride 3 (10Hz) -> 30 ticks deliver 10 frames, 0 dropped
      encodeSpy.mockClear();
      wsBin.bufferedAmount = SNAPSHOT_PACING_TIER2_BYTES;
      const beforeTier2 = wsBin.sent.length;
      for (let i = 0; i < 30; i++) {
        registry.broadcast({ type: 'SNAPSHOT', snapshot: machine.tick().snapshot }, false);
      }
      expect(wsBin.sent.length - beforeTier2).toBe(10);
      expect(encodeSpy).toHaveBeenCalledTimes(10);
      expect(registry.getDroppedSnapshotCount()).toBe(0);
      for (let i = beforeTier2; i < wsBin.sent.length; i++) {
        expect(decoder.decode(wsBin.sent[i] as Uint8Array)?.wireMeta?.serverDropped).toBe(0);
      }

      // Tier 3 (>= 64KB): hard drop -> 5 ticks deliver 0 frames, 5 dropped; recovery reports serverDropped: 5
      encodeSpy.mockClear();
      wsBin.bufferedAmount = SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES;
      const beforeTier3 = wsBin.sent.length;
      for (let i = 0; i < 5; i++) {
        registry.broadcast({ type: 'SNAPSHOT', snapshot: machine.tick().snapshot }, false);
      }
      expect(wsBin.sent.length - beforeTier3).toBe(0);
      expect(encodeSpy).not.toHaveBeenCalled();
      expect(registry.getDroppedSnapshotCount()).toBe(5);

      wsBin.bufferedAmount = 0;
      registry.broadcast({ type: 'SNAPSHOT', snapshot: machine.tick().snapshot }, false);
      expect(wsBin.sent.length - beforeTier3).toBe(1);
      const recovered = decoder.decode(wsBin.sent.at(-1) as Uint8Array)!;
      expect(recovered.wireMeta?.serverDropped).toBe(5);

      // Next healthy frame clears serverDropped back to 0
      registry.broadcast({ type: 'SNAPSHOT', snapshot: machine.tick().snapshot }, false);
      expect(decoder.decode(wsBin.sent.at(-1) as Uint8Array)?.wireMeta?.serverDropped).toBe(0);

      // Hidden tab: stride 30 (1Hz) -> 60 ticks deliver 2 frames, 0 new drops
      expect(registry.setClientVisibility('p1', true)).toBe(false);
      const beforeHidden = wsBin.sent.length;
      for (let i = 0; i < 60; i++) {
        registry.broadcast({ type: 'SNAPSHOT', snapshot: machine.tick().snapshot }, false);
      }
      expect(wsBin.sent.length - beforeHidden).toBe(2);
      expect(registry.getDroppedSnapshotCount()).toBe(5);
      for (let i = beforeHidden; i < wsBin.sent.length; i++) {
        expect(decoder.decode(wsBin.sent[i] as Uint8Array)?.wireMeta?.serverDropped).toBe(0);
      }
    });

    it('carries forward sensory events across paced/dropped ticks with a 24-event cap without leaking to healthy clients', () => {
      const registry = new RoomClientRegistry();
      const healthyJson = createFakeSocket(0);
      const pacedJson = createFakeSocket(0);
      const stalledBin = createFakeSocket(0);

      registry.registerNewClient('p1', 't1', healthyJson as unknown as WebSocket, null, true);
      registry.registerNewClient('p2', 't2', pacedJson as unknown as WebSocket, null, false);
      registry.registerNewClient(
        'p3',
        't3',
        stalledBin as unknown as WebSocket,
        null,
        false,
        'bin_v1',
      );

      const machine = new MatchMachine({ roomId: 'r_sfx', roomCode: 'SFX01', matchSeed: 21 });
      const binDecoder = new BinarySnapshotDecoder();

      // Seed initial keyframes for all 3 clients
      registry.broadcast({ type: 'SNAPSHOT', snapshot: buildServerSnapshot(machine.world) }, false);
      binDecoder.decode(stalledBin.sent[0] as Uint8Array);

      // Put pacedJson in Tier 1 (15Hz) and stalledBin in Tier 3 (hard drop)
      pacedJson.bufferedAmount = SNAPSHOT_PACING_TIER1_BYTES;
      stalledBin.bufferedAmount = SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES;

      // Broadcast 1 (pacingCounter becomes 2 -> wait: consume one tick so next is odd!)
      const pacedEv1: SensoryEvent = { k: 'sfx', id: 'bonk', vol: 0.7 };
      const pacedEv2: SensoryEvent = { k: 'sfx', id: 'boom', vol: 0.9 };
      // Tick A: pacingCounter goes from 1 -> 2 (sends for stride 2). First consume tick A cleanly:
      registry.broadcast({ type: 'SNAPSHOT', snapshot: machine.tick().snapshot }, false);
      // Tick B: pacingCounter goes from 2 -> 3 (SKIPPED for stride 2!) with pacedEv1
      const tickB = machine.tick().snapshot;
      registry.broadcast({ type: 'SNAPSHOT', snapshot: { ...tickB, events: [pacedEv1] } }, false);
      expect(pacedJson.sent).toHaveLength(2);

      // Tick C: pacingCounter goes from 3 -> 4 (SENT for stride 2!) with pacedEv2
      const tickC = machine.tick().snapshot;
      registry.broadcast({ type: 'SNAPSHOT', snapshot: { ...tickC, events: [pacedEv2] } }, false);
      expect(pacedJson.sent).toHaveLength(3);
      const pacedDelivered = JSON.parse(pacedJson.sent[2] as string) as SnapshotMessage;
      const healthyDelivered = JSON.parse(healthyJson.sent.at(-1) as string) as SnapshotMessage;
      // Carried-forward event precedes current tick's event for pacedJson, never duplicated to healthyJson
      expect(pacedDelivered.snapshot.events).toEqual([pacedEv1, pacedEv2]);
      expect(healthyDelivered.snapshot.events).toEqual([pacedEv2]);

      // Overflow stalledBin with 30 sensory events across dropped ticks -> bounded to 24 most recent
      const droppedBurst: SensoryEvent[] = Array.from({ length: 30 }, (_, idx) => ({
        k: 'sfx' as const,
        id: 'boing' as const,
        x: idx,
        vol: 0.5,
      }));
      for (const ev of droppedBurst) {
        const snap = machine.tick().snapshot;
        registry.broadcast({ type: 'SNAPSHOT', snapshot: { ...snap, events: [ev] } }, false);
      }
      stalledBin.bufferedAmount = 0;
      const finalEv: SensoryEvent = { k: 'sfx', id: 'zap', vol: 1 };
      const recoveryTick = machine.tick().snapshot;
      registry.broadcast(
        { type: 'SNAPSHOT', snapshot: { ...recoveryTick, events: [finalEv] } },
        false,
      );
      const decodedBin = binDecoder.decode(stalledBin.sent.at(-1) as Uint8Array)!;
      const binEvents = (decodedBin.message as SnapshotMessage).snapshot.events;
      expect(binEvents).toHaveLength(MAX_PENDING_SENSORY_EVENTS + 1);
      expect(binEvents[0]).toEqual(droppedBurst[6]); // oldest 6 evicted; most recent 24 kept
      expect(binEvents.at(-2)).toEqual(droppedBurst[29]);
      expect(binEvents.at(-1)).toEqual(finalEv);
    });

    it('broadcasts SNAPSHOT at 30Hz in combat phases and 5Hz (with immediate event/phase flushes) in modal phases', async () => {
      const fullRatePhases: readonly GamePhase[] = [
        'LOBBY_WARMUP',
        'ROUND_INTRO',
        'ROUND_ACTIVE',
        'WAVE_CLEAR',
        'PVE_TOWN',
      ];
      const modalPhases: readonly GamePhase[] = [
        'ROUND_END',
        'WISH_PHASE',
        'COMPILING',
        'CARD_REVEAL',
        'MATCH_AWARDS',
        'WORLD_MAP',
        'PVE_CROSSROADS',
        'STORY_BRIEFING',
        'CHAPTER_COMPLETE',
        'CAMPAIGN_VICTORY',
        'CAMPAIGN_DEFEAT',
      ];
      for (const phase of fullRatePhases) {
        expect(isFullRateSnapshotPhase(phase)).toBe(true);
      }
      for (const phase of modalPhases) {
        expect(isFullRateSnapshotPhase(phase)).toBe(false);
      }

      const db = openSharedSqliteDb(':memory:');
      const quotaManager = new LlmQuotaManager({ db });
      const compileQueue = new CompileQueue({ workerCount: 1 });
      const room = await RoomInstance.create({
        roomId: 'r_phase_cadence',
        roomCode: 'CAD01',
        matchSeed: 31,
        quotaManager,
        compileQueue,
      });
      try {
        const ws = createFakeSocket(0);
        room.handleJoin(ws as unknown as WebSocket, {
          playerName: 'CadenceHost',
          clientIp: '127.0.0.1',
        });
        room.stopLoop();

        const countSnapshots = (): number =>
          ws.sent.filter((raw) => (JSON.parse(raw as string) as ServerMessage).type === 'SNAPSHOT')
            .length;

        // 1. LOBBY_WARMUP (combat/full-rate): 12 ticks -> 12 SNAPSHOT broadcasts (30Hz)
        const beforeLobby = countSnapshots();
        room.stepTicks(12);
        expect(countSnapshots() - beforeLobby).toBe(12);

        // 2. Modal phase (WISH_PHASE): 18 quiet ticks -> 3 SNAPSHOT broadcasts (5Hz on tick % 6 === 0)
        room.machine.world.phase = 'WISH_PHASE';
        room.machine.world.phaseTimeLeftSec = 20;
        const beforeModal = countSnapshots();
        room.stepTicks(18);
        expect(countSnapshots() - beforeModal).toBe(3);

        // 3. Sensory event on a non-multiple-of-6 modal tick flushes SNAPSHOT immediately
        const beforeEvent = countSnapshots();
        room.handleClientMessage(ws as unknown as WebSocket, { type: 'VIBE_REACT', emoji: '🔥' });
        const evSnap = room.stepOneTick()!;
        expect(evSnap.tick % 6).not.toBe(0);
        expect(countSnapshots() - beforeEvent).toBe(1);
      } finally {
        room.dispose('test_cleanup');
        await compileQueue.dispose();
        db.close();
      }
    });

    it('enforces 64KB hard backpressure and wake cooldown across rapid CLIENT_VISIBILITY toggles without losing keyframe recovery or sensory events', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(10_000);

      const db = openSharedSqliteDb(':memory:');
      const quotaManager = new LlmQuotaManager({ db });
      const compileQueue = new CompileQueue({ workerCount: 1 });
      const room = await RoomInstance.create({
        roomId: 'r_vis_flood',
        roomCode: 'VISF1',
        matchSeed: 41,
        quotaManager,
        compileQueue,
      });

      try {
        const ws = createFakeSocket(0);
        room.handleJoin(ws as unknown as WebSocket, {
          playerName: 'FloodTester',
          clientIp: '127.0.0.1',
          wireEncoding: 'bin_v1',
        });
        room.stopLoop();

        const decoder = new BinarySnapshotDecoder();
        // Step one tick so lastSnapshot exists and initial keyframe is delivered cleanly
        room.stepOneTick();
        const binFramesBeforeStall = ws.sent.filter(
          (f): f is Uint8Array => f instanceof Uint8Array,
        );
        for (const frame of binFramesBeforeStall) {
          expect(decoder.decode(frame)).not.toBeNull();
        }
        ws.sent.length = 0;

        // Stall socket at the 64KB hard backpressure ceiling and accumulate 3 real drops + a sensory event
        ws.bufferedAmount = SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES;
        room.handleClientMessage(ws as unknown as WebSocket, { type: 'VIBE_REACT', emoji: '⚡' });
        room.stepTicks(3);
        expect(ws.sent.filter((f) => f instanceof Uint8Array)).toHaveLength(0);

        // Rapid CLIENT_VISIBILITY toggle flood (20 pairs in 200ms) while >= 64KB MUST emit 0 SNAPSHOT frames!
        for (let i = 0; i < 20; i++) {
          vi.advanceTimersByTime(5);
          room.handleClientMessage(ws as unknown as WebSocket, {
            type: 'CLIENT_VISIBILITY',
            hidden: true,
          });
          vi.advanceTimersByTime(5);
          room.handleClientMessage(ws as unknown as WebSocket, {
            type: 'CLIENT_VISIBILITY',
            hidden: false,
          });
        }
        expect(ws.sent.filter((f) => f instanceof Uint8Array)).toHaveLength(0);

        // Even after waiting past the 1_000ms wake cooldown while STILL >= 64KB, 0 SNAPSHOT frames are queued
        room.handleClientMessage(ws as unknown as WebSocket, {
          type: 'CLIENT_VISIBILITY',
          hidden: true,
        });
        vi.advanceTimersByTime(CLIENT_VISIBILITY_WAKE_COOLDOWN_MS + 250);
        room.handleClientMessage(ws as unknown as WebSocket, {
          type: 'CLIENT_VISIBILITY',
          hidden: false,
        });
        expect(ws.sent.filter((f) => f instanceof Uint8Array)).toHaveLength(0);

        // Drain socket below 64KB -> next tick immediately delivers a full keyframe carrying
        // accumulated serverDropped (3 broadcast + 2 backpressure-blocked wakes = 5) AND preserved sensory event!
        ws.bufferedAmount = 0;
        room.stepOneTick();
        const recoveryFrames = ws.sent.filter((f): f is Uint8Array => f instanceof Uint8Array);
        expect(recoveryFrames).toHaveLength(1);
        const recoveryFrame = recoveryFrames[0]!;
        const decodedRecovery = decoder.decode(recoveryFrame)!;
        expect(decodedRecovery.wireMeta?.serverDropped).toBe(5);
        expect(
          (decodedRecovery.message as SnapshotMessage).snapshot.events.some(
            (ev) => ev.k === 'fx' && ev.preset === 'emoji' && ev.emoji === '⚡',
          ),
        ).toBe(true);

        // Read flags byte of 0x93 frame to confirm forceNextKeyframe was preserved for recovery
        let flagPos = 1;
        while (flagPos < recoveryFrame.byteLength && (recoveryFrame[flagPos]! & 0x80) !== 0) {
          flagPos += 1;
        }
        flagPos += 1;
        while (flagPos < recoveryFrame.byteLength && (recoveryFrame[flagPos]! & 0x80) !== 0) {
          flagPos += 1;
        }
        flagPos += 1;
        expect((recoveryFrame[flagPos]! & 1) !== 0).toBe(true);

        // On a healthy socket, rapid toggles within wake cooldown emit at most 1 immediate wake snapshot
        ws.sent.length = 0;
        vi.advanceTimersByTime(CLIENT_VISIBILITY_WAKE_COOLDOWN_MS + 10);
        for (let i = 0; i < 15; i++) {
          room.handleClientMessage(ws as unknown as WebSocket, {
            type: 'CLIENT_VISIBILITY',
            hidden: true,
          });
          vi.advanceTimersByTime(10);
          room.handleClientMessage(ws as unknown as WebSocket, {
            type: 'CLIENT_VISIBILITY',
            hidden: false,
          });
          vi.advanceTimersByTime(10);
        }
        expect(ws.sent.filter((f) => f instanceof Uint8Array)).toHaveLength(1);
      } finally {
        room.dispose('test_cleanup');
        await compileQueue.dispose();
        db.close();
      }
    });

    it('directly exercises clientStreamPacer helpers (stride, sensory buffer, visibility transitions, and hard-ceiling sendSnapshotToClient)', () => {
      const machine = new MatchMachine({ roomId: 'r_pacer', roomCode: 'PACER', matchSeed: 55 });
      const baseSnap: SnapshotMessage = {
        type: 'SNAPSHOT',
        snapshot: buildServerSnapshot(machine.world),
      };

      const makeClient = (
        socket: FakeWsSocket,
        wireEncoding: 'json' | 'bin_v1' = 'bin_v1',
      ): RoomClientRecord => ({
        playerId: 'p_direct',
        reconnectToken: 'tok_direct',
        ip: '127.0.0.1',
        socket: socket as unknown as WebSocket,
        wireEncoding,
        deltaEncoder: new BinarySnapshotEncoder(),
        pacingCounter: 0,
        pendingDroppedSnapshots: 0,
        pendingSensoryEvents: [],
        isHidden: false,
        hiddenSinceMs: null,
        lastVisibilityWakeMs: Number.NEGATIVE_INFINITY,
        forceNextKeyframe: false,
        lastVibeReactMs: 0,
        lastVoteEvictMs: 0,
        configUpdateTokens: 4,
        lastConfigUpdateRefillMs: 0,
      });

      const sock = createFakeSocket(0);
      const client = makeClient(sock, 'bin_v1');

      // 1. resolveSnapshotPacingStride across all tiers & hidden override
      expect(resolveSnapshotPacingStride(client, 0)).toBe(1);
      expect(resolveSnapshotPacingStride(client, SNAPSHOT_PACING_TIER1_BYTES - 1)).toBe(1);
      expect(resolveSnapshotPacingStride(client, SNAPSHOT_PACING_TIER1_BYTES)).toBe(2);
      expect(resolveSnapshotPacingStride(client, SNAPSHOT_PACING_TIER2_BYTES)).toBe(3);
      client.isHidden = true;
      expect(resolveSnapshotPacingStride(client, 0)).toBe(HIDDEN_CLIENT_PACING_STRIDE);
      expect(resolveSnapshotPacingStride(client, SNAPSHOT_PACING_TIER2_BYTES)).toBe(
        HIDDEN_CLIENT_PACING_STRIDE,
      );
      client.isHidden = false;

      // 2. bufferSensoryEvents & buildEffectiveSnapshotMessage
      bufferSensoryEvents(client, []);
      expect(client.pendingSensoryEvents).toHaveLength(0);
      expect(buildEffectiveSnapshotMessage(baseSnap, [])).toBe(baseSnap);

      const burst: SensoryEvent[] = Array.from({ length: 28 }, (_, idx) => ({
        k: 'sfx' as const,
        id: 'bonk' as const,
        x: idx,
        vol: 0.6,
      }));
      bufferSensoryEvents(client, burst);
      expect(client.pendingSensoryEvents).toHaveLength(MAX_PENDING_SENSORY_EVENTS);
      expect(client.pendingSensoryEvents[0]).toEqual(burst[4]);
      expect(client.pendingSensoryEvents.at(-1)).toEqual(burst[27]);

      const curEv: SensoryEvent = { k: 'sfx', id: 'zap', vol: 1 };
      const effective = buildEffectiveSnapshotMessage(
        { type: 'SNAPSHOT', snapshot: { ...baseSnap.snapshot, events: [curEv] } },
        client.pendingSensoryEvents,
      );
      expect(effective.snapshot.events).toHaveLength(MAX_PENDING_SENSORY_EVENTS + 1);
      expect(effective.snapshot.events[0]).toEqual(burst[4]);
      expect(effective.snapshot.events.at(-1)).toEqual(curEv);

      // 3. applyClientVisibilityTransition: preserves sensory events, gates rapid wakes, and only clears drops on sustained healthy hide
      client.pendingDroppedSnapshots = 4;
      expect(applyClientVisibilityTransition(client, true, 1_000)).toBe(false);
      expect(client.hiddenSinceMs).toBe(1_000);
      // Duplicate hidden=true does not overwrite hiddenSinceMs
      expect(applyClientVisibilityTransition(client, true, 1_500)).toBe(false);
      expect(client.hiddenSinceMs).toBe(1_000);

      // Brief wake while stalled >= 64KB: returns true (first wake), preserves pendingDroppedSnapshots & pendingSensoryEvents
      sock.bufferedAmount = SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES;
      expect(applyClientVisibilityTransition(client, false, 1_100)).toBe(true);
      expect(client.forceNextKeyframe).toBe(true);
      expect(client.pendingDroppedSnapshots).toBe(4);
      expect(client.pendingSensoryEvents).toHaveLength(MAX_PENDING_SENSORY_EVENTS);

      // sendSnapshotToClient enforces 64KB hard ceiling: returns 'dropped', increments pendingDroppedSnapshots, preserves forceNextKeyframe & sensory queue
      expect(sendSnapshotToClient(client, sock as unknown as WebSocket, baseSnap)).toBe('dropped');
      expect(sock.sent).toHaveLength(0);
      expect(client.pendingDroppedSnapshots).toBe(5);
      expect(client.forceNextKeyframe).toBe(true);
      expect(client.pendingSensoryEvents).toHaveLength(MAX_PENDING_SENSORY_EVENTS);

      // Second toggle inside 1_000ms cooldown returns false without clearing anything
      expect(applyClientVisibilityTransition(client, true, 1_200)).toBe(false);
      expect(applyClientVisibilityTransition(client, false, 1_500)).toBe(false);
      expect(client.pendingDroppedSnapshots).toBe(5);
      expect(client.forceNextKeyframe).toBe(true);

      // Sustained hidden >= 1_000ms on a healthy socket (< 64KB) clears stale drops but STILL preserves sensory events!
      sock.bufferedAmount = 0;
      expect(applyClientVisibilityTransition(client, true, 2_000)).toBe(false);
      expect(
        applyClientVisibilityTransition(
          client,
          false,
          2_000 + CLIENT_VISIBILITY_SUSTAINED_HIDDEN_MS,
        ),
      ).toBe(true);
      expect(client.pendingDroppedSnapshots).toBe(0);
      expect(client.pendingSensoryEvents).toHaveLength(MAX_PENDING_SENSORY_EVENTS);
      expect(client.forceNextKeyframe).toBe(true);

      // Healthy sendSnapshotToClient delivers frame, clears pending events & forceNextKeyframe
      expect(sendSnapshotToClient(client, sock as unknown as WebSocket, baseSnap)).toBe('sent');
      expect(sock.sent).toHaveLength(1);
      expect(client.pendingSensoryEvents).toHaveLength(0);
      expect(client.forceNextKeyframe).toBe(false);

      // Closed socket returns 'closed' without counting drops
      const closedSock = createFakeSocket(SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES);
      closedSock.close();
      expect(sendSnapshotToClient(client, closedSock as unknown as WebSocket, baseSnap)).toBe(
        'closed',
      );
      expect(client.pendingDroppedSnapshots).toBe(0);

      // broadcastSnapshotFrames directly counts hard drops while delivering to healthy peers
      const jsonSock = createFakeSocket(0);
      const jsonClient = makeClient(jsonSock, 'json');
      sock.bufferedAmount = SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES;
      expect(
        broadcastSnapshotFrames(
          [client, jsonClient],
          baseSnap,
          SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES,
        ),
      ).toBe(1);
      expect(jsonSock.sent).toHaveLength(1);
      expect(client.pendingDroppedSnapshots).toBe(1);

      // RoomClientRegistry.sendToSocket also enforces high-water ceiling for unregistered & registered sockets
      const reg = new RoomClientRegistry({ snapshotBackpressureHighWaterBytes: 1024 });
      const unregStalled = createFakeSocket(2048);
      reg.sendToSocket(unregStalled as unknown as WebSocket, baseSnap);
      expect(unregStalled.sent).toHaveLength(0);
      expect(reg.getDroppedSnapshotCount()).toBe(1);
    });
  });

  describe('RoomScheduler precision, bounded catchup, and cleanup', () => {
    it('absorbs small OS timer spikes up to MAX_CATCHUP_STEPS and clamps severe stalls', () => {
      expect(MAX_CATCHUP_STEPS).toBe(SHARED_MAX_CATCHUP_STEPS);
      vi.useFakeTimers();
      let nowNs = 1_000_000_000n;
      let steps = 0;

      const scheduler = new RoomScheduler(
        () => {
          steps += 1;
        },
        () => false,
        { nowNs: () => nowNs },
      );

      scheduler.startLoop();
      expect(scheduler.isLoopRunning()).toBe(true);

      // 1. Normal single tick wake (34ms >= 33.33ms STEP_NS -> 1 step, 0.67ms remainder)
      nowNs += 34_000_000n;
      vi.advanceTimersByTime(34);
      expect(steps).toBe(1);

      // 2. Small OS timer spike (~73ms = 2.2 steps) -> executes 2 catchup steps cleanly
      nowNs += 73_000_000n;
      vi.advanceTimersByTime(33);
      expect(steps).toBe(3);

      // 3. Severe stall (500ms = 15 steps) -> strictly capped at MAX_CATCHUP_STEPS (3)
      const beforeStall = steps;
      nowNs += 500_000_000n;
      vi.advanceTimersByTime(34);
      expect(steps - beforeStall).toBe(MAX_CATCHUP_STEPS);

      // 4. Subsequent normal wake executes exactly 1 step (excess lag was clamped cleanly)
      nowNs += STEP_NS;
      vi.advanceTimersByTime(34);
      expect(steps - beforeStall).toBe(MAX_CATCHUP_STEPS + 1);

      // 5. stopAll cancels loop & idle timers with zero leaked timers
      let idleExpired = false;
      scheduler.scheduleIdleEviction(100, () => {
        idleExpired = true;
      });
      scheduler.stopAll();
      expect(scheduler.isLoopRunning()).toBe(false);

      nowNs += 1_000_000_000n;
      vi.advanceTimersByTime(1000);
      expect(steps).toBe(beforeStall + MAX_CATCHUP_STEPS + 1);
      expect(idleExpired).toBe(false);
    });

    it('stops immediately mid-catchup if onTickStep calls stopLoop()', () => {
      vi.useFakeTimers();
      let nowNs = 0n;
      let steps = 0;

      const scheduler = new RoomScheduler(
        () => {
          steps += 1;
          scheduler.stopLoop();
        },
        () => false,
        { nowNs: () => nowNs },
      );

      scheduler.startLoop();
      nowNs += STEP_NS * 3n;
      vi.advanceTimersByTime(34);

      expect(steps).toBe(1);
      expect(scheduler.isLoopRunning()).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('never leaks or duplicates timers when onTickStep synchronously calls stopLoop() then startLoop()', () => {
      vi.useFakeTimers();
      let nowNs = 0n;
      let steps = 0;

      const scheduler = new RoomScheduler(
        () => {
          steps += 1;
          if (steps === 1) {
            scheduler.stopLoop();
            scheduler.startLoop();
          }
        },
        () => false,
        { nowNs: () => nowNs },
      );

      scheduler.startLoop();
      expect(vi.getTimerCount()).toBe(1);

      // Large delta (3 steps worth) wakes generation 1; step 1 synchronously restarts the loop
      nowNs += STEP_NS * 3n;
      vi.advanceTimersByTime(34);

      // Generation 1 must abort cleanly: only 1 step executed, and strictly 1 active timer (no duplicate loop!)
      expect(steps).toBe(1);
      expect(scheduler.isLoopRunning()).toBe(true);
      expect(vi.getTimerCount()).toBe(1);

      // Next normal tick runs strictly 1 step (total 2), confirming no concurrent duplicate loop
      nowNs += 34_000_000n;
      vi.advanceTimersByTime(34);
      expect(steps).toBe(2);
      expect(vi.getTimerCount()).toBe(1);

      // Stopping clears the single active timer cleanly (zero leaked handles)
      scheduler.stopLoop();
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe('Async staticSpa asset serving, traversal security, and stream cleanup', () => {
    it('serves assets & SPA routes asynchronously without sync fs calls and caches realRootDir per handler', async () => {
      const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-async-spa-'));
      tempDirs.push(staticDir);
      fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>Async</title>');
      fs.writeFileSync(path.join(staticDir, 'bundle.js'), 'export const ok = 1;');

      const realpathSyncSpy = vi.spyOn(fs, 'realpathSync');
      const statSyncSpy = vi.spyOn(fs, 'statSync');
      const realpathAsyncSpy = vi.spyOn(fs.promises, 'realpath');

      const serveStaticSpa = createStaticSpaHandler(staticDir);
      const req = { method: 'GET' } as IncomingMessage;
      const res1 = new FakeServerResponse();
      const body1Chunks: Buffer[] = [];
      res1.on('data', (c: Buffer) => body1Chunks.push(c));
      const end1 = new Promise<void>((resolve) => res1.once('finish', () => resolve()));

      const handled1 = await serveStaticSpa(req, res1 as unknown as ServerResponse, '/bundle.js');
      await end1;

      expect(handled1).toBe(true);
      expect(res1.statusCode).toBe(200);
      expect(res1.headers['content-type']).toBe('application/javascript; charset=utf-8');
      expect(Buffer.concat(body1Chunks).toString('utf8')).toBe('export const ok = 1;');

      // Second request reuses cached realRootDir & realIndexFile (only 1 realpath call for candidate!)
      const callsAfterFirst = realpathAsyncSpy.mock.calls.length;
      const res2 = new FakeServerResponse();
      const body2Chunks: Buffer[] = [];
      res2.on('data', (c: Buffer) => body2Chunks.push(c));
      const end2 = new Promise<void>((resolve) => res2.once('finish', () => resolve()));

      const handled2 = await serveStaticSpa(req, res2 as unknown as ServerResponse, '/room/XYZ99');
      await end2;

      expect(handled2).toBe(true);
      expect(res2.statusCode).toBe(200);
      expect(Buffer.concat(body2Chunks).toString('utf8')).toContain('<title>Async</title>');
      expect(realpathAsyncSpy.mock.calls.length - callsAfterFirst).toBe(1);

      // Zero synchronous FS syscalls executed on the event loop!
      expect(realpathSyncSpy).not.toHaveBeenCalled();
      expect(statSyncSpy).not.toHaveBeenCalled();
    });

    it('rejects null bytes, .. traversal, malformed percent-encoding, and escaping symlinks', async () => {
      const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-sec-spa-'));
      const secretDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-sec-out-'));
      tempDirs.push(staticDir, secretDir);

      const secretFile = path.join(secretDir, 'secret.txt');
      fs.writeFileSync(secretFile, 'SUPER_SECRET_PAYLOAD');
      fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html>');
      fs.symlinkSync(secretFile, path.join(staticDir, 'link.txt'));

      const serveStaticSpa = createStaticSpaHandler(staticDir);
      const req = { method: 'GET' } as IncomingMessage;

      const cases: ReadonlyArray<readonly [string, number]> = [
        ['/%00index.html', 400],
        ['/%E0%A4%A', 400],
        ['/%2e%2e/secret.txt', 403],
        ['/link.txt', 403],
      ];

      for (const [pathname, expectedStatus] of cases) {
        const res = new FakeServerResponse();
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        const handled = await serveStaticSpa(req, res as unknown as ServerResponse, pathname);
        expect(handled).toBe(true);
        expect(res.statusCode).toBe(expectedStatus);
        expect(Buffer.concat(chunks).toString('utf8')).not.toContain('SUPER_SECRET_PAYLOAD');
      }

      // Missing staticWebDir -> handler returns false so httpRoutes.ts falls through to 404
      const missingHandler = createStaticSpaHandler(path.join(staticDir, 'does-not-exist'));
      const missingRes = new FakeServerResponse();
      expect(
        await missingHandler(req, missingRes as unknown as ServerResponse, '/missing.js'),
      ).toBe(false);
      expect(missingRes.headersSent).toBe(false);
    });

    it('defers writeHead until stream open, destroys stream on abort, and handles pre-open and mid-stream errors cleanly', async () => {
      const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-abort-spa-'));
      tempDirs.push(staticDir);
      fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html>');
      fs.writeFileSync(path.join(staticDir, 'big.bin'), Buffer.alloc(64 * 1024, 0x41));

      const req = { method: 'GET' } as IncomingMessage;

      // 1. Aborted download after open (res emits 'close') -> destroys underlying ReadStream immediately
      const fakeStream = new PassThrough();
      const destroySpy = vi.spyOn(fakeStream, 'destroy');
      const resAbort = new FakeServerResponse();
      const abortHandler = createStaticSpaHandler(staticDir, {
        createReadStream: () => {
          queueMicrotask(() => fakeStream.emit('open', 42));
          return fakeStream as unknown as fs.ReadStream;
        },
      });

      const handledAbort = await abortHandler(
        req,
        resAbort as unknown as ServerResponse,
        '/big.bin',
      );
      expect(handledAbort).toBe(true);
      expect(resAbort.statusCode).toBe(200);
      expect(fakeStream.destroyed).toBe(false);

      resAbort.emit('close');
      expect(destroySpy).toHaveBeenCalledTimes(1);
      expect(fakeStream.destroyed).toBe(true);

      // 2. Pre-open stream error -> returns clean 500 without immutable cache headers
      const preOpenErrStream = new EventEmitter() as EventEmitter & {
        destroyed: boolean;
        destroy: () => void;
        pipe: () => void;
      };
      preOpenErrStream.destroyed = false;
      preOpenErrStream.destroy = () => {
        preOpenErrStream.destroyed = true;
      };
      preOpenErrStream.pipe = () => {};

      const resPreErr = new FakeServerResponse();
      const preErrHandler = createStaticSpaHandler(staticDir, {
        createReadStream: () => {
          queueMicrotask(() =>
            preOpenErrStream.emit('error', Object.assign(new Error('EACCES'), { code: 'EACCES' })),
          );
          return preOpenErrStream as unknown as fs.ReadStream;
        },
      });
      expect(await preErrHandler(req, resPreErr as unknown as ServerResponse, '/big.bin')).toBe(
        true,
      );
      expect(resPreErr.statusCode).toBe(500);
      expect(resPreErr.headers['cache-control']).not.toContain('immutable');

      // 3. Mid-stream read error after open -> terminates response cleanly without uncaught exception
      const errorStream = new EventEmitter() as EventEmitter & {
        destroyed: boolean;
        destroy: () => void;
        pipe: () => void;
      };
      errorStream.destroyed = false;
      errorStream.destroy = () => {
        errorStream.destroyed = true;
      };
      errorStream.pipe = () => {};

      const resErr = new FakeServerResponse();
      const resDestroySpy = vi.spyOn(resErr, 'destroy');
      const midErrHandler = createStaticSpaHandler(staticDir, {
        createReadStream: () => {
          queueMicrotask(() => errorStream.emit('open', 43));
          return errorStream as unknown as fs.ReadStream;
        },
      });
      await midErrHandler(req, resErr as unknown as ServerResponse, '/big.bin');
      expect(resErr.statusCode).toBe(200);
      errorStream.emit('error', new Error('EIO simulated read failure'));
      expect(resDestroySpy).toHaveBeenCalledTimes(1);
    });

    it('refreshes cached symlink root on blue/green swaps when rel1 stays on disk and never returns HTML for missing assets', async () => {
      const parentDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-swap-spa-'));
      const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-swap-out-'));
      tempDirs.push(parentDir, outsideDir);

      const outsideSecret = path.join(outsideDir, 'secret.txt');
      fs.writeFileSync(outsideSecret, 'SWAP_SECRET_DO_NOT_LEAK');

      const rel1 = path.join(parentDir, 'release-1');
      const rel2 = path.join(parentDir, 'release-2');
      const rel3 = path.join(parentDir, 'release-3');
      fs.mkdirSync(path.join(rel1, 'assets'), { recursive: true });
      fs.mkdirSync(path.join(rel2, 'assets'), { recursive: true });
      fs.mkdirSync(path.join(rel3, 'assets'), { recursive: true });

      fs.writeFileSync(path.join(rel1, 'index.html'), '<title>R1</title>');
      fs.writeFileSync(path.join(rel1, 'app.js'), 'export const ver = 1;');
      fs.writeFileSync(path.join(rel1, 'assets', 'index-rel1.js'), 'export const chunk = "rel1";');
      fs.writeFileSync(path.join(rel2, 'index.html'), '<title>R2</title>');
      fs.writeFileSync(path.join(rel2, 'app.js'), 'export const ver = 2;');
      fs.writeFileSync(path.join(rel2, 'assets', 'index-rel2.js'), 'export const chunk = "rel2";');
      fs.writeFileSync(path.join(rel3, 'index.html'), '<title>R3</title>');
      fs.writeFileSync(path.join(rel3, 'app.js'), 'export const ver = 3;');
      fs.symlinkSync(outsideSecret, path.join(rel3, 'escape.txt'));

      const currentLink = path.join(parentDir, 'current');
      fs.symlinkSync(rel1, currentLink);

      let fakeNowMs = 10_000;
      const serveStaticSpa = createStaticSpaHandler(currentLink, { nowMs: () => fakeNowMs });
      const req = { method: 'GET' } as IncomingMessage;

      const fetchViaSpa = async (
        pathname: string,
      ): Promise<{ status: number; contentType: string | undefined; body: string }> => {
        const res = new FakeServerResponse();
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        const done = new Promise<void>((resolve) => res.once('finish', () => resolve()));
        const handled = await serveStaticSpa(req, res as unknown as ServerResponse, pathname);
        if (handled) {
          await done;
        }
        return {
          status: handled ? res.statusCode : 404,
          contentType: res.headers['content-type'] as string | undefined,
          body: Buffer.concat(chunks).toString('utf8'),
        };
      };

      // 1. Prime cache against release-1
      const r1 = await fetchViaSpa('/app.js');
      expect(r1.status).toBe(200);
      expect(r1.body).toBe('export const ver = 1;');

      // 2. Blue/green atomic symlink swap to release-2 while release-1 REMAINS on disk (within 5s TTL!)
      const tmpLink = path.join(parentDir, 'current.tmp');
      fs.symlinkSync(rel2, tmpLink);
      fs.renameSync(tmpLink, currentLink);

      // Requesting a new hashed rel2 asset immediately refreshes the cached root and serves JS (never stale rel1/index.html!)
      const r2Chunk = await fetchViaSpa('/assets/index-rel2.js');
      expect(r2Chunk.status).toBe(200);
      expect(r2Chunk.contentType).toBe('application/javascript; charset=utf-8');
      expect(r2Chunk.body).toBe('export const chunk = "rel2";');

      // A truly missing asset path returns 404 (handled === false), never 200 text/html
      const missingChunk = await fetchViaSpa('/assets/does-not-exist.js');
      expect(missingChunk.status).toBe(404);
      expect(missingChunk.contentType).toBeUndefined();

      // 3. Delete release-1 and confirm SPA route serves release-2 cleanly
      fs.rmSync(rel1, { recursive: true, force: true });
      const r2Spa = await fetchViaSpa('/room/SWAPPED');
      expect(r2Spa.status).toBe(200);
      expect(r2Spa.body).toContain('<title>R2</title>');

      // 4. Repoint symlink to release-3 while release-2 REMAINS on disk -> refreshes cleanly after TTL
      const tmpLink2 = path.join(parentDir, 'current.tmp2');
      fs.symlinkSync(rel3, tmpLink2);
      fs.renameSync(tmpLink2, currentLink);

      fakeNowMs += DEFAULT_STATIC_ROOT_CACHE_TTL_MS + 1;
      const r3Asset = await fetchViaSpa('/app.js');
      expect(r3Asset.status).toBe(200);
      expect(r3Asset.body).toBe('export const ver = 3;');

      // Path containment still blocks escaping symlink in the newly resolved release-3 root
      const r3Escape = await fetchViaSpa('/escape.txt');
      expect(r3Escape.status).toBe(403);
      expect(r3Escape.body).not.toContain('SWAP_SECRET_DO_NOT_LEAK');
    });
  });
});
