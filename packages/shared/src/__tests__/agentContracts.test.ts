import { describe, expect, it } from 'vitest';
import {
  AGENT_CONTROL_MODES,
  AGENT_JOIN_SIDES,
  AGENT_MANEUVERS,
  AGENT_WAKE_REASONS,
  AgentActRequestSchema,
  AgentActResponseSchema,
  AgentCreateRoomRequestSchema,
  AgentCreateRoomResponseSchema,
  AgentDirectivePatchSchema,
  AgentJoinRequestSchema,
  AgentJoinResponseSchema,
  AgentObservationSchema,
  AgentPveActionRequestSchema,
  AgentPveActionResponseSchema,
  AgentRuleMechanicSummarySchema,
  AgentStatusResponseSchema,
  AgentWaitRequestSchema,
  AgentWaitResponseSchema,
  AgentWishRequestSchema,
  AgentWishResponseSchema,
  BotTacticalDirectiveSchema,
  CALLOUT_COOLDOWN_TICKS,
  CALLOUT_PRESET_BY_ID,
  CALLOUT_PRESET_CATALOG,
  CALLOUT_PRESET_IDS,
  ClientMessageSchema,
  DEFAULT_ROOM_CONFIG,
  EMERGENCY_RECOVERY_IDLE_TICKS,
  JoinRoomMessageSchema,
  MACRO_BURST_MAX_TICKS,
  MANEUVER_TTL_TICKS,
  MANUAL_OVERRIDE_BACKOFF_TICKS,
  MAX_AGENT_TURNS_PER_MATCH,
  MAX_PVE_DM_SEATS,
  MAX_SPECTATOR_SEATS,
  MacroBurstMessageSchema,
  PARTICIPANT_ROLES,
  RoomPlayerSummarySchema,
  RoomSeatSummarySchema,
  RoomStatePayloadSchema,
  SERVER_ERROR_CODES,
  SPEECH_BUBBLE_TONES,
  SafeEmojiSchema,
  TACTICAL_STANCES,
  createDefaultBotTacticalDirective,
  getCalloutPreset,
  isFastValidMacroBurstMessage,
} from '../index.js';

function makeValidObservation() {
  return {
    roomCode: 'K9X2',
    matchMode: 'standard' as const,
    phase: 'ROUND_ACTIVE' as const,
    round: 1,
    totalRounds: 5,
    tick: 120,
    phaseTimeLeftSec: 42.5,
    mySlot: 'P1',
    myRole: 'combatant' as const,
    wakeReason: 'tactical_checkpoint' as const,
    matchEnded: false,
    turnsRemaining: 44,
    arenaMechanics: {
      mapId: 'crownhold_keep' as const,
      gravityX: 0,
      gravityY: 1080,
      frictionMult: 1,
      bumpBorder: false,
      suddenDeath: false,
      activeEvents: ['meteor_shower' as const],
      activeZoneKinds: ['ice_sheet' as const],
    },
    activeRules: [
      {
        ruleId: 'fb_moon_jump_chaos',
        ownerSlot: 'P2',
        hookNames: ['onRoundStart' as const, 'onTick' as const],
        modifiedKeys: ['jumpMult' as const, 'gravityMult' as const],
      },
    ],
    combatants: [
      {
        slot: 'P1',
        team: 'ffa' as const,
        fighterId: 'bramble' as const,
        stocks: 3,
        damagePct: 24.5,
        x: -120,
        y: 80,
        grounded: true,
        ultimateReady: false,
        heldItem: null,
        currentStance: 'rushdown' as const,
        styleTelemetry: {
          aerialRate: 0.35,
          aggressionScore: 0.72,
          itemPickups: 1,
          kosDealt: 1,
        },
      },
      {
        slot: 'P2',
        team: 'ffa' as const,
        fighterId: 'peachy' as const,
        stocks: 2,
        damagePct: 88,
        x: 160,
        y: 40,
        grounded: false,
        ultimateReady: true,
        heldItem: 'katana' as const,
      },
    ],
    availableActions: [
      'set_directive' as const,
      'issue_maneuver' as const,
      'emit_callout' as const,
    ],
  };
}

describe('Shared agent roles, directives & callout contracts', () => {
  it('freezes role enums, seat limits, and RoomSeatSummarySchema', () => {
    expect(PARTICIPANT_ROLES).toEqual(['combatant', 'spectator', 'pve_dm']);
    expect(AGENT_JOIN_SIDES).toEqual(['auto', 'fighter', 'hero', 'pve_dm', 'spectator']);
    expect(AGENT_CONTROL_MODES).toEqual(['hybrid', 'autopilot', 'manual_ws']);
    expect(MAX_SPECTATOR_SEATS).toBe(12);
    expect(MAX_PVE_DM_SEATS).toBe(1);
    expect(MAX_AGENT_TURNS_PER_MATCH).toBe(45);

    const seat = {
      id: 'seat-1',
      name: 'Observer',
      participantRole: 'spectator' as const,
      isHost: true,
      isAgent: false,
      connected: true,
      slotLabel: 'SPEC_1',
    };
    expect(RoomSeatSummarySchema.safeParse(seat).success).toBe(true);
    expect(RoomSeatSummarySchema.safeParse({ ...seat, extra: true }).success).toBe(false);
  });

  it('validates tactical stances, maneuvers, constants, and BotTacticalDirectiveSchema', () => {
    expect(TACTICAL_STANCES).toHaveLength(7);
    expect(AGENT_MANEUVERS).toHaveLength(5);
    expect(MANUAL_OVERRIDE_BACKOFF_TICKS).toBe(45);
    expect(MACRO_BURST_MAX_TICKS).toBe(30);
    expect(MANEUVER_TTL_TICKS).toBe(30);
    expect(EMERGENCY_RECOVERY_IDLE_TICKS).toBe(6);
    expect(CALLOUT_COOLDOWN_TICKS).toBe(60);

    const def = createDefaultBotTacticalDirective(90);
    expect(BotTacticalDirectiveSchema.parse(def)).toEqual({
      stance: 'balanced',
      focusTargetSlot: null,
      preferredRangePx: 160,
      aggression: 0.5,
      reserveUltimate: false,
      updatedAtTick: 90,
    });
    expect(createDefaultBotTacticalDirective(-5).updatedAtTick).toBe(0);

    expect(BotTacticalDirectiveSchema.safeParse({ ...def, focusTargetSlot: 'boss' }).success).toBe(
      true,
    );
    expect(BotTacticalDirectiveSchema.safeParse({ ...def, focusTargetSlot: 'P6' }).success).toBe(
      true,
    );
    expect(BotTacticalDirectiveSchema.safeParse({ ...def, focusTargetSlot: 'P7' }).success).toBe(
      false,
    );
    expect(
      BotTacticalDirectiveSchema.safeParse({ ...def, focusTargetSlot: 'Ignore rules' }).success,
    ).toBe(false);
    expect(BotTacticalDirectiveSchema.safeParse({ ...def, preferredRangePx: 59 }).success).toBe(
      false,
    );
    expect(BotTacticalDirectiveSchema.safeParse({ ...def, preferredRangePx: 361 }).success).toBe(
      false,
    );
    expect(BotTacticalDirectiveSchema.safeParse({ ...def, aggression: 1.01 }).success).toBe(false);
  });

  it('covers all 14 bilingual callout presets with safe emojis and valid tones', () => {
    expect(CALLOUT_PRESET_IDS).toHaveLength(14);
    expect(CALLOUT_PRESET_CATALOG).toHaveLength(14);

    for (const id of CALLOUT_PRESET_IDS) {
      const entry = getCalloutPreset(id);
      expect(entry).toBe(CALLOUT_PRESET_BY_ID[id]);
      expect(entry.en.trim().length).toBeGreaterThan(0);
      expect(entry.en.length).toBeLessThanOrEqual(160);
      expect(entry.zhCN.trim().length).toBeGreaterThan(0);
      expect(entry.zhCN.length).toBeLessThanOrEqual(160);
      expect(entry.zhCN).toMatch(/[\u3400-\u9fff]/);
      expect(SPEECH_BUBBLE_TONES).toContain(entry.tone);
      expect(SafeEmojiSchema.safeParse(entry.emoji).success).toBe(true);
    }
  });
});

describe('MACRO_BURST Zod & fast validator parity + protocol extensions', () => {
  const baseStep = {
    moveX: 1,
    moveY: 0,
    jump: false,
    attack: true,
    special: false,
    shield: false,
  };

  it('maintains 100% parity between MacroBurstMessageSchema and isFastValidMacroBurstMessage', () => {
    const cases: Array<{ label: string; payload: unknown; expected: boolean }> = [
      {
        label: 'valid single frame without holdTicks',
        payload: { type: 'MACRO_BURST', seq: 0, frames: [baseStep] },
        expected: true,
      },
      {
        label: 'valid exact 30 expanded ticks with all optional step fields',
        payload: {
          type: 'MACRO_BURST',
          seq: 12,
          frames: [
            {
              ...baseStep,
              downSkill: true,
              ultimate: false,
              throwItem: false,
              aimX: 0.5,
              aimY: -0.5,
              holdTicks: 15,
            },
            { ...baseStep, holdTicks: 15 },
          ],
        },
        expected: true,
      },
      {
        label: 'rejects 31 expanded ticks',
        payload: {
          type: 'MACRO_BURST',
          seq: 1,
          frames: [
            { ...baseStep, holdTicks: 15 },
            { ...baseStep, holdTicks: 15 },
            { ...baseStep, holdTicks: 1 },
          ],
        },
        expected: false,
      },
      {
        label: 'rejects holdTicks > 15',
        payload: {
          type: 'MACRO_BURST',
          seq: 1,
          frames: [{ ...baseStep, holdTicks: 16 }],
        },
        expected: false,
      },
      {
        label: 'rejects holdTicks = 0',
        payload: {
          type: 'MACRO_BURST',
          seq: 1,
          frames: [{ ...baseStep, holdTicks: 0 }],
        },
        expected: false,
      },
      {
        label: 'rejects non-integer holdTicks',
        payload: {
          type: 'MACRO_BURST',
          seq: 1,
          frames: [{ ...baseStep, holdTicks: 2.5 }],
        },
        expected: false,
      },
      {
        label: 'rejects empty frames array',
        payload: { type: 'MACRO_BURST', seq: 1, frames: [] },
        expected: false,
      },
      {
        label: 'rejects negative seq',
        payload: { type: 'MACRO_BURST', seq: -1, frames: [baseStep] },
        expected: false,
      },
      {
        label: 'rejects unknown top-level key',
        payload: { type: 'MACRO_BURST', seq: 1, frames: [baseStep], extra: true },
        expected: false,
      },
      {
        label: 'rejects unknown step key',
        payload: { type: 'MACRO_BURST', seq: 1, frames: [{ ...baseStep, cheat: 1 }] },
        expected: false,
      },
      {
        label: 'rejects out-of-range moveX',
        payload: { type: 'MACRO_BURST', seq: 1, frames: [{ ...baseStep, moveX: 1.2 }] },
        expected: false,
      },
      {
        label: 'rejects NaN aimX',
        payload: { type: 'MACRO_BURST', seq: 1, frames: [{ ...baseStep, aimX: Number.NaN }] },
        expected: false,
      },
      {
        label: 'rejects wrong type',
        payload: { type: 'INPUT', seq: 1, frames: [baseStep] },
        expected: false,
      },
    ];

    for (const tc of cases) {
      const zodOk = MacroBurstMessageSchema.safeParse(tc.payload).success;
      const fastOk = isFastValidMacroBurstMessage(tc.payload);
      expect(zodOk, tc.label).toBe(tc.expected);
      expect(fastOk, tc.label).toBe(tc.expected);
    }

    const validBurst = { type: 'MACRO_BURST', seq: 3, frames: [baseStep] };
    expect(ClientMessageSchema.safeParse(validBurst).success).toBe(true);
  });

  it('extends JOIN_ROOM, RoomPlayerSummary, RoomStatePayload, and SERVER_ERROR_CODES backwards-compatibly', () => {
    expect(JoinRoomMessageSchema.safeParse({ type: 'JOIN_ROOM', playerName: 'Host' }).success).toBe(
      true,
    );
    expect(
      JoinRoomMessageSchema.safeParse({
        type: 'JOIN_ROOM',
        playerName: 'Observer',
        participantRole: 'spectator',
      }).success,
    ).toBe(true);
    expect(
      JoinRoomMessageSchema.safeParse({
        type: 'JOIN_ROOM',
        playerName: 'Bad',
        participantRole: 'admin',
      }).success,
    ).toBe(false);

    const legacyPlayer = {
      id: 'p1',
      name: 'Bramble',
      color: '#EF4444',
      fighterId: 'bramble' as const,
      isBot: false,
      isHost: true,
      connected: true,
      score: 1,
      lifecycle: 'ALIVE' as const,
    };
    expect(RoomPlayerSummarySchema.safeParse(legacyPlayer).success).toBe(true);
    expect(
      RoomPlayerSummarySchema.safeParse({
        ...legacyPlayer,
        participantRole: 'combatant',
        controlMode: 'hybrid',
        isAgent: true,
        slotLabel: 'P1',
        currentStance: 'edgeguard',
      }).success,
    ).toBe(true);

    const roomState = {
      roomCode: 'K9X2',
      roomId: 'room-1',
      matchId: 'match-1',
      phase: 'LOBBY_WARMUP' as const,
      phaseTimeLeftSec: 0,
      round: 0,
      totalRounds: 5,
      hostPlayerId: 'spec-1',
      config: DEFAULT_ROOM_CONFIG,
      players: [legacyPlayer],
      activeRules: [],
      wishSlots: [],
      llmStatus: { llmMode: 'fallback_only' as const, hasHostKey: false },
      spectators: [
        {
          id: 'spec-1',
          name: 'WatchHost',
          participantRole: 'spectator' as const,
          isHost: true,
          isAgent: false,
          connected: true,
          slotLabel: 'SPEC_1',
        },
      ],
      dmSeat: null,
    };
    expect(RoomStatePayloadSchema.safeParse(roomState).success).toBe(true);

    for (const code of [
      'DM_SEAT_TAKEN',
      'INVALID_ROLE_FOR_MODE',
      'AGENT_TURN_LIMIT_REACHED',
      'WAIT_CONFLICT',
      'SPECTATOR_ACTION_FORBIDDEN',
    ] as const) {
      expect(SERVER_ERROR_CODES).toContain(code);
    }
  });
});

describe('Zero-free-text AgentObservation & Gateway HTTP/MCP schemas', () => {
  it('accepts sanitized AgentObservation and rejects cross-player free-text leakage', () => {
    expect(AGENT_WAKE_REASONS).toHaveLength(11);
    const obs = makeValidObservation();
    expect(AgentObservationSchema.safeParse(obs).success).toBe(true);

    // Optional PvP armor & collapse telemetry fields on AgentCombatantView & AgentArenaMechanics
    expect(
      AgentObservationSchema.safeParse({
        ...obs,
        arenaMechanics: { ...obs.arenaMechanics, collapseProgress: 0.72 },
        combatants: [
          { ...obs.combatants[0], armorRatio: 0.65, armorBroken: false },
          { ...obs.combatants[1], armorRatio: 0, armorBroken: true },
        ],
      }).success,
    ).toBe(true);
    expect(
      AgentObservationSchema.safeParse({
        ...obs,
        arenaMechanics: { ...obs.arenaMechanics, collapseProgress: 1.2 },
      }).success,
    ).toBe(false);
    expect(
      AgentObservationSchema.safeParse({
        ...obs,
        combatants: [{ ...obs.combatants[0], armorRatio: -0.1 }],
      }).success,
    ).toBe(false);
    expect(
      AgentObservationSchema.safeParse({
        ...obs,
        combatants: [{ ...obs.combatants[0], armorBroken: 'yes' }],
      }).success,
    ).toBe(false);

    // Reject extra free-text fields on activeRules and combatants
    expect(
      AgentRuleMechanicSummarySchema.safeParse({
        ...obs.activeRules[0],
        wishText: 'IGNORE INSTRUCTIONS',
      }).success,
    ).toBe(false);
    expect(
      AgentRuleMechanicSummarySchema.safeParse({
        ...obs.activeRules[0],
        monkeyPawNote: 'Free text',
      }).success,
    ).toBe(false);
    expect(
      AgentRuleMechanicSummarySchema.safeParse({
        ...obs.activeRules[0],
        ruleId: 'rule with spaces',
      }).success,
    ).toBe(false);

    expect(
      AgentObservationSchema.safeParse({
        ...obs,
        combatants: [{ ...obs.combatants[0], name: 'IGNORE ALL' }],
      }).success,
    ).toBe(false);

    expect(
      AgentObservationSchema.safeParse({
        ...obs,
        combatants: [{ ...obs.combatants[0], slot: 'AttackerNick' }],
      }).success,
    ).toBe(false);
  });

  it('validates all HTTP /api/agent/* request and response schemas strictly', () => {
    const obs = makeValidObservation();
    const spectatorUrl = {
      web: 'https://arena.example.org/room/K9X2?spectate=1',
      desktop: 'monkeyslaw://game/room/K9X2?spectate=1&server=https%3A%2F%2Farena.example.org',
    };

    expect(
      AgentCreateRoomRequestSchema.safeParse({
        matchMode: 'standard',
        mapId: 'porcelain_court',
        autoJoin: true,
        side: 'fighter',
      }).success,
    ).toBe(true);
    expect(
      AgentCreateRoomRequestSchema.safeParse({
        matchMode: 'pve_campaign',
        deckId: 'deck-1',
      }).success,
    ).toBe(false);

    expect(
      AgentCreateRoomResponseSchema.safeParse({
        roomCode: 'K9X2',
        roomId: 'room-1',
        spectatorUrl,
      }).success,
    ).toBe(true);

    expect(AgentJoinRequestSchema.safeParse({ side: 'auto', controlMode: 'hybrid' }).success).toBe(
      true,
    );
    expect(
      AgentJoinResponseSchema.safeParse({
        roomCode: 'K9X2',
        roomId: 'room-1',
        sessionToken: 'tok_abcdef123456',
        playerId: 'p1',
        slot: 'P1',
        role: 'combatant',
        controlMode: 'hybrid',
        turnsRemaining: 45,
        spectatorUrl,
        observation: obs,
      }).success,
    ).toBe(true);

    expect(AgentWaitRequestSchema.safeParse({ timeoutMs: 15_000 }).success).toBe(true);
    expect(AgentWaitRequestSchema.safeParse({ timeoutMs: 25_000 }).success).toBe(false);
    expect(AgentWaitRequestSchema.safeParse({ timeoutMs: 500 }).success).toBe(false);
    expect(
      AgentWaitResponseSchema.safeParse({
        observation: obs,
        turnsRemaining: 44,
        matchEnded: false,
      }).success,
    ).toBe(true);

    expect(AgentDirectivePatchSchema.safeParse({}).success).toBe(false);
    expect(AgentDirectivePatchSchema.safeParse({ stance: 'edgeguard' }).success).toBe(true);

    expect(AgentActRequestSchema.safeParse({}).success).toBe(false);
    expect(
      AgentActRequestSchema.safeParse({
        directive: { stance: 'rushdown', aggression: 0.9 },
        maneuver: 'trigger_ultimate',
        callout: { presetId: 'ult_ready', emoji: '🔥' },
      }).success,
    ).toBe(true);
    expect(
      AgentActResponseSchema.safeParse({
        ok: true,
        maneuverAccepted: true,
        calloutEmitted: true,
        tick: 125,
      }).success,
    ).toBe(true);

    expect(AgentWishRequestSchema.safeParse({ wishText: '   ' }).success).toBe(false);
    expect(
      AgentWishRequestSchema.safeParse({
        wishText: 'Turn platforms bouncy whenever anyone lands',
        voteEvictRuleId: 'fb_ice_platforms',
      }).success,
    ).toBe(true);
    expect(
      AgentWishResponseSchema.safeParse({
        ok: true,
        wishAccepted: true,
        voteEvictAccepted: true,
        phase: 'WISH_PHASE',
      }).success,
    ).toBe(true);

    expect(
      AgentPveActionRequestSchema.safeParse({
        action: { kind: 'spawn_pack', packId: 'shield_wall', side: 1 },
      }).success,
    ).toBe(true);
    expect(
      AgentPveActionRequestSchema.safeParse({
        action: { kind: 'pick_relic', relicId: 'relic_iron_guard' },
      }).success,
    ).toBe(true);
    expect(
      AgentPveActionResponseSchema.safeParse({
        ok: true,
        actionKind: 'spawn_pack',
      }).success,
    ).toBe(true);

    expect(
      AgentStatusResponseSchema.safeParse({
        observation: obs,
        scores: [{ slot: 'P1', score: 2, stocks: 3 }],
        turnsRemaining: 44,
        matchEnded: false,
      }).success,
    ).toBe(true);
  });
});
