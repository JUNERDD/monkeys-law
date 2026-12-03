import {
  BinarySnapshotEncoder,
  DEFAULT_CAMPAIGN_MISSION_ID,
  type PongMessage,
  type RoomStateMessage,
  type SnapshotMessage,
  type WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WS_CLIENT_PING_INTERVAL_MS,
  DEFAULT_WS_CLIENT_PONG_TIMEOUT_MS,
  GameTransport,
  RECONNECT_FALLBACK_MAX_KEYS,
  RECONNECT_FALLBACK_TTL_MS,
  clearStoredReconnectToken,
  createRoom,
  deleteHostLlmConfig,
  fetchDeckPreview,
  getReconnectStorageKey,
  getStoredReconnectToken,
  saveDeckSnapshot,
  setHostLlmConfig,
  setStoredReconnectToken,
} from '../transport/GameTransport.js';
import type {
  FetchLike,
  TerminalDisconnectInfo,
  WebSocketCloseEventLike,
  WebSocketLike,
} from '../transport/GameTransport.js';
import {
  WORKER_READY_TIMEOUT_MS,
  createLocalSoloSocket,
} from '../transport/localWorker/localSoloSocket.js';
import { bindSoloWorkerScope } from '../transport/localWorker/soloEngine.worker.js';
import { PacketLossMonitor } from '../transport/packetLossMonitor.js';
import {
  VisibilityController,
  attachDocumentVisibilityListener,
  getVisibilityDocument,
} from '../transport/visibilityMonitor.js';
import { parseServerFrame } from '../transport/wsProtocol.js';
import { makePlayer, makePveState, makeSnapshot } from './helpers/snapshotFixtures.js';

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  dumpEntries(): Array<[string, string]> {
    return Array.from(this.map.entries());
  }
}

class FakeWebSocket implements WebSocketLike {
  readyState = 0;
  binaryType: string | undefined;
  readonly sent: string[] = [];
  readonly sentRaw: Array<string | Uint8Array | ArrayBuffer> = [];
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

  receive(payload: unknown): void {
    this.onmessage?.({ data: typeof payload === 'string' ? payload : JSON.stringify(payload) });
  }

  receiveRaw(data: unknown): void {
    this.onmessage?.({ data });
  }

  send(data: string | Uint8Array | ArrayBuffer): void {
    this.sentRaw.push(data);
    if (typeof data === 'string') {
      this.sent.push(data);
    }
  }

  close(code?: number, reason?: string): void {
    this.readyState = 3;
    this.onclose?.({
      ...(code !== undefined ? { code } : {}),
      ...(reason !== undefined ? { reason } : {}),
    });
  }
}

describe('GameTransport & REST BYOK/Deck helpers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('persists ONLY reconnectToken in sessionStorage and NEVER stores BYOK API keys', async () => {
    const storage = new MemoryStorage();
    const sockets: FakeWebSocket[] = [];
    const transport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage,
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'HostPlayer', roomCode: 'ABCD' });
    const sock = sockets[0]!;
    sock.open();

    // Server sends WELCOME with reconnectToken
    sock.receive({
      type: 'WELCOME',
      playerId: 'p_host',
      reconnectToken: 'tok_secret_session_123',
      roomCode: 'ABCD',
      roomId: 'room_1',
      isHost: true,
      serverTimeMs: 123456,
    });

    expect(getStoredReconnectToken('ABCD', storage)).toBe('tok_secret_session_123');
    expect(storage.dumpEntries()).toEqual([
      [getReconnectStorageKey('ABCD'), 'tok_secret_session_123'],
    ]);

    // Host configures BYOK key via REST helper
    const capturedRequests: Array<{ url: string; init?: RequestInit }> = [];
    const mockFetch: FetchLike = async (url, init) => {
      capturedRequests.push({ url, ...(init ? { init } : {}) });
      return new Response(
        JSON.stringify({
          ok: true,
          llmStatus: { llmMode: 'byok', hasHostKey: true, provider: 'gemini' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const byokSecret = 'AIzaSy_SUPER_SECRET_BYOK_KEY_999';
    const res = await setHostLlmConfig(
      'ABCD',
      'tok_secret_session_123',
      { provider: 'gemini', apiKey: byokSecret, model: 'gemini-4-hydrogen' },
      { fetchImpl: mockFetch },
    );

    expect(res.ok).toBe(true);
    expect(res.llmStatus.llmMode).toBe('byok');
    expect(capturedRequests[0]?.url).toBe('/api/rooms/ABCD/llm-config');
    expect(capturedRequests[0]?.init?.method).toBe('POST');
    const postHeaders = capturedRequests[0]?.init?.headers as Record<string, string> | undefined;
    expect(postHeaders?.['Authorization']).toBe('Bearer tok_secret_session_123');

    // Assert ZERO BYOK key data exists anywhere in sessionStorage
    const allStoredValues = storage.dumpEntries().flat().join(' ');
    expect(allStoredValues).not.toContain(byokSecret);
    expect(storage.length).toBe(1);

    // Revoke BYOK key uses DELETE with Authorization: Bearer <reconnectToken>
    const revokeRes = await deleteHostLlmConfig('ABCD', 'tok_secret_session_123', {
      fetchImpl: mockFetch,
    });
    expect(revokeRes.ok).toBe(true);
    expect(capturedRequests[1]?.init?.method).toBe('DELETE');
    const deleteHeaders = capturedRequests[1]?.init?.headers as Record<string, string> | undefined;
    expect(deleteHeaders?.['Authorization']).toBe('Bearer tok_secret_session_123');

    // Gemini provider rejects custom baseUrl at client schema validation before fetch
    await expect(
      setHostLlmConfig(
        'ABCD',
        'tok_secret_session_123',
        { provider: 'gemini', apiKey: byokSecret, baseUrl: 'https://evil.example.com/v1' },
        { fetchImpl: mockFetch },
      ),
    ).rejects.toThrow(/baseUrl/i);
  });

  it('auto-reconnects with exponential backoff within 15s grace window and reuses reconnectToken', () => {
    const storage = new MemoryStorage();
    const sockets: FakeWebSocket[] = [];
    let now = 10_000;
    const states: string[] = [];

    const transport = new GameTransport(
      { onConnectionState: (s) => states.push(s) },
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage,
        nowMs: () => now,
        reconnectWindowMs: 15_000,
        baseBackoffMs: 300,
        maxBackoffMs: 3000,
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'Alice', roomCode: 'ROOM1' });
    sockets[0]!.open();
    sockets[0]!.receive({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_alice',
      roomCode: 'ROOM1',
      roomId: 'r1',
      isHost: false,
      serverTimeMs: now,
    });

    // Simulate unexpected drop
    sockets[0]!.close();
    expect(transport.getConnectionState()).toBe('reconnecting');

    // First retry fires after 300ms
    now += 300;
    vi.advanceTimersByTime(300);
    expect(sockets).toHaveLength(2);
    sockets[1]!.open();

    const joinPayload = JSON.parse(sockets[1]!.sent[0] ?? '{}') as {
      type?: string;
      roomCode?: string;
      reconnectToken?: string;
    };
    expect(joinPayload.type).toBe('JOIN_ROOM');
    expect(joinPayload.roomCode).toBe('ROOM1');
    expect(joinPayload.reconnectToken).toBe('tok_alice');

    // Leaving room clears stored token and prevents further reconnects
    transport.leaveRoom();
    expect(getStoredReconnectToken('ROOM1', storage)).toBeNull();
    expect(transport.getConnectionState()).toBe('disconnected');
    expect(states).toContain('reconnecting');
  });

  it('parses valid ServerMessages strictly and reports malformed frames via onProtocolError', () => {
    const onProtocolError = vi.fn();
    const onPong = vi.fn();
    const sockets: FakeWebSocket[] = [];

    const transport = new GameTransport(
      { onProtocolError, onPong },
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: new MemoryStorage(),
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'Tester' });
    sockets[0]!.open();

    sockets[0]!.receive('not-valid-json{{{');
    sockets[0]!.receive({ type: 'UNKNOWN_EVENT', evil: true });
    expect(onProtocolError).toHaveBeenCalledTimes(2);
    expect(onProtocolError).toHaveBeenNthCalledWith(
      1,
      'Malformed JSON from server',
      'PROTOCOL_ERROR',
    );
    expect(onProtocolError).toHaveBeenNthCalledWith(
      2,
      'Invalid ServerMessage schema',
      'PROTOCOL_ERROR',
    );

    sockets[0]!.receive({ type: 'PONG', clientTimeMs: 10, serverTimeMs: 20 });
    expect(onPong).toHaveBeenCalledTimes(1);
  });

  it('validates deck save & preview REST payloads strictly', async () => {
    const mockFetch: FetchLike = async (url, init) => {
      if (url === '/api/decks' && init?.method === 'POST') {
        expect(JSON.parse(String(init.body))).toEqual({ roomId: 'r1', matchId: 'm1' });
        return new Response(
          JSON.stringify({
            deckId: 'va_abc123',
            sharePath: '/?deck=va_abc123',
            preview: {
              schemaVersion: 1,
              deckId: 'va_abc123',
              createdAt: '2026-11-25T00:00:00Z',
              rules: [
                {
                  id: 'rule_1',
                  title: 'Banana Chaos',
                  monkeyPawNote: 'Every dash drops a peel that even you can slip on!',
                  category: 'chaos',
                  iconEmoji: '🍌',
                  fairnessMode: 'symmetric',
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url === '/api/decks/va_abc123') {
        return new Response(
          JSON.stringify({
            preview: {
              schemaVersion: 1,
              deckId: 'va_abc123',
              createdAt: '2026-11-25T00:00:00Z',
              rules: [
                {
                  id: 'rule_1',
                  title: 'Banana Chaos',
                  monkeyPawNote: 'Every dash drops a peel that even you can slip on!',
                  category: 'chaos',
                  iconEmoji: '🍌',
                  fairnessMode: 'symmetric',
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      return new Response(null, { status: 404 });
    };

    const saved = await saveDeckSnapshot('r1', 'm1', { fetchImpl: mockFetch });
    expect(saved.deckId).toBe('va_abc123');
    expect(saved.preview.rules).toHaveLength(1);

    const preview = await fetchDeckPreview('va_abc123', { fetchImpl: mockFetch });
    expect(preview.rules[0]?.title).toBe('Banana Chaos');
  });

  it('does NOT auto-reconnect on terminal close codes (4000, 1000, 4001-4099) and surfaces non-fatal notice', () => {
    const cases: Array<{ code: number; reason?: string; expectReplaced: boolean }> = [
      { code: 4000, reason: 'replaced_by_reconnect', expectReplaced: true },
      { code: 1000, reason: 'normal_close', expectReplaced: false },
      { code: 4001, reason: 'room_closed', expectReplaced: false },
      { code: 4099, reason: 'policy_disconnect', expectReplaced: false },
    ];

    for (const c of cases) {
      const sockets: FakeWebSocket[] = [];
      const terminalNotices: TerminalDisconnectInfo[] = [];

      const transport = new GameTransport(
        {
          onTerminalDisconnect: (info) => terminalNotices.push(info),
        },
        {
          wsUrl: 'ws://localhost:3001/ws',
          storage: new MemoryStorage(),
          createWebSocket: () => {
            const ws = new FakeWebSocket();
            sockets.push(ws);
            return ws;
          },
        },
      );

      transport.connect({ playerName: 'Alice', roomCode: 'ROOM1' });
      sockets[0]!.open();
      sockets[0]!.receive({
        type: 'WELCOME',
        playerId: 'p1',
        reconnectToken: 'tok_alice',
        roomCode: 'ROOM1',
        roomId: 'r1',
        isHost: false,
        serverTimeMs: 1000,
      });

      sockets[0]!.close(c.code, c.reason);

      expect(transport.getConnectionState()).toBe('disconnected');
      expect(transport.isJoined()).toBe(false);
      expect(terminalNotices).toHaveLength(1);
      expect(terminalNotices[0]?.code).toBe(c.code);
      expect(terminalNotices[0]?.replaced).toBe(c.expectReplaced);
      expect(terminalNotices[0]?.message.length).toBeGreaterThan(0);

      // Advancing timers well past backoff must NEVER spawn another socket
      vi.advanceTimersByTime(30_000);
      expect(sockets).toHaveLength(1);
    }
  });

  it('does NOT reset backoff or 15s window on onopen without WELCOME, and resets ONLY after verified WELCOME', () => {
    const sockets: FakeWebSocket[] = [];
    let now = 50_000;

    const transport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: new MemoryStorage(),
        nowMs: () => now,
        reconnectWindowMs: 15_000,
        baseBackoffMs: 300,
        maxBackoffMs: 3000,
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'Bob', roomCode: 'ROOM2' });
    sockets[0]!.open();
    // Before WELCOME, sendInput is blocked and isJoined() is false
    expect(transport.isJoined()).toBe(false);
    expect(
      transport.sendInput({
        seq: 1,
        moveX: 1,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
        aimX: 1,
        aimY: 0,
      }),
    ).toBe(false);

    // Unexpected drop (1006) starts 15s window & backoff attempt 0 -> 300ms
    sockets[0]!.close(1006);
    expect(transport.getConnectionState()).toBe('reconnecting');

    // Attempt 1 fires at +300ms
    now += 300;
    vi.advanceTimersByTime(300);
    expect(sockets).toHaveLength(2);
    // Socket opens, then drops BEFORE WELCOME -> backoff MUST NOT reset to 300ms!
    sockets[1]!.open();
    sockets[1]!.close(1006);

    // At +300ms no new socket yet (must wait 600ms)
    now += 300;
    vi.advanceTimersByTime(300);
    expect(sockets).toHaveLength(2);

    // At +600ms total, attempt 2 fires
    now += 300;
    vi.advanceTimersByTime(300);
    expect(sockets).toHaveLength(3);
    sockets[2]!.open();
    sockets[2]!.close(1006);

    // Attempt 3 requires 1200ms
    now += 1199;
    vi.advanceTimersByTime(1199);
    expect(sockets).toHaveLength(3);
    now += 1;
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(4);

    // Now socket 3 receives a verified WELCOME -> resets backoff & 15s window
    sockets[3]!.open();
    sockets[3]!.receive({
      type: 'WELCOME',
      playerId: 'p_bob',
      reconnectToken: 'tok_bob',
      roomCode: 'ROOM2',
      roomId: 'r2',
      isHost: true,
      serverTimeMs: now,
    });
    expect(transport.isJoined()).toBe(true);
    expect(transport.selectFighter('voltbean')).toBe(true);
    expect(
      transport.sendInput({
        seq: 2,
        moveX: 0,
        moveY: 1,
        jump: true,
        attack: false,
        special: false,
        shield: false,
        aimX: 0,
        aimY: 1,
      }),
    ).toBe(true);

    // Drop again -> backoff must have reset to 300ms!
    sockets[3]!.close(1006);
    now += 300;
    vi.advanceTimersByTime(300);
    expect(sockets).toHaveLength(5);

    // Repeated open-without-WELCOME drops eventually exhaust the 15s window and stop
    while (transport.getConnectionState() === 'reconnecting') {
      const latest = sockets[sockets.length - 1]!;
      latest.open();
      latest.close(1006);
      now += 3000;
      vi.advanceTimersByTime(3000);
    }
    expect(transport.getConnectionState()).toBe('disconnected');
    const countAfterWindow = sockets.length;
    now += 10_000;
    vi.advanceTimersByTime(10_000);
    expect(sockets).toHaveLength(countAfterWindow);
  });

  it('normalizes legacy mapId and forwards stocks on createRoom() and updateRoomConfig()', async () => {
    const capturedPosts: Array<{ url: string; body: unknown }> = [];
    const mockFetch: FetchLike = async (url, init) => {
      capturedPosts.push({ url, body: JSON.parse(String(init?.body ?? '{}')) });
      return new Response(JSON.stringify({ roomCode: 'CROWN1', roomId: 'room_crown_1' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const standalone = await createRoom(
      { stocks: 4, mapId: 'porcelain_court', playerName: 'Bramble' },
      { fetchImpl: mockFetch },
    );
    expect(standalone).toEqual({ roomCode: 'CROWN1', roomId: 'room_crown_1' });
    expect(capturedPosts[0]).toEqual({
      url: '/api/rooms',
      body: { stocks: 4, mapId: 'crownhold_keep', playerName: 'Bramble' },
    });

    const sockets: FakeWebSocket[] = [];
    const transport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        apiBaseUrl: 'http://127.0.0.1:3001',
        storage: new MemoryStorage(),
        fetchImpl: mockFetch,
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    const bound = await transport.createRoom({ stocks: 4, mapId: 'porcelain_court' });
    expect(bound.roomCode).toBe('CROWN1');
    expect(capturedPosts[1]).toEqual({
      url: 'http://127.0.0.1:3001/api/rooms',
      body: { stocks: 4, mapId: 'crownhold_keep' },
    });

    transport.connect({ playerName: 'Bramble', roomCode: 'CROWN1', fighterId: 'voltbean' });
    sockets[0]!.open();
    sockets[0]!.sent.length = 0;

    expect(transport.updateRoomConfig({ stocks: 5, mapId: 'magma_foundry' })).toBe(true);
    expect(JSON.parse(sockets[0]!.sent[0] ?? '{}')).toEqual({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { stocks: 5, mapId: 'magma_foundry' },
    });

    // Malformed REST JSON throws structured INVALID_RESPONSE ApiClientError
    const badJsonFetch: FetchLike = async () => new Response('not-json', { status: 200 });
    await expect(createRoom({}, { fetchImpl: badJsonFetch })).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('forwards PvE difficulty/matchMode/campaignMissionId on createRoom() and validates all 6 PvE client messages', async () => {
    const capturedPosts: Array<{ url: string; body: unknown }> = [];
    const mockFetch: FetchLike = async (url, init) => {
      capturedPosts.push({ url, body: JSON.parse(String(init?.body ?? '{}')) });
      return new Response(JSON.stringify({ roomCode: 'COOP88', roomId: 'room_coop_88' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const created = await createRoom(
      {
        playerName: 'Bramble',
        difficulty: 'hard',
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch2_emerald_canopy',
        mapId: 'emerald_canopy',
      },
      { fetchImpl: mockFetch },
    );
    expect(created).toEqual({ roomCode: 'COOP88', roomId: 'room_coop_88' });
    expect(capturedPosts[0]).toEqual({
      url: '/api/rooms',
      body: {
        playerName: 'Bramble',
        difficulty: 'hard',
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch2_emerald_canopy',
        mapId: 'emerald_canopy',
      },
    });

    const sockets: FakeWebSocket[] = [];
    const transport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: new MemoryStorage(),
        fetchImpl: mockFetch,
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'Bramble', roomCode: 'COOP88' });
    sockets[0]!.open();
    sockets[0]!.sent.length = 0;

    expect(transport.advanceStory()).toBe(true);
    expect(transport.skipStory()).toBe(true);
    expect(transport.pickRelic('relic_titan_heart')).toBe(true);
    expect(transport.nextChapter()).toBe(true);
    expect(transport.nextChapter('sq_sprite_sanctuary')).toBe(true);
    expect(transport.retryChapter()).toBe(true);
    expect(
      transport.syncCampaignProgress({
        completedChapters: ['ch1_crownhold_keep', 'ch2_emerald_canopy'],
        completedSideQuests: ['sq_sprite_sanctuary'],
        discoveredSecrets: ['easter_golden_paw', 'easter_mercy_courier'],
      }),
    ).toBe(true);
    expect(transport.equipPveLoadout({ companionId: 'pippin_jay' })).toBe(true);
    expect(transport.equipPveLoadout({ weaponId: 'iron_broadsword', companionId: null })).toBe(
      true,
    );
    expect(transport.buyShopItem('titan_tonic')).toBe(true);

    const parsedSent = sockets[0]!.sent.map((raw) => JSON.parse(raw) as unknown);
    expect(parsedSent).toEqual([
      { type: 'ADVANCE_STORY' },
      { type: 'SKIP_STORY' },
      { type: 'PICK_RELIC', relicId: 'relic_titan_heart' },
      { type: 'NEXT_CHAPTER' },
      { type: 'NEXT_CHAPTER', missionId: 'sq_sprite_sanctuary' },
      { type: 'RETRY_CHAPTER' },
      {
        type: 'SYNC_CAMPAIGN_PROGRESS',
        completedChapters: ['ch1_crownhold_keep', 'ch2_emerald_canopy'],
        completedSideQuests: ['sq_sprite_sanctuary'],
        discoveredSecrets: ['easter_golden_paw', 'easter_mercy_courier'],
      },
      { type: 'EQUIP_PVE_LOADOUT', companionId: 'pippin_jay' },
      { type: 'EQUIP_PVE_LOADOUT', weaponId: 'iron_broadsword', companionId: null },
      { type: 'BUY_SHOP_ITEM', itemKind: 'titan_tonic' },
    ]);

    // Strict ClientMessageSchema validation rejects bogus PvE IDs before sending
    expect(() => transport.pickRelic('not_a_real_relic' as never)).toThrow();
    expect(() => transport.nextChapter('not_a_real_mission' as never)).toThrow();
  });

  it('parseServerFrame rejects schema-invalid SNAPSHOT counterexamples while accepting valid PvE snapshots with omitted dialogueLines', () => {
    const onProtocolError = vi.fn();

    const validPveSnap = makeSnapshot({ pveState: makePveState() });
    expect(
      parseServerFrame(
        JSON.stringify({ type: 'SNAPSHOT', snapshot: validPveSnap }),
        onProtocolError,
      ),
    ).not.toBeNull();
    expect(onProtocolError).not.toHaveBeenCalled();

    const base = makeSnapshot();
    const malformedCases: unknown[] = [
      { type: 'SNAPSHOT', snapshot: { ...base, pveState: {} } },
      { type: 'SNAPSHOT', snapshot: { ...base, arenaEvents: [null] } },
      { type: 'SNAPSHOT', snapshot: { ...base, events: [{ k: 'float', text: 123, x: 0, y: 0 }] } },
      {
        type: 'SNAPSHOT',
        snapshot: { ...base, events: [{ k: 'shake', intensity: null, ms: 100 }] },
      },
      {
        type: 'SNAPSHOT',
        snapshot: { ...base, players: [{ ...makePlayer(), chargeRatio: undefined }] },
      },
      {
        type: 'SNAPSHOT',
        snapshot: { ...base, players: [{ ...makePlayer(), hp: Number.NaN }] },
      },
      {
        type: 'SNAPSHOT',
        snapshot: {
          ...base,
          arena: { ...base.arena, platforms: [{ ...base.arena.platforms[0]!, kind: undefined }] },
        },
      },
      {
        type: 'SNAPSHOT',
        snapshot: {
          ...base,
          arena: { ...base.arena, platforms: [{ ...base.arena.platforms[0]!, tilt: Number.NaN }] },
        },
      },
      {
        type: 'SNAPSHOT',
        snapshot: {
          ...base,
          arena: { ...base.arena, props: [{ ...base.arena.props[0]!, vx: undefined }] },
        },
      },
      {
        type: 'SNAPSHOT',
        snapshot: {
          ...base,
          entities: [{ id: 'e1', x: 0, y: 0, vx: 0, vy: 0, radius: 10 }],
        },
      },
      {
        type: 'SNAPSHOT',
        snapshot: {
          ...base,
          zones: [{ id: 'z1', x: 0, y: 0, radius: 40 }],
        },
      },
    ];

    for (const payload of malformedCases) {
      expect(parseServerFrame(JSON.stringify(payload), onProtocolError)).toBeNull();
    }
    expect(onProtocolError).toHaveBeenCalledTimes(malformedCases.length);
  });

  it('tracks rolling snapshot packet loss rate accurately and resets cleanly across reconnects/disconnects', () => {
    const monitor = new PacketLossMonitor(10);
    expect(monitor.getLossPct()).toBeNull();
    monitor.markConnected();
    expect(monitor.getLossPct()).toBe(0);

    // Consecutive ticks + duplicate control-sync tick (delta === 0) stay at 0.0%
    monitor.recordSnapshotTick(100);
    monitor.recordSnapshotTick(100);
    monitor.recordSnapshotTick(101);
    monitor.recordSnapshotTick(102);
    monitor.recordSnapshotTick(102);
    expect(monitor.getLossPct()).toBe(0);

    // Skip 2 ticks (102 -> 105: delta=3, lost=2; total expected = 1 + 1 + 3 = 5, lost = 2 -> 40.0%)
    monitor.recordSnapshotTick(105);
    expect(monitor.getLossPct()).toBe(40);

    // Backward tick jump resets baseline cleanly without bogus loss
    monitor.recordSnapshotTick(10);
    expect(monitor.getLossPct()).toBe(0);

    // Rolling window slides back to 0.0% after 10 healthy ticks following a drop
    monitor.recordSnapshotTick(12); // delta=2, lost=1 -> 50%
    expect(monitor.getLossPct()).toBe(50);
    for (let t = 13; t <= 22; t++) {
      monitor.recordSnapshotTick(t);
    }
    expect(monitor.getLossPct()).toBe(0);

    // Integrated GameTransport lifecycle: null before join -> 0.0% on WELCOME/snapshots -> loss % on gap -> null on disconnect
    const sockets: FakeWebSocket[] = [];
    const transport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: new MemoryStorage(),
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    expect(transport.getPacketLossPct()).toBeNull();
    transport.connect({ playerName: 'Tester', roomCode: 'NET01' });
    sockets[0]!.open();
    sockets[0]!.receive({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_net',
      roomCode: 'NET01',
      roomId: 'r_net',
      isHost: true,
      serverTimeMs: 1000,
    });
    expect(transport.getPacketLossPct()).toBe(0);

    const makeSnap = (tick: number) => ({
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({ tick, roundTick: tick }),
    });

    sockets[0]!.receive(makeSnap(1));
    sockets[0]!.receive(makeSnap(1)); // duplicate control-sync snapshot ignored
    sockets[0]!.receive(makeSnap(2));
    expect(transport.getPacketLossPct()).toBe(0);

    // Drop ticks 3 & 4 (2 -> 5 => expected=1+3=4, lost=2 => 50.0%)
    sockets[0]!.receive(makeSnap(5));
    expect(transport.getPacketLossPct()).toBe(50);

    // Disconnect clears telemetry back to null
    transport.disconnect();
    expect(transport.getPacketLossPct()).toBeNull();
  });

  it('decodes 0x93 stateful delta frames in GameTransport, uses wireMeta.serverDropped for loss, ignores 5Hz modal phases, and isolates protocol errors', () => {
    const monitor = new PacketLossMonitor(10);
    monitor.markConnected();

    // 5Hz modal phases (JSON / 0x91 without wireMeta) produce 0.0% packet loss and clean combat re-baseline
    monitor.recordSnapshotTick(100, undefined, 'ROUND_ACTIVE');
    monitor.recordSnapshotTick(101, undefined, 'ROUND_ACTIVE');
    monitor.recordSnapshotTick(107, undefined, 'WISH_PHASE');
    monitor.recordSnapshotTick(113, undefined, 'WISH_PHASE');
    monitor.recordSnapshotTick(119, undefined, 'CARD_REVEAL');
    monitor.recordSnapshotTick(123, undefined, 'ROUND_INTRO');
    monitor.recordSnapshotTick(124, undefined, 'ROUND_INTRO');
    expect(monitor.getLossPct()).toBe(0);

    // wireMeta (0x93) smooth 15Hz/10Hz pacing (serverDropped=0) stays at 0.0%
    monitor.recordSnapshotTick(126, { wireSeq: 1, serverDropped: 0 }, 'ROUND_ACTIVE');
    monitor.recordSnapshotTick(129, { wireSeq: 2, serverDropped: 0 }, 'ROUND_ACTIVE');
    monitor.recordSnapshotTick(129, { wireSeq: 2, serverDropped: 0 }, 'ROUND_ACTIVE'); // duplicate ignored
    expect(monitor.getLossPct()).toBe(0);

    // Real serverDropped=2 reports exact loss percentage (prev samples: 1+1+1+1=4, now +3 expected, +2 lost => 2/7 = 28.6%)
    monitor.recordSnapshotTick(132, { wireSeq: 3, serverDropped: 2 }, 'ROUND_ACTIVE');
    expect(monitor.getLossPct()).toBe(28.6);

    // resetWindow clears rolling loss while preserving connected=true (returns 0.0%) and protocol errors
    monitor.recordProtocolError();
    monitor.recordProtocolError();
    expect(monitor.getProtocolErrorCount()).toBe(2);
    monitor.resetWindow();
    expect(monitor.getLossPct()).toBe(0);
    expect(monitor.getProtocolErrorCount()).toBe(2);

    // Backward wireSeq cleanly re-baselines
    monitor.recordSnapshotTick(140, { wireSeq: 10, serverDropped: 2 }, 'ROUND_ACTIVE');
    expect(monitor.getLossPct()).toBe(66.7);
    monitor.recordSnapshotTick(1, { wireSeq: 1, serverDropped: 0 }, 'ROUND_ACTIVE');
    expect(monitor.getLossPct()).toBe(0);

    // Full GameTransport 0x93 stateful BinarySnapshotDecoder integration
    const sockets: FakeWebSocket[] = [];
    const snapshots: SnapshotMessage[] = [];
    const onProtocolError = vi.fn();
    const transport = new GameTransport(
      {
        onSnapshot: (msg) => snapshots.push(msg),
        onProtocolError,
      },
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: new MemoryStorage(),
        createWebSocket: () => {
          const ws = new FakeWebSocket('arraybuffer');
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'DeltaHero', roomCode: 'DLT1' });
    const sock = sockets[0]!;
    sock.open();
    sock.receive({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_dlt',
      roomCode: 'DLT1',
      roomId: 'r_dlt',
      isHost: true,
      serverTimeMs: 1000,
      wireEncoding: 'bin_v1',
    });

    const encoder = new BinarySnapshotEncoder();
    const s1: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({ tick: 10, roundTick: 10, phase: 'ROUND_ACTIVE' }),
    };
    const s2: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({ tick: 12, roundTick: 12, phase: 'ROUND_ACTIVE' }),
    };
    const s3: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({ tick: 18, roundTick: 18, phase: 'WISH_PHASE' }),
    };
    const s4: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({ tick: 21, roundTick: 21, phase: 'ROUND_ACTIVE' }),
    };

    sock.receiveRaw(encoder.encode(s1, { serverDropped: 0 }));
    sock.receiveRaw(encoder.encode(s2, { serverDropped: 0 })); // 15Hz pacing -> 0% loss
    sock.receiveRaw(encoder.encode(s3, { serverDropped: 0 })); // 5Hz modal -> 0% loss
    expect(snapshots).toHaveLength(3);
    expect(snapshots[1]).toEqual(s2);
    expect(transport.getPacketLossPct()).toBe(0);

    // Malformed 0x93 frame increments protocolErrorCount without polluting packet loss
    sock.receiveRaw(new Uint8Array([0x93, 0x00, 0x01, 0x02]));
    expect(onProtocolError).toHaveBeenCalledTimes(1);
    expect(transport.getProtocolErrorCount()).toBe(1);
    expect(transport.getPacketLossPct()).toBe(0);

    // Genuine backpressure drop (serverDropped=3 => expected=1+1+1+4=7, lost=3 => 42.9%)
    sock.receiveRaw(encoder.encode(s4, { serverDropped: 3 }));
    expect(snapshots).toHaveLength(4);
    expect(transport.getPacketLossPct()).toBe(42.9);

    transport.disconnect();
  });

  it('sends CLIENT_VISIBILITY on document visibilitychange, resets loss window on return to visible, and cleans up listener on disconnect', () => {
    const listeners = new Set<() => void>();
    const fakeDocument = {
      hidden: false,
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') listeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') listeners.delete(fn);
      }),
    };
    vi.stubGlobal('document', fakeDocument);

    const sockets: FakeWebSocket[] = [];
    const transport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: new MemoryStorage(),
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'TabSwitcher', roomCode: 'VIS1' });
    const sock = sockets[0]!;
    sock.open();
    sock.receive({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_vis',
      roomCode: 'VIS1',
      roomId: 'r_vis',
      isHost: true,
      serverTimeMs: 1000,
    });
    sock.sent.length = 0;

    // Seed non-zero packet loss before tab switches away
    sock.receive({ type: 'SNAPSHOT', snapshot: makeSnapshot({ tick: 1, phase: 'ROUND_ACTIVE' }) });
    sock.receive({ type: 'SNAPSHOT', snapshot: makeSnapshot({ tick: 4, phase: 'ROUND_ACTIVE' }) });
    expect(transport.getPacketLossPct()).toBeGreaterThan(0);

    // Tab becomes hidden -> sends CLIENT_VISIBILITY { hidden: true }
    fakeDocument.hidden = true;
    for (const fn of listeners) fn();
    expect(JSON.parse(sock.sent[0] as string)).toEqual({
      type: 'CLIENT_VISIBILITY',
      hidden: true,
    });

    // Tab becomes visible -> resets rolling loss window to 0.0% and sends CLIENT_VISIBILITY { hidden: false }
    fakeDocument.hidden = false;
    for (const fn of listeners) fn();
    expect(transport.getPacketLossPct()).toBe(0);
    expect(JSON.parse(sock.sent[1] as string)).toEqual({
      type: 'CLIENT_VISIBILITY',
      hidden: false,
    });

    // Disconnect detaches the visibilitychange listener cleanly
    transport.disconnect();
    expect(fakeDocument.removeEventListener).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
  });

  it('runs local PvP and PvE sessions without network telemetry via connectLocalSolo and supports Web Worker scope binding', async () => {
    const flushMicrotasks = async (rounds = 6): Promise<void> => {
      for (let i = 0; i < rounds; i++) {
        await Promise.resolve();
      }
    };

    // 1. PvP Local Solo loopback
    const pvpWelcomes: WelcomeMessage[] = [];
    const pvpRoomStates: RoomStateMessage[] = [];
    const pvpSnapshots: SnapshotMessage[] = [];
    const pvpPongs: PongMessage[] = [];
    const onProtocolError = vi.fn();
    let now = 20_000;

    let resolvePvpWelcome!: (m: WelcomeMessage) => void;
    const pvpWelcomeReady = new Promise<WelcomeMessage>((resolve) => {
      resolvePvpWelcome = resolve;
    });

    const pvpTransport = new GameTransport(
      {
        onWelcome: (m) => {
          pvpWelcomes.push(m);
          resolvePvpWelcome(m);
        },
        onRoomState: (m) => pvpRoomStates.push(m),
        onSnapshot: (m) => pvpSnapshots.push(m),
        onPong: (m) => pvpPongs.push(m),
        onProtocolError,
      },
      {
        storage: new MemoryStorage(),
        nowMs: () => now,
      },
    );

    pvpTransport.connectLocalSolo({
      playerName: 'SoloBrawler',
      fighterId: 'voltbean',
      matchSeed: 4242,
    });
    expect(pvpTransport.isLocalSolo()).toBe(true);
    await pvpWelcomeReady;
    await flushMicrotasks();

    expect(pvpTransport.isJoined()).toBe(true);
    expect(pvpWelcomes).toHaveLength(1);
    expect(pvpWelcomes[0]?.isHost).toBe(true);
    expect(pvpRoomStates.length).toBeGreaterThanOrEqual(1);
    expect(pvpSnapshots.length).toBeGreaterThanOrEqual(1);
    expect(pvpTransport.getPacketLossPct()).toBeNull();

    // Ping & start PvP match + send input + step simulation loop
    expect(pvpTransport.sendPing()).toBe(true);
    expect(pvpTransport.startMatch()).toBe(true);
    expect(
      pvpTransport.sendInput({
        seq: 1,
        moveX: 1,
        moveY: 0,
        jump: true,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(true);
    await flushMicrotasks();

    expect(pvpPongs).toHaveLength(1);
    const latestPvpPhase = pvpRoomStates[pvpRoomStates.length - 1]?.state.phase;
    expect(latestPvpPhase).not.toBe('LOBBY_WARMUP');

    // Step 10 ticks (~340ms) and check that local ticks leave network telemetry inactive
    for (let step = 0; step < 10; step++) {
      now += 34;
      vi.advanceTimersByTime(34);
      await flushMicrotasks(2);
    }
    expect(pvpTransport.getPacketLossPct()).toBeNull();
    expect(pvpTransport.getProtocolErrorCount()).toBe(0);
    expect(onProtocolError).not.toHaveBeenCalled();

    pvpTransport.leaveRoom();
    expect(pvpTransport.isLocalSolo()).toBe(false);
    expect(pvpTransport.getConnectionState()).toBe('disconnected');

    // 2. PvE Campaign Local Solo loopback
    const pveRoomStates: RoomStateMessage[] = [];
    const pveSnapshots: SnapshotMessage[] = [];
    const pveTransport = new GameTransport(
      {
        onRoomState: (m) => pveRoomStates.push(m),
        onSnapshot: (m) => pveSnapshots.push(m),
        onProtocolError,
      },
      {
        storage: new MemoryStorage(),
        nowMs: () => now,
      },
    );

    pveTransport.connectLocalSolo({
      playerName: 'CampaignHero',
      fighterId: 'peachy',
      initialConfig: {
        matchMode: 'pve_campaign',
        campaignMissionId: DEFAULT_CAMPAIGN_MISSION_ID,
      },
      matchSeed: 7777,
    });
    await flushMicrotasks();

    expect(pveTransport.isJoined()).toBe(true);
    expect(pveRoomStates[pveRoomStates.length - 1]?.state.config.matchMode).toBe('pve_campaign');
    expect(pveTransport.updateRoomConfig({ difficulty: 'hard' })).toBe(true);
    await flushMicrotasks();
    expect(pveRoomStates.at(-1)?.state.config.difficulty).toBe('hard');
    expect(pveTransport.startMatch()).toBe(true);
    await flushMicrotasks();
    expect(pveRoomStates[pveRoomStates.length - 1]?.state.phase).not.toBe('LOBBY_WARMUP');
    expect(pveRoomStates.at(-1)?.state.pveState?.difficulty).toBe('hard');
    expect(pveTransport.getPacketLossPct()).toBeNull();

    pveTransport.leaveRoom();
    expect(pveTransport.isLocalSolo()).toBe(false);

    // 3. Verify soloEngine.worker.ts scope binding directly (Finding 3: zero pre-JOIN_ROOM ticks + configuredTickMs preserved across LEAVE_ROOM -> JOIN_ROOM)
    const workerOut: Array<{ type?: string }> = [];
    const mockScope = {
      onmessage: null as ((ev: { readonly data: unknown }) => void) | null,
      postMessage: (msg: unknown) => {
        workerOut.push(msg as { type?: string });
      },
    };
    const binding = bindSoloWorkerScope(mockScope);
    // Worker emits { type: 'ready' } once on boot before any room messages
    expect(workerOut).toEqual([{ type: 'ready' }]);
    workerOut.length = 0;

    mockScope.onmessage?.({ data: { kind: 'init', matchSeed: 9001, tickMs: 80 } });

    // Advancing 500ms after init BEFORE JOIN_ROOM MUST emit 0 messages (no pre-WELCOME SNAPSHOT!)
    vi.advanceTimersByTime(500);
    expect(workerOut).toHaveLength(0);

    mockScope.onmessage?.({
      data: { type: 'JOIN_ROOM', playerName: 'WorkerHero', fighterId: 'bramble' },
    });
    expect(workerOut[0]?.type).toBe('WELCOME');
    expect(workerOut.some((m) => m.type === 'SNAPSHOT')).toBe(true);

    // Custom configuredTickMs (80ms) governs the loop (0 ticks at 79ms, 1 tick at 80ms)
    workerOut.length = 0;
    vi.advanceTimersByTime(79);
    expect(workerOut.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(workerOut.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(1);

    // LEAVE_ROOM stops the loop; re-joining on the same worker scope MUST still use configuredTickMs (80ms)!
    mockScope.onmessage?.({ data: { type: 'LEAVE_ROOM' } });
    workerOut.length = 0;
    vi.advanceTimersByTime(300);
    expect(workerOut.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(0);

    mockScope.onmessage?.({
      data: { type: 'JOIN_ROOM', playerName: 'WorkerHero2', fighterId: 'peachy' },
    });
    expect(workerOut[0]?.type).toBe('WELCOME');
    workerOut.length = 0;
    vi.advanceTimersByTime(79);
    expect(workerOut.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(workerOut.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(1);

    mockScope.onmessage?.({ data: { kind: 'dispose' } });
    binding.dispose();
  });

  it('directly exercises createLocalSoloSocket (in-thread & worker-backed) and visibilityMonitor helpers', async () => {
    const flushMicrotasks = async (rounds = 6): Promise<void> => {
      for (let i = 0; i < rounds; i++) {
        await Promise.resolve();
      }
    };

    // 1. Direct createLocalSoloSocket in-thread path: zero pre-JOIN_ROOM snapshots, custom tickMs, clean close
    let now = 50_000;
    const inThreadSock = createLocalSoloSocket({
      forceInThread: true,
      roomId: 'room_direct',
      roomCode: 'DIR1',
      matchSeed: 1234,
      tickMs: 80,
      nowMs: () => now,
    });
    const received: Array<{ type?: string }> = [];
    let opened = false;
    let closedEvent: WebSocketCloseEventLike | null = null;
    inThreadSock.onopen = () => {
      opened = true;
    };
    inThreadSock.onmessage = (ev) => {
      received.push(ev.data as { type?: string });
    };
    inThreadSock.onclose = (ev) => {
      closedEvent = ev;
    };

    await flushMicrotasks();
    expect(opened).toBe(true);
    expect(inThreadSock.readyState).toBe(1);

    // Advancing timers before JOIN_ROOM emits 0 snapshots
    now += 400;
    vi.advanceTimersByTime(400);
    await flushMicrotasks();
    expect(received).toHaveLength(0);

    // Invalid payloads are ignored safely
    inThreadSock.send('{not-json');
    inThreadSock.send(new Uint8Array([1, 2, 3]));
    await flushMicrotasks();
    expect(received).toHaveLength(0);

    // JOIN_ROOM emits WELCOME first and runs at custom 80ms cadence
    inThreadSock.send(JSON.stringify({ type: 'JOIN_ROOM', playerName: 'DirectHero' }));
    await flushMicrotasks();
    expect(received[0]?.type).toBe('WELCOME');
    received.length = 0;

    now += 79;
    vi.advanceTimersByTime(79);
    await flushMicrotasks();
    expect(received.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(0);

    now += 1;
    vi.advanceTimersByTime(1);
    await flushMicrotasks();
    expect(received.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(1);

    inThreadSock.close(1000, 'done');
    expect(inThreadSock.readyState).toBe(3);
    expect(closedEvent).toEqual({ code: 1000, reason: 'done' });

    // 2. Direct createLocalSoloSocket worker-backed path with stubbed Worker
    const postedToWorker: unknown[] = [];
    let workerTerminated = false;
    const workerHooks: {
      onmessage: ((ev: MessageEvent<unknown>) => void) | null;
      onerror: ((ev: ErrorEvent) => void) | null;
    } = {
      onmessage: null,
      onerror: null,
    };

    class StubWorker {
      get onmessage(): ((ev: MessageEvent<unknown>) => void) | null {
        return workerHooks.onmessage;
      }
      set onmessage(fn: ((ev: MessageEvent<unknown>) => void) | null) {
        workerHooks.onmessage = fn;
      }
      get onerror(): ((ev: ErrorEvent) => void) | null {
        return workerHooks.onerror;
      }
      set onerror(fn: ((ev: ErrorEvent) => void) | null) {
        workerHooks.onerror = fn;
      }
      postMessage(msg: unknown): void {
        postedToWorker.push(msg);
      }
      terminate(): void {
        workerTerminated = true;
      }
    }
    vi.stubGlobal('Worker', StubWorker);

    const workerSock = createLocalSoloSocket({
      roomId: 'room_w',
      roomCode: 'WRK1',
      matchSeed: 77,
      tickMs: 50,
    });
    const workerMsgs: unknown[] = [];
    const workerErrs: unknown[] = [];
    const workerCloses: WebSocketCloseEventLike[] = [];
    let workerOpened = false;
    workerSock.onopen = () => {
      workerOpened = true;
    };
    workerSock.onmessage = (ev) => workerMsgs.push(ev.data);
    workerSock.onerror = (ev) => workerErrs.push(ev);
    workerSock.onclose = (ev) => workerCloses.push(ev);

    expect(postedToWorker[0]).toMatchObject({
      kind: 'init',
      roomId: 'room_w',
      roomCode: 'WRK1',
      matchSeed: 77,
      tickMs: 50,
    });
    // Socket remains CONNECTING until worker posts { type: 'ready' }
    await flushMicrotasks();
    expect(workerSock.readyState).toBe(0);
    expect(workerOpened).toBe(false);

    workerHooks.onmessage?.({ data: { type: 'ready' } } as MessageEvent<unknown>);
    expect(workerSock.readyState).toBe(1);
    expect(workerOpened).toBe(true);
    expect(workerMsgs).toHaveLength(0); // 'ready' control envelope is consumed internally

    workerSock.send(JSON.stringify({ type: 'PING', clientTimeMs: 42 }));
    expect(postedToWorker[1]).toEqual({ type: 'PING', clientTimeMs: 42 });

    // CLIENT_VISIBILITY is forwarded across the worker boundary
    workerSock.send(JSON.stringify({ type: 'CLIENT_VISIBILITY', hidden: true }));
    expect(postedToWorker[2]).toEqual({ type: 'CLIENT_VISIBILITY', hidden: true });

    workerHooks.onmessage?.({
      data: { type: 'PONG', clientTimeMs: 42, serverTimeMs: 50 },
    } as MessageEvent<unknown>);
    expect(workerMsgs).toEqual([{ type: 'PONG', clientTimeMs: 42, serverTimeMs: 50 }]);

    // Post-ready runtime error MUST NOT fall back to in-thread host; closes cleanly with WS 1011
    workerHooks.onerror?.({ message: 'boom' } as ErrorEvent);
    expect(workerErrs).toHaveLength(1);
    expect(workerTerminated).toBe(true);
    expect(workerSock.readyState).toBe(3);
    expect(workerCloses).toEqual([{ code: 1011, reason: 'solo_worker_runtime_error' }]);

    // 3. Direct visibilityMonitor unit tests
    vi.stubGlobal('document', undefined);
    expect(getVisibilityDocument()).toBeNull();
    const noopDetach = attachDocumentVisibilityListener(() => {});
    expect(() => noopDetach()).not.toThrow();

    const visListeners = new Set<() => void>();
    const fakeDoc = {
      hidden: false,
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') visListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') visListeners.delete(fn);
      }),
    };
    vi.stubGlobal('document', fakeDoc);
    expect(getVisibilityDocument()).toBe(fakeDoc);

    const transitions: Array<[boolean, boolean]> = [];
    const controller = new VisibilityController();
    controller.attach((hidden, wasHidden) => transitions.push([hidden, wasHidden]));
    // Re-attaching detaches the previous listener so handlers never duplicate
    controller.attach((hidden, wasHidden) => transitions.push([hidden, wasHidden]));
    expect(visListeners.size).toBe(1);

    fakeDoc.hidden = true;
    for (const fn of visListeners) fn();
    fakeDoc.hidden = false;
    for (const fn of visListeners) fn();
    expect(transitions).toEqual([
      [true, false],
      [false, true],
    ]);

    controller.detach();
    controller.detach(); // idempotent
    expect(visListeners.size).toBe(0);
  });

  it('enforces foreground 5s PING / 3s timeout heartbeat, resets liveness on any inbound message, pauses when hidden/solo, and wakes on pageshow/online', () => {
    const docListeners = new Set<() => void>();
    const winListeners = new Map<string, Set<(ev?: { persisted?: boolean }) => void>>();
    const fakeDoc = {
      hidden: false,
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') docListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') docListeners.delete(fn);
      }),
    };
    const fakeWin = {
      addEventListener: vi.fn((type: string, fn: (ev?: { persisted?: boolean }) => void) => {
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type)!.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: (ev?: { persisted?: boolean }) => void) => {
        winListeners.get(type)?.delete(fn);
      }),
    };
    vi.stubGlobal('document', fakeDoc);
    vi.stubGlobal('window', fakeWin);

    let now = 100_000;
    const sockets: FakeWebSocket[] = [];
    const transport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: new MemoryStorage(),
        nowMs: () => now,
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    transport.connect({ playerName: 'LivePlayer', roomCode: 'HB01' });
    const sock1 = sockets[0]!;
    sock1.open();
    sock1.receive({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_hb',
      roomCode: 'HB01',
      roomId: 'r_hb',
      isHost: true,
      serverTimeMs: now,
    });
    sock1.sent.length = 0;

    // Inbound non-PONG message (SNAPSHOT) at 4s resets the 5s liveness timer -> 0 PINGs at 8s!
    now += 4_000;
    vi.advanceTimersByTime(4_000);
    expect(sock1.sent).toHaveLength(0);
    sock1.receive({ type: 'SNAPSHOT', snapshot: makeSnapshot({ tick: 1, phase: 'ROUND_ACTIVE' }) });

    now += 4_000;
    vi.advanceTimersByTime(4_000);
    expect(sock1.sent).toHaveLength(0);

    // 1s more of silence (5s total since last inbound) -> sends PING
    now += 1_000;
    vi.advanceTimersByTime(1_000);
    expect(sock1.sent).toHaveLength(1);
    expect(JSON.parse(sock1.sent[0]!)).toEqual({ type: 'PING', clientTimeMs: now });

    // Any inbound message (PONG) within 3s cancels timeout
    now += 2_000;
    vi.advanceTimersByTime(2_000);
    sock1.receive({ type: 'PONG', clientTimeMs: now - 2_000, serverTimeMs: now });
    expect(transport.getConnectionState()).toBe('connected');

    // Hidden tab pauses heartbeat -> 20s silence sends 0 PINGs and stays connected
    fakeDoc.hidden = true;
    for (const fn of docListeners) fn();
    sock1.sent.length = 0;
    now += 20_000;
    vi.advanceTimersByTime(20_000);
    expect(sock1.sent).toHaveLength(0);
    expect(transport.getConnectionState()).toBe('connected');

    // Foreground return sends CLIENT_VISIBILITY { hidden: false } + immediate liveness probe PING
    fakeDoc.hidden = false;
    for (const fn of docListeners) fn();
    expect(JSON.parse(sock1.sent[0]!)).toEqual({ type: 'CLIENT_VISIBILITY', hidden: false });
    expect(JSON.parse(sock1.sent[1]!)).toMatchObject({ type: 'PING' });

    // Unacknowledged probe times out after 3s -> forces close & enters reconnecting
    now += DEFAULT_WS_CLIENT_PONG_TIMEOUT_MS;
    vi.advanceTimersByTime(DEFAULT_WS_CLIENT_PONG_TIMEOUT_MS);
    expect(transport.getConnectionState()).toBe('reconnecting');

    // Simulate mobile background suspension > 45s while reconnecting -> foreground return resets retry window!
    fakeDoc.hidden = true;
    for (const fn of docListeners) fn();
    now += 60_000;
    vi.advanceTimersByTime(60_000);
    // Still paused in reconnecting waiting for foreground return (not permanently abandoned!)
    expect(transport.getConnectionState()).toBe('reconnecting');
    const socketsBeforeWake = sockets.length;

    fakeDoc.hidden = false;
    for (const fn of docListeners) fn();
    expect(sockets.length).toBe(socketsBeforeWake + 1);
    const sock2 = sockets.at(-1)!;
    sock2.open();
    sock2.receive({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_hb',
      roomCode: 'HB01',
      roomId: 'r_hb',
      isHost: true,
      serverTimeMs: now,
    });
    sock2.sent.length = 0;

    // pageshow (persisted=false ignored; persisted=true probes) & online wakeups probe liveness
    for (const fn of winListeners.get('pageshow') ?? []) fn({ persisted: false });
    expect(sock2.sent).toHaveLength(0);
    for (const fn of winListeners.get('pageshow') ?? []) fn({ persisted: true });
    expect(sock2.sent).toHaveLength(1);
    expect(JSON.parse(sock2.sent[0]!)).toMatchObject({ type: 'PING' });
    sock2.receive({ type: 'PONG', clientTimeMs: now, serverTimeMs: now });
    sock2.sent.length = 0;

    for (const fn of winListeners.get('online') ?? []) fn();
    expect(sock2.sent).toHaveLength(1);
    expect(JSON.parse(sock2.sent[0]!)).toMatchObject({ type: 'PING' });

    // Verify default constants match 5s / 3s
    expect(DEFAULT_WS_CLIENT_PING_INTERVAL_MS).toBe(5_000);
    expect(DEFAULT_WS_CLIENT_PONG_TIMEOUT_MS).toBe(3_000);

    transport.disconnect();
    expect(docListeners.size).toBe(0);
    expect(winListeners.get('pageshow')?.size ?? 0).toBe(0);
    expect(winListeners.get('online')?.size ?? 0).toBe(0);
  });

  it('enforces >= 45s default reconnect window, bounded 90s/2-key localStorage fallback, and safe WS 4000 multi-tab token retention', () => {
    let now = 500_000;
    const tab1Session = new MemoryStorage();
    const tab2Session = new MemoryStorage();
    const sharedLocal = new MemoryStorage();

    // 1. Primary sessionStorage takes precedence over localStorage fallback
    setStoredReconnectToken('ROOMA', 'tok_a', tab1Session, sharedLocal, () => now);
    expect(getStoredReconnectToken('ROOMA', tab1Session, sharedLocal, () => now)).toBe('tok_a');

    // Empty tab2 sessionStorage falls back to sharedLocal within 90s TTL
    expect(getStoredReconnectToken('ROOMA', tab2Session, sharedLocal, () => now)).toBe('tok_a');

    // 2. Bounded max 2 room keys in localStorage fallback
    expect(RECONNECT_FALLBACK_MAX_KEYS).toBe(2);
    expect(RECONNECT_FALLBACK_TTL_MS).toBe(90_000);
    now += 1_000;
    setStoredReconnectToken('ROOMB', 'tok_b', tab1Session, sharedLocal, () => now);
    now += 1_000;
    setStoredReconnectToken('ROOMC', 'tok_c', tab1Session, sharedLocal, () => now);
    expect(sharedLocal.length).toBe(2);
    expect(getStoredReconnectToken('ROOMA', tab2Session, sharedLocal, () => now)).toBeNull();
    expect(getStoredReconnectToken('ROOMB', tab2Session, sharedLocal, () => now)).toBe('tok_b');
    expect(getStoredReconnectToken('ROOMC', tab2Session, sharedLocal, () => now)).toBe('tok_c');

    // 3. Strict 90s absolute TTL expiry clears both storages on read
    now += RECONNECT_FALLBACK_TTL_MS - 1;
    expect(getStoredReconnectToken('ROOMC', tab2Session, sharedLocal, () => now)).toBe('tok_c');
    now += 1;
    expect(getStoredReconnectToken('ROOMC', tab2Session, sharedLocal, () => now)).toBeNull();
    expect(sharedLocal.getItem(getReconnectStorageKey('ROOMC'))).toBeNull();

    // 4. Multi-tab WS close 4000 (replaced_by_reconnect) MUST NOT wipe another tab's newer token!
    const sockets: FakeWebSocket[] = [];
    const tab1Transport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: tab1Session,
        fallbackStorage: sharedLocal,
        nowMs: () => now,
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          sockets.push(ws);
          return ws;
        },
      },
    );

    tab1Transport.connect({ playerName: 'Tab1', roomCode: 'MULTI' });
    sockets[0]!.open();
    sockets[0]!.receive({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_tab1_old',
      roomCode: 'MULTI',
      roomId: 'r_m',
      isHost: true,
      serverTimeMs: now,
    });

    // Tab 2 writes a newer token into sharedLocal for the same room
    now += 500;
    setStoredReconnectToken('MULTI', 'tok_tab2_new', tab2Session, sharedLocal, () => now);

    // Tab 1 receives 4000 replaced_by_reconnect -> clears Tab 1's own sessionStorage, preserves Tab 2's sharedLocal!
    sockets[0]!.close(4000, 'replaced_by_reconnect');
    expect(tab1Session.getItem(getReconnectStorageKey('MULTI'))).toBeNull();
    expect(getStoredReconnectToken('MULTI', tab2Session, sharedLocal, () => now)).toBe(
      'tok_tab2_new',
    );
    expect(getStoredReconnectToken('MULTI', new MemoryStorage(), sharedLocal, () => now)).toBe(
      'tok_tab2_new',
    );

    // Matching 4000 token IS removed when no newer token replaced it
    clearStoredReconnectToken('MULTI', tab2Session, sharedLocal, {
      expectedToken: 'tok_tab2_new',
    });
    expect(sharedLocal.getItem(getReconnectStorageKey('MULTI'))).toBeNull();

    // 5. Default reconnect window stays active past 30s and >= 45s
    const longSession = new MemoryStorage();
    const longSockets: FakeWebSocket[] = [];
    const longTransport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: longSession,
        fallbackStorage: sharedLocal,
        nowMs: () => now,
        createWebSocket: () => {
          const ws = new FakeWebSocket();
          longSockets.push(ws);
          return ws;
        },
      },
    );
    longTransport.connect({ playerName: 'Patient', roomCode: 'LONG45' });
    longSockets[0]!.open();
    longSockets[0]!.receive({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_long',
      roomCode: 'LONG45',
      roomId: 'r_long',
      isHost: true,
      serverTimeMs: now,
    });
    longSockets[0]!.close(1006);

    // Advance 36s with failing attempts -> still reconnecting (45s default window!)
    for (let i = 0; i < 12; i++) {
      now += 3_000;
      vi.advanceTimersByTime(3_000);
      const latest = longSockets.at(-1)!;
      if (latest.readyState === 0) {
        latest.close(1006);
      }
    }
    expect(longTransport.getConnectionState()).toBe('reconnecting');

    // Advance into the next retry socket so it is the active socket, then ROOM_NOT_FOUND clears both storages
    now += 3_000;
    vi.advanceTimersByTime(3_000);
    const roomErrSock = longSockets.at(-1)!;
    roomErrSock.open();
    roomErrSock.receive({ type: 'ERROR', code: 'ROOM_NOT_FOUND', message: 'gone' });
    expect(longSession.getItem(getReconnectStorageKey('LONG45'))).toBeNull();
    expect(sharedLocal.getItem(getReconnectStorageKey('LONG45'))).toBeNull();
    longTransport.disconnect();
  });

  it('drives Offline Solo composite CLIENT_VISIBILITY pause (document.hidden || soloMenuPaused) and enforces pre-ready atomic worker fallback', async () => {
    const flushMicrotasks = async (rounds = 8): Promise<void> => {
      for (let i = 0; i < rounds; i++) {
        await Promise.resolve();
      }
    };

    // 1. Offline Solo composite pause: document.hidden || soloMenuPaused
    const docListeners = new Set<() => void>();
    const fakeDoc = {
      hidden: false,
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') docListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        if (type === 'visibilitychange') docListeners.delete(fn);
      }),
    };
    vi.stubGlobal('document', fakeDoc);

    let now = 70_000;
    const snapshots: SnapshotMessage[] = [];
    const transport = new GameTransport(
      { onSnapshot: (m) => snapshots.push(m) },
      { storage: new MemoryStorage(), nowMs: () => now },
    );

    transport.connectLocalSolo({ playerName: 'SoloPause', tickMs: 50, matchSeed: 9191 });
    await flushMicrotasks();
    expect(transport.isJoined()).toBe(true);
    expect(docListeners.size).toBe(1); // visibilityMonitor stays active in Local Solo!

    // Menu pause stops ticks cleanly
    snapshots.length = 0;
    transport.setSoloMenuPaused(true);
    await flushMicrotasks();
    now += 1_000;
    vi.advanceTimersByTime(1_000);
    await flushMicrotasks();
    expect(snapshots).toHaveLength(0);

    // Document also becomes hidden -> closing menu while still hidden keeps Solo paused!
    fakeDoc.hidden = true;
    for (const fn of docListeners) fn();
    transport.setSoloMenuPaused(false);
    await flushMicrotasks();
    now += 1_000;
    vi.advanceTimersByTime(1_000);
    await flushMicrotasks();
    expect(snapshots).toHaveLength(0);

    // Returning to foreground resumes Solo cleanly with 0 burst (1 tick after 50ms)
    fakeDoc.hidden = false;
    for (const fn of docListeners) fn();
    await flushMicrotasks();
    now += 50;
    vi.advanceTimersByTime(50);
    await flushMicrotasks();
    expect(snapshots).toHaveLength(1);

    // Starting connectLocalSolo while document.hidden === true immediately pauses on WELCOME!
    transport.disconnect();
    fakeDoc.hidden = true;
    snapshots.length = 0;
    transport.connectLocalSolo({ playerName: 'HiddenStart', tickMs: 50, matchSeed: 9193 });
    await flushMicrotasks();
    snapshots.length = 0;
    now += 500;
    vi.advanceTimersByTime(500);
    await flushMicrotasks();
    expect(snapshots).toHaveLength(0);
    fakeDoc.hidden = false;

    // disconnect() resets soloMenuPaused = false so next connectLocalSolo starts unpaused
    transport.setSoloMenuPaused(true);
    transport.disconnect();
    expect(docListeners.size).toBe(0);

    snapshots.length = 0;
    transport.connectLocalSolo({ playerName: 'SoloFresh', tickMs: 50, matchSeed: 9192 });
    await flushMicrotasks();
    snapshots.length = 0;
    now += 50;
    vi.advanceTimersByTime(50);
    await flushMicrotasks();
    expect(snapshots).toHaveLength(1);
    transport.disconnect();

    // 2. Pre-ready worker onerror -> worker.terminate() FIRST + atomic in-thread fallback (zero dual-host)
    let terminateCount1 = 0;
    const errWorkerHooks: {
      onmessage: ((ev: MessageEvent<unknown>) => void) | null;
      onerror: ((ev: ErrorEvent) => void) | null;
    } = { onmessage: null, onerror: null };

    class FailingBootWorker {
      set onmessage(fn: ((ev: MessageEvent<unknown>) => void) | null) {
        errWorkerHooks.onmessage = fn;
      }
      set onerror(fn: ((ev: ErrorEvent) => void) | null) {
        errWorkerHooks.onerror = fn;
      }
      postMessage(): void {}
      terminate(): void {
        terminateCount1 += 1;
      }
    }
    vi.stubGlobal('Worker', FailingBootWorker);

    const errFallbackSock = createLocalSoloSocket({ tickMs: 50, nowMs: () => now });
    let errOpens = 0;
    const errMsgs: Array<{ type?: string }> = [];
    errFallbackSock.onopen = () => {
      errOpens += 1;
    };
    errFallbackSock.onmessage = (ev) => errMsgs.push(ev.data as { type?: string });

    // Pre-ready error triggers immediate worker.terminate() + fallback open
    errWorkerHooks.onerror?.({ message: 'script_load_failed' } as ErrorEvent);
    expect(terminateCount1).toBe(1);
    await flushMicrotasks();
    expect(errOpens).toBe(1);
    expect(errFallbackSock.readyState).toBe(1);

    // Advancing past 2000ms timeout & sending late ready MUST NOT spawn a second host or fire onopen again!
    vi.advanceTimersByTime(WORKER_READY_TIMEOUT_MS + 500);
    errWorkerHooks.onmessage?.({ data: { type: 'ready' } } as MessageEvent<unknown>);
    await flushMicrotasks();
    expect(errOpens).toBe(1);

    // Fallback in-thread host handles JOIN_ROOM cleanly
    errFallbackSock.send(JSON.stringify({ type: 'JOIN_ROOM', playerName: 'FallbackHero' }));
    await flushMicrotasks();
    expect(errMsgs[0]?.type).toBe('WELCOME');
    errFallbackSock.close();

    // 3. Pre-ready 2000ms timeout -> worker.terminate() FIRST + atomic in-thread fallback
    let terminateCount2 = 0;
    class HangingBootWorker {
      onmessage: ((ev: MessageEvent<unknown>) => void) | null = null;
      onerror: ((ev: ErrorEvent) => void) | null = null;
      postMessage(): void {}
      terminate(): void {
        terminateCount2 += 1;
      }
    }
    vi.stubGlobal('Worker', HangingBootWorker);

    const timeoutFallbackSock = createLocalSoloSocket({ tickMs: 50, nowMs: () => now });
    let timeoutOpens = 0;
    const timeoutMsgs: Array<{ type?: string }> = [];
    timeoutFallbackSock.onopen = () => {
      timeoutOpens += 1;
    };
    timeoutFallbackSock.onmessage = (ev) => timeoutMsgs.push(ev.data as { type?: string });

    vi.advanceTimersByTime(WORKER_READY_TIMEOUT_MS - 1);
    await flushMicrotasks();
    expect(terminateCount2).toBe(0);
    expect(timeoutOpens).toBe(0);

    vi.advanceTimersByTime(1);
    expect(terminateCount2).toBe(1);
    await flushMicrotasks();
    expect(timeoutOpens).toBe(1);
    timeoutFallbackSock.send(JSON.stringify({ type: 'JOIN_ROOM', playerName: 'TimeoutHero' }));
    await flushMicrotasks();
    expect(timeoutMsgs[0]?.type).toBe('WELCOME');
    timeoutFallbackSock.close();
  });

  it('tracks WebRTC UDP wireSeq gaps and foreground TCP stall-burst expired frames without false positives on smooth pacing or hidden tabs', () => {
    // 1. WebRTC UDP wireSeq gaps (serverDropped=0, wireSeq jumps 1 -> 2 -> 5 => lost=2, expected=5 => 40.0%)
    const udpMonitor = new PacketLossMonitor(20);
    udpMonitor.markConnected();
    udpMonitor.recordSnapshotTick(1, { wireSeq: 1, serverDropped: 0 }, 'ROUND_ACTIVE', 1000);
    udpMonitor.recordSnapshotTick(2, { wireSeq: 2, serverDropped: 0 }, 'ROUND_ACTIVE', 1033);
    udpMonitor.recordSnapshotTick(5, { wireSeq: 5, serverDropped: 0 }, 'ROUND_ACTIVE', 1133);
    expect(udpMonitor.getLossPct()).toBe(40);

    // Combined serverDropped=1 + wireSeqGap=2 -> directLost=3 with zero double-counting (prev: 5/2, now +4/+3 => 5/9 = 55.6%)
    udpMonitor.recordSnapshotTick(9, { wireSeq: 8, serverDropped: 1 }, 'ROUND_ACTIVE', 1266);
    expect(udpMonitor.getLossPct()).toBe(55.6);

    // 2. Foreground TCP stall (>= 140ms) + coalesced burst (<= 8ms) in ROUND_ACTIVE & PVE_TOWN
    const tcpMonitor = new PacketLossMonitor(20);
    tcpMonitor.markConnected();
    tcpMonitor.recordSnapshotTick(1, { wireSeq: 1, serverDropped: 0 }, 'ROUND_ACTIVE', 1000);
    tcpMonitor.recordSnapshotTick(2, { wireSeq: 2, serverDropped: 0 }, 'ROUND_ACTIVE', 1033);
    // 300ms stall -> budget = floor(300 / 33.333) - 1 = 8
    tcpMonitor.recordSnapshotTick(3, { wireSeq: 3, serverDropped: 0 }, 'ROUND_ACTIVE', 1333);
    // 4 coalesced frames arrive 1ms apart (<= 8ms) -> each records (expected: 1, lost: 1)
    tcpMonitor.recordSnapshotTick(4, { wireSeq: 4, serverDropped: 0 }, 'ROUND_ACTIVE', 1334);
    tcpMonitor.recordSnapshotTick(5, { wireSeq: 5, serverDropped: 0 }, 'ROUND_ACTIVE', 1335);
    tcpMonitor.recordSnapshotTick(6, { wireSeq: 6, serverDropped: 0 }, 'ROUND_ACTIVE', 1336);
    tcpMonitor.recordSnapshotTick(7, { wireSeq: 7, serverDropped: 0 }, 'ROUND_ACTIVE', 1337);
    // Normal 33ms gap (> 8ms) clears remaining budget -> (1, 0)
    tcpMonitor.recordSnapshotTick(8, { wireSeq: 8, serverDropped: 0 }, 'ROUND_ACTIVE', 1370);
    // Immediate 2ms burst AFTER budget cleared must NOT count as lost
    tcpMonitor.recordSnapshotTick(9, { wireSeq: 9, serverDropped: 0 }, 'ROUND_ACTIVE', 1372);
    // 4 lost out of 9 expected = 44.4%
    expect(tcpMonitor.getLossPct()).toBe(44.4);

    // PVE_TOWN is also a full-rate phase for stall detection
    const townMonitor = new PacketLossMonitor(20);
    townMonitor.markConnected();
    townMonitor.recordSnapshotTick(1, { wireSeq: 1, serverDropped: 0 }, 'PVE_TOWN', 2000);
    townMonitor.recordSnapshotTick(2, { wireSeq: 2, serverDropped: 0 }, 'PVE_TOWN', 2200); // 200ms stall -> budget 5
    townMonitor.recordSnapshotTick(3, { wireSeq: 3, serverDropped: 0 }, 'PVE_TOWN', 2201); // coalesced -> lost 1
    expect(townMonitor.getLossPct()).toBe(33.3);

    // 3. Smooth 15Hz (66.7ms), 10Hz (100ms), 5Hz modal phases, and hidden/undefined timestamps stay 0.0%
    const smoothMonitor = new PacketLossMonitor(30);
    smoothMonitor.markConnected();
    let t = 5000;
    for (let seq = 1; seq <= 6; seq++) {
      t += 67;
      smoothMonitor.recordSnapshotTick(
        seq * 2,
        { wireSeq: seq, serverDropped: 0 },
        'ROUND_ACTIVE',
        t,
      );
    }
    for (let seq = 7; seq <= 12; seq++) {
      t += 100;
      smoothMonitor.recordSnapshotTick(
        seq * 3,
        { wireSeq: seq, serverDropped: 0 },
        'ROUND_ACTIVE',
        t,
      );
    }
    // 5Hz modal phase (200ms gaps) + immediate burst on return -> 0.0%
    t += 200;
    smoothMonitor.recordSnapshotTick(40, { wireSeq: 13, serverDropped: 0 }, 'WISH_PHASE', t);
    t += 200;
    smoothMonitor.recordSnapshotTick(46, { wireSeq: 14, serverDropped: 0 }, 'ROUND_ACTIVE', t);
    t += 1;
    smoothMonitor.recordSnapshotTick(47, { wireSeq: 15, serverDropped: 0 }, 'ROUND_ACTIVE', t);
    expect(smoothMonitor.getLossPct()).toBe(0);

    // 4. End-to-end GameTransport integration passes nowMs() when visible and skips stall tracking when hidden
    const fakeDoc = {
      hidden: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('document', fakeDoc);

    let now = 10_000;
    const sockets: FakeWebSocket[] = [];
    const transport = new GameTransport(
      {},
      {
        wsUrl: 'ws://localhost:3001/ws',
        storage: null,
        nowMs: () => now,
        createWebSocket: () => {
          const ws = new FakeWebSocket('arraybuffer');
          sockets.push(ws);
          return ws;
        },
      },
    );
    transport.connect({ playerName: 'StallWatcher', roomCode: 'STL1' });
    const sock = sockets[0]!;
    sock.open();
    sock.receive({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok_stl',
      roomCode: 'STL1',
      roomId: 'r_stl',
      isHost: true,
      serverTimeMs: now,
      wireEncoding: 'bin_v1',
    });

    const enc = new BinarySnapshotEncoder();
    const emitTick = (tick: number) =>
      sock.receiveRaw(
        enc.encode(
          {
            type: 'SNAPSHOT',
            snapshot: makeSnapshot({ tick, roundTick: tick, phase: 'ROUND_ACTIVE' }),
          },
          { serverDropped: 0 },
        ),
      );

    emitTick(1);
    now += 33;
    emitTick(2);
    now += 280; // visible TCP stall (>= 140ms)
    emitTick(3);
    now += 1;
    emitTick(4);
    now += 1;
    emitTick(5);
    expect(transport.getPacketLossPct()).toBe(40); // 2 expired out of 5

    // Hidden tab skips stall tracking completely
    fakeDoc.hidden = true;
    now += 400;
    emitTick(6);
    now += 1;
    emitTick(7);
    // 2 lost out of 7 = 28.6% (neither hidden frame counted as lost!)
    expect(transport.getPacketLossPct()).toBe(28.6);
    transport.disconnect();
  });

  it('routes RoomRestClient.createRoom strictly to central fetchImpl even while P2P rest override is active (B5)', async () => {
    const centralCalls: Array<{ url: string; method?: string }> = [];
    const centralFetch: FetchLike = async (url, init) => {
      centralCalls.push({ url, ...(init?.method ? { method: init.method } : {}) });
      return new Response(
        JSON.stringify({
          roomCode: 'CENT99',
          roomId: 'room_central_99',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const localRestSpy = vi.fn(async () => ({
      status: 403,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Host local REST blocked' } }),
    }));
    const transport = new GameTransport(
      {},
      {
        apiBaseUrl: 'https://central.example',
        fetchImpl: centralFetch,
        storage: null,
        p2pSignalingUrls: ['https://signal.example'],
        p2pFetchImpl: (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => reject(new DOMException('Aborted', 'AbortError')),
              { once: true },
            );
          }),
      },
    );

    // 1. While connected to a desktop host P2P bridge (active restFetchOverride), createRoom still hits central server
    transport.connectHostP2p({
      playerName: 'Host',
      roomCode: 'P2P-8F3K9A',
      bridge: {
        isAvailable: true,
        startHostSession: vi.fn(),
        stopHostSession: vi.fn(async () => {}),
        setActiveGuestCount: vi.fn(),
        openPeerSocket: vi.fn(async () => {}),
        sendPeerFrame: vi.fn(),
        closePeerSocket: vi.fn(),
        onPeerEvent: () => () => {},
        requestLocalRest: localRestSpy,
      },
    });
    const createdFromHost = await transport.createRoom({ playerName: 'Host' });
    expect(createdFromHost.roomCode).toBe('CENT99');
    expect(localRestSpy).not.toHaveBeenCalled();

    // 2. While connecting/reconnecting to a P2P guest room (webrtcGuestFetch override active), createRoom still hits central server
    transport.connect({ playerName: 'Guest', roomCode: 'P2P-8F3K9A' });
    const createdFromGuest = await transport.createRoom({ playerName: 'Guest' });
    expect(createdFromGuest.roomCode).toBe('CENT99');
    expect(centralCalls).toEqual([
      { url: 'https://central.example/api/rooms', method: 'POST' },
      { url: 'https://central.example/api/rooms', method: 'POST' },
    ]);

    transport.disconnect();
  });
});
