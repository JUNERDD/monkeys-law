import { SoloSessionHost } from '@monkeys-law/engine';
import {
  DIFFICULTY_LEVELS,
  PHASE_DURATIONS,
  TICK_RATE,
  computeScaledEnemyMaxHp,
  getEnemyArchetype,
  type ClientMessage,
  type RoomStateMessage,
  type ServerMessage,
} from '@monkeys-law/shared';
import { expect, it } from 'vitest';
import { createMonkeysLawServer } from '../index.js';
import { TestWsClient } from './testHelpers.js';

it('carries each lobby tier through the same first wave and restart online and offline', async () => {
  const server = createMonkeysLawServer({ config: { port: 0, decksDbPath: ':memory:' } });
  let client: TestWsClient | undefined;
  const localMessages: ServerMessage[] = [];
  const local = new SoloSessionHost({ onServerMessage: (m) => localMessages.push(m) });
  try {
    const bound = await server.listen(0);
    const result = await server.roomManager.createRoom();
    if (!result.ok) throw new Error(result.message);
    const { room, roomCode } = result;
    const online = await TestWsClient.connect(bound.wsUrl);
    client = online;
    const send = (msg: ClientMessage) => {
      const fromIndex = online.messages.length;
      online.send(msg);
      local.handleClientMessage(msg);
      return fromIndex;
    };
    send({ type: 'JOIN_ROOM', roomCode, playerName: 'Leader', fighterId: 'bramble' });
    await online.waitFor((m) => m.type === 'WELCOME');
    room.stopLoop();
    local.stopLoop();
    expect(room.machine.world.difficulty).toBe('normal');
    expect(local.getMachine().world.difficulty).toBe('normal');

    for (const difficulty of DIFFICULTY_LEVELS) {
      const fromConfig = send({
        type: 'UPDATE_ROOM_CONFIG',
        patch: { matchMode: 'pve_campaign', difficulty, autoFillBots: false },
      });
      await online.waitFor(
        (m) => m.type === 'ROOM_STATE' && m.state.config.difficulty === difficulty,
        { fromIndex: fromConfig },
      );
      const fromStart = send({ type: 'START_MATCH' });
      await online.waitFor((m) => m.type === 'ROOM_STATE' && m.state.phase === 'STORY_BRIEFING', {
        fromIndex: fromStart,
      });
      const fromSkip = send({ type: 'SKIP_STORY' });
      await online.waitFor((m) => m.type === 'ROOM_STATE' && m.state.phase === 'ROUND_INTRO', {
        fromIndex: fromSkip,
      });
      const introTicks = PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 1;
      room.stepTicks(introTicks);
      for (let t = 0; t < introTicks; t++) local.stepTick();
      for (const m of [room.machine, local.getMachine()]) {
        expect(m.world.phase).toBe('ROUND_ACTIVE');
        expect(m.world.players.find((p) => p.enemyKind === 'ironpaw_raider')?.maxHp).toBe(
          computeScaledEnemyMaxHp(getEnemyArchetype('ironpaw_raider').baseHp, difficulty, 1),
        );
      }

      const fromAbort = send({ type: 'ABORT_MATCH' });
      const restarted = await online.waitFor<RoomStateMessage>(
        (m) => m.type === 'ROOM_STATE' && m.state.phase === 'LOBBY_WARMUP',
        { fromIndex: fromAbort },
      );
      expect(restarted.state.config.difficulty).toBe(difficulty);
      expect(localMessages.findLast((m) => m.type === 'ROOM_STATE')?.state.config.difficulty).toBe(
        difficulty,
      );
    }
  } finally {
    local.dispose();
    await client?.close();
    await server.close();
  }
});
