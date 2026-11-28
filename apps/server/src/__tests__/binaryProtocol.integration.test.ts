import { MatchMachine, buildServerSnapshot } from '@monkeys-law/engine';
import {
  BIN_V1_OP_PONG,
  BIN_V1_OP_SNAPSHOT_DELTA,
  BinarySnapshotDecoder,
  ClientMessageSchema,
  SnapshotMessageSchema,
  encodeBinaryInput,
  encodeBinaryPing,
  isFastValidSnapshotMessage,
  type PongMessage,
  type SensoryEvent,
  type ServerErrorMessage,
  type ServerMessage,
  type SnapshotMessage,
  type SnapshotWireMeta,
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

const DELTA_FLAG_KEYFRAME = 1 << 0;

function readDeltaFlagsByte(frame: Uint8Array): number {
  let pos = 1; // skip opcode 0x93
  // skip varuint wireSeq
  while (pos < frame.byteLength && (frame[pos]! & 0x80) !== 0) pos += 1;
  pos += 1;
  // skip varuint serverDropped
  while (pos < frame.byteLength && (frame[pos]! & 0x80) !== 0) pos += 1;
  pos += 1;
  return frame[pos] ?? 0;
}

class BinaryTestWsClient {
  readonly ws: WebSocket;
  readonly messages: ServerMessage[] = [];
  readonly binaryFrameSizes: number[] = [];
  readonly textFrameSizes: number[] = [];
  readonly binaryOps: number[] = [];
  readonly snapshotMetas: SnapshotWireMeta[] = [];
  readonly snapshotFlags: number[] = [];
  private readonly decoder = new BinarySnapshotDecoder();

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
        const decoded = this.decoder.decode(buf);
        if (!decoded) {
          throw new Error(
            `Received undecodable binary server frame (op=0x${buf[0]?.toString(16)})`,
          );
        }
        if (decoded.wireMeta) {
          this.snapshotMetas.push(decoded.wireMeta);
          this.snapshotFlags.push(readDeltaFlagsByte(buf));
        }
        this.messages.push(decoded.message);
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

    // 6. Step simulation tick -> binClient gets binary SNAPSHOT_DELTA (0x93) matching jsonClient's JSON SNAPSHOT
    const binSnapStart = binClient.messages.length;
    const jsonSnapStart = jsonClient.messages.length;
    const binSizeStart = binClient.binaryFrameSizes.length;
    const jsonRawStart = jsonClient.rawFrames.length;
    const metaStart = binClient.snapshotMetas.length;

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

    expect(binClient.binaryOps.slice(binSizeStart)).toContain(BIN_V1_OP_SNAPSHOT_DELTA);
    expect(binSnap).toEqual(jsonSnap);
    expect(SnapshotMessageSchema.safeParse(binSnap).success).toBe(true);
    expect(isFastValidSnapshotMessage(binSnap)).toBe(true);
    expect(binClient.snapshotMetas[metaStart]).toEqual({
      wireSeq: metaStart + 1,
      serverDropped: 0,
    });

    const binBytes = binClient.binaryFrameSizes[binSizeStart]!;
    const jsonBytes = Buffer.byteLength(jsonClient.rawFrames[jsonRawStart]!, 'utf8');
    expect(1 - binBytes / jsonBytes).toBeGreaterThanOrEqual(0.7);

    // 7. Subsequent tick sends compact stateful delta frame with exact parity and monotonic wireSeq
    const binSnapStart2 = binClient.messages.length;
    const jsonSnapStart2 = jsonClient.messages.length;
    const binSizeStart2 = binClient.binaryFrameSizes.length;

    room.stepOneTick();

    await waitUntil(() =>
      binClient.messages.slice(binSnapStart2).some((m) => m.type === 'SNAPSHOT'),
    );
    const jsonSnap2 = await jsonClient.waitFor<SnapshotMessage>((m) => m.type === 'SNAPSHOT', {
      fromIndex: jsonSnapStart2,
    });
    const binSnap2 = binClient.messages
      .slice(binSnapStart2)
      .find((m): m is SnapshotMessage => m.type === 'SNAPSHOT')!;
    expect(binSnap2).toEqual(jsonSnap2);
    expect(binClient.snapshotMetas[metaStart + 1]).toEqual({
      wireSeq: metaStart + 2,
      serverDropped: 0,
    });
    expect((binClient.snapshotFlags[metaStart + 1]! & DELTA_FLAG_KEYFRAME) === 0).toBe(true);
    expect(binClient.binaryFrameSizes[binSizeStart2]!).toBeLessThan(binBytes);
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
    expect(binSockB.sent[0]).toBeInstanceOf(Uint8Array);
    expect((binSockA.sent[0] as Uint8Array)[0]).toBe(BIN_V1_OP_SNAPSHOT_DELTA);
    expect((binSockB.sent[0] as Uint8Array)[0]).toBe(BIN_V1_OP_SNAPSHOT_DELTA);
    // Independent per-client delta encoders decode identically on fresh decoders
    const decA = new BinarySnapshotDecoder();
    const decB = new BinarySnapshotDecoder();
    const frameA = decA.decode(binSockA.sent[0] as Uint8Array)!;
    const frameB = decB.decode(binSockB.sent[0] as Uint8Array)!;
    expect(frameA.message).toEqual(snapMsg);
    expect(frameB.message).toEqual(snapMsg);
    expect(frameA.wireMeta).toEqual({ wireSeq: 1, serverDropped: 0 });
    expect(frameB.wireMeta).toEqual({ wireSeq: 1, serverDropped: 0 });

    // 2. All-backpressured mixed room drops both and skips BOTH JSON.stringify AND deltaEncoder.encode
    const mixedReg = new RoomClientRegistry({ snapshotBackpressureHighWaterBytes: 1024 });
    const stalledJson = createMockSocket(SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES);
    const stalledBin = createMockSocket(SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES);
    mixedReg.registerNewClient('p3', 't3', stalledJson as unknown as WebSocket, null, true, 'json');
    const stalledBinRec = mixedReg.registerNewClient(
      'p4',
      't4',
      stalledBin as unknown as WebSocket,
      null,
      false,
      'bin_v1',
    );
    const encodeSpy = vi.spyOn(stalledBinRec.deltaEncoder, 'encode');

    stringifySpy.mockClear();
    mixedReg.broadcast(snapMsg, false);
    expect(stalledJson.sent).toHaveLength(0);
    expect(stalledBin.sent).toHaveLength(0);
    expect(mixedReg.getDroppedSnapshotCount()).toBe(2);
    expect(stringifySpy).not.toHaveBeenCalled();
    expect(encodeSpy).not.toHaveBeenCalled();
  });

  it('reports per-client serverDropped metadata on backpressure recovery and resets deltaEncoder on reconnect', () => {
    const createMockSocket = (bufferedAmount = 0) => {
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

    const machine = new MatchMachine({ roomId: 'r_delta_rec', roomCode: 'DLTR1', matchSeed: 17 });
    const registry = new RoomClientRegistry();
    const sock1 = createMockSocket(0);
    const record = registry.registerNewClient(
      'p1',
      'tok_reconnect',
      sock1 as unknown as WebSocket,
      null,
      true,
      'bin_v1',
    );

    const decoder1 = new BinarySnapshotDecoder();
    const snap1: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: buildServerSnapshot(machine.world),
    };
    registry.broadcast(snap1, false);
    const dec1 = decoder1.decode(sock1.sent[0] as Uint8Array)!;
    expect(dec1.wireMeta).toEqual({ wireSeq: 1, serverDropped: 0 });
    expect((readDeltaFlagsByte(sock1.sent[0] as Uint8Array) & DELTA_FLAG_KEYFRAME) !== 0).toBe(
      true,
    );

    // Stall above 64KB high-water mark for 3 frames with a sensory event on frame 2
    sock1.bufferedAmount = SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES;
    const droppedEvent: SensoryEvent = { k: 'sfx', id: 'boom', vol: 0.9 };
    for (let i = 0; i < 3; i++) {
      const tickSnap = machine.tick().snapshot;
      const msg: SnapshotMessage =
        i === 1
          ? { type: 'SNAPSHOT', snapshot: { ...tickSnap, events: [droppedEvent] } }
          : { type: 'SNAPSHOT', snapshot: tickSnap };
      registry.broadcast(msg, false);
    }
    expect(sock1.sent).toHaveLength(1);
    expect(registry.getDroppedSnapshotCount()).toBe(3);

    // Recover below tier 1 -> next frame carries serverDropped === 3 + buffered sensory event
    sock1.bufferedAmount = 0;
    const recoverySnap: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: machine.tick().snapshot,
    };
    registry.broadcast(recoverySnap, false);
    expect(sock1.sent).toHaveLength(2);
    const dec2 = decoder1.decode(sock1.sent[1] as Uint8Array)!;
    expect(dec2.wireMeta).toEqual({ wireSeq: 2, serverDropped: 3 });
    expect((dec2.message as SnapshotMessage).snapshot.events).toContainEqual(droppedEvent);

    // Subsequent healthy frame clears serverDropped back to 0
    registry.broadcast({ type: 'SNAPSHOT', snapshot: machine.tick().snapshot }, false);
    const dec3 = decoder1.decode(sock1.sent[2] as Uint8Array)!;
    expect(dec3.wireMeta).toEqual({ wireSeq: 3, serverDropped: 0 });

    // Reconnect on new socket -> resets deltaEncoder & sends fresh keyframe (wireSeq=1, serverDropped=0)
    const sock2 = createMockSocket(0);
    registry.rebindReconnectedClient(record, sock2 as unknown as WebSocket, null, 'bin_v1');
    registry.sendToSocket(sock2 as unknown as WebSocket, {
      type: 'SNAPSHOT',
      snapshot: machine.tick().snapshot,
    });
    const freshDecoder = new BinarySnapshotDecoder();
    const reconnFrame = sock2.sent[0] as Uint8Array;
    const decReconn = freshDecoder.decode(reconnFrame)!;
    expect(decReconn.wireMeta).toEqual({ wireSeq: 1, serverDropped: 0 });
    expect((readDeltaFlagsByte(reconnFrame) & DELTA_FLAG_KEYFRAME) !== 0).toBe(true);
  });

  it('throttles hidden bin_v1 tabs to 1Hz via CLIENT_VISIBILITY fast path and flushes immediate keyframe on foreground return', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const binClient = await BinaryTestWsClient.connect(bound.wsUrl);
    activeBinClients.push(binClient);

    binClient.sendJson({
      type: 'JOIN_ROOM',
      playerName: 'TabHost',
      fighterId: 'bramble',
      wireEncoding: 'bin_v1',
    });
    await waitUntil(() => binClient.messages.some((m) => m.type === 'WELCOME'));
    const welcome = binClient.messages.find((m): m is WelcomeMessage => m.type === 'WELCOME')!;
    const room = server.roomManager.getRoomByCode(welcome.roomCode)!;
    room.stopLoop();

    // Seed initial keyframe snapshot so forceNextKeyframe is consumed
    const initMetaCount = binClient.snapshotMetas.length;
    room.stepOneTick();
    await waitUntil(() => binClient.snapshotMetas.length > initMetaCount);

    // 1. CLIENT_VISIBILITY bypasses ClientMessageSchema.safeParse on valid frames
    const safeParseSpy = vi.spyOn(ClientMessageSchema, 'safeParse');
    binClient.sendJson({ type: 'CLIENT_VISIBILITY', hidden: true });
    // Send a binary ping right after to guarantee FIFO ordering before stepping ticks
    const pongBefore = binClient.messages.filter((m) => m.type === 'PONG').length;
    binClient.sendBinary(encodeBinaryPing({ type: 'PING', clientTimeMs: 1234 }));
    await waitUntil(() => binClient.messages.filter((m) => m.type === 'PONG').length > pongBefore);
    expect(safeParseSpy).not.toHaveBeenCalled();

    // 2. While hidden, 60 ticks deliver exactly 2 keepalive snapshots (1Hz) with serverDropped === 0
    const metasWhileHiddenStart = binClient.snapshotMetas.length;
    room.stepTicks(60);
    const pongAfterHidden = binClient.messages.filter((m) => m.type === 'PONG').length;
    binClient.sendBinary(encodeBinaryPing({ type: 'PING', clientTimeMs: 2345 }));
    await waitUntil(
      () => binClient.messages.filter((m) => m.type === 'PONG').length > pongAfterHidden,
    );
    const hiddenMetas = binClient.snapshotMetas.slice(metasWhileHiddenStart);
    expect(hiddenMetas).toHaveLength(2);
    expect(hiddenMetas.every((m) => m.serverDropped === 0)).toBe(true);

    // 3. Returning to foreground immediately flushes a fresh keyframe snapshot without stepping another tick
    const metasBeforeReturn = binClient.snapshotMetas.length;
    const expectedTick = room.machine.world.matchTick;
    binClient.sendJson({ type: 'CLIENT_VISIBILITY', hidden: false });
    await waitUntil(() => binClient.snapshotMetas.length > metasBeforeReturn);

    expect(safeParseSpy).not.toHaveBeenCalled();
    const returnMeta = binClient.snapshotMetas[metasBeforeReturn]!;
    const returnFlags = binClient.snapshotFlags[metasBeforeReturn]!;
    expect(returnMeta.serverDropped).toBe(0);
    expect((returnFlags & DELTA_FLAG_KEYFRAME) !== 0).toBe(true);
    const latestSnap = binClient.messages
      .filter((m): m is SnapshotMessage => m.type === 'SNAPSHOT')
      .at(-1)!;
    expect(latestSnap.snapshot.tick).toBe(expectedTick);

    // 4. Malformed CLIENT_VISIBILITY falls back to Zod and emits INVALID_MESSAGE
    const errStart = binClient.messages.length;
    binClient.sendJson({ type: 'CLIENT_VISIBILITY', hidden: 'nope' });
    await waitUntil(() => binClient.messages.slice(errStart).some((m) => m.type === 'ERROR'));
    const err = binClient.messages
      .slice(errStart)
      .find((m): m is ServerErrorMessage => m.type === 'ERROR')!;
    expect(err.code).toBe('INVALID_MESSAGE');
    expect(safeParseSpy).toHaveBeenCalledTimes(1);
  });
});
