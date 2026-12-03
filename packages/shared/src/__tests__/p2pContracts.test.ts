import { describe, expect, it } from 'vitest';
import {
  BIN_V1_OP_SNAPSHOT_DELTA,
  BLAST_ZONE_DEFAULT,
  BinarySnapshotEncoder,
  CreateP2pRoomResponseSchema,
  GetP2pIceResponseSchema,
  GRAVITY_Y,
  IceServerConfigSchema,
  P2P_ROOM_CODE_RE,
  P2P_ROOM_PREFIX,
  P2P_ROOM_SUFFIX_ALPHABET,
  P2P_SIGNALING_MAX_ICE_CANDIDATE_CHARS,
  P2P_SIGNALING_MAX_PAYLOAD_BYTES,
  P2P_SIGNALING_MAX_SDP_CHARS,
  R_BASE,
  SERVER_ERROR_CODES,
  ServerErrorCodeSchema,
  ServerErrorMessageSchema,
  SignalingClientMessageSchema,
  SignalingServerMessageSchema,
  encodeBinaryPong,
  encodeBinarySnapshot,
  inspectBinaryServerFrameForP2p,
  isP2pRoomCode,
  isWithinSignalingPayloadCap,
  normalizeP2pRoomCode,
  parseSignalingClientMessage,
  parseSignalingServerMessage,
  type PackedPlatform,
  type PackedPlayer,
  type PackedProp,
  type PackedPveState,
  type SnapshotMessage,
} from '../index.js';

function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Bramble',
    color: '#FF595E',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 120.5,
    y: -44.2,
    vx: 185.5,
    vy: -210.4,
    aimX: 0.8,
    aimY: -0.2,
    radius: 22,
    scale: 1,
    dashing: false,
    dashCooldownRatio: 0.25,
    abilityCooldownRatio: 0.5,
    fallProgress: 0,
    score: 1,
    badgeEmoji: null,
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 42.5,
    stocks: 3,
    facing: 1,
    grounded: true,
    jumpsLeft: 1,
    actionState: 'run',
    actionTick: 12,
    attackDir: null,
    shieldHp: 90,
    hitstunTicks: 0,
    invulnTicks: 0,
    chargeRatio: 0,
    heldItem: null,
    heldItemUses: 0,
    koType: null,
    ...overrides,
  };
}

function makePlatform(overrides: Partial<PackedPlatform> = {}): PackedPlatform {
  return {
    id: 'plat:main',
    x: -400,
    y: 120,
    w: 800,
    h: 32,
    kind: 'solid',
    passThrough: false,
    vx: 0,
    vy: 0,
    state: 'intact',
    ...overrides,
  };
}

function makeProp(overrides: Partial<PackedProp> = {}): PackedProp {
  return {
    id: 'prop:crate_1',
    kind: 'barrel',
    x: 100,
    y: 80,
    vx: 0,
    vy: 0,
    w: 44,
    h: 44,
    hp: 30,
    maxHp: 30,
    state: 'intact',
    ...overrides,
  };
}

function makePveState(overrides: Partial<PackedPveState> = {}): PackedPveState {
  return {
    missionId: 'ch1_crownhold_keep',
    isSideQuest: false,
    chapterNumber: 1,
    chapterTitle: 'Crownhold Keep',
    chapterTitleZh: '第一章：王冠堡垒',
    difficulty: 'normal',
    waveIndex: 1,
    totalWaves: 3,
    enemiesRemaining: 4,
    enemiesDefeatedTotal: 2,
    activeRelicIds: [],
    completedChapters: [],
    completedSideQuests: [],
    discoveredSecrets: [],
    trueEndingUnlocked: false,
    campaignElapsedSec: 12.5,
    partyGold: 50,
    ...overrides,
  };
}

function makeSnapshot(overrides: Partial<SnapshotMessage['snapshot']> = {}): SnapshotMessage {
  return {
    type: 'SNAPSHOT',
    snapshot: {
      tick: 100,
      roundTick: 45,
      phase: 'ROUND_ACTIVE',
      phaseTimeLeftSec: 60,
      round: 1,
      totalRounds: 5,
      arena: {
        mapId: 'crownhold_keep',
        blastZone: BLAST_ZONE_DEFAULT,
        platforms: [makePlatform()],
        props: [makeProp()],
        lavaY: null,
        suddenDeath: false,
        radius: R_BASE,
        baseRadius: R_BASE,
        minRadius: 480,
        shrinkWarning: false,
        bumpBorder: false,
        gravityX: 0,
        gravityY: GRAVITY_Y,
        frictionMult: 1,
        themeTint: null,
      },
      players: [makePlayer()],
      entities: [],
      zones: [],
      events: [],
      ...overrides,
    },
  };
}

describe('P2P room addressing contracts', () => {
  it('enforces canonical P2P-XXXXXX format, Crockford-like alphabet, and <= 16 char wire compatibility', () => {
    expect(P2P_ROOM_PREFIX).toBe('P2P-');
    expect(P2P_ROOM_SUFFIX_ALPHABET).toBe('ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
    expect(P2P_ROOM_SUFFIX_ALPHABET).toHaveLength(32);
    expect(P2P_ROOM_SUFFIX_ALPHABET).not.toMatch(/[01IO]/);

    expect(P2P_ROOM_CODE_RE.test('P2P-8F3K9A')).toBe(true);
    expect('P2P-8F3K9A'.length).toBeLessThanOrEqual(16);
    expect(isP2pRoomCode('P2P-8F3K9A')).toBe(true);
    expect(isP2pRoomCode('  p2p-8f3k9a  ')).toBe(true);
    expect(normalizeP2pRoomCode('  p2p-8f3k9a\n')).toBe('P2P-8F3K9A');

    const invalidCodes = [
      null,
      undefined,
      '',
      'ABCD12',
      'P2P-ABCDE', // too short
      'P2P-ABCDEFG', // too long
      'P2P-8F3K90', // ambiguous 0
      'P2P-8F3K91', // ambiguous 1
      'P2P-8F3K9O', // ambiguous O
      'P2P-8F3K9I', // ambiguous I
      'P2P_8F3K9A', // wrong delimiter
      'P2P8F3K9A', // missing delimiter
    ];
    for (const bad of invalidCodes) {
      expect(isP2pRoomCode(bad)).toBe(false);
      expect(normalizeP2pRoomCode(bad)).toBeNull();
    }
  });
});

describe('P2P signaling REST and WebSocket schemas', () => {
  it('validates IceServerConfig, CreateP2pRoomResponse, and GetP2pIceResponse including pure-IP TURN URLs', () => {
    expect(
      IceServerConfigSchema.safeParse({
        urls: ['stun:stun.miwifi.com:3478', 'stun:stun.cloudflare.com:3478'],
      }).success,
    ).toBe(true);

    expect(
      IceServerConfigSchema.safeParse({
        urls: ['turn:203.0.113.10:3478?transport=udp', 'turn:203.0.113.10:3478?transport=tcp'],
        username: '1796280000:guest_1',
        credential: 'AbCdEf1234567890+/==',
      }).success,
    ).toBe(true);

    expect(IceServerConfigSchema.safeParse({ urls: 'https://example.com' }).success).toBe(false);
    expect(
      IceServerConfigSchema.safeParse({ urls: 'stun:stun.qq.com:3478', extra: true }).success,
    ).toBe(false);

    const created = CreateP2pRoomResponseSchema.safeParse({
      roomCode: 'P2P-8F3K9A',
      hostToken: 'tok_0123456789abcdef0123456789abcdef',
      wsUrl: 'wss://signal.monkeyslaw.cc/ws/p2p/P2P-8F3K9A?role=host',
      iceServers: [{ urls: 'stun:stun.miwifi.com:3478' }],
      expiresAt: 1_800_000_000_000,
    });
    expect(created.success).toBe(true);

    expect(
      GetP2pIceResponseSchema.safeParse({
        roomCode: 'P2P-8F3K9A',
        online: true,
        iceServers: [{ urls: 'turn:203.0.113.10:3478', username: '1:p', credential: 'abc' }],
        expiresAt: 1_800_000_000_000,
      }).success,
    ).toBe(true);
    expect(GetP2pIceResponseSchema.safeParse({ online: false, iceServers: [] }).success).toBe(true);
  });

  it('validates all client and server signaling WS message types and enforces strict size caps', () => {
    const clientMessages = [
      { type: 'HOST_AUTH', roomCode: 'P2P-8F3K9A', hostToken: 'secret_host_token_123456' },
      { type: 'GUEST_JOIN', roomCode: 'P2P-8F3K9A' },
      { type: 'GUEST_OFFER', sdp: 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\n' },
      { type: 'HOST_ANSWER', peerId: 'guest_1', sdp: 'v=0\r\ns=-\r\n' },
      {
        type: 'ICE_CANDIDATE',
        peerId: 'guest_1',
        candidate: {
          candidate: 'candidate:1 1 udp 2122260223 192.0.2.1 54400 typ host',
          sdpMid: '0',
          sdpMLineIndex: 0,
        },
      },
      { type: 'ICE_CANDIDATE', candidate: { candidate: '', sdpMid: '0', sdpMLineIndex: 0 } },
      { type: 'PEER_LEAVE', peerId: 'guest_1' },
      { type: 'HOST_CLOSE', reason: 'host_quit' },
    ];
    for (const msg of clientMessages) {
      const serialized = JSON.stringify(msg);
      expect(SignalingClientMessageSchema.safeParse(msg).success).toBe(true);
      expect(parseSignalingClientMessage(serialized)).toEqual(msg);
    }

    const serverMessages = [
      { type: 'HOST_READY', roomCode: 'P2P-8F3K9A', expiresAt: 1_800_000_000_000 },
      { type: 'GUEST_JOINED', roomCode: 'P2P-8F3K9A', peerId: 'guest_1' },
      { type: 'GUEST_OFFER', peerId: 'guest_1', sdp: 'v=0\r\ns=-\r\n' },
      { type: 'HOST_ANSWER', peerId: 'guest_1', sdp: 'v=0\r\ns=-\r\n' },
      {
        type: 'ICE_CANDIDATE',
        peerId: 'guest_1',
        candidate: { candidate: 'candidate:1 1 udp 1 192.0.2.1 9999 typ host' },
      },
      { type: 'PEER_LEFT', peerId: 'guest_1', reason: 'disconnected' },
      { type: 'ROOM_CLOSED', roomCode: 'P2P-8F3K9A', code: 'HOST_CLOSED', reason: 'host_quit' },
      { type: 'SIGNALING_ERROR', code: 'P2P_ROOM_OFFLINE', message: 'Host is offline.' },
    ];
    for (const msg of serverMessages) {
      const serialized = JSON.stringify(msg);
      expect(SignalingServerMessageSchema.safeParse(msg).success).toBe(true);
      expect(parseSignalingServerMessage(serialized)).toEqual(msg);
    }

    // Exact boundary SDP cap (12_288 bytes) passes; 12_289 fails; multi-byte overflow fails
    expect(
      SignalingClientMessageSchema.safeParse({
        type: 'GUEST_OFFER',
        sdp: 'a'.repeat(P2P_SIGNALING_MAX_SDP_CHARS),
      }).success,
    ).toBe(true);
    expect(
      SignalingClientMessageSchema.safeParse({
        type: 'GUEST_OFFER',
        sdp: 'a'.repeat(P2P_SIGNALING_MAX_SDP_CHARS + 1),
      }).success,
    ).toBe(false);
    expect(
      SignalingClientMessageSchema.safeParse({
        type: 'GUEST_OFFER',
        sdp: '中'.repeat(Math.ceil(P2P_SIGNALING_MAX_SDP_CHARS / 3) + 1),
      }).success,
    ).toBe(false);

    // Exact boundary ICE candidate cap (1_024 bytes) passes; 1_025 fails
    expect(
      SignalingClientMessageSchema.safeParse({
        type: 'ICE_CANDIDATE',
        candidate: { candidate: 'c'.repeat(P2P_SIGNALING_MAX_ICE_CANDIDATE_CHARS) },
      }).success,
    ).toBe(true);
    expect(
      SignalingClientMessageSchema.safeParse({
        type: 'ICE_CANDIDATE',
        candidate: { candidate: 'c'.repeat(P2P_SIGNALING_MAX_ICE_CANDIDATE_CHARS + 1) },
      }).success,
    ).toBe(false);

    // Max signaling payload cap (16_384 bytes)
    expect(isWithinSignalingPayloadCap('x'.repeat(P2P_SIGNALING_MAX_PAYLOAD_BYTES))).toBe(true);
    expect(isWithinSignalingPayloadCap('x'.repeat(P2P_SIGNALING_MAX_PAYLOAD_BYTES + 1))).toBe(
      false,
    );
    const paddedValid =
      ' '.repeat(P2P_SIGNALING_MAX_PAYLOAD_BYTES) + JSON.stringify({ type: 'HOST_CLOSE' });
    expect(parseSignalingClientMessage(paddedValid)).toBeNull();
    expect(parseSignalingServerMessage('{not-json')).toBeNull();
  });
});

describe('inspectBinaryServerFrameForP2p binary delta classifier', () => {
  it('classifies 0x92 PONG and 0x91 full snapshot frames accurately', () => {
    const pongBytes = encodeBinaryPong({ type: 'PONG', clientTimeMs: 1234, serverTimeMs: 5678 });
    expect(inspectBinaryServerFrameForP2p(pongBytes)).toEqual({ kind: 'pong', wireSeq: 0 });
    expect(inspectBinaryServerFrameForP2p(pongBytes.subarray(0, 8))).toEqual({
      kind: 'invalid',
      wireSeq: 0,
    });

    const fullSnapBytes = encodeBinarySnapshot(makeSnapshot());
    expect(inspectBinaryServerFrameForP2p(fullSnapBytes)).toEqual({
      kind: 'reliable_snapshot',
      wireSeq: 0,
    });
    expect(
      inspectBinaryServerFrameForP2p(fullSnapBytes.subarray(0, fullSnapBytes.byteLength - 4)),
    ).toEqual({ kind: 'invalid', wireSeq: 0 });
  });

  it('classifies steady-state PvP 0x93 deltas (DELTA_PVE_NONE) as unreliable_delta and baseline/event frames as reliable_snapshot', () => {
    const encoder = new BinarySnapshotEncoder();

    // 1. Initial keyframe -> reliable_snapshot (wireSeq=1)
    const f1 = encoder.encode(makeSnapshot());
    expect(inspectBinaryServerFrameForP2p(f1)).toEqual({
      kind: 'reliable_snapshot',
      wireSeq: 1,
    });

    // 2. Steady-state PvP combat tick (DELTA_PVE_NONE, moved player + projectile entity, no events)
    // CRITICAL: must classify as unreliable_delta!
    const pvpTick = makeSnapshot({
      tick: 101,
      roundTick: 46,
      players: [makePlayer({ x: 145, y: -30, vx: 210, actionTick: 13, damagePct: 55 })],
      entities: [
        {
          id: 'ent:orb_1',
          ownerModId: 'mod_1',
          kind: 'projectile',
          x: 200,
          y: -10,
          vx: 300,
          vy: 0,
          radius: 12,
          solid: false,
          color: '#00BBF9',
          ttl: 1.2,
          emoji: null,
        },
      ],
    });
    const f2 = encoder.encode(pvpTick);
    expect(inspectBinaryServerFrameForP2p(f2)).toEqual({
      kind: 'unreliable_delta',
      wireSeq: 2,
    });

    // Also verify non-zero byteOffset Uint8Array views work identically
    const padded = new Uint8Array(f2.byteLength + 6);
    padded.set(f2, 3);
    expect(inspectBinaryServerFrameForP2p(padded.subarray(3, 3 + f2.byteLength))).toEqual({
      kind: 'unreliable_delta',
      wireSeq: 2,
    });

    // 3. Sensory event present -> reliable_snapshot (wireSeq=3)
    const f3 = encoder.encode(
      makeSnapshot({
        tick: 102,
        roundTick: 47,
        events: [{ k: 'sfx', id: 'bonk', x: 145, y: -30 }],
      }),
    );
    expect(inspectBinaryServerFrameForP2p(f3)).toEqual({
      kind: 'reliable_snapshot',
      wireSeq: 3,
    });

    // 4. Platform changed -> reliable_snapshot (wireSeq=4)
    const f4 = encoder.encode(
      makeSnapshot({
        tick: 103,
        roundTick: 48,
        arena: {
          ...makeSnapshot().snapshot.arena,
          platforms: [makePlatform({ x: -380, vx: 20 })],
        },
      }),
    );
    expect(inspectBinaryServerFrameForP2p(f4)).toEqual({
      kind: 'reliable_snapshot',
      wireSeq: 4,
    });

    // 5. Prop changed -> reliable_snapshot (wireSeq=5)
    const f5 = encoder.encode(
      makeSnapshot({
        tick: 104,
        roundTick: 49,
        arena: {
          ...makeSnapshot().snapshot.arena,
          platforms: [makePlatform({ x: -380, vx: 20 })],
          props: [makeProp({ hp: 15 })],
        },
      }),
    );
    expect(inspectBinaryServerFrameForP2p(f5)).toEqual({
      kind: 'reliable_snapshot',
      wireSeq: 5,
    });

    // 6. New player static slot definition (PLAYER_TAG_DEFINE) -> reliable_snapshot (wireSeq=6)
    const f6 = encoder.encode(
      makeSnapshot({
        tick: 105,
        roundTick: 50,
        arena: {
          ...makeSnapshot().snapshot.arena,
          platforms: [makePlatform({ x: -380, vx: 20 })],
          props: [makeProp({ hp: 15 })],
        },
        players: [
          makePlayer(),
          makePlayer({ id: 'p2', name: 'Volt', isHost: false, fighterId: 'voltbean' }),
        ],
      }),
    );
    expect(inspectBinaryServerFrameForP2p(f6)).toEqual({
      kind: 'reliable_snapshot',
      wireSeq: 6,
    });

    // 7. Next PvP tick with both players already cached -> unreliable_delta (wireSeq=7)
    const f7 = encoder.encode(
      makeSnapshot({
        tick: 106,
        roundTick: 51,
        arena: {
          ...makeSnapshot().snapshot.arena,
          platforms: [makePlatform({ x: -380, vx: 20 })],
          props: [makeProp({ hp: 15 })],
        },
        players: [
          makePlayer({ x: 160 }),
          makePlayer({ id: 'p2', name: 'Volt', isHost: false, fighterId: 'voltbean', x: -120 }),
        ],
      }),
    );
    expect(inspectBinaryServerFrameForP2p(f7)).toEqual({
      kind: 'unreliable_delta',
      wireSeq: 7,
    });

    // 8. Arena events present -> reliable_snapshot (wireSeq=8)
    const f8 = encoder.encode(
      makeSnapshot({
        tick: 107,
        roundTick: 52,
        arena: {
          ...makeSnapshot().snapshot.arena,
          platforms: [makePlatform({ x: -380, vx: 20 })],
          props: [makeProp({ hp: 15 })],
        },
        players: [
          makePlayer({ x: 160 }),
          makePlayer({ id: 'p2', name: 'Volt', isHost: false, fighterId: 'voltbean', x: -120 }),
        ],
        arenaEvents: [
          { id: 'ev_1', kind: 'meteor_shower', phase: 'active', progress: 0.4, timeLeftSec: 6 },
        ],
      }),
    );
    expect(inspectBinaryServerFrameForP2p(f8)).toEqual({
      kind: 'reliable_snapshot',
      wireSeq: 8,
    });

    // 9. PvE state updated -> reliable_snapshot (wireSeq=9); unchanged PvE -> unreliable_delta (wireSeq=10)
    const pveState = makePveState();
    const f9 = encoder.encode(
      makeSnapshot({
        tick: 108,
        roundTick: 53,
        arena: {
          ...makeSnapshot().snapshot.arena,
          platforms: [makePlatform({ x: -380, vx: 20 })],
          props: [makeProp({ hp: 15 })],
        },
        players: [makePlayer({ x: 165 })],
        pveState,
      }),
    );
    expect(inspectBinaryServerFrameForP2p(f9)).toEqual({
      kind: 'reliable_snapshot',
      wireSeq: 9,
    });

    const f10 = encoder.encode(
      makeSnapshot({
        tick: 109,
        roundTick: 54,
        arena: {
          ...makeSnapshot().snapshot.arena,
          platforms: [makePlatform({ x: -380, vx: 20 })],
          props: [makeProp({ hp: 15 })],
        },
        players: [makePlayer({ x: 170 })],
        pveState,
      }),
    );
    expect(inspectBinaryServerFrameForP2p(f10)).toEqual({
      kind: 'unreliable_delta',
      wireSeq: 10,
    });
  });

  it('returns invalid cleanly for empty, truncated, trailing-garbage, or malformed binary frames', () => {
    const encoder = new BinarySnapshotEncoder();
    const keyframe = encoder.encode(makeSnapshot());
    const delta = encoder.encode(makeSnapshot({ tick: 101 }));

    expect(inspectBinaryServerFrameForP2p(new Uint8Array(0))).toEqual({
      kind: 'invalid',
      wireSeq: 0,
    });
    expect(inspectBinaryServerFrameForP2p(new Uint8Array([0x11, 0, 0]))).toEqual({
      kind: 'invalid',
      wireSeq: 0,
    });
    expect(
      inspectBinaryServerFrameForP2p(new Uint8Array([BIN_V1_OP_SNAPSHOT_DELTA, 1, 0])),
    ).toEqual({ kind: 'invalid', wireSeq: 0 });

    // Every strict prefix truncation must classify as invalid
    for (let len = 1; len < delta.byteLength; len++) {
      expect(inspectBinaryServerFrameForP2p(delta.subarray(0, len))).toEqual({
        kind: 'invalid',
        wireSeq: 0,
      });
    }

    // Trailing garbage byte
    const withTrailing = new Uint8Array(delta.byteLength + 1);
    withTrailing.set(delta, 0);
    withTrailing[delta.byteLength] = 0x42;
    expect(inspectBinaryServerFrameForP2p(withTrailing)).toEqual({
      kind: 'invalid',
      wireSeq: 0,
    });

    // Reserved flag bit set on header flags byte (index 3 when wireSeq<128 & serverDropped<128)
    const badFlags = keyframe.slice();
    badFlags[3] = (badFlags[3] ?? 0) | 0x80;
    expect(inspectBinaryServerFrameForP2p(badFlags)).toEqual({
      kind: 'invalid',
      wireSeq: 0,
    });
  });
});

describe('Lockstep P2P server error codes', () => {
  it('registers P2P_ROOM_OFFLINE, P2P_SIGNALING_FAILED, P2P_ICE_FAILED, and HOST_CLOSED in SERVER_ERROR_CODES', () => {
    const p2pCodes = [
      'P2P_ROOM_OFFLINE',
      'P2P_SIGNALING_FAILED',
      'P2P_ICE_FAILED',
      'HOST_CLOSED',
    ] as const;

    for (const code of p2pCodes) {
      expect(SERVER_ERROR_CODES).toContain(code);
      expect(ServerErrorCodeSchema.safeParse(code).success).toBe(true);
      expect(
        ServerErrorMessageSchema.safeParse({
          type: 'ERROR',
          code,
          message: `Error: ${code}`,
        }).success,
      ).toBe(true);
    }
  });
});
