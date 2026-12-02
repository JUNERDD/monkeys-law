import { z } from 'zod';
import { CampaignMissionIdSchema } from '../campaign/types.js';
import {
  MAX_PLAYERS,
  MAX_PVE_HERO_STOCKS,
  MAX_ROUND_STOCKS,
  MAX_TOTAL_ROUNDS,
  MIN_COMBATANTS,
  MIN_ROUND_STOCKS,
  MIN_TOTAL_ROUNDS,
  PLAYER_NAME_MAX_LEN,
} from '../constants/combat.js';
import { WISH_WIRE_MAX_LEN } from '../constants/modLimits.js';
import { DifficultyLevelSchema } from '../difficulty.js';
import { FighterIdSchema } from '../fighters.js';
import { MapIdInputSchema } from '../maps/types.js';
import { GamePhaseSchema } from '../protocol/common.js';
import { MatchModeSchema, isPveMatchMode } from '../rules.js';
import { SketchCommitPayloadSchema } from '../sketch/types.js';
import {
  AgentManeuverSchema,
  BotTacticalDirectiveSchema,
  FocusTargetSlotSchema,
} from './directives.js';
import {
  AgentCalloutRequestSchema,
  AgentDirectivePatchSchema,
  AgentObservationSchema,
  type AgentDirectivePatch,
} from './protocol.js';
import { PveHeroAgentActionSchema } from './pveContext.js';
import { PveDmActionSchema } from './pveDm.js';
import {
  AgentControlModeSchema,
  AgentJoinSideSchema,
  AgentSlotSchema,
  MAX_AGENT_TURNS_PER_MATCH,
  ParticipantRoleSchema,
} from './roles.js';

export { AgentDirectivePatchSchema, type AgentDirectivePatch };

// ---------------------------------------------------------------------------
// Wait Broker Timeout Constants & Spectator Link Contract
// ---------------------------------------------------------------------------

export const AGENT_WAIT_MIN_TIMEOUT_MS = 1_000;
export const AGENT_WAIT_DEFAULT_TIMEOUT_MS = 15_000;
export const AGENT_WAIT_MAX_TIMEOUT_MS = 20_000;
export const AGENT_WAIT_CLIENT_TIMEOUT_MS = 25_000;

export const SpectatorUrlsSchema = z
  .object({
    web: z.string().min(1).max(512),
    desktop: z.string().min(1).max(512),
  })
  .strict();

export type SpectatorUrls = z.infer<typeof SpectatorUrlsSchema>;

// ---------------------------------------------------------------------------
// HTTP `/api/agent/*` & MCP `arena_*` Request / Response Schemas
// ---------------------------------------------------------------------------

export const AgentCreateRoomRequestSchema = z
  .object({
    matchMode: MatchModeSchema.optional(),
    mapId: MapIdInputSchema.optional(),
    stocks: z.number().int().min(MIN_ROUND_STOCKS).max(MAX_ROUND_STOCKS).optional(),
    totalRounds: z.number().int().min(MIN_TOTAL_ROUNDS).max(MAX_TOTAL_ROUNDS).optional(),
    difficulty: DifficultyLevelSchema.optional(),
    campaignMissionId: CampaignMissionIdSchema.optional(),
    deckId: z.string().min(1).max(64).optional(),
    autoFillBots: z.boolean().optional(),
    botFillCount: z.number().int().min(MIN_COMBATANTS).max(MAX_PLAYERS).optional(),
    duelSingleChapter: z.boolean().optional(),
    autoJoin: z.boolean().optional(),
    side: AgentJoinSideSchema.optional(),
    fighterId: FighterIdSchema.optional(),
    controlMode: AgentControlModeSchema.optional(),
    playerName: z.string().min(1).max(PLAYER_NAME_MAX_LEN).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.deckId !== undefined && val.matchMode !== undefined && isPveMatchMode(val.matchMode)) {
      ctx.addIssue({
        code: 'custom',
        path: ['deckId'],
        message: 'deckId cannot be combined with a PvE matchMode',
      });
    }
  });

export type AgentCreateRoomRequest = z.input<typeof AgentCreateRoomRequestSchema>;
export type ParsedAgentCreateRoomRequest = z.infer<typeof AgentCreateRoomRequestSchema>;

export const AgentCreateRoomResponseSchema = z
  .object({
    roomCode: z.string().min(1).max(16),
    roomId: z.string().min(1).max(64),
    spectatorUrl: SpectatorUrlsSchema,
    sessionToken: z.string().min(1).max(256).optional(),
    playerId: z.string().min(1).max(64).optional(),
    slot: AgentSlotSchema.optional(),
    role: ParticipantRoleSchema.optional(),
    controlMode: AgentControlModeSchema.optional(),
    turnsRemaining: z.number().int().min(0).max(MAX_AGENT_TURNS_PER_MATCH).optional(),
    observation: AgentObservationSchema.optional(),
  })
  .strict();

export type AgentCreateRoomResponse = z.infer<typeof AgentCreateRoomResponseSchema>;

export const AgentJoinRequestSchema = z
  .object({
    side: AgentJoinSideSchema.optional(),
    fighterId: FighterIdSchema.optional(),
    controlMode: AgentControlModeSchema.optional(),
    playerName: z.string().min(1).max(PLAYER_NAME_MAX_LEN).optional(),
    autoStart: z.boolean().optional(),
  })
  .strict();

export type AgentJoinRequest = z.infer<typeof AgentJoinRequestSchema>;

export const AgentJoinResponseSchema = z
  .object({
    roomCode: z.string().min(1).max(16),
    roomId: z.string().min(1).max(64),
    sessionToken: z.string().min(1).max(256),
    playerId: z.string().min(1).max(64),
    slot: AgentSlotSchema,
    role: ParticipantRoleSchema,
    controlMode: AgentControlModeSchema,
    turnsRemaining: z.number().int().min(0).max(MAX_AGENT_TURNS_PER_MATCH),
    spectatorUrl: SpectatorUrlsSchema,
    observation: AgentObservationSchema,
  })
  .strict();

export type AgentJoinResponse = z.infer<typeof AgentJoinResponseSchema>;

export const AgentWaitRequestSchema = z
  .object({
    timeoutMs: z
      .number()
      .int()
      .min(AGENT_WAIT_MIN_TIMEOUT_MS)
      .max(AGENT_WAIT_MAX_TIMEOUT_MS)
      .optional(),
    afterTick: z.number().int().nonnegative().optional(),
  })
  .strict();

export type AgentWaitRequest = z.infer<typeof AgentWaitRequestSchema>;

export const AgentWaitResponseSchema = z
  .object({
    observation: AgentObservationSchema,
    turnsRemaining: z.number().int().min(0).max(MAX_AGENT_TURNS_PER_MATCH),
    matchEnded: z.boolean(),
  })
  .strict();

export type AgentWaitResponse = z.infer<typeof AgentWaitResponseSchema>;

export const AgentActRequestSchema = z
  .object({
    directive: AgentDirectivePatchSchema.optional(),
    maneuver: AgentManeuverSchema.optional(),
    maneuverTargetSlot: FocusTargetSlotSchema.nullable().optional(),
    callout: AgentCalloutRequestSchema.optional(),
    sketch: SketchCommitPayloadSchema.optional(),
  })
  .strict()
  .refine(
    (val) =>
      val.directive !== undefined ||
      val.maneuver !== undefined ||
      val.callout !== undefined ||
      val.sketch !== undefined,
    { message: 'AgentActRequest requires at least one of directive, maneuver, callout, or sketch' },
  );

export type AgentActRequest = z.infer<typeof AgentActRequestSchema>;

export const AgentActResponseSchema = z
  .object({
    ok: z.literal(true),
    appliedDirective: BotTacticalDirectiveSchema.optional(),
    maneuverAccepted: z.boolean().optional(),
    calloutEmitted: z.boolean().optional(),
    sketchCommitted: z.boolean().optional(),
    tick: z.number().int().nonnegative(),
  })
  .strict();

export type AgentActResponse = z.infer<typeof AgentActResponseSchema>;

export const AgentWishRequestSchema = z
  .object({
    wishText: z.string().min(1).max(WISH_WIRE_MAX_LEN).optional(),
    wishEpoch: z.string().min(1).max(128).optional(),
    voteEvictRuleId: z.string().min(1).max(64).optional(),
  })
  .strict()
  .refine(
    (val) =>
      (val.wishText !== undefined && val.wishText.trim().length > 0) ||
      val.voteEvictRuleId !== undefined,
    { message: 'AgentWishRequest requires non-empty wishText or voteEvictRuleId' },
  );

export type AgentWishRequest = z.infer<typeof AgentWishRequestSchema>;

export const AgentWishResponseSchema = z
  .object({
    ok: z.literal(true),
    wishAccepted: z.boolean(),
    voteEvictAccepted: z.boolean(),
    phase: GamePhaseSchema,
  })
  .strict();

export type AgentWishResponse = z.infer<typeof AgentWishResponseSchema>;

export const AgentPveActionPayloadSchema = z.union([PveHeroAgentActionSchema, PveDmActionSchema]);
export type AgentPveActionPayload = z.infer<typeof AgentPveActionPayloadSchema>;

export const AgentPveActionRequestSchema = z
  .object({
    action: AgentPveActionPayloadSchema,
  })
  .strict();

export type AgentPveActionRequest = z.infer<typeof AgentPveActionRequestSchema>;

export const AgentPveActionResponseSchema = z
  .object({
    ok: z.boolean(),
    actionKind: z.string().min(1).max(48),
    reason: z.string().min(1).max(64).optional(),
    observation: AgentObservationSchema.optional(),
  })
  .strict();

export type AgentPveActionResponse = z.infer<typeof AgentPveActionResponseSchema>;

export const AgentScoreSummaryEntrySchema = z
  .object({
    slot: AgentSlotSchema,
    score: z.number().int().nonnegative(),
    stocks: z.number().int().min(0).max(MAX_PVE_HERO_STOCKS),
  })
  .strict();

export type AgentScoreSummaryEntry = z.infer<typeof AgentScoreSummaryEntrySchema>;

export const AgentStatusResponseSchema = z
  .object({
    observation: AgentObservationSchema,
    scores: z.array(AgentScoreSummaryEntrySchema).max(MAX_PLAYERS),
    turnsRemaining: z.number().int().min(0).max(MAX_AGENT_TURNS_PER_MATCH),
    matchEnded: z.boolean(),
  })
  .strict();

export type AgentStatusResponse = z.infer<typeof AgentStatusResponseSchema>;
