import { z } from 'zod';
import { CampaignMissionIdSchema } from '../campaign/types.js';
import { MAX_ROUND_STOCKS, MIN_ROUND_STOCKS, PLAYER_NAME_MAX_LEN } from '../constants/combat.js';
import { DifficultyLevelSchema } from '../difficulty.js';
import { MapIdInputSchema } from '../maps/types.js';
import { DeckPreviewSchema, MatchModeSchema, isPveMatchMode } from '../rules.js';
import { LlmStatusSummarySchema } from './common.js';

// ---------------------------------------------------------------------------
// HTTP REST API Payload Schemas
// ---------------------------------------------------------------------------

/**
 * `POST /api/decks` strictly accepts `{ roomId, matchId }` only.
 * Clients may NEVER upload raw JS or arbitrary rule definitions.
 */
export const CreateDeckRequestSchema = z
  .object({
    roomId: z.string().min(1).max(64),
    matchId: z.string().min(1).max(64),
  })
  .strict();

export type CreateDeckRequest = z.infer<typeof CreateDeckRequestSchema>;

export const CreateDeckResponseSchema = z
  .object({
    deckId: z.string().min(1).max(64),
    sharePath: z.string().min(1).max(128),
    preview: DeckPreviewSchema,
  })
  .strict();

export type CreateDeckResponse = z.infer<typeof CreateDeckResponseSchema>;

export const GetDeckResponseSchema = z
  .object({
    preview: DeckPreviewSchema,
  })
  .strict();

export type GetDeckResponse = z.infer<typeof GetDeckResponseSchema>;

export const HostLlmConfigResponseSchema = z
  .object({
    ok: z.literal(true),
    llmStatus: LlmStatusSummarySchema,
  })
  .strict();

export type HostLlmConfigResponse = z.infer<typeof HostLlmConfigResponseSchema>;

export const CreateRoomRequestSchema = z
  .object({
    deckId: z.string().min(1).max(64).optional(),
    playerName: z.string().min(1).max(PLAYER_NAME_MAX_LEN).optional(),
    mapId: MapIdInputSchema.optional(),
    stocks: z.number().int().min(MIN_ROUND_STOCKS).max(MAX_ROUND_STOCKS).optional(),
    difficulty: DifficultyLevelSchema.optional(),
    matchMode: MatchModeSchema.optional(),
    campaignMissionId: CampaignMissionIdSchema.optional(),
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

export type CreateRoomRequest = z.input<typeof CreateRoomRequestSchema>;
export type ParsedCreateRoomRequest = z.infer<typeof CreateRoomRequestSchema>;

export const CreateRoomResponseSchema = z
  .object({
    roomCode: z.string().min(1).max(16),
    roomId: z.string().min(1).max(64),
  })
  .strict();

export type CreateRoomResponse = z.infer<typeof CreateRoomResponseSchema>;

export const ApiErrorResponseSchema = z
  .object({
    error: z
      .object({
        code: z.string().min(1).max(64),
        message: z.string().min(1).max(256),
      })
      .strict(),
  })
  .strict();

export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;
