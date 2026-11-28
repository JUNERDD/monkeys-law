import { z } from 'zod';
import {
  DECK_SCHEMA_VERSION,
  MAX_ACTIVE_RULES,
  MOD_CODE_MAX_LEN,
  MOD_CODE_MIN_LEN,
  MOD_NOTE_MAX_LEN,
  MOD_NOTE_MIN_LEN,
  MOD_TITLE_MAX_LEN,
  MOD_TITLE_MIN_LEN,
  PLAYER_NAME_MAX_LEN,
  WISH_TEXT_MAX_LEN,
} from './constants.js';
import { isSafeEmoji } from './prng.js';

// ---------------------------------------------------------------------------
// Rule, Mod Status & Match Mode Enums
// ---------------------------------------------------------------------------

export const MOD_CATEGORIES = ['physics', 'hazard', 'chaos', 'power', 'karma'] as const;
export type ModCategory = (typeof MOD_CATEGORIES)[number];
export const ModCategorySchema = z.enum(MOD_CATEGORIES);

export const FAIRNESS_MODES = ['symmetric', 'monkey_paw_twist', 'karma_reversal'] as const;
export type FairnessMode = (typeof FAIRNESS_MODES)[number];
export const FairnessModeSchema = z.enum(FAIRNESS_MODES);

export const MOD_STATUSES = ['ACTIVE', 'DEGRADED', 'DISABLED_BY_BREAKER', 'EVICTED'] as const;
export type ModStatus = (typeof MOD_STATUSES)[number];
export const ModStatusSchema = z.enum(MOD_STATUSES);

export const MATCH_MODES = [
  'standard',
  'sketch_brawl',
  'deck',
  'pure_deck_replay',
  'pve_campaign',
  'pve_side_quest',
] as const;
export type MatchMode = (typeof MATCH_MODES)[number];
export const MatchModeSchema = z.enum(MATCH_MODES);

export function isPveMatchMode(mode: MatchMode): boolean {
  return mode === 'pve_campaign' || mode === 'pve_side_quest';
}

export function isSketchBrawlMode(mode: MatchMode): boolean {
  return mode === 'sketch_brawl';
}

export const COMPILE_ORIGINS = ['compiled', 'healed', 'fallback', 'deck'] as const;
export type CompileOrigin = (typeof COMPILE_ORIGINS)[number];
export const CompileOriginSchema = z.enum(COMPILE_ORIGINS);

// ---------------------------------------------------------------------------
// Rule Cards & Active Slots
// ---------------------------------------------------------------------------

export const SafeEmojiSchema = z.string().refine((val) => isSafeEmoji(val, 2), {
  message: 'Expected 1 to 2 safe emoji graphemes',
});

export const RuleCardMetaSchema = z
  .object({
    id: z.string().min(1).max(64),
    title: z.string().min(MOD_TITLE_MIN_LEN).max(MOD_TITLE_MAX_LEN),
    titleZh: z.string().min(MOD_TITLE_MIN_LEN).max(MOD_TITLE_MAX_LEN).optional(),
    monkeyPawNote: z.string().min(MOD_NOTE_MIN_LEN).max(MOD_NOTE_MAX_LEN),
    monkeyPawNoteZh: z.string().min(MOD_NOTE_MIN_LEN).max(MOD_NOTE_MAX_LEN).optional(),
    category: ModCategorySchema,
    iconEmoji: SafeEmojiSchema,
    fairnessMode: FairnessModeSchema,
    authorName: z.string().min(1).max(PLAYER_NAME_MAX_LEN).optional(),
    authorId: z.string().min(1).max(64).optional(),
    wishText: z.string().max(WISH_TEXT_MAX_LEN).optional(),
    origin: CompileOriginSchema.optional(),
  })
  .strict();

export type RuleCardMeta = z.infer<typeof RuleCardMetaSchema>;

export const ActiveRuleSlotSchema = z
  .object({
    slotIndex: z
      .number()
      .int()
      .min(0)
      .max(MAX_ACTIVE_RULES - 1),
    rule: RuleCardMetaSchema,
    status: ModStatusSchema,
    activatedAtRound: z.number().int().min(1),
    evictVotes: z.number().int().min(0),
  })
  .strict();

export type ActiveRuleSlot = z.infer<typeof ActiveRuleSlotSchema>;

// ---------------------------------------------------------------------------
// Server-Side RuleDeckSnapshot & Safe Client DeckPreview
// ---------------------------------------------------------------------------

/**
 * Server-only persisted rule entry inside `RuleDeckSnapshot`.
 * Never sent to clients; `DeckPreview` exposes only `RuleCardMeta`.
 */
export const RuleDeckEntrySchema = z
  .object({
    meta: RuleCardMetaSchema,
    code: z.string().min(MOD_CODE_MIN_LEN).max(MOD_CODE_MAX_LEN),
  })
  .strict();

export type RuleDeckEntry = z.infer<typeof RuleDeckEntrySchema>;

/**
 * Strictly server-authored snapshot persisted in `decks.sqlite`.
 * `.strict()` rejects any extraneous fields (such as LLM keys or vault data).
 */
export const RuleDeckSnapshotSchema = z
  .object({
    schemaVersion: z.literal(DECK_SCHEMA_VERSION),
    deckId: z.string().min(1).max(64),
    createdAt: z.string().min(1).max(64),
    title: z.string().min(1).max(64).optional(),
    rules: z.array(RuleDeckEntrySchema).min(1).max(MAX_ACTIVE_RULES),
  })
  .strict();

export type RuleDeckSnapshot = z.infer<typeof RuleDeckSnapshotSchema>;

/**
 * Metadata-only safe preview returned by `GET /api/decks/:id`.
 * Strictly contains zero raw JS `code` and zero secret/key fields.
 */
export const DeckPreviewSchema = z
  .object({
    schemaVersion: z.literal(DECK_SCHEMA_VERSION),
    deckId: z.string().min(1).max(64),
    createdAt: z.string().min(1).max(64),
    title: z.string().min(1).max(64).optional(),
    rules: z.array(RuleCardMetaSchema).min(1).max(MAX_ACTIVE_RULES),
  })
  .strict();

export type DeckPreview = z.infer<typeof DeckPreviewSchema>;

/**
 * Projects a server-side `RuleDeckSnapshot` down to a client-safe `DeckPreview`
 * with zero raw JS code and zero extra properties.
 */
export function toDeckPreview(snapshot: RuleDeckSnapshot): DeckPreview {
  const preview: DeckPreview = {
    schemaVersion: snapshot.schemaVersion,
    deckId: snapshot.deckId,
    createdAt: snapshot.createdAt,
    rules: snapshot.rules.map((entry) => ({ ...entry.meta })),
    ...(snapshot.title !== undefined ? { title: snapshot.title } : {}),
  };
  return DeckPreviewSchema.parse(preview);
}

// ---------------------------------------------------------------------------
// Match Awards
// ---------------------------------------------------------------------------

export const MATCH_AWARD_IDS = [
  'gravitys_favorite',
  'dash_menace',
  'chaos_architect',
  'edge_walker',
  'boss_slayer',
  'team_savior',
  'keeper_of_secrets',
] as const;

export type MatchAwardId = (typeof MATCH_AWARD_IDS)[number];
export const MatchAwardIdSchema = z.enum(MATCH_AWARD_IDS);

export const MatchAwardSchema = z
  .object({
    id: MatchAwardIdSchema,
    title: z.string().min(1).max(40),
    subtitle: z.string().min(1).max(100),
    iconEmoji: SafeEmojiSchema,
    winnerPlayerId: z.string().min(1).max(64),
    winnerName: z.string().min(1).max(PLAYER_NAME_MAX_LEN),
    statLabel: z.string().min(1).max(40),
    statValue: z.number().finite(),
  })
  .strict();

export type MatchAward = z.infer<typeof MatchAwardSchema>;
