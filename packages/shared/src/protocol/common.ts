import { z } from 'zod';
import { CampaignMissionIdSchema, DEFAULT_CAMPAIGN_MISSION_ID } from '../campaign/types.js';
import {
  DEFAULT_BOT_FILL_COUNT,
  DEFAULT_ROUND_STOCKS,
  DEFAULT_TOTAL_ROUNDS,
  MAX_PLAYERS,
  MAX_ROUND_STOCKS,
  MAX_TOTAL_ROUNDS,
  MIN_COMBATANTS,
  MIN_ROUND_STOCKS,
  MIN_TOTAL_ROUNDS,
} from '../constants/combat.js';
import { API_KEY_MAX_LEN } from '../constants/compiler.js';
import { DEFAULT_DIFFICULTY, DifficultyLevelSchema } from '../difficulty.js';
import { DEFAULT_MAP_ID, MapIdInputSchema, MapIdSchema } from '../maps/types.js';
import { ZONE_EFFECTS } from '../mod-api/worldView.js';
import { isPrintableAsciiKey } from '../prng.js';
import {
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  LLM_PROVIDERS,
  LlmProviderSchema,
  isAnthropicOAuthToken,
  type LlmProvider,
} from '../providers/types.js';
import {
  isLocalLoopbackUrl,
  isStructurallyValidBaseUrl,
  isValidModelId,
} from '../providers/validation.js';
import { MatchModeSchema } from '../rules.js';
import { SketchDisplayModeSchema } from '../sketch/types.js';

export { LLM_PROVIDERS, LlmProviderSchema, type LlmProvider };

// ---------------------------------------------------------------------------
// Game Phase, Player Lifecycle, Combat Action States & LLM Enums
// ---------------------------------------------------------------------------

export const GAME_PHASES = [
  'LOBBY_WARMUP',
  'ROUND_INTRO',
  'ROUND_ACTIVE',
  'ROUND_END',
  'WISH_PHASE',
  'COMPILING',
  'CARD_REVEAL',
  'MATCH_AWARDS',
  // Online Co-op PvE Campaign Phases
  'WORLD_MAP',
  'PVE_TOWN',
  'PVE_CROSSROADS',
  'STORY_BRIEFING',
  'WAVE_CLEAR',
  'CHAPTER_COMPLETE',
  'CAMPAIGN_VICTORY',
  'CAMPAIGN_DEFEAT',
] as const;

export type GamePhase = (typeof GAME_PHASES)[number];
export const GamePhaseSchema = z.enum(GAME_PHASES);

export const PLAYER_LIFECYCLES = ['ALIVE', 'FALLING', 'ELIMINATED', 'SPECTATOR_QUEUED'] as const;
export type PlayerLifecycle = (typeof PLAYER_LIFECYCLES)[number];
export const PlayerLifecycleSchema = z.enum(PLAYER_LIFECYCLES);

export const PLAYER_ACTION_STATES = [
  'idle',
  'run',
  'jump',
  'fall',
  'ledge_hang',
  'jab_1',
  'jab_2',
  'jab_3',
  'smash_charge',
  'side_smash',
  'up_smash',
  'down_air',
  'special',
  'up_special',
  'shield',
  'parry',
  'air_dodge',
  'hitstun',
  'dizzy',
  'item_use',
  'respawn',
  // New 7 (Combos, Aerials, Skill 3, Ultimate)
  'forward_tilt',
  'up_tilt',
  'neutral_air',
  'forward_air',
  'up_air',
  'down_special',
  'ultimate',
] as const;

export type PlayerActionState = (typeof PLAYER_ACTION_STATES)[number];
export const PlayerActionStateSchema = z.enum(PLAYER_ACTION_STATES);

export const ATTACK_DIRS = ['neutral', 'forward', 'up', 'down'] as const;
export type AttackDir = (typeof ATTACK_DIRS)[number];
export const AttackDirSchema = z.enum(ATTACK_DIRS);

export const KO_TYPES = ['bottom', 'side', 'star', 'lava'] as const;
export type KoType = (typeof KO_TYPES)[number];
export const KoTypeSchema = z.enum(KO_TYPES);

export const PlayerFacingSchema = z.union([z.literal(1), z.literal(-1)]);
export type PlayerFacing = z.infer<typeof PlayerFacingSchema>;

export const LLM_MODES = ['byok', 'platform_free', 'fallback_only'] as const;
export type LlmMode = (typeof LLM_MODES)[number];
export const LlmModeSchema = z.enum(LLM_MODES);

export const ZoneEffectSchema = z.enum(ZONE_EFFECTS);

// ---------------------------------------------------------------------------
// LLM Status Summary (Strictly ZERO Secret Fields) & Host BYOK Config
// ---------------------------------------------------------------------------

export const LlmStatusSummarySchema = z
  .object({
    llmMode: LlmModeSchema,
    hasHostKey: z.boolean(),
    platformRemainingToday: z.number().int().nonnegative().optional(),
    provider: LlmProviderSchema.optional(),
    model: z
      .string()
      .min(1)
      .max(128)
      .refine((v) => isValidModelId(v, 'openai_compat'), {
        message: 'Invalid model identifier',
      })
      .optional(),
    presetId: z.string().min(1).max(64).optional(),
    connectionName: z.string().min(1).max(80).optional(),
    matchCompilesUsed: z.number().int().nonnegative().optional(),
    matchCompilesCap: z.number().int().positive().optional(),
  })
  .strict();

export type LlmStatusSummary = z.infer<typeof LlmStatusSummarySchema>;

/**
 * Explicitly constructs a safe `LlmStatusSummary`, stripping any accidental
 * secret/vault properties before broadcast or HTTP response serialization.
 */
export function toSafeLlmStatusSummary(input: LlmStatusSummary): LlmStatusSummary {
  const safe: LlmStatusSummary = {
    llmMode: input.llmMode,
    hasHostKey: input.hasHostKey,
    ...(input.platformRemainingToday !== undefined
      ? { platformRemainingToday: input.platformRemainingToday }
      : {}),
    ...(input.provider !== undefined ? { provider: input.provider } : {}),
    ...(input.model !== undefined ? { model: input.model } : {}),
    ...(input.presetId !== undefined ? { presetId: input.presetId } : {}),
    ...(input.connectionName !== undefined ? { connectionName: input.connectionName } : {}),
    ...(input.matchCompilesUsed !== undefined
      ? { matchCompilesUsed: input.matchCompilesUsed }
      : {}),
    ...(input.matchCompilesCap !== undefined ? { matchCompilesCap: input.matchCompilesCap } : {}),
  };
  return LlmStatusSummarySchema.parse(safe);
}

export const HostLlmConfigRequestSchema = z
  .object({
    provider: LlmProviderSchema,
    apiKey: z.string().max(API_KEY_MAX_LEN).optional(),
    model: z.string().min(1).max(128).optional(),
    baseUrl: z
      .string()
      .min(1)
      .max(256)
      .refine(isStructurallyValidBaseUrl, {
        message:
          'baseUrl must be a valid URL without credentials, query, fragment, or path traversal',
      })
      .optional(),
    presetId: z.string().min(1).max(64).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.provider === 'gemini' && val.baseUrl !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['baseUrl'],
        message: 'Custom baseUrl is forbidden when provider is gemini',
      });
    }
    if (val.model !== undefined && !isValidModelId(val.model, val.provider)) {
      ctx.addIssue({
        code: 'custom',
        path: ['model'],
        message: 'Invalid model identifier for selected provider',
      });
    }
    const rawKey = val.apiKey ?? '';
    if (rawKey.length === 0) {
      const isLocalKeylessEligible =
        val.provider === 'openai_compat' &&
        val.baseUrl !== undefined &&
        isLocalLoopbackUrl(val.baseUrl);
      if (!isLocalKeylessEligible) {
        ctx.addIssue({
          code: 'custom',
          path: ['apiKey'],
          message: 'apiKey must be non-empty printable ASCII (1..512 chars, no CR/LF)',
        });
      }
    } else if (!isPrintableAsciiKey(rawKey)) {
      ctx.addIssue({
        code: 'custom',
        path: ['apiKey'],
        message: 'apiKey must be non-empty printable ASCII (1..512 chars, no CR/LF)',
      });
    } else if (val.provider === 'anthropic' && isAnthropicOAuthToken(rawKey)) {
      ctx.addIssue({
        code: 'custom',
        path: ['apiKey'],
        message: ANTHROPIC_OAUTH_TOKEN_ERROR,
      });
    }
  });

export type HostLlmConfigRequest = z.infer<typeof HostLlmConfigRequestSchema>;

// ---------------------------------------------------------------------------
// Room Configuration
// ---------------------------------------------------------------------------

export const RoomConfigSchema = z
  .object({
    totalRounds: z.number().int().min(MIN_TOTAL_ROUNDS).max(MAX_TOTAL_ROUNDS),
    stocks: z.number().int().min(MIN_ROUND_STOCKS).max(MAX_ROUND_STOCKS),
    autoFillBots: z.boolean(),
    botFillCount: z.number().int().min(MIN_COMBATANTS).max(MAX_PLAYERS),
    chaosBotEnabled: z.boolean(),
    matchMode: MatchModeSchema,
    pureDeckReplay: z.boolean(),
    deckId: z.string().min(1).max(64).nullable(),
    mapId: MapIdSchema,
    difficulty: DifficultyLevelSchema.optional(),
    campaignMissionId: CampaignMissionIdSchema.optional(),
    sketchDisplayMode: SketchDisplayModeSchema.optional(),
  })
  .strict();

export type RoomConfig = z.infer<typeof RoomConfigSchema>;

export const RoomConfigPatchSchema = RoomConfigSchema.partial()
  .extend({
    mapId: MapIdInputSchema.optional(),
  })
  .strict();

export type RoomConfigPatch = z.infer<typeof RoomConfigPatchSchema>;
export type RoomConfigPatchInput = z.input<typeof RoomConfigPatchSchema>;

export const DEFAULT_ROOM_CONFIG: Readonly<RoomConfig> = {
  totalRounds: DEFAULT_TOTAL_ROUNDS,
  stocks: DEFAULT_ROUND_STOCKS,
  autoFillBots: true,
  botFillCount: DEFAULT_BOT_FILL_COUNT,
  chaosBotEnabled: true,
  matchMode: 'standard',
  pureDeckReplay: false,
  deckId: null,
  mapId: DEFAULT_MAP_ID,
  difficulty: DEFAULT_DIFFICULTY,
  campaignMissionId: DEFAULT_CAMPAIGN_MISSION_ID,
};
