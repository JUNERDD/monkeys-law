import {
  BinarySnapshotDecoder,
  BinarySnapshotEncoder,
  encodeBinaryPong,
  type SnapshotMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PacketLossMonitor } from '../transport/packetLossMonitor.js';
import type { WebSocketCloseEventLike, WebSocketLike } from '../transport/wsTypes.js';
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
});
