import {
  BIN_V1_OP_INPUT,
  BIN_V1_OP_PING,
  BinarySnapshotEncoder,
  DECK_SCHEMA_VERSION,
  encodeBinaryPong,
  type DeckPreview,
  type PongMessage,
  type SnapshotMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiClientError,
  GameTransport,
  type GameTransportP2pPathMode,
  type WebSocketCloseEventLike,
  type WebSocketLike,
} from '../transport/GameTransport.js';
import type {
  PeerConnectionFactory,
  RtcDataChannelLike,
  RtcPeerConnectionLike,
} from '../transport/wsTypes.js';
import {
  HOST_ICE_DISCONNECTED_GRACE_MS,
  HOST_P2P_MAX_BUFFERED_BYTES,
  HostP2pBridgeController,
  createWebRtcGuestSocket,
  encodeP2pJsonWsFrame,
  resolveSignalingUrls,
  type DesktopHostBridge,
  type DesktopHostPeerEvent,
  type DesktopHostRestRequest,
  type DesktopHostRestResponse,
  type HostP2pBridgeStats,
} from '../transport/webrtc/index.js';
import { makePlayer, makeSnapshot } from './helpers/snapshotFixtures.js';

// ---------------------------------------------------------------------------
// Deterministic In-Memory Signaling + Paired Mock RTCPeerConnection Harness
// ---------------------------------------------------------------------------

class MockRtcDataChannel implements RtcDataChannelLike {
  readonly label: string;
  readonly id: number;
  readyState: RTCDataChannelState = 'connecting';
  binaryType: BinaryType = 'arraybuffer';
  bufferedAmount = 0;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { readonly data: unknown }) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;

  peer: MockRtcDataChannel | null = null;
  sentCount = 0;
  onTransmit: ((bytes: Uint8Array, peer: MockRtcDataChannel) => void) | null = null;

  constructor(label: string, id: number) {
    this.label = label;
    this.id = id;
  }

  open(): void {
    if (this.readyState === 'open') return;
    this.readyState = 'open';
    this.onopen?.({});
  }

  send(data: ArrayBuffer | ArrayBufferView<ArrayBuffer>): void {
    if (this.readyState !== 'open') throw new Error('DataChannel is not open');
    const copy =
      data instanceof ArrayBuffer
        ? new Uint8Array(data.slice(0))
        : new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
    this.sentCount += 1;
    const remote = this.peer;
    if (!remote || remote.readyState !== 'open') return;
    if (this.onTransmit) {
      this.onTransmit(copy, remote);
      return;
    }
    queueMicrotask(() => {
      if (remote.readyState === 'open') remote.onmessage?.({ data: copy.buffer });
    });
  }

  close(): void {
    if (this.readyState === 'closed') return;
    this.readyState = 'closed';
    this.onclose?.({});
    const remote = this.peer;
    if (remote && remote.readyState !== 'closed') {
      remote.readyState = 'closed';
      queueMicrotask(() => remote.onclose?.({}));
    }
  }
}

class MockRtcPeerConnection implements RtcPeerConnectionLike {
  connectionState: RTCPeerConnectionState = 'new';
  iceConnectionState: RTCIceConnectionState = 'new';
  onicecandidate:
    | ((ev: { readonly candidate: RTCIceCandidate | RTCIceCandidateInit | null }) => void)
    | null = null;
  oniceconnectionstatechange: (() => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;

  readonly channels = new Map<number, MockRtcDataChannel>();
  readonly addedIceCandidates: RTCIceCandidateInit[] = [];
  restartIceCalls = 0;
  offerCount = 0;
  answerCount = 0;
  candidateType: 'host' | 'relay' = 'host';
  autoOpenUnreliable = true;
  remotePeer: MockRtcPeerConnection | null = null;

  createDataChannel(label: string, init?: RTCDataChannelInit): MockRtcDataChannel {
    const id = init?.id ?? this.channels.size;
    const ch = new MockRtcDataChannel(label, id);
    this.channels.set(id, ch);
    return ch;
  }

  async createOffer(options?: RTCOfferOptions): Promise<RTCSessionDescriptionInit> {
    this.offerCount += 1;
    return {
      type: 'offer',
      sdp: `v=0\r\no=guest ${this.offerCount} ${options?.iceRestart ? 'restart' : 'init'}`,
    };
  }

  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    this.answerCount += 1;
    return { type: 'answer', sdp: `v=0\r\no=host ${this.answerCount}` };
  }

  async setLocalDescription(): Promise<void> {}
  async setRemoteDescription(): Promise<void> {}
  async addIceCandidate(candidate?: RTCIceCandidateInit | null): Promise<void> {
    if (candidate) this.addedIceCandidates.push(candidate);
  }

  restartIce(): void {
    this.restartIceCalls += 1;
  }

  async getStats(): Promise<ReadonlyMap<string, unknown>> {
    return new Map<string, unknown>([
      ['t1', { type: 'transport', selectedCandidatePairId: 'cp1' }],
      [
        'cp1',
        {
          type: 'candidate-pair',
          selected: true,
          nominated: true,
          state: 'succeeded',
          localCandidateId: 'lc1',
          remoteCandidateId: 'rc1',
        },
      ],
      ['lc1', { type: 'local-candidate', candidateType: this.candidateType }],
      ['rc1', { type: 'remote-candidate', candidateType: this.candidateType }],
    ]);
  }

  setIceState(state: RTCIceConnectionState): void {
    this.iceConnectionState = state;
    this.oniceconnectionstatechange?.();
  }

  linkTo(remote: MockRtcPeerConnection): void {
    this.remotePeer = remote;
    remote.remotePeer = this;
    for (const [id, ch] of this.channels) {
      const other = remote.channels.get(id);
      if (other) {
        ch.peer = other;
        other.peer = ch;
      }
    }
    this.iceConnectionState = remote.iceConnectionState = 'connected';
    this.connectionState = remote.connectionState = 'connected';
    this.oniceconnectionstatechange?.();
    remote.oniceconnectionstatechange?.();
    const openPair = (id: number): void => {
      const a = this.channels.get(id);
      const b = remote.channels.get(id);
      if (a) a.readyState = 'open';
      if (b) b.readyState = 'open';
      a?.onopen?.({});
      b?.onopen?.({});
    };
    openPair(0);
    if (this.autoOpenUnreliable && remote.autoOpenUnreliable) openPair(1);
  }

  close(): void {
    this.connectionState = 'closed';
    this.iceConnectionState = 'closed';
    for (const ch of this.channels.values()) ch.close();
  }
}

class HubSignalingWs implements WebSocketLike {
  readyState = 0;
  binaryType: string | undefined = 'arraybuffer';
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: WebSocketCloseEventLike) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  private readonly onSendCb: (raw: string) => void;
  private readonly onCloseCb: () => void;

  constructor(onSendCb: (raw: string) => void, onCloseCb: () => void) {
    this.onSendCb = onSendCb;
    this.onCloseCb = onCloseCb;
  }

  deliver(payload: unknown): void {
    if (this.readyState !== 1) return;
    queueMicrotask(() => {
      if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(payload) });
    });
  }

  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }

  send(data: string | Uint8Array | ArrayBuffer): void {
    if (this.readyState === 1 && typeof data === 'string') this.onSendCb(data);
  }

  close(code = 1000, reason = ''): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onCloseCb();
    this.onclose?.({ code, reason });
  }
}

function createMockSignalingEnv(roomCode = 'P2P-8F3K9A') {
  let hostWs: HubSignalingWs | null = null;
  const guestSockets = new Map<string, HubSignalingWs>();
  const hostPcs: MockRtcPeerConnection[] = [];
  const guestPcs: MockRtcPeerConnection[] = [];
  let guestSeq = 0;
  let candidateType: 'host' | 'relay' = 'host';
  let autoOpenUnreliable = true;
  const hostSentPeerLeaves: string[] = [];

  const createWebSocket = (url: string): WebSocketLike => {
    const isHost = url.includes('role=host');
    if (isHost) {
      const sock = new HubSignalingWs(
        (raw) => {
          const msg = JSON.parse(raw) as Record<string, unknown>;
          if (msg.type === 'HOST_AUTH') {
            sock.deliver({ type: 'HOST_READY', roomCode, expiresAt: Date.now() + 60_000 });
          } else if (msg.type === 'HOST_ANSWER' || msg.type === 'ICE_CANDIDATE') {
            const g = guestSockets.get(msg.peerId as string);
            g?.deliver(msg);
            if (msg.type === 'HOST_ANSWER') {
              const gPc = guestPcs.at(-1);
              const hPc = hostPcs.at(-1);
              if (gPc && hPc && !gPc.remotePeer) {
                queueMicrotask(() => gPc.linkTo(hPc));
              } else if (gPc && hPc && gPc.remotePeer === hPc) {
                // ICE restart answer completed!
                queueMicrotask(() => {
                  gPc.setIceState('connected');
                  hPc.setIceState('connected');
                });
              }
            }
          } else if (msg.type === 'PEER_LEAVE' && typeof msg.peerId === 'string') {
            hostSentPeerLeaves.push(msg.peerId);
            const g = guestSockets.get(msg.peerId);
            g?.deliver({ type: 'PEER_LEFT', peerId: msg.peerId, reason: 'host_disconnected_peer' });
          } else if (msg.type === 'HOST_CLOSE') {
            for (const g of guestSockets.values()) {
              g.deliver({ type: 'ROOM_CLOSED', roomCode, code: 'HOST_CLOSED' });
            }
          }
        },
        () => {
          if (hostWs === sock) hostWs = null;
        },
      );
      hostWs = sock;
      queueMicrotask(() => sock.open());
      return sock;
    }

    guestSeq += 1;
    const peerId = `guest_sig_${guestSeq}`;
    const sock = new HubSignalingWs(
      (raw) => {
        const msg = JSON.parse(raw) as Record<string, unknown>;
        if (msg.type === 'GUEST_JOIN') {
          sock.deliver({ type: 'GUEST_JOINED', roomCode, peerId });
        } else if (msg.type === 'GUEST_OFFER') {
          hostWs?.deliver({ type: 'GUEST_OFFER', peerId, sdp: msg.sdp });
        } else if (msg.type === 'ICE_CANDIDATE') {
          hostWs?.deliver({ type: 'ICE_CANDIDATE', peerId, candidate: msg.candidate });
        } else if (msg.type === 'PEER_LEAVE') {
          hostWs?.deliver({ type: 'PEER_LEFT', peerId, reason: 'peer_leave' });
        }
      },
      () => {
        guestSockets.delete(peerId);
        hostWs?.deliver({ type: 'PEER_LEFT', peerId, reason: 'disconnected' });
      },
    );
    guestSockets.set(peerId, sock);
    queueMicrotask(() => sock.open());
    return sock;
  };

  const createHostPc: PeerConnectionFactory = () => {
    const pc = new MockRtcPeerConnection();
    pc.candidateType = candidateType;
    pc.autoOpenUnreliable = autoOpenUnreliable;
    hostPcs.push(pc);
    return pc;
  };

  const createGuestPc: PeerConnectionFactory = () => {
    const pc = new MockRtcPeerConnection();
    pc.candidateType = candidateType;
    pc.autoOpenUnreliable = autoOpenUnreliable;
    guestPcs.push(pc);
    return pc;
  };

  const fetchIce = async (): Promise<Response> =>
    new Response(
      JSON.stringify({
        roomCode,
        online: true,
        iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );

  return {
    createWebSocket,
    createHostPc,
    createGuestPc,
    fetchIce,
    hostPcs,
    guestPcs,
    hostSentPeerLeaves,
    getHostWs: () => hostWs,
    getGuestSockets: () => guestSockets,
    setCandidateType: (t: 'host' | 'relay') => {
      candidateType = t;
    },
    setAutoOpenUnreliable: (v: boolean) => {
      autoOpenUnreliable = v;
    },
  };
}

function createFakeDesktopBridge(
  onRest?: (slot: string, req: DesktopHostRestRequest) => DesktopHostRestResponse,
) {
  const listeners = new Set<(ev: DesktopHostPeerEvent) => void>();
  const framesFromSlots = new Map<string, Array<string | Uint8Array | ArrayBuffer>>();
  const restCalls: Array<{ slot: string; req: DesktopHostRestRequest }> = [];
  const guestCounts: number[] = [];
  const closedSlots: Array<{ slot: string; code?: number; reason?: string }> = [];
  const openedSlots: string[] = [];

  const emit = (ev: DesktopHostPeerEvent): void => {
    for (const fn of listeners) fn(ev);
  };

  const bridge: DesktopHostBridge = {
    isAvailable: true,
    startHostSession: vi.fn(),
    stopHostSession: vi.fn(async () => {}),
    setActiveGuestCount: vi.fn((count) => guestCounts.push(count)),
    openPeerSocket: vi.fn(async (slot) => {
      openedSlots.push(slot);
      emit({ peerSlot: slot, kind: 'open' });
    }),
    sendPeerFrame: vi.fn((slot, frame) => {
      const list = framesFromSlots.get(slot) ?? [];
      list.push(frame);
      framesFromSlots.set(slot, list);
    }),
    closePeerSocket: vi.fn((slot, code, reason) => {
      closedSlots.push({
        slot,
        ...(code !== undefined ? { code } : {}),
        ...(reason !== undefined ? { reason } : {}),
      });
    }),
    onPeerEvent: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    requestLocalRest: vi.fn(async (slot, req) => {
      restCalls.push({ slot, req });
      if (onRest) return onRest(slot, req);
      return { status: 200, headers: { 'content-type': 'application/json' }, body: '{}' };
    }),
  };

  return { bridge, emit, framesFromSlots, restCalls, guestCounts, closedSlots, openedSlots };
}

async function flushAsync(rounds = 16): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
  if (!vi.isFakeTimers()) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    for (let i = 0; i < rounds; i++) {
      await Promise.resolve();
    }
  }
}

describe('WebRTC Dual-Channel P2P Transport End-to-End Integration', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('auto-routes P2P guest via WebRTC dual channels, connects Host on 0ms loopback, and reports direct/relay path modes', async () => {
    const roomCode = 'P2P-8F3K9A';
    const env = createMockSignalingEnv(roomCode);
    const localHost = createFakeDesktopBridge((_slot, req) => {
      if (req.path.endsWith('/llm-config')) {
        return {
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            ok: true,
            llmStatus: {
              llmMode: 'byok',
              hasHostKey: true,
              provider: 'openai_compat',
              model: 'gpt-4o-mini',
            },
          }),
        };
      }
      return { status: 200, headers: { 'content-type': 'application/json' }, body: '{}' };
    });

    // 1. Start HostP2pBridgeController + connect Host GameTransport via 0ms loopback
    const hostStatsHistory: HostP2pBridgeStats[] = [];
    const hostBridge = new HostP2pBridgeController({
      bridge: localHost.bridge,
      session: {
        roomCode,
        roomId: 'room_p2p_1',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_1234567890',
        iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
      },
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createHostPc,
    });
    hostBridge.onStatsChange((s) => hostStatsHistory.push(s));
    hostBridge.start();

    const hostTransport = new GameTransport({}, { storage: null });
    hostTransport.connectHostP2p({
      playerName: 'HostHero',
      roomCode,
      bridge: localHost.bridge,
    });
    await flushAsync();
    expect(hostTransport.getP2pPathMode()).toBe('host_local');
    expect(localHost.openedSlots).toContain('host');

    // Host BYOK REST calls go through desktopHostBridge ('host' slot) directly
    const byokRes = await hostTransport.setHostLlmConfig(roomCode, 'tok_host', {
      provider: 'openai_compat',
      model: 'gpt-4o-mini',
      apiKey: 'sk-test-1234567890',
    });
    expect(byokRes.ok).toBe(true);
    expect(byokRes.llmStatus.llmMode).toBe('byok');
    expect(localHost.restCalls[0]?.slot).toBe('host');
    expect(localHost.restCalls[0]?.req.path).toBe(`/api/rooms/${roomCode}/llm-config`);

    // 2. Guest connects with P2P-8F3K9A -> auto-routes to WebRTC!
    const guestSnapshots: SnapshotMessage[] = [];
    const guestPongs: PongMessage[] = [];
    const guestPathModes: GameTransportP2pPathMode[] = [];
    const centralWsCalls = vi.fn();
    const guestTransport = new GameTransport(
      {
        onSnapshot: (m) => guestSnapshots.push(m),
        onPong: (m) => guestPongs.push(m),
        onP2pPathModeChange: (m) => guestPathModes.push(m),
      },
      {
        wsUrl: 'ws://central.example/ws',
        storage: null,
        createWebSocket: (url) => {
          centralWsCalls(url);
          throw new Error('Should not open central WS for P2P code');
        },
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: env.fetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );

    guestTransport.connect({ playerName: 'GuestHero', roomCode });
    await flushAsync();

    expect(centralWsCalls).not.toHaveBeenCalled();
    expect(guestTransport.getConnectionState()).toBe('connected');
    expect(guestTransport.getP2pPathMode()).toBe('direct');
    expect(guestPathModes).toContain('direct');
    expect(localHost.openedSlots).toContain('guest-1');
    expect(localHost.guestCounts.at(-1)).toBe(1);
    expect(hostBridge.getStats()).toEqual({
      connectedGuests: 1,
      directCount: 1,
      relayCount: 0,
      signalingConnected: true,
      signalingExpired: false,
    });
    expect(hostStatsHistory.at(-1)?.connectedGuests).toBe(1);

    // Host local server replies WELCOME (bin_v1) + 0x93 snapshots + PONG -> Guest decodes cleanly
    const hostToGuestEncoder = new BinarySnapshotEncoder();
    localHost.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: JSON.stringify({
        type: 'WELCOME',
        playerId: 'p2',
        reconnectToken: 'tok_guest',
        roomCode,
        roomId: 'room_p2p_1',
        isHost: false,
        serverTimeMs: 1000,
        wireEncoding: 'bin_v1',
      }),
    });
    await flushAsync();
    expect(guestTransport.getWireEncoding()).toBe('bin_v1');

    // Send keyframe (ml-reliable) + steady delta (ml-unreliable) + PONG (ml-unreliable)
    const s1: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({ tick: 1, roundTick: 1 }),
    };
    const s2: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({ tick: 2, roundTick: 2, players: [makePlayer({ x: 18 })] }),
    };
    localHost.emit({ peerSlot: 'guest-1', kind: 'message', data: hostToGuestEncoder.encode(s1) });
    localHost.emit({ peerSlot: 'guest-1', kind: 'message', data: hostToGuestEncoder.encode(s2) });
    localHost.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: encodeBinaryPong({ type: 'PONG', clientTimeMs: 500, serverTimeMs: 515 }),
    });
    await flushAsync();

    expect(guestSnapshots).toHaveLength(2);
    expect(guestSnapshots[1]?.snapshot.players[0]?.x).toBe(18);
    expect(guestPongs).toEqual([{ type: 'PONG', clientTimeMs: 500, serverTimeMs: 515 }]);
    expect(env.hostPcs[0]!.channels.get(0)!.sentCount).toBe(2); // WELCOME + keyframe
    expect(env.hostPcs[0]!.channels.get(1)!.sentCount).toBe(2); // steady delta + PONG

    // Guest sends INPUT & PING on ml-unreliable and SELECT_FIGHTER JSON on ml-reliable
    expect(
      guestTransport.sendInput({
        seq: 1,
        moveX: 1,
        moveY: 0,
        jump: true,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(true);
    expect(guestTransport.sendPing()).toBe(true);
    expect(guestTransport.selectFighter('peachy')).toBe(true);
    await flushAsync();

    const guestPc = env.guestPcs[0]!;
    expect(guestPc.channels.get(1)!.sentCount).toBe(2); // INPUT + PING on ml-unreliable
    const guestFramesToLocal = localHost.framesFromSlots.get('guest-1') ?? [];
    expect(
      guestFramesToLocal.some((f) => f instanceof Uint8Array && f[0] === BIN_V1_OP_INPUT),
    ).toBe(true);
    expect(guestFramesToLocal.some((f) => f instanceof Uint8Array && f[0] === BIN_V1_OP_PING)).toBe(
      true,
    );
    expect(
      guestFramesToLocal.some(
        (f) => typeof f === 'string' && JSON.parse(f).type === 'SELECT_FIGHTER',
      ),
    ).toBe(true);

    // 3. Test TURN relay path mode detection on a second guest
    env.setCandidateType('relay');
    const relayGuest = new GameTransport(
      {},
      {
        storage: null,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: env.fetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );
    relayGuest.connect({ playerName: 'RelayGuest', roomCode });
    await flushAsync();
    expect(relayGuest.getP2pPathMode()).toBe('relay');
    expect(hostBridge.getStats()).toEqual({
      connectedGuests: 2,
      directCount: 1,
      relayCount: 1,
      signalingConnected: true,
      signalingExpired: false,
    });

    guestTransport.disconnect();
    relayGuest.disconnect();
    hostTransport.disconnect();
    hostBridge.stop();
    await flushAsync();
    expect(guestTransport.getP2pPathMode()).toBeNull();
    expect(hostTransport.getP2pPathMode()).toBeNull();
  });

  it('tunnels guest deck preview/save RPC, blocks BYOK 403, falls back when ml-unreliable is closed, and restores default fetchImpl on disconnect', async () => {
    const roomCode = 'P2P-DECK99';
    const env = createMockSignalingEnv(roomCode);
    env.setAutoOpenUnreliable(false); // Force fallback onto ml-reliable!

    const preview: DeckPreview = {
      schemaVersion: DECK_SCHEMA_VERSION,
      deckId: 'deck_xyz',
      createdAt: '2026-12-03T00:00:00.000Z',
      title: 'Gravity Chaos',
      rules: [
        {
          id: 'r1',
          title: 'Low Gravity',
          titleZh: '低重力',
          monkeyPawNote: 'Floaty jumps, faster ring-outs',
          monkeyPawNoteZh: '漂浮跳跃，击飞威力大幅增强',
          category: 'physics',
          iconEmoji: '⚡',
          fairnessMode: 'symmetric',
          authorName: 'Host',
          origin: 'fallback',
        },
      ],
    };

    const localHost = createFakeDesktopBridge((_slot, req) => {
      if (req.method === 'GET' && req.path === '/api/decks/deck_xyz') {
        return {
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ preview }),
        };
      }
      if (req.method === 'POST' && req.path === '/api/decks') {
        return {
          status: 201,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            deckId: 'deck_saved_1',
            sharePath: '/?deck=deck_saved_1',
            preview: { ...preview, deckId: 'deck_saved_1' },
          }),
        };
      }
      return {
        status: 403,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Host-only endpoint.' } }),
      };
    });

    const hostBridge = new HostP2pBridgeController({
      bridge: localHost.bridge,
      session: {
        roomCode,
        roomId: 'room_deck',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_deck_123456',
        iceServers: [],
      },
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createHostPc,
    });
    hostBridge.start();

    const defaultCentralFetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ preview }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );

    const guestTransport = new GameTransport(
      {},
      {
        storage: null,
        apiBaseUrl: 'https://central.example',
        fetchImpl: defaultCentralFetch,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: env.fetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );
    guestTransport.connect({ playerName: 'DeckGuest', roomCode });
    await flushAsync();

    // 1. Guest deck preview & save tunnel over ml-reliable RPC to localHost ('guest-1')
    const fetchedPreview = await guestTransport.fetchDeckPreview('deck_xyz');
    expect(fetchedPreview.title).toBe('Gravity Chaos');
    const saved = await guestTransport.saveDeckSnapshot('room_deck', 'match_1');
    expect(saved.deckId).toBe('deck_saved_1');
    expect(defaultCentralFetch).not.toHaveBeenCalled();
    expect(localHost.restCalls.map((c) => `${c.slot}:${c.req.method}:${c.req.path}`)).toEqual([
      'guest-1:GET:/api/decks/deck_xyz',
      'guest-1:POST:/api/decks',
    ]);

    // 2. Guest attempting host-only BYOK endpoint gets 403 FORBIDDEN without touching host bridge
    await expect(
      guestTransport.setHostLlmConfig(roomCode, 'tok', {
        provider: 'openai_compat',
        model: 'gpt-4o-mini',
        apiKey: 'sk-blocked-1234567890',
      }),
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' } satisfies Partial<ApiClientError>);
    expect(localHost.restCalls).toHaveLength(2);

    // 3. Fallback when ml-unreliable is closed: binary INPUT/PING & deltas traverse ml-reliable cleanly
    localHost.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: JSON.stringify({
        type: 'WELCOME',
        playerId: 'p2',
        reconnectToken: 'tok_g',
        roomCode,
        roomId: 'room_deck',
        isHost: false,
        serverTimeMs: 1000,
        wireEncoding: 'bin_v1',
      }),
    });
    await flushAsync();
    guestTransport.sendPing();
    await flushAsync();
    expect(
      (localHost.framesFromSlots.get('guest-1') ?? []).some(
        (f) => f instanceof Uint8Array && f[0] === BIN_V1_OP_PING,
      ),
    ).toBe(true);

    // 4. Disconnect cleanly restores default central fetchImpl
    guestTransport.disconnect();
    await guestTransport.fetchDeckPreview('deck_xyz');
    expect(defaultCentralFetch).toHaveBeenCalledTimes(1);
    hostBridge.stop();
  });

  it('survives mid-match signaling drop, handles ICE restart, enforces 512KB backpressure cutoff, and caps guests at 16', async () => {
    const roomCode = 'P2P-RESL2A';
    const env = createMockSignalingEnv(roomCode);
    const localHost = createFakeDesktopBridge();
    const hostBridge = new HostP2pBridgeController({
      bridge: localHost.bridge,
      session: {
        roomCode,
        roomId: 'room_resil',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_resil_12345',
        iceServers: [],
      },
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createHostPc,
    });
    hostBridge.start();

    const receivedSnaps: SnapshotMessage[] = [];
    const onProtocolError = vi.fn();
    let now = 50_000;
    const guest = new GameTransport(
      { onSnapshot: (m) => receivedSnaps.push(m), onProtocolError },
      {
        storage: null,
        nowMs: () => now,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: env.fetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );
    guest.connect({ playerName: 'Survivor', roomCode });
    await flushAsync();
    expect(guest.getConnectionState()).toBe('connected');

    localHost.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: JSON.stringify({
        type: 'WELCOME',
        playerId: 'p2',
        reconnectToken: 'tok_s',
        roomCode,
        roomId: 'room_resil',
        isHost: false,
        serverTimeMs: now,
        wireEncoding: 'bin_v1',
      }),
    });
    await flushAsync();

    // 1. Mid-match signaling drop on BOTH host and guest MUST NOT close active RTCPeerConnection!
    vi.useFakeTimers();
    env.getHostWs()?.close(1006, 'cf_drop');
    for (const gWs of env.getGuestSockets().values()) gWs.close(1006, 'cf_drop');
    await flushAsync();

    expect(hostBridge.getStats().signalingConnected).toBe(false);
    expect(hostBridge.getStats().connectedGuests).toBe(1);
    expect(guest.getConnectionState()).toBe('connected');

    // Stream 40 ticks with simulated 25% unreliable loss + reordering while signaling is offline
    const encoder = new BinarySnapshotEncoder();
    const hostUnrel = env.hostPcs[0]!.channels.get(1)!;
    let sendIdx = 0;
    let delayed: Uint8Array | null = null;
    hostUnrel.onTransmit = (bytes, remote) => {
      sendIdx += 1;
      if (sendIdx % 4 === 0) return; // 25% UDP loss
      if (sendIdx % 3 === 0 && !delayed) {
        delayed = bytes;
        return;
      }
      queueMicrotask(() => {
        if (remote.readyState === 'open') remote.onmessage?.({ data: bytes.buffer });
        if (delayed && remote.readyState === 'open') {
          const old = delayed;
          delayed = null;
          remote.onmessage?.({ data: old.buffer }); // out-of-order late arrival
        }
      });
    };

    for (let tick = 1; tick <= 40; tick++) {
      now += 33;
      const snap = makeSnapshot({
        tick,
        roundTick: tick,
        players: [makePlayer({ x: tick * 5 })],
        events: tick === 20 ? [{ k: 'fx', preset: 'ko_beam', x: 0, y: 0, count: 8 }] : [],
      });
      localHost.emit({
        peerSlot: 'guest-1',
        kind: 'message',
        data: encoder.encode({ type: 'SNAPSHOT', snapshot: snap }),
      });
      await flushAsync(2);
    }

    expect(onProtocolError).not.toHaveBeenCalled();
    expect(guest.getProtocolErrorCount()).toBe(0);
    expect(receivedSnaps.length).toBeGreaterThan(20);
    expect(guest.getPacketLossPct()).toBeGreaterThan(10);

    // 2. Host signaling reconnects cleanly after backoff; verify in-place ICE restart on active signaling peer
    await vi.advanceTimersByTimeAsync(600);
    await flushAsync();
    expect(hostBridge.getStats().signalingConnected).toBe(true);
    vi.useRealTimers();

    const iceGuest = new GameTransport(
      {},
      {
        storage: null,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: env.fetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );
    iceGuest.connect({ playerName: 'IceRestarter', roomCode });
    await flushAsync();
    expect(hostBridge.getStats().connectedGuests).toBe(2);

    const iceGuestPc = env.guestPcs.at(-1)!;
    const hostIcePc = env.hostPcs.at(-1)!;
    const offersBefore = iceGuestPc.offerCount;
    const answersBefore = hostIcePc.answerCount;
    iceGuestPc.setIceState('failed');
    await flushAsync();
    expect(iceGuestPc.restartIceCalls).toBe(1);
    expect(iceGuestPc.offerCount).toBe(offersBefore + 1);
    expect(hostIcePc.answerCount).toBe(answersBefore + 1);
    expect(iceGuestPc.iceConnectionState).toBe('connected');
    expect(iceGuest.getConnectionState()).toBe('connected');
    expect(hostBridge.getStats().connectedGuests).toBe(2);
    iceGuest.disconnect();
    await flushAsync();
    expect(hostBridge.getStats().connectedGuests).toBe(1);

    // 3. 512KB backpressure safeguard disconnects stalled guest immediately
    env.hostPcs[0]!.channels.get(0)!.bufferedAmount = HOST_P2P_MAX_BUFFERED_BYTES + 1;
    localHost.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: JSON.stringify({ type: 'PONG', clientTimeMs: 1, serverTimeMs: 2 }),
    });
    await flushAsync();
    expect(hostBridge.getStats().connectedGuests).toBe(0);
    expect(
      localHost.closedSlots.some(
        (c) => c.slot === 'guest-1' && c.reason === 'backpressure_overflow',
      ),
    ).toBe(true);

    // 4. Max 16 concurrent guests cap: 17th guest offer is rejected with PEER_LEAVE
    const extraGuests: GameTransport[] = [];
    for (let i = 0; i < 16; i++) {
      const g = new GameTransport(
        {},
        {
          storage: null,
          p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
          p2pFetchImpl: env.fetchIce,
          p2pCreateSignalingWebSocket: env.createWebSocket,
          p2pCreatePeerConnection: env.createGuestPc,
        },
      );
      g.connect({ playerName: `Guest${i + 1}`, roomCode });
      extraGuests.push(g);
      await flushAsync();
    }
    expect(hostBridge.getStats().connectedGuests).toBe(16);

    const leavesBefore = env.hostSentPeerLeaves.length;
    const seventeenth = new GameTransport(
      {},
      {
        storage: null,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: env.fetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );
    seventeenth.connect({ playerName: 'Guest17', roomCode });
    await flushAsync();
    expect(hostBridge.getStats().connectedGuests).toBe(16);
    expect(env.hostSentPeerLeaves.length).toBe(leavesBefore + 1);

    for (const g of extraGuests) g.disconnect();
    seventeenth.disconnect();
    guest.disconnect();
    hostBridge.stop();
  });

  it('keeps standard non-P2P room codes on the existing central WebSocket and REST path', () => {
    const openedUrls: string[] = [];
    const centralWs: WebSocketLike = {
      readyState: 1,
      binaryType: 'arraybuffer',
      send: vi.fn(),
      close: vi.fn(),
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
    };
    const p2pFetchSpy = vi.fn();
    const transport = new GameTransport(
      {},
      {
        wsUrl: 'wss://central.monkeyslaw.cc/ws',
        storage: null,
        createWebSocket: (url) => {
          openedUrls.push(url);
          return centralWs;
        },
        p2pFetchImpl: p2pFetchSpy,
      },
    );

    transport.connect({ playerName: 'CentralHero', roomCode: 'ABC123' });
    expect(openedUrls).toEqual(['wss://central.monkeyslaw.cc/ws']);
    expect(p2pFetchSpy).not.toHaveBeenCalled();
    expect(transport.getP2pPathMode()).toBeNull();
    transport.disconnect();
  });

  it('blocks remote guest JOIN_ROOM with omitted or mismatched roomCode in HostP2pBridgeController', async () => {
    const roomCode = 'P2P-LCK92A';
    const env = createMockSignalingEnv(roomCode);
    const localHost = createFakeDesktopBridge();
    const hostBridge = new HostP2pBridgeController({
      bridge: localHost.bridge,
      session: {
        roomCode,
        roomId: 'room_locked',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_lock_123456',
        iceServers: [],
      },
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createHostPc,
    });
    hostBridge.start();

    // Attacker 1 omits roomCode to attempt shadow RoomInstance creation
    const attacker1 = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: env.fetchIce,
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createGuestPc,
    });
    await flushAsync();
    expect(hostBridge.getStats().connectedGuests).toBe(1);

    attacker1.send(JSON.stringify({ type: 'JOIN_ROOM', playerName: 'ShadowAttacker' }));
    await flushAsync();
    expect(localHost.framesFromSlots.get('guest-1') ?? []).toHaveLength(0);
    expect(
      localHost.closedSlots.some(
        (c) => c.slot === 'guest-1' && c.code === 1008 && c.reason === 'invalid_join_room_code',
      ),
    ).toBe(true);
    expect(hostBridge.getStats().connectedGuests).toBe(0);

    // Attacker 2 sends a different roomCode
    const attacker2 = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: env.fetchIce,
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createGuestPc,
    });
    await flushAsync();
    expect(hostBridge.getStats().connectedGuests).toBe(1);

    const attacker2Ch = env.guestPcs.at(-1)!.channels.get(0)!;
    attacker2Ch.send(
      new Uint8Array(
        encodeP2pJsonWsFrame(
          JSON.stringify({ type: 'JOIN_ROOM', playerName: 'WrongRoom', roomCode: 'P2P-OTHER1' }),
        ),
      ),
    );
    await flushAsync();
    expect(localHost.framesFromSlots.get('guest-1') ?? []).toHaveLength(0);
    expect(hostBridge.getStats().connectedGuests).toBe(0);

    // Legitimate guest with matching roomCode (case-insensitive) is forwarded normally
    const legit = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: env.fetchIce,
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createGuestPc,
    });
    await flushAsync();
    legit.send(JSON.stringify({ type: 'JOIN_ROOM', playerName: 'Legit', roomCode: 'p2p-lck92a' }));
    await flushAsync();
    const forwarded = localHost.framesFromSlots.get('guest-1') ?? [];
    expect(forwarded).toHaveLength(1);
    expect(JSON.parse(forwarded[0] as string)).toMatchObject({
      type: 'JOIN_ROOM',
      playerName: 'Legit',
    });

    attacker1.close();
    attacker2.close();
    legit.close();
    hostBridge.stop();
  });

  it('closes initial P2P join with terminal 4004 on P2P_SIGNALING_FAILED and P2P_ICE_FAILED without 45s reconnect loops', async () => {
    const roomCode = 'P2P-FAL42A';

    // 1. P2P_SIGNALING_FAILED during ICE fetch -> immediate terminal 4004
    const terminalEvents1: Array<{ code?: number; reason?: string }> = [];
    const states1: string[] = [];
    const sigFailTransport = new GameTransport(
      {
        onConnectionState: (s) => states1.push(s),
        onTerminalDisconnect: (info) =>
          terminalEvents1.push({
            ...(info.code !== undefined ? { code: info.code } : {}),
            ...(info.reason !== undefined ? { reason: info.reason } : {}),
          }),
      },
      {
        storage: null,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: async () =>
          new Response(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'down' } }), {
            status: 503,
          }),
      },
    );
    sigFailTransport.connect({ playerName: 'SigFailGuest', roomCode });
    await flushAsync();
    expect(terminalEvents1).toEqual([{ code: 4004, reason: 'P2P_SIGNALING_FAILED' }]);
    expect(states1).not.toContain('reconnecting');
    expect(sigFailTransport.getConnectionState()).toBe('disconnected');

    // 2. P2P_ICE_FAILED before DataChannel opens -> immediate terminal 4004
    const env = createMockSignalingEnv(roomCode);
    const terminalEvents2: Array<{ code?: number; reason?: string }> = [];
    const states2: string[] = [];
    const iceFailTransport = new GameTransport(
      {
        onConnectionState: (s) => states2.push(s),
        onTerminalDisconnect: (info) =>
          terminalEvents2.push({
            ...(info.code !== undefined ? { code: info.code } : {}),
            ...(info.reason !== undefined ? { reason: info.reason } : {}),
          }),
      },
      {
        storage: null,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: env.fetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );
    iceFailTransport.connect({ playerName: 'IceFailGuest', roomCode });
    await flushAsync();
    // No host online so reliableCh never opened; ICE fails before opened
    expect(env.guestPcs).toHaveLength(1);
    env.guestPcs[0]!.setIceState('failed');
    await flushAsync();
    expect(terminalEvents2).toEqual([{ code: 4004, reason: 'P2P_ICE_FAILED' }]);
    expect(states2).not.toContain('reconnecting');
    expect(iceFailTransport.getConnectionState()).toBe('disconnected');
  });

  it('closes with 1006 on signaling peerId rotation during ICE failure for clean fresh-PC reconnect and enforces Host 6s disconnected grace timer', async () => {
    vi.useFakeTimers();
    const roomCode = 'P2P-RAM72B';
    const env = createMockSignalingEnv(roomCode);
    const localHost = createFakeDesktopBridge();
    const hostBridge = new HostP2pBridgeController({
      bridge: localHost.bridge,
      session: {
        roomCode,
        roomId: 'room_roam',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_roam_123456',
        iceServers: [],
      },
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createHostPc,
    });
    hostBridge.start();

    const guestTransport = new GameTransport(
      {},
      {
        storage: null,
        baseBackoffMs: 100,
        maxBackoffMs: 200,
        heartbeatIntervalMs: 60_000,
        heartbeatTimeoutMs: 60_000,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: env.fetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );
    guestTransport.connect({ playerName: 'RoamGuest', roomCode });
    await flushAsync(32);
    expect(guestTransport.getConnectionState()).toBe('connected');
    expect(env.guestPcs).toHaveLength(1);

    // Deliver WELCOME so GameTransport stores reconnectToken
    localHost.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: JSON.stringify({
        type: 'WELCOME',
        playerId: 'p_roam',
        reconnectToken: 'tok_roam_keep',
        roomCode,
        roomId: 'room_roam',
        isHost: false,
        serverTimeMs: 1000,
        wireEncoding: 'bin_v1',
      }),
    });
    await flushAsync(32);
    expect(guestTransport.getSessionInfo().reconnectToken).toBe('tok_roam_keep');

    // 1. Host 6_000ms grace timer on 'disconnected': recovers cleanly if ICE returns before 6s
    const hostPc1 = env.hostPcs[0]!;
    hostPc1.setIceState('disconnected');
    await vi.advanceTimersByTimeAsync(HOST_ICE_DISCONNECTED_GRACE_MS - 1_000);
    expect(hostBridge.getStats().connectedGuests).toBe(1);
    hostPc1.setIceState('connected');
    await vi.advanceTimersByTimeAsync(HOST_ICE_DISCONNECTED_GRACE_MS + 1_000);
    expect(hostBridge.getStats().connectedGuests).toBe(1);

    // 2. Guest signaling WS drops and reconnects with a ROTATED peerId, then ICE fails
    const guestPc1 = env.guestPcs[0]!;
    const offersBeforeRoam = guestPc1.offerCount;
    for (const gWs of env.getGuestSockets().values()) gWs.close(1006, 'roam');
    await vi.advanceTimersByTimeAsync(600);
    await flushAsync();
    // Active DataChannel remained alive across signaling peerId rotation
    expect(guestTransport.getConnectionState()).toBe('connected');

    // Now ICE fails on the old PC whose bound peerId no longer matches current signaling peerId
    guestPc1.setIceState('failed');
    await flushAsync();
    // Must NOT attempt in-place ICE restart on stale DTLS PC
    expect(guestPc1.restartIceCalls).toBe(0);
    expect(guestPc1.offerCount).toBe(offersBeforeRoam);
    // GameTransport enters 'reconnecting' (non-terminal 1006)
    expect(guestTransport.getConnectionState()).toBe('reconnecting');

    // Advance past reconnect backoff -> GameTransport creates a brand-new WebRtcGuestSocket + fresh PC and rejoins with reconnectToken!
    await vi.advanceTimersByTimeAsync(200);
    await flushAsync(32);
    expect(env.guestPcs.length).toBeGreaterThanOrEqual(2);
    expect(guestTransport.getConnectionState()).toBe('connected');
    const allForwarded = Array.from(localHost.framesFromSlots.values()).flat();
    expect(
      allForwarded.some(
        (f) =>
          typeof f === 'string' &&
          JSON.parse(f).type === 'JOIN_ROOM' &&
          JSON.parse(f).reconnectToken === 'tok_roam_keep' &&
          JSON.parse(f).roomCode === roomCode,
      ),
    ).toBe(true);

    // 3. Host 6_000ms 'disconnected' grace timer expiration tears down stalled peer with 'ice_disconnected'
    const hostPc2 = env.hostPcs.at(-1)!;
    hostPc2.setIceState('disconnected');
    await vi.advanceTimersByTimeAsync(HOST_ICE_DISCONNECTED_GRACE_MS - 1);
    expect(hostBridge.getStats().connectedGuests).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await flushAsync();
    expect(
      localHost.closedSlots.some((c) => c.code === 1006 && c.reason === 'ice_disconnected'),
    ).toBe(true);

    // 4. Direct WebRtcGuestSocket check: rotated peerId + ICE failure emits exact 1006 'ice_reconnect_required'
    const directCloses: Array<{ code?: number; reason?: string }> = [];
    const directSock = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: env.fetchIce,
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createGuestPc,
    });
    directSock.onclose = (ev) => directCloses.push(ev);
    await flushAsync();
    const directPc = env.guestPcs.at(-1)!;
    const directOffersBefore = directPc.offerCount;
    for (const gWs of env.getGuestSockets().values()) gWs.close(1006, 'rotate');
    await vi.advanceTimersByTimeAsync(600);
    await flushAsync();
    directPc.setIceState('failed');
    await flushAsync();
    expect(directPc.restartIceCalls).toBe(0);
    expect(directPc.offerCount).toBe(directOffersBefore);
    expect(directCloses).toEqual([{ code: 1006, reason: 'ice_reconnect_required' }]);

    guestTransport.disconnect();
    hostBridge.stop();
  });

  it('resolves runtime window.desktopHost.signalingUrls ahead of default in Desktop Guest renderer', () => {
    const localHost = createFakeDesktopBridge();
    vi.stubGlobal('window', {
      location: { hostname: 'monkeyslaw.cc', origin: 'https://monkeyslaw.cc' },
      desktopHost: {
        ...localHost.bridge,
        signalingUrls: [
          'https://custom-signal.monkeyslaw.test/',
          'http://127.0.0.1:8787',
          'javascript:alert(1)',
        ],
      },
    });
    expect(resolveSignalingUrls()).toEqual([
      'https://custom-signal.monkeyslaw.test',
      'http://127.0.0.1:8787',
    ]);
    // Explicit configured argument still overrides desktop preload
    expect(resolveSignalingUrls(['https://explicit.example.com'])).toEqual([
      'https://explicit.example.com',
    ]);
  });

  it('retries P2P guest reconnects across transient 200 online:false, 503, and pre-open ICE failures while preserving reconnectToken, and terminates on 404 (B1)', async () => {
    vi.useFakeTimers();
    const roomCode = 'P2P-REC22A';
    const env = createMockSignalingEnv(roomCode);
    const localHost = createFakeDesktopBridge();
    const hostBridge = new HostP2pBridgeController({
      bridge: localHost.bridge,
      session: {
        roomCode,
        roomId: 'room_rec',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_rec_123456',
        iceServers: [],
      },
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createHostPc,
    });
    hostBridge.start();

    let iceMode: 'online' | 'reconnecting' | '503' | '404' = 'online';
    const dynamicFetchIce = async (): Promise<Response> => {
      if (iceMode === 'reconnecting') {
        return new Response(JSON.stringify({ roomCode, online: false, iceServers: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (iceMode === '503') {
        return new Response(JSON.stringify({ error: { code: 'UNAVAILABLE', message: 'blip' } }), {
          status: 503,
        });
      }
      if (iceMode === '404') {
        return new Response(
          JSON.stringify({ error: { code: 'P2P_ROOM_OFFLINE', message: 'deleted' } }),
          { status: 404 },
        );
      }
      return env.fetchIce();
    };

    // 1. Initial join against 200 { online: false } still fails immediately with terminal 4004 P2P_ROOM_OFFLINE
    iceMode = 'reconnecting';
    const initialTerminals: Array<{ code?: number; reason?: string }> = [];
    const initialGuest = new GameTransport(
      {
        onTerminalDisconnect: (info) =>
          initialTerminals.push({
            ...(info.code !== undefined ? { code: info.code } : {}),
            ...(info.reason !== undefined ? { reason: info.reason } : {}),
          }),
      },
      {
        storage: null,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: dynamicFetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );
    initialGuest.connect({ playerName: 'InitOffline', roomCode });
    await flushAsync(24);
    expect(initialTerminals).toEqual([{ code: 4004, reason: 'P2P_ROOM_OFFLINE' }]);
    expect(initialGuest.getConnectionState()).toBe('disconnected');

    // 2. Connect normally and receive WELCOME with reconnectToken
    iceMode = 'online';
    const reconnectTerminals: Array<{ code?: number; reason?: string }> = [];
    const guest = new GameTransport(
      {
        onTerminalDisconnect: (info) =>
          reconnectTerminals.push({
            ...(info.code !== undefined ? { code: info.code } : {}),
            ...(info.reason !== undefined ? { reason: info.reason } : {}),
          }),
      },
      {
        storage: null,
        baseBackoffMs: 100,
        maxBackoffMs: 200,
        heartbeatIntervalMs: 60_000,
        heartbeatTimeoutMs: 60_000,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: dynamicFetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );
    guest.connect({ playerName: 'RetryGuest', roomCode });
    await flushAsync(24);
    localHost.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: JSON.stringify({
        type: 'WELCOME',
        playerId: 'p_retry',
        reconnectToken: 'tok_retry_keep',
        roomCode,
        roomId: 'room_rec',
        isHost: false,
        serverTimeMs: 1000,
        wireEncoding: 'bin_v1',
      }),
    });
    await flushAsync(24);
    expect(guest.getSessionInfo().reconnectToken).toBe('tok_retry_keep');

    // 3. Drop DataChannel while host is temporarily reconnecting (200 online:false) -> stays reconnecting
    iceMode = 'reconnecting';
    env.guestPcs.at(-1)!.channels.get(0)!.close();
    await flushAsync(16);
    expect(guest.getConnectionState()).toBe('reconnecting');

    await vi.advanceTimersByTimeAsync(100);
    await flushAsync(16);
    expect(reconnectTerminals).toHaveLength(0);
    expect(guest.getConnectionState()).toBe('reconnecting');
    expect(guest.getSessionInfo().reconnectToken).toBe('tok_retry_keep');

    // 4. Next retry hits 503 signaling blip -> still stays reconnecting with token preserved
    iceMode = '503';
    await vi.advanceTimersByTimeAsync(200);
    await flushAsync(16);
    expect(reconnectTerminals).toHaveLength(0);
    expect(guest.getConnectionState()).toBe('reconnecting');
    expect(guest.getSessionInfo().reconnectToken).toBe('tok_retry_keep');

    // 4b. Next retry gets ICE config but hits pre-open ICE failure -> still retryable 1006 with token preserved
    iceMode = 'online';
    const pausedHostWs = env.getHostWs();
    const savedHostOnMessage = pausedHostWs?.onmessage ?? null;
    if (pausedHostWs) pausedHostWs.onmessage = null;
    await vi.advanceTimersByTimeAsync(200);
    await flushAsync(24);
    env.guestPcs.at(-1)!.setIceState('failed');
    await flushAsync(16);
    expect(reconnectTerminals).toHaveLength(0);
    expect(guest.getConnectionState()).toBe('reconnecting');
    expect(guest.getSessionInfo().reconnectToken).toBe('tok_retry_keep');
    if (pausedHostWs) pausedHostWs.onmessage = savedHostOnMessage;

    // 5. Host comes back -> reconnect succeeds and sends JOIN_ROOM with preserved reconnectToken!
    iceMode = 'online';
    await vi.advanceTimersByTimeAsync(200);
    await flushAsync(32);
    expect(guest.getConnectionState()).toBe('connected');
    expect(reconnectTerminals).toHaveLength(0);
    const forwarded = Array.from(localHost.framesFromSlots.values()).flat();
    expect(
      forwarded.some(
        (f) =>
          typeof f === 'string' &&
          JSON.parse(f).type === 'JOIN_ROOM' &&
          JSON.parse(f).reconnectToken === 'tok_retry_keep',
      ),
    ).toBe(true);

    // 6. Authoritative 404 P2P_ROOM_OFFLINE during reconnect terminates immediately with 4004
    iceMode = '404';
    env.guestPcs.at(-1)!.channels.get(0)!.close();
    await flushAsync(16);
    await vi.advanceTimersByTimeAsync(200);
    await flushAsync(24);
    expect(reconnectTerminals).toEqual([{ code: 4004, reason: 'P2P_ROOM_OFFLINE' }]);
    expect(guest.getConnectionState()).toBe('disconnected');

    hostBridge.stop();
  });

  it('fences HostP2pBridgeController against async closePeerSocket events on a reused guest slot (B2)', async () => {
    const roomCode = 'P2P-SLT22B';
    const env = createMockSignalingEnv(roomCode);
    const localHost = createFakeDesktopBridge();
    // Simulate real async close event from a closing loopback socket (previously a mock mirage!)
    const baseClosePeerSocket = localHost.bridge.closePeerSocket;
    const delayedCloseQueue: Array<() => void> = [];
    localHost.bridge.closePeerSocket = vi.fn((slot, code, reason) => {
      baseClosePeerSocket(slot, code, reason);
      delayedCloseQueue.push(() => {
        localHost.emit({
          peerSlot: slot,
          kind: 'close',
          ...(code !== undefined ? { code } : {}),
          ...(reason !== undefined ? { reason } : {}),
        });
      });
    });

    const hostBridge = new HostP2pBridgeController({
      bridge: localHost.bridge,
      session: {
        roomCode,
        roomId: 'room_slot',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_slot_123456',
        iceServers: [],
      },
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createHostPc,
    });
    hostBridge.start();

    // Guest 1 connects on guest-1, then disconnects -> queues delayed close event for guest-1
    const g1 = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: env.fetchIce,
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createGuestPc,
    });
    await flushAsync();
    expect(hostBridge.getStats().connectedGuests).toBe(1);
    g1.close();
    await flushAsync();
    expect(delayedCloseQueue).toHaveLength(1);

    // Pause linking so Guest 2 allocates guest-1 BEFORE reliableCh.onopen calls openPeerSocket('guest-1')
    const baseCreateWebSocket = env.createWebSocket;
    let pendingHostOfferCount = 0;
    const g2 = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: env.fetchIce,
      createWebSocket: (url) => {
        const ws = baseCreateWebSocket(url);
        const origSend = ws.send.bind(ws);
        ws.send = (data) => {
          if (typeof data === 'string' && data.includes('GUEST_OFFER')) {
            pendingHostOfferCount += 1;
            origSend(data);
            // Fire Peer 1's stale async close event right after Peer 2 allocates guest-1 (before Peer 2 opens reliableCh)
            queueMicrotask(() => {
              delayedCloseQueue.shift()?.();
            });
            return;
          }
          origSend(data);
        };
        return ws;
      },
      createPeerConnection: env.createGuestPc,
    });
    await flushAsync(32);

    expect(pendingHostOfferCount).toBe(1);
    expect(hostBridge.getStats().connectedGuests).toBe(1);
    expect(g2.readyState).toBe(1);

    g2.close();
    hostBridge.stop();
  });

  it('publishes signalingExpired on host grace/TTL expiry while keeping active WebRTC guests alive (B8)', async () => {
    vi.useFakeTimers();
    const roomCode = 'P2P-EXP88C';
    const env = createMockSignalingEnv(roomCode);
    const localHost = createFakeDesktopBridge();
    const statsLog: HostP2pBridgeStats[] = [];

    let hostWsCount = 0;
    let rejectNextHostWs = false;
    const hostBridge = new HostP2pBridgeController({
      bridge: localHost.bridge,
      session: {
        roomCode,
        roomId: 'room_exp',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_exp_123456',
        iceServers: [],
      },
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ error: { code: 'P2P_ROOM_OFFLINE', message: 'host_timeout' } }),
          { status: 404, headers: { 'content-type': 'application/json' } },
        ),
      createWebSocket: (url) => {
        if (url.includes('role=host')) {
          hostWsCount += 1;
          if (rejectNextHostWs) {
            let deadState = 0;
            const deadWs: WebSocketLike = {
              get readyState() {
                return deadState;
              },
              binaryType: 'arraybuffer',
              send: vi.fn(),
              close() {
                deadState = 3;
                this.onclose?.({ code: 1006, reason: '' });
              },
              onopen: null,
              onmessage: null,
              onclose: null,
              onerror: null,
            };
            queueMicrotask(() => {
              deadState = 3;
              deadWs.onclose?.({ code: 1006, reason: '' });
            });
            return deadWs;
          }
        }
        return env.createWebSocket(url);
      },
      createPeerConnection: env.createHostPc,
    });
    hostBridge.onStatsChange((s) => statsLog.push(s));
    hostBridge.start();

    const received: SnapshotMessage[] = [];
    const guest = new GameTransport(
      { onSnapshot: (m) => received.push(m) },
      {
        storage: null,
        heartbeatIntervalMs: 120_000,
        heartbeatTimeoutMs: 120_000,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: env.fetchIce,
        p2pCreateSignalingWebSocket: env.createWebSocket,
        p2pCreatePeerConnection: env.createGuestPc,
      },
    );
    guest.connect({ playerName: 'LiveGuest', roomCode });
    await flushAsync(24);
    localHost.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: JSON.stringify({
        type: 'WELCOME',
        playerId: 'p2',
        reconnectToken: 'tok_live',
        roomCode,
        roomId: 'room_exp',
        isHost: false,
        serverTimeMs: 1000,
        wireEncoding: 'bin_v1',
      }),
    });
    await flushAsync(16);
    expect(hostBridge.getStats().connectedGuests).toBe(1);

    // Host signaling drops >90s -> DO alarm broadcasts ROOM_CLOSED(P2P_ROOM_OFFLINE, host_timeout) to connected guests AND host reconnect probe confirms 404
    rejectNextHostWs = true;
    env.getHostWs()?.close(1006, 'net_outage');
    for (const guestSig of env.getGuestSockets().values()) {
      guestSig.deliver({
        type: 'ROOM_CLOSED',
        roomCode,
        code: 'P2P_ROOM_OFFLINE',
        reason: 'host_timeout',
      });
    }
    await vi.advanceTimersByTimeAsync(500);
    await flushAsync(24);

    expect(hostBridge.getStats()).toEqual({
      connectedGuests: 1,
      directCount: 1,
      relayCount: 0,
      signalingConnected: false,
      signalingExpired: true,
    });
    expect(statsLog.at(-1)?.signalingExpired).toBe(true);

    // No further host WS reconnect loops after advancing 60s
    const countAfterExpiry = hostWsCount;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(hostWsCount).toBe(countAfterExpiry);

    // Active guest DataChannel remains alive despite receiving ROOM_CLOSED(P2P_ROOM_OFFLINE) and keeps receiving snapshots!
    const enc = new BinarySnapshotEncoder();
    localHost.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: enc.encode({ type: 'SNAPSHOT', snapshot: makeSnapshot({ tick: 1, roundTick: 1 }) }),
    });
    await flushAsync(16);
    expect(guest.getConnectionState()).toBe('connected');
    expect(received).toHaveLength(1);

    guest.disconnect();
    hostBridge.stop();

    // Also verify ROOM_CLOSED(P2P_ROOM_OFFLINE, ttl_expired) broadcast to BOTH host AND guest preserves live WebRTC link & bidirectional traffic,
    // while explicit ROOM_CLOSED(HOST_CLOSED) still tears down the connected guest with terminal 4004!
    const envLive = createMockSignalingEnv(roomCode);
    const localLive = createFakeDesktopBridge();
    const liveHost = new HostP2pBridgeController({
      bridge: localLive.bridge,
      session: {
        roomCode,
        roomId: 'room_ttl',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_ttl_123456',
        iceServers: [],
      },
      createWebSocket: envLive.createWebSocket,
      createPeerConnection: envLive.createHostPc,
    });
    liveHost.start();
    const liveGuest = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: envLive.fetchIce,
      createWebSocket: envLive.createWebSocket,
      createPeerConnection: envLive.createGuestPc,
    });
    const liveGuestMessages: unknown[] = [];
    liveGuest.onmessage = (ev) => liveGuestMessages.push(ev.data);
    await flushAsync(24);
    expect(liveHost.getStats().connectedGuests).toBe(1);
    const ttlNotice = {
      type: 'ROOM_CLOSED',
      roomCode,
      code: 'P2P_ROOM_OFFLINE',
      reason: 'ttl_expired',
    };
    envLive.getHostWs()?.deliver(ttlNotice);
    for (const guestSig of envLive.getGuestSockets().values()) {
      guestSig.deliver(ttlNotice);
    }
    await flushAsync(16);
    expect(liveHost.getStats()).toEqual({
      connectedGuests: 1,
      directCount: 1,
      relayCount: 0,
      signalingConnected: false,
      signalingExpired: true,
    });
    expect(liveGuest.readyState).toBe(1);
    liveGuest.send(JSON.stringify({ type: 'SELECT_FIGHTER', fighterId: 'voltbean' }));
    localLive.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: JSON.stringify({ type: 'PONG', clientTimeMs: 1, serverTimeMs: 2 }),
    });
    await flushAsync(16);
    expect(
      (localLive.framesFromSlots.get('guest-1') ?? []).some(
        (f) => typeof f === 'string' && JSON.parse(f).type === 'SELECT_FIGHTER',
      ),
    ).toBe(true);
    expect(liveGuestMessages).toContain(
      JSON.stringify({ type: 'PONG', clientTimeMs: 1, serverTimeMs: 2 }),
    );
    liveGuest.close();
    liveHost.stop();

    // Explicit HOST_CLOSED ROOM_CLOSED still tears down an already-connected guest immediately with 4004 HOST_CLOSED
    const envClose = createMockSignalingEnv(roomCode);
    const localClose = createFakeDesktopBridge();
    const closeHost = new HostP2pBridgeController({
      bridge: localClose.bridge,
      session: {
        roomCode,
        roomId: 'room_explicit_close',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_close_1234',
        iceServers: [],
      },
      createWebSocket: envClose.createWebSocket,
      createPeerConnection: envClose.createHostPc,
    });
    closeHost.start();
    const closingGuest = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: envClose.fetchIce,
      createWebSocket: envClose.createWebSocket,
      createPeerConnection: envClose.createGuestPc,
    });
    const explicitCloses: WebSocketCloseEventLike[] = [];
    closingGuest.onclose = (ev) => explicitCloses.push(ev);
    await flushAsync(24);
    expect(closingGuest.readyState).toBe(1);
    for (const guestSig of envClose.getGuestSockets().values()) {
      guestSig.deliver({
        type: 'ROOM_CLOSED',
        roomCode,
        code: 'HOST_CLOSED',
        reason: 'host_closed',
      });
    }
    await flushAsync(16);
    expect(explicitCloses).toEqual([{ code: 4004, reason: 'HOST_CLOSED' }]);
    closeHost.stop();

    // Also verify terminal SIGNALING_ERROR (e.g. UNAUTHORIZED) sets signalingExpired:true while keeping active guests alive (B8 #1)
    const envErr = createMockSignalingEnv(roomCode);
    const localErr = createFakeDesktopBridge();
    const errHost = new HostP2pBridgeController({
      bridge: localErr.bridge,
      session: {
        roomCode,
        roomId: 'room_unauth',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_unauth_1234',
        iceServers: [],
      },
      createWebSocket: envErr.createWebSocket,
      createPeerConnection: envErr.createHostPc,
    });
    errHost.start();
    const errGuest = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: envErr.fetchIce,
      createWebSocket: envErr.createWebSocket,
      createPeerConnection: envErr.createGuestPc,
    });
    await flushAsync(24);
    expect(errHost.getStats().connectedGuests).toBe(1);
    envErr.getHostWs()?.deliver({
      type: 'SIGNALING_ERROR',
      code: 'UNAUTHORIZED',
      message: 'Invalid host credentials.',
    });
    await flushAsync(16);
    expect(errHost.getStats()).toEqual({
      connectedGuests: 1,
      directCount: 1,
      relayCount: 0,
      signalingConnected: false,
      signalingExpired: true,
    });
    expect(errGuest.readyState).toBe(1);
    errGuest.close();
    errHost.stop();
  });

  it('handles guest PEER_LEFT eviction, pre-open peerId rotation re-offer, ICE restart checking timeout, and handshake abort (B15/B16/B7)', async () => {
    vi.useFakeTimers();
    const roomCode = 'P2P-EDG99D';

    // 1. B7: closing WebRtcGuestSocket aborts in-flight fetchGuestIceConfig immediately without dialing fallback
    const abortedUrls: string[] = [];
    let fetchSignalAborted = false;
    const abortingSock = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://slow.example', 'https://never-reached.example'],
      fetchImpl: (url, init) => {
        abortedUrls.push(url);
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              fetchSignalAborted = true;
              reject(new DOMException('Aborted', 'AbortError'));
            },
            { once: true },
          );
        });
      },
    });
    await Promise.resolve();
    abortingSock.close(1000, 'user_cancel');
    await flushAsync(8);
    expect(fetchSignalAborted).toBe(true);
    expect(abortedUrls).toEqual([`https://slow.example/api/p2p/rooms/${roomCode}/ice`]);

    // 2. B15a: Guest receiving PEER_LEFT pre-open fails immediately with 4004 ROOM_FULL (no 15s wait)
    const env = createMockSignalingEnv(roomCode);
    const localHost = createFakeDesktopBridge();
    const fullHost = new HostP2pBridgeController({
      bridge: localHost.bridge,
      session: {
        roomCode,
        roomId: 'room_full',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_full_123456',
        iceServers: [],
      },
      maxPeers: 1,
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createHostPc,
    });
    fullHost.start();

    const firstGuest = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: env.fetchIce,
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createGuestPc,
    });
    await flushAsync(24);
    expect(fullHost.getStats().connectedGuests).toBe(1);

    const evictedCloses: WebSocketCloseEventLike[] = [];
    const secondGuest = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: env.fetchIce,
      createWebSocket: env.createWebSocket,
      createPeerConnection: env.createGuestPc,
    });
    secondGuest.onclose = (ev) => evictedCloses.push(ev);
    await flushAsync(24);
    expect(evictedCloses).toEqual([{ code: 4004, reason: 'ROOM_FULL' }]);

    // 3. B16: ICE restart timer tears down with 1006 when ICE stays stuck in 'checking' (not just 'failed')
    const firstCloses: WebSocketCloseEventLike[] = [];
    firstGuest.onclose = (ev) => firstCloses.push(ev);
    // Pause host signaling so restart answer never arrives and ICE remains in 'checking'
    const guestPc = env.guestPcs[0]!;
    const hostWs = env.getHostWs();
    if (hostWs) hostWs.onmessage = null;
    guestPc.setIceState('failed');
    await flushAsync(8);
    expect(guestPc.restartIceCalls).toBe(1);
    guestPc.setIceState('checking');
    await vi.advanceTimersByTimeAsync(10_000);
    await flushAsync(8);
    expect(firstCloses).toEqual([{ code: 1006, reason: 'ice_reconnect_required' }]);

    fullHost.stop();

    // 4. B15b: Pre-open signaling drop + peerId rotation automatically re-offers and completes handshake
    const env2 = createMockSignalingEnv(roomCode);
    const localHost2 = createFakeDesktopBridge();
    const host2 = new HostP2pBridgeController({
      bridge: localHost2.bridge,
      session: {
        roomCode,
        roomId: 'room_rot',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_rot_123456',
        iceServers: [],
      },
      createWebSocket: env2.createWebSocket,
      createPeerConnection: env2.createHostPc,
    });
    host2.start();
    await flushAsync(8);

    let guestSigCount = 0;
    const rotatedGuest = createWebRtcGuestSocket({
      roomCode,
      signalingUrls: ['https://signal.monkeyslaw.cc'],
      fetchImpl: env2.fetchIce,
      createWebSocket: (url) => {
        const ws = env2.createWebSocket(url);
        guestSigCount += 1;
        if (guestSigCount === 1) {
          // Drop the first guest signaling WS right after initial GUEST_OFFER before host answers
          const origSend = ws.send.bind(ws);
          ws.send = (data) => {
            if (typeof data === 'string' && data.includes('GUEST_OFFER')) {
              ws.close(1006, 'pre_open_drop');
              return;
            }
            origSend(data);
          };
        }
        return ws;
      },
      createPeerConnection: env2.createGuestPc,
    });
    await flushAsync(16);
    expect(rotatedGuest.readyState).toBe(0);
    // Advance signaling backoff so guest reconnects with rotated peerId -> re-offers -> completes!
    await vi.advanceTimersByTimeAsync(600);
    await flushAsync(32);
    expect(guestSigCount).toBe(2);
    expect(rotatedGuest.readyState).toBe(1);
    expect(host2.getStats().connectedGuests).toBe(1);

    rotatedGuest.close();
    host2.stop();

    // 5. B15/B1: Reconnecting guest hitting 16/16 capacity during host 6s ICE grace gets retryable 1006 (keeps reconnectToken) and rejoins once slot frees
    const envCap = createMockSignalingEnv(roomCode);
    const localCap = createFakeDesktopBridge();
    const capHost = new HostP2pBridgeController({
      bridge: localCap.bridge,
      session: {
        roomCode,
        roomId: 'room_cap_retry',
        signalingWsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${roomCode}?role=host`,
        hostToken: 'host_token_secret_cap_123456',
        iceServers: [],
      },
      maxPeers: 1,
      createWebSocket: envCap.createWebSocket,
      createPeerConnection: envCap.createHostPc,
    });
    capHost.start();

    const capTerminals: Array<{ code?: number; reason?: string }> = [];
    const capGuest = new GameTransport(
      {
        onTerminalDisconnect: (info) =>
          capTerminals.push({
            ...(info.code !== undefined ? { code: info.code } : {}),
            ...(info.reason !== undefined ? { reason: info.reason } : {}),
          }),
      },
      {
        storage: null,
        baseBackoffMs: 300,
        maxBackoffMs: 1_500,
        heartbeatIntervalMs: 60_000,
        heartbeatTimeoutMs: 60_000,
        p2pSignalingUrls: ['https://signal.monkeyslaw.cc'],
        p2pFetchImpl: envCap.fetchIce,
        p2pCreateSignalingWebSocket: envCap.createWebSocket,
        p2pCreatePeerConnection: envCap.createGuestPc,
      },
    );
    capGuest.connect({ playerName: 'Slot16Guest', roomCode });
    await flushAsync(24);
    localCap.emit({
      peerSlot: 'guest-1',
      kind: 'message',
      data: JSON.stringify({
        type: 'WELCOME',
        playerId: 'p_slot16',
        reconnectToken: 'tok_slot16_keep',
        roomCode,
        roomId: 'room_cap_retry',
        isHost: false,
        serverTimeMs: 1000,
        wireEncoding: 'bin_v1',
      }),
    });
    await flushAsync(24);
    expect(capHost.getStats().connectedGuests).toBe(1);

    // Simulate asymmetric drop: host PC enters 'disconnected' (holds guest-1 for 6s grace) while guest side drops
    const staleHostPc = envCap.hostPcs[0]!;
    const staleGuestCh = envCap.guestPcs[0]!.channels.get(0)!;
    staleGuestCh.peer = null; // decouple mock peer so host keeps holding guest-1 until 6s grace expires
    staleHostPc.setIceState('disconnected');
    staleGuestCh.close();
    await flushAsync(16);
    expect(capGuest.getConnectionState()).toBe('reconnecting');

    // At 300ms, guest retries while host still holds guest-1 -> host sends PEER_LEAVE -> retryable 1006 (NOT terminal 4004!)
    await vi.advanceTimersByTimeAsync(300);
    await flushAsync(24);
    expect(envCap.hostSentPeerLeaves.length).toBeGreaterThanOrEqual(1);
    expect(capTerminals).toHaveLength(0);
    expect(capGuest.getConnectionState()).toBe('reconnecting');
    expect(capGuest.getSessionInfo().reconnectToken).toBe('tok_slot16_keep');

    // Advance past HOST_ICE_DISCONNECTED_GRACE_MS (6_000ms) -> host frees guest-1 -> subsequent guest retry succeeds with preserved reconnectToken!
    await vi.advanceTimersByTimeAsync(HOST_ICE_DISCONNECTED_GRACE_MS + 1_500);
    await flushAsync(32);
    expect(capTerminals).toHaveLength(0);
    expect(capGuest.getConnectionState()).toBe('connected');
    expect(capHost.getStats().connectedGuests).toBe(1);
    const capFrames = localCap.framesFromSlots.get('guest-1') ?? [];
    expect(
      capFrames.some(
        (f) =>
          typeof f === 'string' &&
          JSON.parse(f).type === 'JOIN_ROOM' &&
          JSON.parse(f).reconnectToken === 'tok_slot16_keep',
      ),
    ).toBe(true);

    capGuest.disconnect();
    capHost.stop();
  });
});
