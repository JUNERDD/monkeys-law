import type {
  RoomStateMessage,
  ServerErrorMessage,
  SketchDefinedMessage,
  WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import { TestWsClient } from './testHelpers.js';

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
});
