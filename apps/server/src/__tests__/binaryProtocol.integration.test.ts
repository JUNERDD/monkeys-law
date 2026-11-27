import { MatchMachine, buildServerSnapshot } from '@monkeys-law/engine';
import {
  BIN_V1_OP_PONG,
  BIN_V1_OP_SNAPSHOT,
  ClientMessageSchema,
  SnapshotMessageSchema,
  decodeBinaryServerFrame,
  encodeBinaryInput,
  encodeBinaryPing,
  isFastValidSnapshotMessage,
  type PongMessage,
  type ServerErrorMessage,
  type ServerMessage,
  type SnapshotMessage,
  type WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import {
  RoomClientRegistry,
  SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES,
} from '../rooms/instance/clientRegistry.js';
import { WS_OPEN } from '../rooms/instance/types.js';
import { TestWsClient, waitUntil } from './testHelpers.js';

class BinaryTestWsClient {
  readonly ws: WebSocket;
  readonly messages: ServerMessage[] = [];
  readonly binaryFrameSizes: number[] = [];
  readonly textFrameSizes: number[] = [];
  readonly binaryOps: number[] = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        const buf = Buffer.isBuffer(data)
          ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
          : data instanceof ArrayBuffer
            ? new Uint8Array(data)
            : new Uint8Array(Buffer.concat(data));
        this.binaryFrameSizes.push(buf.byteLength);
        this.binaryOps.push(buf[0] ?? -1);
        const decoded = decodeBinaryServerFrame(buf);
        if (!decoded) {
          throw new Error(
            `Received undecodable binary server frame (op=0x${buf[0]?.toString(16)})`,
          );
        }
        this.messages.push(decoded);
      } else {
        const raw = typeof data === 'string' ? data : data.toString('utf8');
        this.textFrameSizes.push(Buffer.byteLength(raw, 'utf8'));
        this.messages.push(JSON.parse(raw) as ServerMessage);
      }
    });
  }

  static async connect(wsUrl: string): Promise<BinaryTestWsClient> {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WS connect timeout')), 5000);
      ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    return new BinaryTestWsClient(ws);
  }

  sendJson(msg: unknown): void {
    this.ws.send(JSON.stringify(msg));
  }

  sendBinary(bytes: Uint8Array): void {
    this.ws.send(bytes);
  }

  async close(): Promise<void> {
    if (this.ws.readyState === WebSocket.CLOSED) return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => resolve(), 1000);
      this.ws.once('close', () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.close();
    });
  }
}

describe('Server bin_v1 Dual-Mode Negotiation, Binary Frames & Lazy Backpressure', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeBinClients: BinaryTestWsClient[] = [];
  const activeJsonClients: TestWsClient[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    while (activeBinClients.length > 0) await activeBinClients.pop()!.close();
    while (activeJsonClients.length > 0) await activeJsonClients.pop()!.close();
    while (activeServers.length > 0) await activeServers.pop()!.close();
  });

  it('coexists bin_v1 and legacy json clients in one room with exact snapshot parity and binary INPUT/PING', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. Pre-join binary PING -> binary PONG (0x92)
    const binClient = await BinaryTestWsClient.connect(bound.wsUrl);
    activeBinClients.push(binClient);
    binClient.sendBinary(encodeBinaryPing({ type: 'PING', clientTimeMs: 4242.5 }));
    await waitUntil(() => binClient.messages.some((m) => m.type === 'PONG'));
    const prePong = binClient.messages.find((m): m is PongMessage => m.type === 'PONG')!;
    expect(prePong.clientTimeMs).toBe(4242.5);
    expect(binClient.binaryOps).toContain(BIN_V1_OP_PONG);

    // 2. Join with wireEncoding: 'bin_v1' -> WELCOME echoes wireEncoding: 'bin_v1'
    binClient.sendJson({
      type: 'JOIN_ROOM',
      playerName: 'BinHost',
      fighterId: 'bramble',
      wireEncoding: 'bin_v1',
    });
    await waitUntil(() => binClient.messages.some((m) => m.type === 'WELCOME'));
    const binWelcome = binClient.messages.find((m): m is WelcomeMessage => m.type === 'WELCOME')!;
    expect(binWelcome.wireEncoding).toBe('bin_v1');

    // 3. Second legacy JSON client joins same room -> WELCOME omits wireEncoding
    const jsonClient = await TestWsClient.connect(bound.wsUrl);
    activeJsonClients.push(jsonClient);
    jsonClient.send({
      type: 'JOIN_ROOM',
      playerName: 'JsonGuest',
      roomCode: binWelcome.roomCode,
      fighterId: 'voltbean',
    });
    const jsonWelcome = await jsonClient.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(jsonWelcome.wireEncoding).toBeUndefined();
    expect('wireEncoding' in jsonWelcome).toBe(false);

    const room = server.roomManager.getRoomByCode(binWelcome.roomCode)!;
    room.stopLoop();

    // 4. Binary INPUT bypasses Zod safeParse and updates engine state cleanly
    const safeParseSpy = vi.spyOn(ClientMessageSchema, 'safeParse');
    const hostPlayer = room.machine.world.players.find((p) => p.id === binWelcome.playerId)!;
    binClient.sendBinary(
      encodeBinaryInput({
        type: 'INPUT',
        seq: 7,
        moveX: 0.75,
        moveY: -0.5,
        jump: true,
        attack: false,
        special: false,
        shield: false,
        downSkill: true,
        aimX: 1,
        aimY: 0,
      }),
    );
    await waitUntil(() => hostPlayer.lastAckSeq === 7);
    expect(safeParseSpy).not.toHaveBeenCalled();
    expect(hostPlayer.input.moveX).toBeCloseTo(0.75, 4);
    expect(hostPlayer.input.downSkill).toBe(true);

    // 5. Post-join binary PING replies with binary PONG while text PING replies with JSON PONG
    const prevPongCount = binClient.messages.filter((m) => m.type === 'PONG').length;
    binClient.sendBinary(encodeBinaryPing({ type: 'PING', clientTimeMs: 9999 }));
    await waitUntil(
      () => binClient.messages.filter((m) => m.type === 'PONG').length > prevPongCount,
    );
    expect(binClient.binaryOps[binClient.binaryOps.length - 1]).toBe(BIN_V1_OP_PONG);

    jsonClient.send({ type: 'PING', clientTimeMs: 8888 });
    const jsonPong = await jsonClient.waitFor<PongMessage>((m) => m.type === 'PONG');
    expect(jsonPong.clientTimeMs).toBe(8888);

    // 6. Step simulation tick -> binClient gets binary SNAPSHOT (0x91) matching jsonClient's JSON SNAPSHOT
    const binSnapStart = binClient.messages.length;
    const jsonSnapStart = jsonClient.messages.length;
    const binSizeStart = binClient.binaryFrameSizes.length;
    const jsonRawStart = jsonClient.rawFrames.length;

    room.stepOneTick();

    await waitUntil(() =>
      binClient.messages.slice(binSnapStart).some((m) => m.type === 'SNAPSHOT'),
    );
    const jsonSnap = await jsonClient.waitFor<SnapshotMessage>((m) => m.type === 'SNAPSHOT', {
      fromIndex: jsonSnapStart,
    });
    const binSnap = binClient.messages
      .slice(binSnapStart)
      .find((m): m is SnapshotMessage => m.type === 'SNAPSHOT')!;

    expect(binClient.binaryOps.slice(binSizeStart)).toContain(BIN_V1_OP_SNAPSHOT);
    expect(binSnap).toEqual(jsonSnap);
    expect(SnapshotMessageSchema.safeParse(binSnap).success).toBe(true);
    expect(isFastValidSnapshotMessage(binSnap)).toBe(true);

    const binBytes = binClient.binaryFrameSizes[binSizeStart]!;
    const jsonBytes = Buffer.byteLength(jsonClient.rawFrames[jsonRawStart]!, 'utf8');
    expect(1 - binBytes / jsonBytes).toBeGreaterThanOrEqual(0.7);
  });

  it('rejects corrupt binary frames with INVALID_MESSAGE and pre-join binary INPUT with UNAUTHORIZED', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const client = await BinaryTestWsClient.connect(bound.wsUrl);
    activeBinClients.push(client);

    // 1. Corrupt binary opcode -> ERROR INVALID_MESSAGE
    client.sendBinary(new Uint8Array([0xfe, 0x01, 0x02, 0x03]));
    await waitUntil(() => client.messages.some((m) => m.type === 'ERROR'));
    const err1 = client.messages[0] as ServerErrorMessage;
    expect(err1.code).toBe('INVALID_MESSAGE');

    // 2. Oversized binary frame (> 24 B C2S cap) -> ERROR INVALID_MESSAGE
    client.sendBinary(new Uint8Array(64).fill(0x11));
    await waitUntil(() => client.messages.length >= 2);
    expect((client.messages[1] as ServerErrorMessage).code).toBe('INVALID_MESSAGE');

    // 3. Valid binary INPUT before JOIN_ROOM -> ERROR UNAUTHORIZED
    client.sendBinary(
      encodeBinaryInput({
        type: 'INPUT',
        seq: 1,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      }),
    );
    await waitUntil(() => client.messages.length >= 3);
    expect((client.messages[2] as ServerErrorMessage).code).toBe('UNAUTHORIZED');
  });

  it('lazily serializes JSON and bin_v1 independently and skips BOTH when all clients are backpressured', () => {
    const createMockSocket = (bufferedAmount: number) => {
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
    };

    const machine = new MatchMachine({ roomId: 'r_bin_bp', roomCode: 'BINBP', matchSeed: 42 });
    const snapMsg: ServerMessage = {
      type: 'SNAPSHOT',
      snapshot: buildServerSnapshot(machine.world),
    };

    // 1. Bin-only room skips JSON.stringify completely for SNAPSHOT
    const binOnlyReg = new RoomClientRegistry();
    const binSockA = createMockSocket(0);
    const binSockB = createMockSocket(0);
    binOnlyReg.registerNewClient(
      'p1',
      't1',
      binSockA as unknown as WebSocket,
      null,
      true,
      'bin_v1',
    );
    binOnlyReg.registerNewClient(
      'p2',
      't2',
      binSockB as unknown as WebSocket,
      null,
      false,
      'bin_v1',
    );

    const stringifySpy = vi.spyOn(JSON, 'stringify');
    binOnlyReg.broadcast(snapMsg, false);
    expect(stringifySpy).not.toHaveBeenCalled();
    expect(binSockA.sent[0]).toBeInstanceOf(Uint8Array);
    // Fan-out shares exact same encoded Uint8Array buffer across bin_v1 clients
    expect(binSockA.sent[0]).toBe(binSockB.sent[0]);

    // 2. All-backpressured mixed room drops both and skips JSON.stringify completely
    const mixedReg = new RoomClientRegistry({ snapshotBackpressureHighWaterBytes: 1024 });
    const stalledJson = createMockSocket(SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES);
    const stalledBin = createMockSocket(SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES);
    mixedReg.registerNewClient('p3', 't3', stalledJson as unknown as WebSocket, null, true, 'json');
    mixedReg.registerNewClient(
      'p4',
      't4',
      stalledBin as unknown as WebSocket,
      null,
      false,
      'bin_v1',
    );

    stringifySpy.mockClear();
    mixedReg.broadcast(snapMsg, false);
    expect(stalledJson.sent).toHaveLength(0);
    expect(stalledBin.sent).toHaveLength(0);
    expect(mixedReg.getDroppedSnapshotCount()).toBe(2);
    expect(stringifySpy).not.toHaveBeenCalled();
  });
});
