import type {
  CommitSketchMessage,
  RoomStateMessage,
  ServerErrorCode,
  ServerErrorMessage,
  SketchDefinedMessage,
  WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import { RoomClientRegistry } from '../rooms/instance/clientRegistry.js';
import type { MessageRouterContext } from '../rooms/instance/messageRouter.js';
import { routeCommitSketchMessage } from '../rooms/instance/sketchMessageHandler.js';
import {
  SKETCH_COMMIT_COOLDOWN_MS,
  SKETCH_ERROR_COOLDOWN_MS,
  WS_OPEN,
  type RoomClientRecord,
} from '../rooms/instance/types.js';
import { TestWsClient } from './testHelpers.js';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Ink Forge Sketch Brawl room integration', () => {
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

  it('switches room to sketch_brawl, broadcasts SKETCH_DEFINED, syncs chalk, and rate-limits floods', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const host = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(host);

    host.send({ type: 'JOIN_ROOM', playerName: 'ChalkHost' });
    const welcome = await host.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    await host.waitFor<RoomStateMessage>((m) => m.type === 'ROOM_STATE');

    host.send({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { matchMode: 'sketch_brawl', sketchDisplayMode: 'raw', autoFillBots: true },
    });
    const updatedState = await host.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.config.matchMode === 'sketch_brawl',
    );
    expect(updatedState.state.config.sketchDisplayMode).toBe('raw');

    // Commit a horizontal platform sketch in LOBBY_WARMUP
    host.send({
      type: 'COMMIT_SKETCH',
      strokes: [
        [
          { x: -80, y: 80 },
          { x: 80, y: 82 },
        ],
      ],
      color: '#FDE047',
    });

    const defined = await host.waitFor<SketchDefinedMessage>((m) => m.type === 'SKETCH_DEFINED');
    expect(defined.sketch.kind).toBe('platform');
    expect(defined.sketch.ownerId).toBe(welcome.playerId);

    // Immediate burst commit hits server SKETCH_COMMIT_COOLDOWN_MS rate limit
    host.send({
      type: 'COMMIT_SKETCH',
      strokes: [
        [
          { x: -60, y: 40 },
          { x: 60, y: 42 },
        ],
      ],
    });
    const rateErr = await host.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'RATE_LIMITED',
    );
    expect(rateErr.code).toBe('RATE_LIMITED');
  });

  it('enforces 280ms cooldown after rejected TOO_SMALL and INSUFFICIENT_CHALK commits and throttles ERROR bursts', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const host = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(host);

    host.send({ type: 'JOIN_ROOM', playerName: 'CooldownHost' });
    await host.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    await host.waitFor<RoomStateMessage>((m) => m.type === 'ROOM_STATE');

    // 1. In standard mode (INVALID_MODE), a rapid burst emits at most 1 INVALID_PHASE error within 250ms
    const stdErrStart = host.messages.length;
    for (let i = 0; i < 10; i++) {
      host.send({
        type: 'COMMIT_SKETCH',
        strokes: [
          [
            { x: -80, y: 80 },
            { x: 80, y: 82 },
          ],
        ],
      });
    }
    const invalidPhaseErr = await host.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'INVALID_PHASE',
      { fromIndex: stdErrStart },
    );
    expect(invalidPhaseErr.code).toBe('INVALID_PHASE');
    await sleep(60);
    const stdErrors = host.messages
      .slice(stdErrStart)
      .filter((m): m is ServerErrorMessage => m.type === 'ERROR');
    expect(stdErrors).toHaveLength(1);

    // Switch to sketch_brawl and wait past both commit (280ms) and error (250ms) cooldowns
    host.send({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { matchMode: 'sketch_brawl', sketchDisplayMode: 'raw', autoFillBots: true },
    });
    await host.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.config.matchMode === 'sketch_brawl',
    );
    await sleep(SKETCH_COMMIT_COOLDOWN_MS + 40);

    // 2. Rejected TOO_SMALL commit still consumes the 280ms cooldown on immediate follow-up
    const tooSmallStart = host.messages.length;
    host.send({
      type: 'COMMIT_SKETCH',
      strokes: [
        [
          { x: 0, y: 0 },
          { x: 4, y: 3 },
        ],
      ],
    });
    host.send({
      type: 'COMMIT_SKETCH',
      strokes: [
        [
          { x: -90, y: 60 },
          { x: 90, y: 62 },
        ],
      ],
    });
    const tooSmallRateErr = await host.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'RATE_LIMITED',
      { fromIndex: tooSmallStart },
    );
    expect(tooSmallRateErr.code).toBe('RATE_LIMITED');
    await sleep(50);
    expect(
      host.messages.slice(tooSmallStart).filter((m) => m.type === 'SKETCH_DEFINED'),
    ).toHaveLength(0);

    // 3. Drain chalk with a large scoped ranged preset, wait past 14-tick engine cooldown (~467ms),
    // trigger INSUFFICIENT_CHALK, then immediately burst 10 commits -> RATE_LIMITED throttled to 1 ERROR
    await sleep(SKETCH_COMMIT_COOLDOWN_MS + 40);
    const drainStart = host.messages.length;
    const expensivePreset = {
      kind: 'ranged' as const,
      sizeRatio: 1,
      angleRad: 0,
      attachment: 'scope' as const,
      offsetX: 0,
      offsetY: -220,
    };
    host.send({ type: 'COMMIT_SKETCH', gamepadPreset: expensivePreset });
    await host.waitFor<SketchDefinedMessage>((m) => m.type === 'SKETCH_DEFINED', {
      fromIndex: drainStart,
    });

    await sleep(540);
    const insuffStart = host.messages.length;
    // First message fails with INSUFFICIENT_CHALK; immediate burst hits RATE_LIMITED (throttled to 1 error)
    host.send({ type: 'COMMIT_SKETCH', gamepadPreset: expensivePreset });
    for (let i = 0; i < 10; i++) {
      host.send({
        type: 'COMMIT_SKETCH',
        strokes: [
          [
            { x: -70, y: 40 },
            { x: 70, y: 42 },
          ],
        ],
      });
    }
    const insuffRateErr = await host.waitFor<ServerErrorMessage>(
      (m) => m.type === 'ERROR' && m.code === 'RATE_LIMITED',
      { fromIndex: insuffStart },
    );
    expect(insuffRateErr.code).toBe('RATE_LIMITED');
    await sleep(60);
    const burstSlice = host.messages.slice(insuffStart);
    expect(burstSlice.filter((m) => m.type === 'SKETCH_DEFINED')).toHaveLength(0);
    expect(burstSlice.filter((m) => m.type === 'ERROR')).toHaveLength(1);
  });

  it('stamps cooldown before commitSketch for every rejection reason and gates errors by SKETCH_ERROR_COOLDOWN_MS', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-28T00:00:10.000Z'));

      const reasons = [
        'INSUFFICIENT_CHALK',
        'TOO_SMALL',
        'ON_COOLDOWN',
        'PLAYER_UNAVAILABLE',
        'INVALID_MODE',
        'INVALID_PHASE',
      ] as const;

      const sampleMsg: CommitSketchMessage = {
        type: 'COMMIT_SKETCH',
        strokes: [
          [
            { x: -80, y: 20 },
            { x: 80, y: 20 },
          ],
        ],
      };

      for (const reason of reasons) {
        const client = {
          playerId: 'p1',
          lastSketchCommitMs: 0,
          lastSketchErrorMs: 0,
        } as RoomClientRecord;
        const sentErrors: ServerErrorCode[] = [];
        const commitSketch = vi.fn(() => ({ ok: false as const, reason }));
        const ctx = {
          clients: {
            getClient: () => client,
            sendError: (_socket: unknown, code: ServerErrorCode) => {
              sentErrors.push(code);
            },
          },
          machine: {
            commitSketch,
            drainPendingSideEffects: () => [],
          },
          dispatchSideEffects: vi.fn(),
        } as unknown as MessageRouterContext;

        const fakeSocket = {} as Parameters<typeof routeCommitSketchMessage>[1];

        // First call executes commitSketch and stamps lastSketchCommitMs even though it fails
        routeCommitSketchMessage(ctx, fakeSocket, 'p1', sampleMsg);
        expect(commitSketch).toHaveBeenCalledTimes(1);
        expect(client.lastSketchCommitMs).toBe(Date.now());

        const isPhaseOrMode = reason === 'INVALID_MODE' || reason === 'INVALID_PHASE';
        expect(sentErrors).toEqual(isPhaseOrMode ? ['INVALID_PHASE'] : []);

        // Immediate rapid burst within 50ms never re-enters commitSketch and emits at most 1 error total
        for (let i = 0; i < 8; i++) {
          vi.advanceTimersByTime(5);
          routeCommitSketchMessage(ctx, fakeSocket, 'p1', sampleMsg);
        }
        expect(commitSketch).toHaveBeenCalledTimes(1);
        expect(sentErrors).toEqual(isPhaseOrMode ? ['INVALID_PHASE'] : ['RATE_LIMITED']);

        // Advance past SKETCH_ERROR_COOLDOWN_MS (250ms) while still inside SKETCH_COMMIT_COOLDOWN_MS (280ms)
        vi.advanceTimersByTime(SKETCH_ERROR_COOLDOWN_MS - 40 + 10);
        routeCommitSketchMessage(ctx, fakeSocket, 'p1', sampleMsg);
        expect(commitSketch).toHaveBeenCalledTimes(1);
        expect(sentErrors).toEqual(
          isPhaseOrMode ? ['INVALID_PHASE', 'RATE_LIMITED'] : ['RATE_LIMITED', 'RATE_LIMITED'],
        );

        // Advance past full SKETCH_COMMIT_COOLDOWN_MS -> next commit reaches machine again
        vi.advanceTimersByTime(SKETCH_COMMIT_COOLDOWN_MS);
        routeCommitSketchMessage(ctx, fakeSocket, 'p1', sampleMsg);
        expect(commitSketch).toHaveBeenCalledTimes(2);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('initializes sketch cooldown timestamps to 0 in RoomClientRegistry and clears records on player/room cleanup', () => {
    const registry = new RoomClientRegistry();
    const closeHost = vi.fn();
    const closeGuest = vi.fn();
    const hostSocket = { readyState: WS_OPEN, close: closeHost } as unknown as WebSocket;
    const guestSocket = { readyState: WS_OPEN, close: closeGuest } as unknown as WebSocket;

    const hostRecord = registry.registerNewClient(
      'p_host',
      'tok_host',
      hostSocket,
      '127.0.0.1',
      true,
    );
    const guestRecord = registry.registerNewClient(
      'p_guest',
      'tok_guest',
      guestSocket,
      '127.0.0.2',
      false,
    );

    expect(hostRecord.lastSketchCommitMs).toBe(0);
    expect(hostRecord.lastSketchErrorMs).toBe(0);
    expect(guestRecord.lastSketchCommitMs).toBe(0);
    expect(guestRecord.lastSketchErrorMs).toBe(0);
    expect(registry.getClient('p_host')).toBe(hostRecord);
    expect(registry.getPlayerIdBySocket(hostSocket)).toBe('p_host');
    expect(registry.getPlayerIdByToken('tok_host')).toBe('p_host');
    expect(registry.getHostIp()).toBe('127.0.0.1');
    expect(registry.getConnectedClientCount()).toBe(2);

    // Individual player cleanup removes maps for that player without disturbing other clients
    registry.cleanupPlayerRecord('p_host');
    expect(registry.getClient('p_host')).toBeUndefined();
    expect(registry.getPlayerIdBySocket(hostSocket)).toBeUndefined();
    expect(registry.getPlayerIdByToken('tok_host')).toBeUndefined();
    expect(registry.getClient('p_guest')).toBe(guestRecord);
    expect(registry.getConnectedClientCount()).toBe(1);

    // Re-running cleanup for an absent player is a safe no-op
    registry.cleanupPlayerRecord('p_host');
    expect(registry.getClient('p_guest')).toBe(guestRecord);

    // Room-wide cleanup closes remaining open sockets and clears all indices + host IP
    registry.closeAndClearAll('room_disposed');
    expect(closeHost).not.toHaveBeenCalled();
    expect(closeGuest).toHaveBeenCalledWith(1001, 'room_disposed');
    expect(registry.getClient('p_guest')).toBeUndefined();
    expect(registry.getPlayerIdBySocket(guestSocket)).toBeUndefined();
    expect(registry.getPlayerIdByToken('tok_guest')).toBeUndefined();
    expect(registry.getHostIp()).toBeNull();
    expect(registry.getConnectedClientCount()).toBe(0);
  });
});
