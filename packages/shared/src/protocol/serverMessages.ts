import { z } from 'zod';
import { TacticalStanceSchema } from '../agent/directives.js';
import {
  AgentControlModeSchema,
  MAX_SPECTATOR_SEATS,
  ParticipantRoleSchema,
  RoomSeatSummarySchema,
} from '../agent/roles.js';
import { MAIN_CHAPTER_IDS } from '../campaign/types.js';
import {
  MAX_PLAYERS,
  MAX_TOTAL_ROUNDS,
  MIN_TOTAL_ROUNDS,
  PLAYER_NAME_MAX_LEN,
} from '../constants/combat.js';
import { MAX_ACTIVE_RULES } from '../constants/modLimits.js';
import { FighterIdSchema } from '../fighters.js';
import { ActiveRuleSlotSchema, DeckPreviewSchema, MatchAwardSchema } from '../rules.js';
import { SKETCH_MAX_ROOM_DEFINITIONS, SketchVectorDefSchema } from '../sketch/types.js';
import { WireEncodingSchema } from './clientMessages.js';
import {
  GamePhaseSchema,
  LlmStatusSummarySchema,
  PlayerLifecycleSchema,
  RoomConfigSchema,
} from './common.js';
import { PackedPveStateSchema } from './pve.js';
import { ServerSnapshotSchema } from './snapshot.js';

// ---------------------------------------------------------------------------
// Room State & Wish Progress Payloads
// ---------------------------------------------------------------------------

export const RoomPlayerSummarySchema = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().min(1).max(PLAYER_NAME_MAX_LEN),
    color: z.string().min(4).max(16),
    fighterId: FighterIdSchema,
    isBot: z.boolean(),
    isHost: z.boolean(),
    connected: z.boolean(),
    score: z.number().int().nonnegative(),
    lifecycle: PlayerLifecycleSchema,
    participantRole: ParticipantRoleSchema.optional(),
    controlMode: AgentControlModeSchema.optional(),
    isAgent: z.boolean().optional(),
    slotLabel: z.string().min(1).max(16).optional(),
    currentStance: TacticalStanceSchema.optional(),
  })
  .strict();

export type RoomPlayerSummary = z.infer<typeof RoomPlayerSummarySchema>;

/** Alias exports for Lobby / Scoreboard consumers. */
export const LobbyPlayerSchema = RoomPlayerSummarySchema;
export type LobbyPlayer = RoomPlayerSummary;
export const PlayerScoreSummarySchema = RoomPlayerSummarySchema;
export type PlayerScoreSummary = RoomPlayerSummary;

export const WISH_SLOT_STATES = ['pending', 'compiling', 'ready', 'skipped'] as const;
export type WishSlotState = (typeof WISH_SLOT_STATES)[number];
export const WishSlotStateSchema = z.enum(WISH_SLOT_STATES);

export const WishSlotStatusSchema = z
  .object({
    playerId: z.string().min(1).max(64),
    playerName: z.string().min(1).max(PLAYER_NAME_MAX_LEN),
    isBot: z.boolean(),
    submitted: z.boolean(),
    status: WishSlotStateSchema,
  })
  .strict();

export type WishSlotStatus = z.infer<typeof WishSlotStatusSchema>;

export const RoundSummarySchema = z
  .object({
    round: z.number().int().positive(),
    winnerIds: z.array(z.string().min(1).max(64)),
    scoreDeltas: z.record(z.string(), z.number().int()),
    koCounts: z.record(z.string(), z.number().int().nonnegative()).optional(),
  })
  .strict();

export type RoundSummary = z.infer<typeof RoundSummarySchema>;

export const RoomStatePayloadSchema = z
  .object({
    roomCode: z.string().min(1).max(16),
    roomId: z.string().min(1).max(64),
    matchId: z.string().min(1).max(64),
    phase: GamePhaseSchema,
    phaseTimeLeftSec: z.number().finite().nonnegative(),
    round: z.number().int().nonnegative(),
    totalRounds: z
      .number()
      .int()
      .min(MIN_TOTAL_ROUNDS)
      .max(Math.max(MAX_TOTAL_ROUNDS, MAIN_CHAPTER_IDS.length)),
    hostPlayerId: z.string().min(1).max(64).nullable(),
    config: RoomConfigSchema,
    players: z.array(RoomPlayerSummarySchema).max(MAX_PLAYERS),
    activeRules: z.array(ActiveRuleSlotSchema).max(MAX_ACTIVE_RULES),
    wishSlots: z.array(WishSlotStatusSchema),
    llmStatus: LlmStatusSummarySchema,
    lastRoundSummary: RoundSummarySchema.optional(),
    awards: z.array(MatchAwardSchema).optional(),
    loadedDeck: DeckPreviewSchema.nullable().optional(),
    pveState: PackedPveStateSchema.optional(),
    sketches: z.array(SketchVectorDefSchema).max(SKETCH_MAX_ROOM_DEFINITIONS).optional(),
    spectators: z.array(RoomSeatSummarySchema).max(MAX_SPECTATOR_SEATS).optional(),
    dmSeat: RoomSeatSummarySchema.nullable().optional(),
  })
  .strict();

export type RoomStatePayload = z.infer<typeof RoomStatePayloadSchema>;

// ---------------------------------------------------------------------------
// Server -> Client WebSocket Messages
// ---------------------------------------------------------------------------

export const SERVER_ERROR_CODES = [
  'INVALID_MESSAGE',
  'ROOM_NOT_FOUND',
  'ROOM_FULL',
  'ROOM_LIMIT_REACHED',
  'UNAUTHORIZED',
  'INVALID_PHASE',
  'NOT_A_WISHER',
  'WISH_ALREADY_SUBMITTED',
  'DECK_NOT_FOUND',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'DM_SEAT_TAKEN',
  'INVALID_ROLE_FOR_MODE',
  'AGENT_TURN_LIMIT_REACHED',
  'WAIT_CONFLICT',
  'SPECTATOR_ACTION_FORBIDDEN',
  'P2P_ROOM_OFFLINE',
  'P2P_SIGNALING_FAILED',
  'P2P_ICE_FAILED',
  'HOST_CLOSED',
] as const;

export type ServerErrorCode = (typeof SERVER_ERROR_CODES)[number];
export const ServerErrorCodeSchema = z.enum(SERVER_ERROR_CODES);

export const WelcomeMessageSchema = z
  .object({
    type: z.literal('WELCOME'),
    playerId: z.string().min(1).max(64),
    reconnectToken: z.string().min(1).max(256),
    roomCode: z.string().min(1).max(16),
    roomId: z.string().min(1).max(64),
    isHost: z.boolean(),
    serverTimeMs: z.number().finite().nonnegative(),
    wireEncoding: WireEncodingSchema.optional(),
  })
  .strict();

export const RoomStateMessageSchema = z
  .object({
    type: z.literal('ROOM_STATE'),
    state: RoomStatePayloadSchema,
  })
  .strict();

export const SnapshotMessageSchema = z
  .object({
    type: z.literal('SNAPSHOT'),
    snapshot: ServerSnapshotSchema,
  })
  .strict();

export const RuleRevealMessageSchema = z
  .object({
    type: z.literal('RULE_REVEAL'),
    round: z.number().int().positive(),
    cards: z.array(ActiveRuleSlotSchema).max(MAX_ACTIVE_RULES),
    evictedRuleIds: z.array(z.string().min(1).max(64)),
  })
  .strict();

export const RULE_EVICT_REASONS = ['slot_limit', 'circuit_breaker', 'round_reset'] as const;
export type RuleEvictReason = (typeof RULE_EVICT_REASONS)[number];
export const RuleEvictReasonSchema = z.enum(RULE_EVICT_REASONS);

export const RuleEvictedMessageSchema = z
  .object({
    type: z.literal('RULE_EVICTED'),
    ruleId: z.string().min(1).max(64),
    slotIndex: z
      .number()
      .int()
      .min(0)
      .max(MAX_ACTIVE_RULES - 1),
    reason: RuleEvictReasonSchema,
    title: z.string().min(1).max(64),
    titleZh: z.string().min(1).max(64).optional(),
    monkeyPawNote: z.string().max(140).optional(),
    monkeyPawNoteZh: z.string().max(140).optional(),
  })
  .strict();

export const LlmStatusMessageSchema = z
  .object({
    type: z.literal('LLM_STATUS'),
    llmStatus: LlmStatusSummarySchema,
    notice: z.string().max(160).optional(),
  })
  .strict();

export const WishProgressMessageSchema = z
  .object({
    type: z.literal('WISH_PROGRESS'),
    wishEpoch: z.string().min(1).max(128),
    slots: z.array(WishSlotStatusSchema),
  })
  .strict();

export const ServerErrorMessageSchema = z
  .object({
    type: z.literal('ERROR'),
    code: ServerErrorCodeSchema,
    message: z.string().min(1).max(256),
  })
  .strict();

export const PongMessageSchema = z
  .object({
    type: z.literal('PONG'),
    clientTimeMs: z.number().finite().nonnegative(),
    serverTimeMs: z.number().finite().nonnegative(),
  })
  .strict();

export const SketchDefinedMessageSchema = z
  .object({
    type: z.literal('SKETCH_DEFINED'),
    sketch: SketchVectorDefSchema,
    peelX: z.number().finite().optional(),
    peelY: z.number().finite().optional(),
  })
  .strict();

export const ServerMessageSchema = z.discriminatedUnion('type', [
  WelcomeMessageSchema,
  RoomStateMessageSchema,
  SnapshotMessageSchema,
  RuleRevealMessageSchema,
  RuleEvictedMessageSchema,
  LlmStatusMessageSchema,
  WishProgressMessageSchema,
  ServerErrorMessageSchema,
  PongMessageSchema,
  SketchDefinedMessageSchema,
]);

export type WelcomeMessage = z.infer<typeof WelcomeMessageSchema>;
export type RoomStateMessage = z.infer<typeof RoomStateMessageSchema>;
export type SnapshotMessage = z.infer<typeof SnapshotMessageSchema>;
export type RuleRevealMessage = z.infer<typeof RuleRevealMessageSchema>;
export type RuleEvictedMessage = z.infer<typeof RuleEvictedMessageSchema>;
export type LlmStatusMessage = z.infer<typeof LlmStatusMessageSchema>;
export type WishProgressMessage = z.infer<typeof WishProgressMessageSchema>;
export type ServerErrorMessage = z.infer<typeof ServerErrorMessageSchema>;
export type PongMessage = z.infer<typeof PongMessageSchema>;
export type SketchDefinedMessage = z.infer<typeof SketchDefinedMessageSchema>;
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
