import type {
  AgentActResponse,
  AgentJoinResponse,
  AgentObservation,
  AgentPveActionResponse,
  AgentStatusResponse,
  AgentWaitResponse,
  AgentWishResponse,
} from '@monkeys-law/shared';

export function makeMockObservation(overrides: Partial<AgentObservation> = {}): AgentObservation {
  return {
    roomCode: 'K9X2',
    matchMode: 'standard',
    phase: 'ROUND_ACTIVE',
    round: 1,
    totalRounds: 3,
    tick: 120,
    phaseTimeLeftSec: 45,
    mySlot: 'P1',
    myRole: 'combatant',
    wakeReason: 'tactical_checkpoint',
    matchEnded: false,
    turnsRemaining: 44,
    arenaMechanics: {
      mapId: 'sky_citadel',
      gravityX: 0,
      gravityY: 980,
      frictionMult: 1,
      bumpBorder: false,
      suddenDeath: false,
      activeEvents: [],
      activeZoneKinds: [],
    },
    activeRules: [],
    combatants: [
      {
        slot: 'P1',
        team: 'heroes',
        fighterId: 'bramble',
        stocks: 3,
        damagePct: 12,
        x: 320,
        y: 400,
        grounded: true,
        ultimateReady: false,
        heldItem: null,
        currentStance: 'balanced',
      },
    ],
    availableActions: ['wait', 'set_directive', 'issue_maneuver', 'emit_callout'],
    ...overrides,
  };
}

export function makeMockJoinResponse(
  overrides: Partial<AgentJoinResponse> = {},
): AgentJoinResponse {
  const roomCode = overrides.roomCode ?? 'K9X2';
  return {
    roomCode,
    roomId: 'room-1',
    sessionToken: 'tok_super_secret_arena_token_987654',
    playerId: 'player-1',
    slot: 'P1',
    role: 'combatant',
    controlMode: 'hybrid',
    turnsRemaining: 45,
    spectatorUrl: {
      web: `http://127.0.0.1:3001/room/${roomCode}?spectate=1`,
      desktop: `monkeyslaw://game/room/${roomCode}?spectate=1&server=http%3A%2F%2F127.0.0.1%3A3001`,
    },
    observation: makeMockObservation({ roomCode }),
    ...overrides,
  };
}

export function makeMockWaitResponse(
  overrides: Partial<AgentWaitResponse> = {},
): AgentWaitResponse {
  return {
    observation: makeMockObservation(),
    turnsRemaining: 44,
    matchEnded: false,
    ...overrides,
  };
}

export function makeMockActResponse(overrides: Partial<AgentActResponse> = {}): AgentActResponse {
  return {
    ok: true,
    appliedDirective: {
      stance: 'rushdown',
      focusTargetSlot: 'P2',
      preferredRangePx: 120,
      aggression: 0.85,
      reserveUltimate: false,
      updatedAtTick: 121,
    },
    maneuverAccepted: true,
    calloutEmitted: true,
    tick: 121,
    ...overrides,
  };
}

export function makeMockWishResponse(
  overrides: Partial<AgentWishResponse> = {},
): AgentWishResponse {
  return {
    ok: true,
    wishAccepted: true,
    voteEvictAccepted: true,
    phase: 'WISH_PHASE',
    ...overrides,
  };
}

export function makeMockPveResponse(
  overrides: Partial<AgentPveActionResponse> = {},
): AgentPveActionResponse {
  return {
    ok: true,
    actionKind: 'spawn_pack',
    ...overrides,
  };
}

export function makeMockStatusResponse(
  overrides: Partial<AgentStatusResponse> = {},
): AgentStatusResponse {
  return {
    observation: makeMockObservation(),
    scores: [{ slot: 'P1', score: 2, stocks: 3 }],
    turnsRemaining: 44,
    matchEnded: false,
    ...overrides,
  };
}
