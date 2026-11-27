import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GameTransport,
  createRoom,
  deleteHostLlmConfig,
  fetchDeckPreview,
  getReconnectStorageKey,
  getStoredReconnectToken,
  saveDeckSnapshot,
  setHostLlmConfig,
} from '../transport/GameTransport.js';
import type {
  FetchLike,
  TerminalDisconnectInfo,
  WebSocketCloseEventLike,
  WebSocketLike,
} from '../transport/GameTransport.js';
import { PacketLossMonitor } from '../transport/packetLossMonitor.js';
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
  readonly sent: string[] = [];
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: WebSocketCloseEventLike) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;

  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }

  receive(payload: unknown): void {
    this.onmessage?.({ data: typeof payload === 'string' ? payload : JSON.stringify(payload) });
  }

  send(data: string): void {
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

describe('GameTransport & REST BYOK/Deck helpers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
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
});
