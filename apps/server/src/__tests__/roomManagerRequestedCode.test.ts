import { afterEach, describe, expect, it } from 'vitest';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';

const activeServers: MonkeysLawServerInstance[] = [];

function spawnTestServer(overrides?: Parameters<typeof createMonkeysLawServer>[0]) {
  const server = createMonkeysLawServer({
    config: {
      decksDbPath: ':memory:',
      credentialBackendMode: 'memory',
      trustProxyHops: 0,
      host: '127.0.0.1',
      port: 0,
      unjoinedRoomGcMs: 60_000,
    },
    maxPendingUnjoinedRoomsPerIp: 10,
    maxRoomCreatesPerIpPerMinute: 20,
    ...overrides,
  });
  activeServers.push(server);
  return server;
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const server = activeServers.pop();
    if (server) {
      await server.close();
    }
  }
});

describe('RoomManager internal requestedRoomCode and compileWorkerUrl', () => {
  it('binds rooms to valid normalized requestedRoomCode values and supports lookup', async () => {
    const server = spawnTestServer();

    const created = await server.roomManager.createRoom({
      requestedRoomCode: '  p2p-8f3k9a  ',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(created.roomCode).toBe('P2P-8F3K9A');
    expect(created.room.roomCode).toBe('P2P-8F3K9A');
    expect(server.roomManager.getRoomByCode('p2p-8f3k9a')).toBe(created.room);

    const minLen = await server.roomManager.createRoom({ requestedRoomCode: 'A1B2' });
    expect(minLen.ok).toBe(true);
    if (minLen.ok) {
      expect(minLen.roomCode).toBe('A1B2');
    }

    const maxLen = await server.roomManager.createRoom({
      requestedRoomCode: 'P2P-1234567890AB',
    });
    expect(maxLen.ok).toBe(true);
    if (maxLen.ok) {
      expect(maxLen.roomCode).toBe('P2P-1234567890AB');
    }
  });

  it('rejects malformed requestedRoomCode values with INVALID_ROOM_CODE without consuming rate limits', async () => {
    const server = spawnTestServer({ maxPendingUnjoinedRoomsPerIp: 1 });
    const invalidCodes = ['', 'ABC', 'P2P_8F3K9A', 'P2P 8F3K9A', 'P2P/8F3K9A', 'A'.repeat(17)];

    for (const raw of invalidCodes) {
      const res = await server.roomManager.createRoom({ requestedRoomCode: raw });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('INVALID_ROOM_CODE');
      }
    }

    // Valid creation still succeeds because invalid requests never recorded rate-limit hits.
    const valid = await server.roomManager.createRoom({ requestedRoomCode: 'P2P-9K2M4X' });
    expect(valid.ok).toBe(true);
  });

  it('rejects duplicate active and concurrent in-flight requestedRoomCode with ROOM_CODE_CONFLICT', async () => {
    const server = spawnTestServer();

    const [first, second] = await Promise.all([
      server.roomManager.createRoom({ requestedRoomCode: 'P2P-8F3K9A' }),
      server.roomManager.createRoom({ requestedRoomCode: 'p2p-8f3k9a' }),
    ]);

    const successes = [first, second].filter((r) => r.ok);
    const failures = [first, second].filter((r) => !r.ok);
    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0]?.code).toBe('ROOM_CODE_CONFLICT');

    // Subsequent sequential collision is also rejected cleanly.
    const third = await server.roomManager.createRoom({ requestedRoomCode: 'P2P-8F3K9A' });
    expect(third.ok).toBe(false);
    if (!third.ok) {
      expect(third.code).toBe('ROOM_CODE_CONFLICT');
    }

    // Evicting the room frees the code for clean reuse.
    const firstOk = successes[0];
    expect(firstOk?.ok).toBe(true);
    if (firstOk?.ok) {
      expect(server.roomManager.evictRoom(firstOk.roomId, 'test_evict')).toBe(true);
    }
    const reused = await server.roomManager.createRoom({ requestedRoomCode: 'P2P-8F3K9A' });
    expect(reused.ok).toBe(true);
  });

  it('never exposes requestedRoomCode on public HTTP POST /api/rooms', async () => {
    const server = spawnTestServer();
    const bound = await server.listen(0, '127.0.0.1');

    const res = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestedRoomCode: 'P2P-8F3K9A' }),
    });

    expect(res.status).toBe(400);
    const payload = (await res.json()) as { error?: { code?: string } };
    expect(payload.error?.code).toBe('INVALID_REQUEST');
    expect(server.roomManager.getRoomByCode('P2P-8F3K9A')).toBeUndefined();
  });

  it('accepts an explicit compileWorkerUrl on createMonkeysLawServer and keeps worker env isolated', async () => {
    const compileWorkerUrl = new URL('../api/compileWorker.ts', import.meta.url);
    const server = spawnTestServer({ compileWorkerUrl });

    const envDiag = await server.compileQueue.inspectWorkerEnv();
    expect(envDiag.hasEnvLlmKey).toBe(false);
    expect(envDiag.envKeyCount).toBe(0);
    expect(envDiag.isMainThread).toBe(false);
  });
});
