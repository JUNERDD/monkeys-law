import { z } from 'zod';
import { PackedPveDmSummarySchema } from '../agent/pveDm.js';
import { ForgedPveGearSchema, PveHeroStatsSchema } from '../campaign/armory.js';
import {
  CrossroadsChoiceToneSchema,
  CrossroadsEncounterIdSchema,
  CrossroadsWaveTwistSchema,
} from '../campaign/crossroadsTypes.js';
import {
  BlindSpotFlagIdSchema,
  ConservedEpochStateSchema,
  SovereignSealIdSchema,
} from '../campaign/epochTypes.js';
import { PVE_ROAD_ACTIONS } from '../campaign/scrollStageTypes.js';
import {
  StageBeatModeSchema,
  StoryDialogueLineSchema,
  type StoryDialogueLine,
} from '../campaign/stageBeatTypes.js';
import {
  PveBountyIdSchema,
  PveCurioOfferIdSchema,
  PveTownBuffIdSchema,
  PveTownIdSchema,
} from '../campaign/townTypes.js';
import {
  CampaignMissionIdSchema,
  CampaignRelicIdSchema,
  EasterEggIdSchema,
  MainChapterIdSchema,
  PveEncounterKindSchema,
  SideQuestIdSchema,
} from '../campaign/types.js';
import { AllTownNpcIdSchema } from '../campaign/walkableTownTypes.js';
import { DifficultyLevelSchema } from '../difficulty.js';

export { StoryDialogueLineSchema, type StoryDialogueLine };

// ---------------------------------------------------------------------------
// PvE Campaign, Belt-Scroll, Town/NPC, Bounty, Cutscene & Epoch Schemas
// ---------------------------------------------------------------------------

export const PveObjectiveSnapshotSchema = z
  .object({
    kind: PveEncounterKindSchema,
    label: z.string().min(1).max(96),
    labelZh: z.string().min(1).max(96),
    progress: z.number().finite().nonnegative(),
    target: z.number().finite().positive(),
    timeLeftSec: z.number().finite().nonnegative().optional(),
    focusX: z.number().finite().optional(),
    focusY: z.number().finite().optional(),
    focusZ: z.number().finite().optional(),
    roadAction: z.enum(PVE_ROAD_ACTIONS).optional(),
  })
  .strict();

export type PveObjectiveSnapshot = z.infer<typeof PveObjectiveSnapshotSchema>;

export const PveSideObjectiveSnapshotSchema = z
  .object({
    id: z.string().min(1).max(48),
    title: z.string().min(1).max(64),
    titleZh: z.string().min(1).max(64),
    progress: z.number().finite().nonnegative(),
    target: z.number().finite().positive(),
    status: z.enum(['active', 'completed', 'failed']),
  })
  .strict();

export type PveSideObjectiveSnapshot = z.infer<typeof PveSideObjectiveSnapshotSchema>;

export const OracleProphecySnapshotSchema = z
  .object({
    title: z.string().min(1).max(64),
    titleZh: z.string().min(1).max(64),
    text: z.string().min(1).max(240),
    textZh: z.string().min(1).max(240),
    source: z.enum(['gemini', 'fallback']),
  })
  .strict();

export type OracleProphecySnapshot = z.infer<typeof OracleProphecySnapshotSchema>;

/** Encounter footprint and progress hint. The chapter road defines the physical movement space. */
export const PveScrollBoundsSchema = z
  .object({
    minX: z.number().finite(),
    maxX: z.number().finite(),
    locked: z.boolean(),
    goArrow: z.boolean(),
    zoneIndex: z.number().int().nonnegative(),
    totalZones: z.number().int().positive(),
  })
  .strict()
  .refine((sb) => sb.minX < sb.maxX, {
    message: 'PveScrollBounds must satisfy minX < maxX',
  });

export type PveScrollBounds = z.infer<typeof PveScrollBoundsSchema>;

export const HeroPveProgressSchema = z
  .object({
    level: z.number().int().min(1).max(99),
    xp: z.number().int().nonnegative(),
    xpToNext: z.number().int().positive(),
    statPoints: z.number().int().min(0).max(200),
    stats: PveHeroStatsSchema,
    equippedWeaponId: z.string().min(1).max(64),
    equippedCompanionId: z.string().min(1).max(64).nullable(),
    unlockedWeaponIds: z.array(z.string().min(1).max(64)).max(32),
    unlockedCompanionIds: z.array(z.string().min(1).max(64)).max(16),
    potions: z.number().int().min(0).max(9),
    tonics: z.number().int().min(0).max(9),
  })
  .strict();

export type HeroPveProgress = z.infer<typeof HeroPveProgressSchema>;

export const PackedPveBountyProgressSchema = z
  .object({
    bountyId: PveBountyIdSchema,
    progress: z.number().int().nonnegative(),
    completed: z.boolean(),
  })
  .strict();

export type PackedPveBountyProgress = z.infer<typeof PackedPveBountyProgressSchema>;

export const PackedCrossroadsChoiceSchema = z
  .object({
    id: z.string().min(1).max(48),
    label: z.string().min(1).max(80),
    labelZh: z.string().min(1).max(80),
    description: z.string().min(1).max(160),
    descriptionZh: z.string().min(1).max(160),
    tone: CrossroadsChoiceToneSchema.optional(),
    requiresCycle2Insight: BlindSpotFlagIdSchema.optional(),
    grantsSealId: SovereignSealIdSchema.optional(),
    grantsBlindSpotFlag: BlindSpotFlagIdSchema.optional(),
  })
  .strict();

export type PackedCrossroadsChoice = z.infer<typeof PackedCrossroadsChoiceSchema>;

export const PackedCrossroadsResolutionSchema = z
  .object({
    summary: z.string().min(1).max(240),
    summaryZh: z.string().min(1).max(240),
    goldDelta: z.number().int().min(-9999).max(9999),
    waveTwist: CrossroadsWaveTwistSchema.optional(),
    forgedGear: ForgedPveGearSchema.optional(),
    source: z.enum(['gemini', 'fallback']),
  })
  .strict();

export type PackedCrossroadsResolution = z.infer<typeof PackedCrossroadsResolutionSchema>;

export const PackedCrossroadsStateSchema = z
  .object({
    nodeId: z.string().min(1).max(64),
    encounterId: CrossroadsEncounterIdSchema,
    npcName: z.string().min(1).max(64),
    npcNameZh: z.string().min(1).max(64),
    npcEmoji: z.string().min(1).max(8),
    prompt: z.string().min(1).max(240),
    promptZh: z.string().min(1).max(240),
    wishHint: z.string().min(1).max(120),
    wishHintZh: z.string().min(1).max(120),
    choices: z.array(PackedCrossroadsChoiceSchema).max(3),
    status: z.enum(['choosing', 'forging', 'resolved']),
    selectedChoiceId: z.string().min(1).max(48).nullable().optional(),
    customWishText: z.string().min(1).max(160).nullable().optional(),
    resolution: PackedCrossroadsResolutionSchema.optional(),
  })
  .strict();

export type PackedCrossroadsState = z.infer<typeof PackedCrossroadsStateSchema>;

export const PackedCutsceneStateSchema = z
  .object({
    scriptId: z.string().min(1).max(64),
    elapsedTicks: z.number().int().nonnegative().max(1800),
    skippable: z.boolean(),
    mode: StageBeatModeSchema,
  })
  .strict();

export type PackedCutsceneState = z.infer<typeof PackedCutsceneStateSchema>;

export const PackedPveStateSchema = z
  .object({
    missionId: CampaignMissionIdSchema,
    isSideQuest: z.boolean(),
    chapterNumber: z.number().int().min(0).max(24),
    chapterTitle: z.string().min(1).max(64),
    chapterTitleZh: z.string().min(1).max(64),
    difficulty: DifficultyLevelSchema,
    waveIndex: z.number().int().min(0).max(12),
    totalWaves: z.number().int().min(1).max(12),
    enemiesRemaining: z.number().int().nonnegative(),
    enemiesDefeatedTotal: z.number().int().nonnegative(),
    objective: PveObjectiveSnapshotSchema.optional(),
    sideObjective: PveSideObjectiveSnapshotSchema.optional(),
    // Story Briefing & Live Boss Taunt Dialogue
    dialogueLines: z.array(StoryDialogueLineSchema).max(10).optional(),
    dialogueIndex: z.number().int().nonnegative().optional(),
    storySource: z.enum(['gemini', 'fallback']).optional(),
    // Persistent Campaign Run State
    activeRelicIds: z.array(CampaignRelicIdSchema).max(16),
    relicChoices: z.array(CampaignRelicIdSchema).max(3).optional(),
    relicPickedId: CampaignRelicIdSchema.nullable().optional(),
    completedChapters: z.array(MainChapterIdSchema).max(24),
    completedSideQuests: z.array(SideQuestIdSchema).max(12),
    unlockedSideQuestId: SideQuestIdSchema.nullable().optional(),
    discoveredSecrets: z.array(EasterEggIdSchema).max(18),
    trueEndingUnlocked: z.boolean(),
    campaignElapsedSec: z.number().finite().nonnegative(),
    nextMissionId: CampaignMissionIdSchema.nullable().optional(),
    // Active Oracle Prophecy / Easter Egg Banner
    oracleProphecy: OracleProphecySnapshotSchema.optional(),
    // 2.5D Belt-Scroller, World Map, RPG Progression & Crossroads (Optional)
    stageStyle: z.enum(['arena', 'belt_scroll', 'walkable_town']).optional(),
    scrollBounds: PveScrollBoundsSchema.optional(),
    currentNodeId: z.string().min(1).max(64).optional(),
    unlockedNodeIds: z.array(z.string().min(1).max(64)).max(64).optional(),
    completedNodeIds: z.array(z.string().min(1).max(64)).max(64).optional(),
    partyGold: z.number().int().nonnegative().optional(),
    heroProgress: z.record(z.string().min(1).max(64), HeroPveProgressSchema).optional(),
    forgedGear: z.array(ForgedPveGearSchema).max(24).optional(),
    crossroads: PackedCrossroadsStateSchema.optional(),
    // Sanctuary Town Hubs, Interactive NPCs, Inn Buffs & Guild Bounties (Optional)
    currentTownId: PveTownIdSchema.optional(),
    talkedNpcIds: z.array(AllTownNpcIdSchema).max(24).optional(),
    activeTownBuff: PveTownBuffIdSchema.optional(),
    activeBounties: z.array(PackedPveBountyProgressSchema).max(4).optional(),
    completedBountyIds: z.array(PveBountyIdSchema).max(24).optional(),
    purchasedCurioIds: z.array(PveCurioOfferIdSchema).max(16).optional(),
    // Two-Cycle Epochal Rewind & Live Stage Cutscene State (Optional; omitted in PvP)
    epochState: ConservedEpochStateSchema.optional(),
    activeCutscene: PackedCutsceneStateSchema.optional(),
    // Asymmetrical PvE Dungeon Master Summary (Optional; present when DM seat is active)
    dmState: PackedPveDmSummarySchema.optional(),
  })
  .strict();

export type PackedPveState = z.infer<typeof PackedPveStateSchema>;
