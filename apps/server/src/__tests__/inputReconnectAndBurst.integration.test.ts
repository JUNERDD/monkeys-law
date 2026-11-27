import type { ServerErrorMessage, WelcomeMessage } from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import { TestWsClient, waitUntil } from './testHelpers.js';

describe('WS Input Reconnect Sequence Reset, Multi-Packet Coalescing & Event-Flush Headroom', () => {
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

  it('accepts seq=1 inputs immediately after WS reconnect, coalesces multi-packet ticks, and allows bursty event-driven input flushes', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const ws1 = await TestWsClient.connect(bound.wsUrl);
    const ws2 = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(ws1, ws2);

    ws1.send({ type: 'JOIN_ROOM', playerName: 'ReconPlayer', fighterId: 'bramble' });
    const w1 = await ws1.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    ws2.send({
      type: 'JOIN_ROOM',
      playerName: 'SparPartner',
      roomCode: w1.roomCode,
      fighterId: 'peachy',
    });
    await ws2.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const room = server.roomManager.getRoomByCode(w1.roomCode)!;
    room.stopLoop();

    ws1.send({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { autoFillBots: false, totalRounds: 1, chaosBotEnabled: false },
    });
    await waitUntil(() => room.machine.getConfig().autoFillBots === false);

    ws1.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    // 1. Advance seq to 500 before disconnecting (leave fighter idle & grounded before reconnect)
    ws1.send({
      type: 'INPUT',
      seq: 500,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    await waitUntil(
      () => room.machine.world.players.find((p) => p.id === w1.playerId)?.lastAckSeq === 500,
    );
    room.stepTicks(15);

    // 2. Disconnect & reconnect with reconnectToken (fresh client starts back at seq = 1!)
    await ws1.close();
    await waitUntil(
      () => room.machine.world.players.find((p) => p.id === w1.playerId)?.connected === false,
    );

    const ws1Recon = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(ws1Recon);
    ws1Recon.send({
      type: 'JOIN_ROOM',
      playerName: 'ReconPlayer',
      roomCode: w1.roomCode,
      reconnectToken: w1.reconnectToken,
    });
    const w1Recon = await ws1Recon.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(w1Recon.playerId).toBe(w1.playerId);

    const p1 = room.machine.world.players.find((p) => p.id === w1.playerId)!;
    expect(p1.lastAckSeq).toBe(-1);
    expect(p1.grounded).toBe(true);

    // Fresh seq=1 jump must work immediately (zero lockout!)
    ws1Recon.send({
      type: 'INPUT',
      seq: 1,
      moveX: 0,
      moveY: 0,
      jump: true,
      attack: false,
      special: false,
      shield: false,
    });
    await waitUntil(() => p1.lastAckSeq === 1);
    room.stepOneTick();
    expect(p1.grounded).toBe(false);
    expect(p1.vy).toBeLessThan(0);

    // Land back on platform cleanly
    room.stepTicks(45);
    expect(p1.grounded).toBe(true);

    // 3. Multi-packet-per-tick coalescing over real WS: press Down+Attack then release BEFORE stepOneTick()
    ws1Recon.send({
      type: 'INPUT',
      seq: 2,
      moveX: 0,
      moveY: 1,
      jump: false,
      attack: true,
      special: false,
      shield: false,
    });
    ws1Recon.send({
      type: 'INPUT',
      seq: 3,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
    });
    await waitUntil(() => p1.lastAckSeq === 3);
    room.stepOneTick();
    expect(p1.actionState).toBe('up_tilt');

    // 4. Event-driven burst headroom: 100 rapid INPUT frames stay well below WS_FRAME_BURST + 150/s refill (0 RATE_LIMITED errors)
    const errCountBefore = ws1Recon.messages.filter(
      (m): m is ServerErrorMessage => m.type === 'ERROR' && m.code === 'RATE_LIMITED',
    ).length;
    for (let seq = 4; seq < 104; seq++) {
      ws1Recon.send({
        type: 'INPUT',
        seq,
        moveX: seq % 2 === 0 ? 1 : -1,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      });
    }
    await waitUntil(() => p1.lastAckSeq === 103);
    const errCountAfter = ws1Recon.messages.filter(
      (m): m is ServerErrorMessage => m.type === 'ERROR' && m.code === 'RATE_LIMITED',
    ).length;
    expect(errCountAfter).toBe(errCountBefore);
  });
});
