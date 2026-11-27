import {
  BIN_V1_OP_INPUT,
  BIN_V1_OP_PING,
  decodeBinaryClientFrame,
  encodeBinaryPong,
  encodeBinarySnapshot,
  type PongMessage,
  type SnapshotMessage,
} from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  GameTransport,
  type WebSocketCloseEventLike,
  type WebSocketLike,
} from '../transport/GameTransport.js';
import { parseServerFrame } from '../transport/wsProtocol.js';
import { wrapBrowserWebSocket } from '../transport/wsTypes.js';
import { makePlayer, makeSnapshot } from './helpers/snapshotFixtures.js';

class BinaryFakeWebSocket implements WebSocketLike {
  readyState = 0;
  binaryType: string | undefined;
  readonly sent: Array<string | Uint8Array | ArrayBuffer> = [];
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: WebSocketCloseEventLike) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;

  constructor(binaryType?: string) {
    this.binaryType = binaryType;
  }

  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }

  receiveRaw(data: unknown): void {
    this.onmessage?.({ data });
  }

  receiveJson(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  send(data: string | Uint8Array | ArrayBuffer): void {
    this.sent.push(data);
  }

  close(code?: number, reason?: string): void {
    this.readyState = 3;
    this.onclose?.({
      ...(code !== undefined ? { code } : {}),
      ...(reason !== undefined ? { reason } : {}),
    });
  }
}

describe('Web Binary Transport (bin_v1 Negotiation, Framing & Fallback)', () => {
  it('sets binaryType = arraybuffer in wrapBrowserWebSocket and forwards binary frames', () => {
    const sent: unknown[] = [];
    const mockBrowserWs = {
      readyState: 1,
      binaryType: 'blob',
      send(data: unknown) {
        sent.push(data);
      },
      close() {},
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
    };

    const wrapped = wrapBrowserWebSocket(mockBrowserWs as unknown as WebSocket);
    expect(mockBrowserWs.binaryType).toBe('arraybuffer');
    expect(wrapped.binaryType).toBe('arraybuffer');

    const payload = new Uint8Array([BIN_V1_OP_PING, 0, 0, 0, 0, 0, 0, 0, 0]);
    wrapped.send(payload);
    expect(sent[0]).toBe(payload);
  });

  it('negotiates bin_v1 on binaryType=arraybuffer sockets, sends binary INPUT/PING, keeps cold messages JSON, and decodes binary SNAPSHOT/PONG', () => {
    const sockets: BinaryFakeWebSocket[] = [];
    const snapshots: SnapshotMessage[] = [];
    const pongs: PongMessage[] = [];
    const onProtocolError = vi.fn();

    const transport = new GameTransport(
      {
        onSnapshot: (m) => snapshots.push(m),
        onPong: (m) => pongs.push(m),
        onProtocolError,
      },
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: null,
        nowMs: () => 55555,
        createWebSocket: () => {
          const ws = new BinaryFakeWebSocket('arraybuffer');
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'Bramble', roomCode: 'BIN1' });
    const sock = sockets[0]!;
    sock.open();

    // 1. JOIN_ROOM is JSON requesting wireEncoding: 'bin_v1'
    expect(typeof sock.sent[0]).toBe('string');
    expect(JSON.parse(sock.sent[0] as string)).toMatchObject({
      type: 'JOIN_ROOM',
      playerName: 'Bramble',
      roomCode: 'BIN1',
      wireEncoding: 'bin_v1',
    });
    expect(transport.getWireEncoding()).toBe('json');

    // 2. Server WELCOME echoes wireEncoding: 'bin_v1' -> upgrades outbound hot path
    sock.receiveJson({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_bin',
      roomCode: 'BIN1',
      roomId: 'r_bin',
      isHost: true,
      serverTimeMs: 55560,
      wireEncoding: 'bin_v1',
    });
    expect(transport.getWireEncoding()).toBe('bin_v1');

    // 3. sendInput and sendPing emit compact binary Uint8Arrays
    expect(
      transport.sendInput({
        seq: 11,
        moveX: -0.5,
        moveY: 0.25,
        jump: true,
        attack: false,
        special: true,
        shield: false,
        aimX: 1,
        aimY: 0,
      }),
    ).toBe(true);
    expect(transport.sendPing()).toBe(true);

    const inputFrame = sock.sent[1];
    expect(inputFrame).toBeInstanceOf(Uint8Array);
    expect((inputFrame as Uint8Array)[0]).toBe(BIN_V1_OP_INPUT);
    expect((inputFrame as Uint8Array).byteLength).toBe(23);
    expect(decodeBinaryClientFrame(inputFrame as Uint8Array)).toEqual({
      type: 'INPUT',
      seq: 11,
      moveX: -0.5,
      moveY: 0.25,
      jump: true,
      attack: false,
      special: true,
      shield: false,
      aimX: 1,
      aimY: 0,
    });

    const pingFrame = sock.sent[2];
    expect(pingFrame).toBeInstanceOf(Uint8Array);
    expect((pingFrame as Uint8Array)[0]).toBe(BIN_V1_OP_PING);
    expect((pingFrame as Uint8Array).byteLength).toBe(9);

    // 4. Cold control messages remain JSON strings
    expect(transport.selectFighter('voltbean')).toBe(true);
    expect(typeof sock.sent[3]).toBe('string');
    expect(JSON.parse(sock.sent[3] as string)).toEqual({
      type: 'SELECT_FIGHTER',
      fighterId: 'voltbean',
    });

    // 5. Inbound binary SNAPSHOT (as ArrayBuffer) and PONG (as sliced Uint8Array with non-zero byteOffset)
    const expectedSnap: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({
        players: [makePlayer({ lastAckSeq: 11, speedMult: 1.25, jumpMult: 1.1, gravityMult: 0.9 })],
      }),
    };
    const binSnap = encodeBinarySnapshot(expectedSnap);
    const snapBuf = binSnap.buffer.slice(
      binSnap.byteOffset,
      binSnap.byteOffset + binSnap.byteLength,
    );
    sock.receiveRaw(snapBuf);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]).toEqual(expectedSnap);

    const binPong = encodeBinaryPong({ type: 'PONG', clientTimeMs: 55555, serverTimeMs: 55570 });
    const padded = new Uint8Array(binPong.byteLength + 8);
    padded.set(binPong, 4);
    sock.receiveRaw(padded.subarray(4, 4 + binPong.byteLength));
    expect(pongs).toEqual([{ type: 'PONG', clientTimeMs: 55555, serverTimeMs: 55570 }]);
    expect(onProtocolError).not.toHaveBeenCalled();

    // 6. Corrupt binary frame reports PROTOCOL_ERROR without throwing
    sock.receiveRaw(new Uint8Array([0x91, 0x00, 0x01]).buffer);
    expect(onProtocolError).toHaveBeenCalledWith('Invalid binary server frame', 'PROTOCOL_ERROR');
  });

  it('gracefully falls back to JSON when server WELCOME omits wireEncoding or socket lacks binaryType', () => {
    const sockets: BinaryFakeWebSocket[] = [];
    const transport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: null,
        createWebSocket: () => {
          const ws = new BinaryFakeWebSocket('arraybuffer');
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'FallbackHero' });
    const sock = sockets[0]!;
    sock.open();
    // Legacy server replies without wireEncoding
    sock.receiveJson({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_fb',
      roomCode: 'JSON1',
      roomId: 'r_json',
      isHost: true,
      serverTimeMs: 1000,
    });
    expect(transport.getWireEncoding()).toBe('json');

    transport.sendInput({
      seq: 1,
      moveX: 1,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
    });
    expect(typeof sock.sent[1]).toBe('string');
    expect(JSON.parse(sock.sent[1] as string)).toMatchObject({ type: 'INPUT', seq: 1 });

    // parseServerFrame also rejects truncated ArrayBuffer views cleanly
    const onErr = vi.fn();
    expect(parseServerFrame(new Uint8Array([0x92, 1, 2]), onErr)).toBeNull();
    expect(onErr).toHaveBeenCalledWith('Invalid binary server frame', 'PROTOCOL_ERROR');
  });

  it('resets wireEncoding back to json immediately on unexpected or terminal socket close (#32.6)', () => {
    const sockets: BinaryFakeWebSocket[] = [];
    const onTerminalDisconnect = vi.fn();
    let now = 10_000;
    const transport = new GameTransport(
      { onTerminalDisconnect },
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: null,
        nowMs: () => now,
        reconnectWindowMs: 1000,
        createWebSocket: () => {
          const ws = new BinaryFakeWebSocket('arraybuffer');
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'CloseTest', roomCode: 'CLS1' });
    const sock1 = sockets[0]!;
    sock1.open();
    sock1.receiveJson({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_cls',
      roomCode: 'CLS1',
      roomId: 'r_cls',
      isHost: true,
      serverTimeMs: now,
      wireEncoding: 'bin_v1',
    });
    expect(transport.getWireEncoding()).toBe('bin_v1');

    // 1. Terminal close (code=4000 replaced_by_reconnect) immediately resets wireEncoding -> 'json'
    sock1.close(4000, 'replaced_by_reconnect');
    expect(transport.getConnectionState()).toBe('disconnected');
    expect(transport.getWireEncoding()).toBe('json');
    expect(onTerminalDisconnect).toHaveBeenCalledTimes(1);

    // 2. Unexpected close (code=1006) also resets wireEncoding -> 'json' immediately while reconnecting/disconnected
    transport.connect({ playerName: 'CloseTest', roomCode: 'CLS2' });
    const sock2 = sockets[1]!;
    sock2.open();
    sock2.receiveJson({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_cls2',
      roomCode: 'CLS2',
      roomId: 'r_cls2',
      isHost: true,
      serverTimeMs: now,
      wireEncoding: 'bin_v1',
    });
    expect(transport.getWireEncoding()).toBe('bin_v1');
    now += 2000; // exceed reconnect window so close transitions straight to 'disconnected'
    sock2.close(1006, 'abnormal');
    expect(transport.getWireEncoding()).toBe('json');
    transport.disconnect();
  });
});
