import {
  BIN_V1_OP_INPUT,
  BIN_V1_OP_PING,
  BinarySnapshotDecoder,
  BinarySnapshotEncoder,
  encodeBinaryPong,
  type SnapshotMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../transport/httpJson.js';
import { PacketLossMonitor } from '../transport/packetLossMonitor.js';
import type {
  RtcDataChannelLike,
  WebSocketCloseEventLike,
  WebSocketLike,
} from '../transport/wsTypes.js';
import {
  dispatchGuestReliableFrame,
  encodeGuestOutboundFrame,
  isIceRestartUnrecovered,
  resolveIceFetchCloseDecision,
  resolvePreOpenFailureCode,
  resolveSignalingErrorCloseDecision,
  shouldPreserveLivePeerOnRoomClosed,
  trySendOnDataChannel,
} from '../transport/webrtc/guestSocketClosePolicy.js';
import {
  DEFAULT_SIGNALING_URL,
  GuestDualChannelTracker,
  GuestRestRpcClient,
  HostDualChannelTracker,
  ML_RELIABLE_CHANNEL_INIT,
  ML_RELIABLE_ID,
  ML_RELIABLE_LABEL,
  ML_UNRELIABLE_CHANNEL_INIT,
  ML_UNRELIABLE_ID,
  ML_UNRELIABLE_LABEL,
  P2P_TAG_JSON_WS,
  P2P_TAG_RELIABLE_BIN,
  P2P_TAG_REST_RPC_REQ,
  P2P_TAG_REST_RPC_RES,
  P2P_TAG_UNRELIABLE_BIN,
  SignalingWsClient,
  classifyGuestInboundFrame,
  createDesktopHostLocalFetch,
  createDesktopHostLocalSocket,
  createWebRtcGuestFetch,
  decodeP2pFrame,
  encodeP2pJsonWsFrame,
  encodeP2pReliableBinFrame,
  encodeP2pRestRpcRequest,
  encodeP2pRestRpcResponse,
  encodeP2pUnreliableBinFrame,
  fetchGuestIceConfig,
  getDesktopHostBridge,
  getDesktopHostSignalingUrls,
  isDesktopHostAvailable,
  nextBaselineEpoch,
  normalizeAllowedGuestRestRequest,
  resolveSignalingUrls,
  type DesktopHostBridge,
  type DesktopHostPeerEvent,
} from '../transport/webrtc/index.js';
import { makePlayer, makePveState, makeSnapshot } from './helpers/snapshotFixtures.js';

class MockSignalingWs implements WebSocketLike {
  readyState = 0;
  binaryType: string | undefined = 'arraybuffer';
  readonly sent: string[] = [];
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: WebSocketCloseEventLike) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;

  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }
  receiveJson(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
  send(data: string | Uint8Array | ArrayBuffer): void {
    if (typeof data === 'string') this.sent.push(data);
  }
  close(code = 1000, reason = ''): void {
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }
}

describe('WebRTC Dual-Channel Codec, Trackers, Signaling & Bridges', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('defines exact pre-negotiated channel configs and round-trips all 5 frame tags', () => {
    expect(ML_RELIABLE_LABEL).toBe('ml-reliable');
    expect(ML_RELIABLE_ID).toBe(0);
    expect(ML_RELIABLE_CHANNEL_INIT).toEqual({ ordered: true, negotiated: true, id: 0 });
    expect(ML_UNRELIABLE_LABEL).toBe('ml-unreliable');
    expect(ML_UNRELIABLE_ID).toBe(1);
    expect(ML_UNRELIABLE_CHANNEL_INIT).toEqual({
      ordered: false,
      maxRetransmits: 0,
      negotiated: true,
      id: 1,
    });

    // 0x01 UTF-8 JSON WS (with bilingual payload)
    const jsonFrame = encodeP2pJsonWsFrame('{"type":"WISH","text":"重力反转!"}');
    expect(jsonFrame[0]).toBe(P2P_TAG_JSON_WS);
    expect(decodeP2pFrame(jsonFrame)).toEqual({
      kind: 'json_ws',
      json: '{"type":"WISH","text":"重力反转!"}',
    });

    // 0x02 reliable binary (u16 baselineEpoch + u32 wireSeq)
    const relPayload = new Uint8Array([0x93, 1, 2, 3, 4]);
    const relFrame = encodeP2pReliableBinFrame(65535, 0x12345678, relPayload);
    expect(relFrame[0]).toBe(P2P_TAG_RELIABLE_BIN);
    expect(nextBaselineEpoch(65535)).toBe(0);
    expect(decodeP2pFrame(relFrame)).toEqual({
      kind: 'reliable_bin',
      baselineEpoch: 65535,
      wireSeq: 0x12345678,
      payload: relPayload,
    });

    // 0x03 unreliable binary
    const unrelPayload = new Uint8Array([0x92, 9, 8, 7]);
    const unrelFrame = encodeP2pUnreliableBinFrame(42, 99, unrelPayload);
    expect(unrelFrame[0]).toBe(P2P_TAG_UNRELIABLE_BIN);
    expect(decodeP2pFrame(unrelFrame.buffer)).toEqual({
      kind: 'unreliable_bin',
      baselineEpoch: 42,
      seq: 99,
      payload: unrelPayload,
    });

    // 0x10 / 0x11 REST RPC request & response
    const rpcReq = encodeP2pRestRpcRequest({
      id: 'rpc_1',
      method: 'POST',
      path: '/api/decks',
      headers: { 'content-type': 'application/json' },
      body: '{"roomId":"r1","matchId":"m1"}',
    });
    expect(rpcReq[0]).toBe(P2P_TAG_REST_RPC_REQ);
    expect(decodeP2pFrame(rpcReq)).toEqual({
      kind: 'rest_rpc_req',
      request: {
        id: 'rpc_1',
        method: 'POST',
        path: '/api/decks',
        headers: { 'content-type': 'application/json' },
        body: '{"roomId":"r1","matchId":"m1"}',
      },
    });

    const rpcRes = encodeP2pRestRpcResponse({
      id: 'rpc_1',
      status: 201,
      headers: { 'content-type': 'application/json' },
      body: '{"deckId":"d1"}',
    });
    expect(rpcRes[0]).toBe(P2P_TAG_REST_RPC_RES);
    expect(decodeP2pFrame(rpcRes)).toEqual({
      kind: 'rest_rpc_res',
      response: {
        id: 'rpc_1',
        status: 201,
        headers: { 'content-type': 'application/json' },
        body: '{"deckId":"d1"}',
      },
    });

    // Reject malformed, unknown-tag, truncated, and non-binary inputs cleanly
    expect(decodeP2pFrame('raw-string')).toBeNull();
    expect(decodeP2pFrame(new Uint8Array([]))).toBeNull();
    expect(decodeP2pFrame(new Uint8Array([0xff, 1, 2]))).toBeNull();
    expect(decodeP2pFrame(new Uint8Array([P2P_TAG_RELIABLE_BIN, 1, 0, 1, 0, 0, 0]))).toBeNull();
    expect(decodeP2pFrame(new Uint8Array([P2P_TAG_REST_RPC_REQ, 0x7b]))).toBeNull();
    expect(decodeP2pFrame(encodeP2pJsonWsFrame('{not-checked-as-json}'))).toEqual({
      kind: 'json_ws',
      json: '{not-checked-as-json}',
    });
  });

  it('enforces GuestDualChannelTracker epoch/wireSeq drop guards and HostDualChannelTracker PvE->PvP promotion', () => {
    const guest = new GuestDualChannelTracker();
    // Drop unreliable frames before any reliable baseline is committed
    expect(guest.acceptUnreliable(1, 1)).toBe(false);
    expect(guest.getDroppedUnreliableCount()).toBe(1);

    // Commit epoch 1, wireSeq 5 -> accept strictly greater seq on epoch 1
    guest.acceptReliable(1, 5);
    expect(guest.getAckedBaselineEpoch()).toBe(1);
    expect(guest.acceptUnreliable(1, 5)).toBe(false); // duplicate
    expect(guest.acceptUnreliable(1, 4)).toBe(false); // rewind
    expect(guest.acceptUnreliable(1, 6)).toBe(true);
    expect(guest.acceptUnreliable(1, 8)).toBe(true);
    expect(guest.acceptUnreliable(1, 7)).toBe(false); // out-of-order
    expect(guest.acceptUnreliable(2, 9)).toBe(false); // future epoch before reliable commit!

    // Commit epoch 2, wireSeq 9 -> stale epoch 1 dropped, epoch 2 accepted
    guest.acceptReliable(2, 9);
    expect(guest.acceptUnreliable(1, 10)).toBe(false);
    expect(guest.acceptUnreliable(2, 10)).toBe(true);
    expect(guest.getDroppedUnreliableCount()).toBe(6);

    // HostDualChannelTracker: verify PvE -> PvP transition promotes to reliable + bumps baselineEpoch
    const encoder = new BinarySnapshotEncoder();
    const hostTracker = new HostDualChannelTracker();

    // 1. Keyframe with PvE state -> reliable (epoch 1)
    const pve1: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({ tick: 1, roundTick: 1, pveState: makePveState({ waveIndex: 1 }) }),
    };
    const r1 = hostTracker.encodeServerBinaryFrame(encoder.encode(pve1));
    expect(r1?.channel).toBe('reliable');
    expect(hostTracker.getBaselineEpoch()).toBe(1);

    // 2. Steady-state PvE (DELTA_PVE_UNCHANGED) -> unreliable (epoch 1)
    const pve2: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({
        tick: 2,
        roundTick: 2,
        players: [makePlayer({ x: 15 })],
        pveState: makePveState({ waveIndex: 1 }),
      }),
    };
    const r2 = hostTracker.encodeServerBinaryFrame(encoder.encode(pve2));
    expect(r2?.channel).toBe('unreliable');
    expect(hostTracker.getBaselineEpoch()).toBe(1);

    // 3. PvE -> PvP clear (pveState undefined without map/platform change) -> MUST promote to reliable (epoch 2)!
    const pvpClear: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({
        tick: 3,
        roundTick: 3,
        players: [makePlayer({ x: 25 })],
      }),
    };
    const r3 = hostTracker.encodeServerBinaryFrame(encoder.encode(pvpClear));
    expect(r3?.channel).toBe('reliable');
    expect(hostTracker.getBaselineEpoch()).toBe(2);

    // 4. Subsequent steady-state PvP -> back to unreliable (epoch 2)!
    const pvpSteady: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({
        tick: 4,
        roundTick: 4,
        players: [makePlayer({ x: 35 })],
      }),
    };
    const r4 = hostTracker.encodeServerBinaryFrame(encoder.encode(pvpSteady));
    expect(r4?.channel).toBe('unreliable');
    expect(hostTracker.getBaselineEpoch()).toBe(2);

    // 5. PONG stays unreliable and never mutates baselineEpoch
    const pongBytes = encodeBinaryPong({ type: 'PONG', clientTimeMs: 100, serverTimeMs: 110 });
    const rPong = hostTracker.encodeServerBinaryFrame(pongBytes);
    expect(rPong?.channel).toBe('unreliable');
    expect(hostTracker.getBaselineEpoch()).toBe(2);
  });

  it('produces zero PROTOCOL_ERRORs and non-rewinding ticks under 25% unreliable loss + reordering', () => {
    const encoder = new BinarySnapshotEncoder();
    const hostTracker = new HostDualChannelTracker();
    const guestTracker = new GuestDualChannelTracker();
    const decoder = new BinarySnapshotDecoder();
    const lossMonitor = new PacketLossMonitor(200);
    lossMonitor.markConnected();

    // Deterministic LCG PRNG for reproducible 25% drop & reordering
    let seed = 0x5f3759df;
    const nextRand = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    const reliableQueue: Uint8Array[] = [];
    const unreliableQueue: Uint8Array[] = [];
    let droppedUnreliable = 0;
    let totalUnreliable = 0;
    let reliableCount = 0;

    for (let tick = 1; tick <= 120; tick++) {
      const players = [makePlayer({ x: tick * 3, y: Math.sin(tick) * 10 })];
      if (tick >= 40) {
        players.push(makePlayer({ id: 'p2', name: 'Volt', fighterId: 'voltbean', x: -tick * 2 }));
      }
      const snap = makeSnapshot({
        tick,
        roundTick: tick,
        players,
        // Inject baseline changes (platform move at tick 25, PvE update at 60, PvE clear at 85) + events every 20 ticks
        arena:
          tick >= 25
            ? {
                ...makeSnapshot().arena,
                platforms: [{ ...makeSnapshot().arena.platforms[0]!, y: tick >= 25 ? 110 : 120 }],
              }
            : makeSnapshot().arena,
        events: tick % 20 === 0 ? [{ k: 'fx', preset: 'sparks', x: 10, y: 20, count: 6 }] : [],
        ...(tick >= 60 && tick < 85
          ? { pveState: makePveState({ waveIndex: tick >= 72 ? 2 : 1 }) }
          : {}),
      });
      const encoded = encoder.encode({ type: 'SNAPSHOT', snapshot: snap });
      const routed = hostTracker.encodeServerBinaryFrame(encoded);
      expect(routed).not.toBeNull();
      if (routed!.channel === 'reliable') {
        reliableCount += 1;
        reliableQueue.push(routed!.framed);
      } else {
        totalUnreliable += 1;
        if (nextRand() < 0.25) {
          droppedUnreliable += 1;
        } else {
          unreliableQueue.push(routed!.framed);
        }
      }
    }

    expect(totalUnreliable).toBeGreaterThan(80);
    expect(droppedUnreliable).toBeGreaterThan(10);
    expect(reliableCount).toBeGreaterThanOrEqual(8);

    // Reorder unreliable frames in 4-frame shuffled windows and interleave with reliable frames
    for (let i = 0; i + 3 < unreliableQueue.length; i += 4) {
      const tmp = unreliableQueue[i]!;
      unreliableQueue[i] = unreliableQueue[i + 3]!;
      unreliableQueue[i + 3] = tmp;
    }

    let decodedCount = 0;
    let lastDecodedTick = 0;
    let relIdx = 0;
    let unrelIdx = 0;
    let nowMs = 10_000;

    // Interleave unreliable frames aggressively (including ahead of reliable epoch transitions!)
    while (relIdx < reliableQueue.length || unrelIdx < unreliableQueue.length) {
      const pullUnrel =
        unrelIdx < unreliableQueue.length && (relIdx >= reliableQueue.length || nextRand() < 0.85);
      const raw = pullUnrel ? unreliableQueue[unrelIdx++]! : reliableQueue[relIdx++]!;
      const frame = decodeP2pFrame(raw);
      expect(frame).not.toBeNull();
      nowMs += 33;

      if (frame!.kind === 'reliable_bin') {
        guestTracker.acceptReliable(frame!.baselineEpoch, frame!.wireSeq);
        const decoded = decoder.decode(frame!.payload);
        expect(decoded).not.toBeNull();
        expect(decoded!.message.type).toBe('SNAPSHOT');
        if (decoded!.message.type === 'SNAPSHOT') {
          expect(decoded!.message.snapshot.tick).toBeGreaterThan(lastDecodedTick);
          lastDecodedTick = decoded!.message.snapshot.tick;
          lossMonitor.recordSnapshotTick(
            decoded!.message.snapshot.tick,
            decoded!.wireMeta,
            decoded!.message.snapshot.phase,
            nowMs,
          );
        }
        decodedCount += 1;
      } else if (frame!.kind === 'unreliable_bin') {
        if (!guestTracker.acceptUnreliable(frame!.baselineEpoch, frame!.seq)) continue;
        const decoded = decoder.decode(frame!.payload);
        expect(decoded).not.toBeNull();
        expect(decoded!.message.type).toBe('SNAPSHOT');
        if (decoded!.message.type === 'SNAPSHOT') {
          expect(decoded!.message.snapshot.tick).toBeGreaterThan(lastDecodedTick);
          lastDecodedTick = decoded!.message.snapshot.tick;
          lossMonitor.recordSnapshotTick(
            decoded!.message.snapshot.tick,
            decoded!.wireMeta,
            decoded!.message.snapshot.phase,
            nowMs,
          );
        }
        decodedCount += 1;
      }
    }

    expect(decodedCount).toBeGreaterThanOrEqual(reliableCount);
    expect(guestTracker.getDroppedUnreliableCount()).toBeGreaterThan(0);
    expect(lossMonitor.getLossPct()).toBeGreaterThan(10);
  });

  it('resolves ordered signaling URLs, falls back across origins, and reconnects signaling WS with backoff', async () => {
    vi.useFakeTimers();

    // Default includes signal.monkeyslaw.cc (+ localhost origin fallback when running on localhost)
    vi.stubGlobal('window', {
      location: { hostname: 'localhost', origin: 'http://localhost:5173' },
    });
    expect(resolveSignalingUrls()).toEqual([DEFAULT_SIGNALING_URL, 'http://localhost:5173']);
    expect(resolveSignalingUrls('https://sig1.example.com/, https://sig2.example.com')).toEqual([
      'https://sig1.example.com',
      'https://sig2.example.com',
    ]);

    // Primary signaling fails with 503 -> falls back cleanly to secondary
    const calls: string[] = [];
    const ice = await fetchGuestIceConfig('p2p-8f3k9a', {
      signalingUrls: ['https://sig-down.example.com', 'https://sig-up.example.com'],
      fetchImpl: async (url) => {
        calls.push(url);
        if (url.startsWith('https://sig-down.example.com')) {
          return new Response(JSON.stringify({ error: { code: 'UNAVAILABLE', message: 'down' } }), {
            status: 503,
          });
        }
        return new Response(
          JSON.stringify({
            roomCode: 'P2P-8F3K9A',
            online: true,
            iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    });
    expect(calls).toEqual([
      'https://sig-down.example.com/api/p2p/rooms/P2P-8F3K9A/ice',
      'https://sig-up.example.com/api/p2p/rooms/P2P-8F3K9A/ice',
    ]);
    expect(ice.signalingWsUrl).toBe('wss://sig-up.example.com/ws/p2p/P2P-8F3K9A?role=guest');
    expect(ice.iceServers).toEqual([{ urls: 'stun:stun.cloudflare.com:3478' }]);

    // SignalingWsClient exponential backoff reconnect
    const createdWs: MockSignalingWs[] = [];
    const connStates: boolean[] = [];
    const client = new SignalingWsClient({
      role: 'host',
      roomCode: 'P2P-8F3K9A',
      wsUrl: 'wss://sig-up.example.com/ws/p2p/P2P-8F3K9A?role=host',
      hostToken: 'secret_host_token_1234567890',
      fetchImpl: async () =>
        new Response(JSON.stringify({ roomCode: 'P2P-8F3K9A', online: false, iceServers: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      baseBackoffMs: 200,
      maxBackoffMs: 1_000,
      createWebSocket: () => {
        const ws = new MockSignalingWs();
        createdWs.push(ws);
        return ws;
      },
      onConnectionChange: (c) => connStates.push(c),
    });

    client.start();
    createdWs[0]!.open();
    expect(JSON.parse(createdWs[0]!.sent[0]!)).toEqual({
      type: 'HOST_AUTH',
      roomCode: 'P2P-8F3K9A',
      hostToken: 'secret_host_token_1234567890',
    });
    createdWs[0]!.receiveJson({ type: 'HOST_READY', roomCode: 'P2P-8F3K9A', expiresAt: 999999 });
    expect(client.isConnected()).toBe(true);

    // Drop WS -> reconnects after 200ms
    createdWs[0]!.close(1006, 'network_drop');
    expect(client.isConnected()).toBe(false);
    vi.advanceTimersByTime(199);
    expect(createdWs).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(createdWs).toHaveLength(2);

    // Drop again -> exponential backoff 400ms
    createdWs[1]!.close(1006, 'network_drop');
    vi.advanceTimersByTime(399);
    expect(createdWs).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(createdWs).toHaveLength(3);

    // ROOM_CLOSED stops reconnecting
    createdWs[2]!.open();
    createdWs[2]!.receiveJson({ type: 'ROOM_CLOSED', roomCode: 'P2P-8F3K9A', code: 'HOST_CLOSED' });
    createdWs[2]!.close(1000, 'host_closed');
    vi.advanceTimersByTime(5_000);
    expect(createdWs).toHaveLength(3);
    expect(connStates).toEqual([true, false]);
  });

  it('enforces guest REST allowlist, size caps, timeout, and desktopHostBridge local wrappers', async () => {
    vi.useFakeTimers();

    // Allowlist checks
    expect(normalizeAllowedGuestRestRequest('GET', '/api/decks/deck_abc123')).toEqual({
      allowed: true,
      method: 'GET',
      path: '/api/decks/deck_abc123',
    });
    expect(normalizeAllowedGuestRestRequest('POST', '/api/decks')).toEqual({
      allowed: true,
      method: 'POST',
      path: '/api/decks',
    });
    expect(
      normalizeAllowedGuestRestRequest('POST', '/api/rooms/P2P-8F3K9A/llm-config').allowed,
    ).toBe(false);
    expect(normalizeAllowedGuestRestRequest('GET', '/api/providers').allowed).toBe(false);
    expect(normalizeAllowedGuestRestRequest('GET', '/api/decks/deck_abc?x=1').allowed).toBe(false);
    expect(normalizeAllowedGuestRestRequest('GET', '/api/decks/../rooms/abc').allowed).toBe(false);

    // GuestRestRpcClient + createWebRtcGuestFetch
    const sentFrames: Uint8Array[] = [];
    const rpcClient = new GuestRestRpcClient(
      (bytes) => {
        sentFrames.push(bytes);
        return true;
      },
      { timeoutMs: 500 },
    );
    const guestFetch = createWebRtcGuestFetch(rpcClient);

    // Host-only endpoint rejected locally with 403 and zero wire traffic
    const forbiddenRes = await guestFetch('/api/rooms/P2P-8F3K9A/llm-config', {
      method: 'POST',
      body: '{}',
    });
    expect(forbiddenRes.status).toBe(403);
    expect(sentFrames).toHaveLength(0);

    // Oversized POST body rejected locally with 413
    const tooBigRes = await guestFetch('/api/decks', {
      method: 'POST',
      body: 'x'.repeat(17 * 1024),
    });
    expect(tooBigRes.status).toBe(413);
    expect(sentFrames).toHaveLength(0);

    // Timeout returns 504
    const timeoutPromise = guestFetch('/api/decks/deck_slow');
    expect(sentFrames).toHaveLength(1);
    vi.advanceTimersByTime(500);
    const timeoutRes = await timeoutPromise;
    expect(timeoutRes.status).toBe(504);

    // DesktopHostBridge detection & local socket/fetch
    const listeners = new Set<(ev: DesktopHostPeerEvent) => void>();
    const sentToHost: Array<string | Uint8Array | ArrayBuffer> = [];
    const fakeBridge: DesktopHostBridge = {
      isAvailable: true,
      startHostSession: vi.fn(),
      stopHostSession: vi.fn(async () => {}),
      setActiveGuestCount: vi.fn(),
      openPeerSocket: vi.fn(async (slot) => {
        for (const fn of listeners) fn({ peerSlot: slot, kind: 'open' });
      }),
      sendPeerFrame: vi.fn((_slot, frame) => {
        sentToHost.push(frame);
      }),
      closePeerSocket: vi.fn(),
      onPeerEvent: (cb) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      requestLocalRest: vi.fn(async (_slot, req) => ({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ echoedPath: req.path, method: req.method }),
      })),
    };
    vi.stubGlobal('window', { desktopHost: fakeBridge });
    expect(isDesktopHostAvailable()).toBe(true);
    expect(getDesktopHostBridge()).toBe(fakeBridge);

    const localSock = createDesktopHostLocalSocket(fakeBridge, 'host');
    let opened = false;
    const received: unknown[] = [];
    localSock.onopen = () => {
      opened = true;
    };
    localSock.onmessage = (ev) => received.push(ev.data);
    await Promise.resolve();
    await Promise.resolve();
    expect(opened).toBe(true);
    expect(localSock.binaryType).toBe('arraybuffer');

    localSock.send('{"type":"PING","clientTimeMs":1}');
    expect(sentToHost).toEqual(['{"type":"PING","clientTimeMs":1}']);
    for (const fn of listeners) fn({ peerSlot: 'host', kind: 'message', data: '{"type":"PONG"}' });
    expect(received).toEqual(['{"type":"PONG"}']);
    localSock.close(1000, 'done');
    expect(fakeBridge.closePeerSocket).toHaveBeenCalledWith('host', 1000, 'done');

    const localFetch = createDesktopHostLocalFetch(fakeBridge, 'host');
    const restRes = await localFetch('https://ignored.local/api/rooms/P2P-8F3K9A/llm-config', {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_1', 'Content-Type': 'application/json' },
      body: '{"provider":"openai"}',
    });
    expect(restRes.status).toBe(200);
    expect(await restRes.json()).toEqual({
      echoedPath: '/api/rooms/P2P-8F3K9A/llm-config',
      method: 'POST',
    });

    // Desktop preload signalingUrls safe extraction + JOIN_ROOM roomCode enforcement
    vi.stubGlobal('window', {
      desktopHost: {
        ...fakeBridge,
        signalingUrls: ['https://custom-signal.example.com/', '  ', 'http://127.0.0.1:8787'],
      },
    });
    expect(getDesktopHostSignalingUrls()).toEqual([
      'https://custom-signal.example.com/',
      'http://127.0.0.1:8787',
    ]);

    const tracker = { lastInputSeq: 0 };
    expect(
      classifyGuestInboundFrame(
        encodeP2pJsonWsFrame(JSON.stringify({ type: 'JOIN_ROOM', playerName: 'Attacker' })),
        true,
        tracker,
        'P2P-8F3K9A',
      ),
    ).toEqual({ kind: 'reject', reason: 'invalid_join_room_code' });
    expect(
      classifyGuestInboundFrame(
        encodeP2pJsonWsFrame(
          JSON.stringify({ type: 'JOIN_ROOM', playerName: 'Attacker', roomCode: 'P2P-WRONG1' }),
        ),
        true,
        tracker,
        'P2P-8F3K9A',
      ),
    ).toEqual({ kind: 'reject', reason: 'invalid_join_room_code' });
    expect(
      classifyGuestInboundFrame(
        encodeP2pJsonWsFrame(
          JSON.stringify({ type: 'JOIN_ROOM', playerName: 'Guest', roomCode: ' p2p-8f3k9a ' }),
        ),
        true,
        tracker,
        'P2P-8F3K9A',
      ),
    ).toEqual({
      kind: 'local_frame',
      data: JSON.stringify({ type: 'JOIN_ROOM', playerName: 'Guest', roomCode: ' p2p-8f3k9a ' }),
    });
    expect(
      classifyGuestInboundFrame(encodeP2pJsonWsFrame('{broken-json'), true, tracker, 'P2P-8F3K9A'),
    ).toBeNull();
  });

  it('prevents fallback 404 from masking primary signaling outages and separates 200 online:false (B6/B1)', async () => {
    // 1. Primary 503 + fallback 404 P2P_ROOM_OFFLINE -> MUST report 503 P2P_SIGNALING_FAILED, not 404
    await expect(
      fetchGuestIceConfig('P2P-8F3K9A', {
        signalingUrls: ['https://primary-down.example', 'https://fallback-other.example'],
        fetchImpl: async (url) => {
          if (url.startsWith('https://primary-down.example')) {
            return new Response(
              JSON.stringify({ error: { code: 'UNAVAILABLE', message: 'down' } }),
              { status: 503 },
            );
          }
          return new Response(
            JSON.stringify({ error: { code: 'P2P_ROOM_OFFLINE', message: 'not on fallback' } }),
            { status: 404 },
          );
        },
      }),
    ).rejects.toMatchObject({ status: 503, code: 'P2P_SIGNALING_FAILED' });

    // 2. Generic 404 NOT_FOUND (e.g. non-signaling server) -> 503 P2P_SIGNALING_FAILED even alone
    await expect(
      fetchGuestIceConfig('P2P-8F3K9A', {
        signalingUrls: ['https://wrong-host.example'],
        fetchImpl: async () =>
          new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Route missing' } }), {
            status: 404,
          }),
      }),
    ).rejects.toMatchObject({ status: 503, code: 'P2P_SIGNALING_FAILED' });

    // 3. Primary 503 + fallback 200 { online: false } (proves room ownership) -> 503 P2P_HOST_RECONNECTING
    await expect(
      fetchGuestIceConfig('P2P-8F3K9A', {
        signalingUrls: ['https://primary-down.example', 'https://owner.example'],
        fetchImpl: async (url) => {
          if (url.startsWith('https://primary-down.example')) {
            throw new Error('network error');
          }
          return new Response(
            JSON.stringify({ roomCode: 'P2P-8F3K9A', online: false, iceServers: [] }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        },
      }),
    ).rejects.toMatchObject({ status: 503, code: 'P2P_HOST_RECONNECTING' });

    // 4. All healthy origins return 404 P2P_ROOM_OFFLINE (failures.length === 0) -> 404 P2P_ROOM_OFFLINE
    await expect(
      fetchGuestIceConfig('P2P-8F3K9A', {
        signalingUrls: ['https://sig1.example', 'https://sig2.example'],
        fetchImpl: async () =>
          new Response(JSON.stringify({ error: { code: 'P2P_ROOM_OFFLINE', message: 'gone' } }), {
            status: 404,
          }),
      }),
    ).rejects.toMatchObject({ status: 404, code: 'P2P_ROOM_OFFLINE' });

    // 5. Default loopback Web origin (signalingUrls omitted): auto-appended localhost fallback failures must NOT mask authoritative 404 P2P_ROOM_OFFLINE
    vi.stubGlobal('window', {
      location: { hostname: 'localhost', origin: 'http://localhost:5173' },
    });
    for (const loopbackResponse of [
      () =>
        new Response(
          JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Route not found.' } }),
          {
            status: 404,
            headers: { 'content-type': 'application/json' },
          },
        ),
      () => new Response('Bad Gateway', { status: 502 }),
      () =>
        new Response('<!doctype html><html><body>SPA</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
    ]) {
      await expect(
        fetchGuestIceConfig('P2P-8F3K9A', {
          fetchImpl: async (url) => {
            if (url.startsWith(DEFAULT_SIGNALING_URL)) {
              return new Response(
                JSON.stringify({ error: { code: 'P2P_ROOM_OFFLINE', message: 'deleted' } }),
                { status: 404, headers: { 'content-type': 'application/json' } },
              );
            }
            return loopbackResponse();
          },
        }),
      ).rejects.toMatchObject({ status: 404, code: 'P2P_ROOM_OFFLINE' });
    }

    // 5b. Default loopback Web still connects when local dev signaling server hosts the room (200 online:true)
    const localDevIce = await fetchGuestIceConfig('P2P-8F3K9A', {
      fetchImpl: async (url) => {
        if (url.startsWith(DEFAULT_SIGNALING_URL)) {
          return new Response(
            JSON.stringify({ error: { code: 'P2P_ROOM_OFFLINE', message: 'not on prod' } }),
            { status: 404, headers: { 'content-type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({ roomCode: 'P2P-8F3K9A', online: true, iceServers: [] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    });
    expect(localDevIce.signalingOrigin).toBe('http://localhost:5173');

    // 5c. Default loopback Web still reports 503 P2P_SIGNALING_FAILED when DEFAULT_SIGNALING_URL is down (503) even if loopback returns 404
    await expect(
      fetchGuestIceConfig('P2P-8F3K9A', {
        fetchImpl: async (url) => {
          if (url.startsWith(DEFAULT_SIGNALING_URL)) {
            return new Response(
              JSON.stringify({ error: { code: 'UNAVAILABLE', message: 'outage' } }),
              { status: 503, headers: { 'content-type': 'application/json' } },
            );
          }
          return new Response(
            JSON.stringify({ error: { code: 'P2P_ROOM_OFFLINE', message: 'none' } }),
            { status: 404, headers: { 'content-type': 'application/json' } },
          );
        },
      }),
    ).rejects.toMatchObject({ status: 503, code: 'P2P_SIGNALING_FAILED' });
  });

  it('bounds multi-origin ICE fetch within totalBudgetMs and aborts immediately on external signal (B7)', async () => {
    vi.useFakeTimers();

    // 1. Three origins under a 15s total budget: two hanging origins time out at 5s each so origin 3 succeeds
    const tried: string[] = [];
    const icePromise = fetchGuestIceConfig('P2P-8F3K9A', {
      signalingUrls: ['https://hang1.example', 'https://hang2.example', 'https://healthy.example'],
      timeoutMs: 8_000,
      totalBudgetMs: 15_000,
      fetchImpl: (url, init) => {
        tried.push(url);
        if (url.startsWith('https://healthy.example')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                roomCode: 'P2P-8F3K9A',
                online: true,
                iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          );
        }
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        });
      },
    });

    await vi.advanceTimersByTimeAsync(5_000);
    await vi.advanceTimersByTimeAsync(5_000);
    const ice = await icePromise;
    expect(ice.signalingOrigin).toBe('https://healthy.example');
    expect(tried).toEqual([
      'https://hang1.example/api/p2p/rooms/P2P-8F3K9A/ice',
      'https://hang2.example/api/p2p/rooms/P2P-8F3K9A/ice',
      'https://healthy.example/api/p2p/rooms/P2P-8F3K9A/ice',
    ]);

    // 2. External AbortSignal immediately aborts in-flight request and never attempts origin 2
    const abortCtrl = new AbortController();
    const abortedCalls: string[] = [];
    let childAborted = false;
    const abortedPromise = fetchGuestIceConfig('P2P-8F3K9A', {
      signalingUrls: ['https://slow1.example', 'https://never.example'],
      signal: abortCtrl.signal,
      fetchImpl: (url, init) => {
        abortedCalls.push(url);
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              childAborted = true;
              reject(new DOMException('Aborted', 'AbortError'));
            },
            { once: true },
          );
        });
      },
    });
    abortCtrl.abort();
    await expect(abortedPromise).rejects.toThrow(/Aborted/);
    expect(childAborted).toBe(true);
    expect(abortedCalls).toEqual(['https://slow1.example/api/p2p/rooms/P2P-8F3K9A/ice']);
  });

  it('probes expired host rooms on unauthed WS close, stops guest reconnect on PEER_LEFT, and fences pre-open IPC close (B8/B15/B2)', async () => {
    vi.useFakeTimers();

    // 1. B8: Host SignalingWsClient stops 404 reconnect loop and emits onRoomExpired when /ice returns 404 P2P_ROOM_OFFLINE
    const hostSockets: MockSignalingWs[] = [];
    const expiredReasons: string[] = [];
    let probeCalls = 0;
    const hostClient = new SignalingWsClient({
      role: 'host',
      roomCode: 'P2P-8F3K9A',
      wsUrl: 'wss://signal.example/ws/p2p/P2P-8F3K9A?role=host',
      hostToken: 'secret_host_token_1234567890',
      baseBackoffMs: 500,
      maxBackoffMs: 1_000,
      fetchImpl: async () => {
        probeCalls += 1;
        return new Response(
          JSON.stringify({ error: { code: 'P2P_ROOM_OFFLINE', message: 'expired' } }),
          { status: 404, headers: { 'content-type': 'application/json' } },
        );
      },
      createWebSocket: () => {
        const ws = new MockSignalingWs();
        hostSockets.push(ws);
        return ws;
      },
      onRoomExpired: (reason) => expiredReasons.push(reason),
    });
    hostClient.start();
    hostSockets[0]!.open();
    hostSockets[0]!.receiveJson({ type: 'HOST_READY', roomCode: 'P2P-8F3K9A', expiresAt: 999999 });
    // First drop (was authed) schedules normal reconnect without probing yet
    hostSockets[0]!.close(1006, 'net_drop');
    expect(probeCalls).toBe(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(hostSockets).toHaveLength(2);
    // Reconnect attempt fails upgrade (closes without HOST_READY) -> probes /ice -> detects 404 P2P_ROOM_OFFLINE -> stops!
    hostSockets[1]!.close(1006, '');
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 8; i++) await Promise.resolve();
    expect(probeCalls).toBe(1);
    expect(expiredReasons).toEqual(['P2P_ROOM_OFFLINE']);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(hostSockets).toHaveLength(2);

    // 2. B15: Guest SignalingWsClient stops reconnecting after receiving PEER_LEFT
    const guestSockets: MockSignalingWs[] = [];
    const guestClient = new SignalingWsClient({
      role: 'guest',
      roomCode: 'P2P-8F3K9A',
      wsUrl: 'wss://signal.example/ws/p2p/P2P-8F3K9A?role=guest',
      baseBackoffMs: 200,
      createWebSocket: () => {
        const ws = new MockSignalingWs();
        guestSockets.push(ws);
        return ws;
      },
    });
    guestClient.start();
    guestSockets[0]!.open();
    guestSockets[0]!.receiveJson({
      type: 'PEER_LEFT',
      peerId: 'guest_1',
      reason: 'host_disconnected_peer',
    });
    guestSockets[0]!.close(1000, 'host_disconnected_peer');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(guestSockets).toHaveLength(1);

    // 3. B2: createDesktopHostLocalSocket ignores stale peerSlot 'close' emitted before openPeerSocket microtask runs
    const listeners = new Set<(ev: DesktopHostPeerEvent) => void>();
    const bridge: DesktopHostBridge = {
      isAvailable: true,
      startHostSession: vi.fn(),
      stopHostSession: vi.fn(async () => {}),
      setActiveGuestCount: vi.fn(),
      openPeerSocket: vi.fn(async (slot) => {
        for (const fn of listeners) fn({ peerSlot: slot, kind: 'open' });
      }),
      sendPeerFrame: vi.fn(),
      closePeerSocket: vi.fn(),
      onPeerEvent: (cb) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      requestLocalRest: vi.fn(),
    };
    const localSock = createDesktopHostLocalSocket(bridge, 'host');
    const closes: WebSocketCloseEventLike[] = [];
    let didOpen = false;
    localSock.onopen = () => {
      didOpen = true;
    };
    localSock.onclose = (ev) => closes.push(ev);
    // Stale close arrives BEFORE the queued microtask requests openPeerSocket('host')
    for (const fn of listeners) {
      fn({ peerSlot: 'host', kind: 'close', code: 1000, reason: 'stale_prev_socket' });
    }
    expect(closes).toHaveLength(0);
    await Promise.resolve();
    await Promise.resolve();
    expect(didOpen).toBe(true);
    expect(closes).toHaveLength(0);
    localSock.close(1000, 'done');

    // 4. B8 #1 & #2: Host SignalingWsClient blocks non-HOST_AUTH sends until HOST_READY and triggers onRoomExpired on terminal SIGNALING_ERROR
    const gatedHostSockets: MockSignalingWs[] = [];
    const terminalExpiredCodes: string[] = [];
    const gatedHost = new SignalingWsClient({
      role: 'host',
      roomCode: 'P2P-8F3K9A',
      wsUrl: 'wss://signal.example/ws/p2p/P2P-8F3K9A?role=host',
      hostToken: 'secret_host_token_1234567890',
      baseBackoffMs: 200,
      fetchImpl: async () =>
        new Response(JSON.stringify({ roomCode: 'P2P-8F3K9A', online: false, iceServers: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      createWebSocket: () => {
        const ws = new MockSignalingWs();
        gatedHostSockets.push(ws);
        return ws;
      },
      onRoomExpired: (code) => terminalExpiredCodes.push(code),
    });
    gatedHost.start();
    gatedHostSockets[0]!.open();
    // Only HOST_AUTH is allowed before HOST_READY (prevents racing await sha256Bytes into UNAUTHORIZED)
    expect(gatedHostSockets[0]!.sent).toHaveLength(1);
    expect(JSON.parse(gatedHostSockets[0]!.sent[0]!).type).toBe('HOST_AUTH');
    expect(
      gatedHost.send({
        type: 'ICE_CANDIDATE',
        peerId: 'guest_1',
        candidate: { candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0 },
      }),
    ).toBe(false);
    expect(gatedHost.send({ type: 'HOST_ANSWER', peerId: 'guest_1', sdp: 'v=0' })).toBe(false);
    expect(gatedHost.send({ type: 'PEER_LEAVE', peerId: 'guest_1' })).toBe(false);
    expect(gatedHostSockets[0]!.sent).toHaveLength(1);

    // After HOST_READY, non-HOST_AUTH frames send normally
    gatedHostSockets[0]!.receiveJson({
      type: 'HOST_READY',
      roomCode: 'P2P-8F3K9A',
      expiresAt: 999999,
    });
    expect(gatedHost.send({ type: 'PEER_LEAVE', peerId: 'guest_1' })).toBe(true);
    expect(gatedHostSockets[0]!.sent).toHaveLength(2);

    // After reconnect WS opens (before second HOST_READY), non-HOST_AUTH sends are blocked again
    gatedHostSockets[0]!.close(1006, 'blip');
    await vi.advanceTimersByTimeAsync(200);
    gatedHostSockets[1]!.open();
    expect(gatedHost.send({ type: 'PEER_LEAVE', peerId: 'guest_2' })).toBe(false);
    expect(gatedHostSockets[1]!.sent).toHaveLength(1);

    // Terminal SIGNALING_ERROR (e.g. UNAUTHORIZED) immediately invokes onRoomExpired and halts reconnects
    gatedHostSockets[1]!.receiveJson({
      type: 'SIGNALING_ERROR',
      code: 'UNAUTHORIZED',
      message: 'Invalid host credentials.',
    });
    expect(gatedHost.isConnected()).toBe(false);
    expect(terminalExpiredCodes).toEqual(['UNAUTHORIZED']);
    gatedHostSockets[1]!.close(1008, 'unauthorized');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(gatedHostSockets).toHaveLength(2);
  });

  it('directly verifies guestSocketClosePolicy helpers for ROOM_FULL symmetry, live ROOM_CLOSED preservation, and framing', () => {
    // resolveIceFetchCloseDecision
    expect(
      resolveIceFetchCloseDecision(new ApiClientError(404, 'P2P_ROOM_OFFLINE', 'gone'), true),
    ).toEqual({ code: 4004, reason: 'P2P_ROOM_OFFLINE' });
    expect(
      resolveIceFetchCloseDecision(new ApiClientError(400, 'BAD_REQUEST', 'bad'), true),
    ).toEqual({ code: 4004, reason: 'BAD_REQUEST' });
    expect(
      resolveIceFetchCloseDecision(new ApiClientError(503, 'P2P_HOST_RECONNECTING', 'grace'), true),
    ).toEqual({ code: 1006, reason: 'P2P_HOST_RECONNECTING' });
    expect(
      resolveIceFetchCloseDecision(
        new ApiClientError(503, 'P2P_HOST_RECONNECTING', 'grace'),
        false,
      ),
    ).toEqual({ code: 4004, reason: 'P2P_ROOM_OFFLINE' });
    expect(
      resolveIceFetchCloseDecision(new ApiClientError(503, 'P2P_SIGNALING_FAILED', 'down'), true),
    ).toEqual({ code: 1006, reason: 'P2P_SIGNALING_FAILED' });
    expect(resolveIceFetchCloseDecision(new Error('boom'), false)).toEqual({
      code: 4004,
      reason: 'P2P_SIGNALING_FAILED',
    });

    // resolveSignalingErrorCloseDecision (ROOM_FULL symmetric with pre-open PEER_LEFT)
    expect(resolveSignalingErrorCloseDecision('ROOM_FULL', false)).toEqual({
      code: 4004,
      reason: 'ROOM_FULL',
    });
    expect(resolveSignalingErrorCloseDecision('ROOM_FULL', true)).toEqual({
      code: 1006,
      reason: 'ROOM_FULL',
    });
    expect(resolveSignalingErrorCloseDecision('P2P_ROOM_OFFLINE', false)).toEqual({
      code: 4004,
      reason: 'P2P_ROOM_OFFLINE',
    });
    expect(resolveSignalingErrorCloseDecision('P2P_ROOM_OFFLINE', true)).toEqual({
      code: 1006,
      reason: 'P2P_ROOM_OFFLINE',
    });
    expect(resolveSignalingErrorCloseDecision('ROOM_NOT_FOUND', true)).toEqual({
      code: 4004,
      reason: 'ROOM_NOT_FOUND',
    });
    expect(resolveSignalingErrorCloseDecision('HOST_CLOSED', true)).toEqual({
      code: 4004,
      reason: 'HOST_CLOSED',
    });
    expect(resolveSignalingErrorCloseDecision('RATE_LIMITED', true)).toEqual({
      code: 1006,
      reason: 'P2P_SIGNALING_FAILED',
    });
    expect(resolveSignalingErrorCloseDecision('RATE_LIMITED', false)).toEqual({
      code: 4004,
      reason: 'P2P_SIGNALING_FAILED',
    });

    // resolvePreOpenFailureCode, shouldPreserveLivePeerOnRoomClosed, isIceRestartUnrecovered
    expect(resolvePreOpenFailureCode(false, false)).toBe(4004);
    expect(resolvePreOpenFailureCode(false, true)).toBe(1006);
    expect(resolvePreOpenFailureCode(true, false)).toBe(1006);

    expect(shouldPreserveLivePeerOnRoomClosed(true, 'P2P_ROOM_OFFLINE')).toBe(true);
    expect(shouldPreserveLivePeerOnRoomClosed(true, 'HOST_CLOSED')).toBe(false);
    expect(shouldPreserveLivePeerOnRoomClosed(true, undefined)).toBe(false);
    expect(shouldPreserveLivePeerOnRoomClosed(false, 'P2P_ROOM_OFFLINE')).toBe(false);

    expect(isIceRestartUnrecovered('connected')).toBe(false);
    expect(isIceRestartUnrecovered('completed')).toBe(false);
    expect(isIceRestartUnrecovered('checking')).toBe(true);
    expect(isIceRestartUnrecovered('disconnected')).toBe(true);
    expect(isIceRestartUnrecovered('failed')).toBe(true);

    // encodeGuestOutboundFrame, dispatchGuestReliableFrame, trySendOnDataChannel
    let seq = 0;
    const jsonOut = encodeGuestOutboundFrame('{"type":"PING"}', () => ++seq);
    expect(jsonOut?.preferUnreliable).toBe(false);
    const inputOut = encodeGuestOutboundFrame(new Uint8Array([BIN_V1_OP_INPUT, 1, 2]), () => ++seq);
    expect(inputOut?.preferUnreliable).toBe(true);
    expect(seq).toBe(1);
    const pingOut = encodeGuestOutboundFrame(new Uint8Array([BIN_V1_OP_PING, 1]), () => ++seq);
    expect(pingOut?.preferUnreliable).toBe(true);
    expect(seq).toBe(1);
    const otherBinOut = encodeGuestOutboundFrame(new Uint8Array([0xff, 1]), () => ++seq);
    expect(otherBinOut?.preferUnreliable).toBe(false);
    expect(encodeGuestOutboundFrame(new Uint8Array([]), () => ++seq)).toBeNull();

    const tracker = new GuestDualChannelTracker();
    const msgs: Array<string | Uint8Array> = [];
    const rpcResponses: unknown[] = [];
    dispatchGuestReliableFrame(encodeP2pJsonWsFrame('{"ok":true}'), {
      tracker,
      onMessage: (d) => msgs.push(d),
      onUnreliable: () => {},
      onRestRpcResponse: (r) => rpcResponses.push(r),
    });
    dispatchGuestReliableFrame(
      encodeP2pRestRpcResponse({ id: 'rpc1', status: 200, headers: {}, body: '{}' }),
      {
        tracker,
        onMessage: (d) => msgs.push(d),
        onUnreliable: () => {},
        onRestRpcResponse: (r) => rpcResponses.push(r),
      },
    );
    expect(msgs).toEqual(['{"ok":true}']);
    expect(rpcResponses).toHaveLength(1);

    const closedCh: RtcDataChannelLike = {
      label: 'ml-reliable',
      readyState: 'closed',
      binaryType: 'arraybuffer',
      bufferedAmount: 0,
      send: vi.fn(),
      close: vi.fn(),
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
    };
    expect(trySendOnDataChannel(closedCh, new Uint8Array([1]))).toBe(false);
    const throwingCh: RtcDataChannelLike = {
      ...closedCh,
      readyState: 'open',
      send: () => {
        throw new Error('send failed');
      },
    };
    expect(trySendOnDataChannel(throwingCh, new Uint8Array([1]))).toBe(false);
  });
});
