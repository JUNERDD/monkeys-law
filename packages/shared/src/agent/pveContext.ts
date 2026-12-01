import { z } from 'zod';
import { PveHeroStatsSchema, PveStatKeySchema } from '../campaign/armory.js';
import {
  CrossroadsEncounterIdSchema,
  CrossroadsWaveTwistSchema,
} from '../campaign/crossroadsTypes.js';
import {
  PveBountyIdSchema,
  PveCurioOfferIdSchema,
  PveTownBuffIdSchema,
  PveTownIdSchema,
} from '../campaign/townTypes.js';
import {
  CampaignMissionIdSchema,
  CampaignRelicIdSchema,
  EnemyArchetypeIdSchema,
  PveEncounterKindSchema,
} from '../campaign/types.js';
import { AllTownNpcIdSchema } from '../campaign/walkableTownTypes.js';
import { PveWorldMapNodeIdSchema } from '../campaign/worldMap.js';
import { MAX_ACTIVE_COMBATANTS } from '../constants/combat.js';
import { WISH_WIRE_MAX_LEN } from '../constants/modLimits.js';
import { MAX_ACTIVE_ARENA_EVENTS } from '../events.js';
import { FighterIdSchema } from '../fighters.js';
import { PveShopItemKindSchema } from '../protocol/pve.js';
import { PackedPveBountyProgressSchema } from '../protocol/pveSchemas.js';
import {
  DM_THREAT_CONSTANTS,
  DmArenaEventKindSchema,
  DmBossAggressionSchema,
  DmMatchOutcomeSchema,
  DmSpawnPackIdSchema,
} from './pveDm.js';
import { HeroSlotSchema } from './roles.js';

// ---------------------------------------------------------------------------
// Zero-Free-Text PvE Observation Context (`PackedAgentPveContext`)
// ---------------------------------------------------------------------------

const MACHINE_CHOICE_ID_RE = /^[a-z0-9_-]{1,48}$/;
const MACHINE_GEAR_ID_RE = /^[a-z0-9_-]{1,64}$/;
const MACHINE_EPOCH_RE = /^[A-Za-z0-9_.:-]{1,96}$/;

export const PackedAgentPveCrossroadsSchema = z
  .object({
    nodeId: PveWorldMapNodeIdSchema,
    encounterId: CrossroadsEncounterIdSchema,
    status: z.enum(['choosing', 'forging', 'resolved']),
    choiceIds: z.array(z.string().regex(MACHINE_CHOICE_ID_RE)).max(3),
    selectedChoiceId: z.string().regex(MACHINE_CHOICE_ID_RE).nullable(),
    resolutionGoldDelta: z.number().int().optional(),
    resolutionWaveTwist: CrossroadsWaveTwistSchema.optional(),
  })
  .strict();

export const PackedAgentHeroBuildSchema = z
  .object({
    fighterId: FighterIdSchema,
    level: z.number().int().min(1).max(99),
    statPoints: z.number().int().min(0).max(200),
    stats: PveHeroStatsSchema,
    equippedWeaponId: z.string().regex(MACHINE_GEAR_ID_RE),
    equippedCompanionId: z.string().regex(MACHINE_GEAR_ID_RE).nullable(),
    potions: z.number().int().min(0).max(9),
    tonics: z.number().int().min(0).max(9),
  })
  .strict();

export const PackedAgentPveCombatTelemetrySchema = z
  .object({
    bossHpPct: z.number().int().min(0).max(100),
    maxCombo: z.number().int().nonnegative(),
    rangedHitRatio: z.number().finite().min(0).max(1),
    heroesDownedCount: z.number().int().nonnegative(),
  })
  .strict();

export const PackedAgentDmCurseWindowSchema = z
  .object({
    epoch: z.string().regex(MACHINE_EPOCH_RE),
    bossId: EnemyArchetypeIdSchema,
    remainingSec: z.number().finite().nonnegative(),
    status: z.enum(['open', 'compiling', 'resolved', 'timed_out']),
  })
  .strict();

export const PackedAgentPveDmContextSchema = z
  .object({
    active: z.boolean(),
    duelSingleChapter: z.boolean(),
    threat: z.number().finite().min(0).max(DM_THREAT_CONSTANTS.maxThreat),
    maxThreat: z.number().int().positive(),
    threatRegenPerSec: z.number().finite().positive(),
    eventCooldownSec: z.number().finite().nonnegative(),
    bossDirectiveCooldownSec: z.number().finite().nonnegative(),
    packCooldownsSec: z.record(DmSpawnPackIdSchema, z.number().finite().nonnegative()),
    affordablePackIds: z.array(DmSpawnPackIdSchema).max(4),
    affordableEventKinds: z.array(DmArenaEventKindSchema).max(4),
    activeCombatantsCount: z.number().int().min(0).max(MAX_ACTIVE_COMBATANTS),
    maxCombatants: z.number().int().positive(),
    activeArenaEventsCount: z.number().int().min(0).max(MAX_ACTIVE_ARENA_EVENTS),
    maxArenaEvents: z.number().int().positive(),
    bossActive: z.boolean(),
    bossFocusHeroSlot: HeroSlotSchema.nullable(),
    bossAggression: DmBossAggressionSchema.nullable(),
    curseUsedThisChapter: z.boolean(),
    curseWindow: PackedAgentDmCurseWindowSchema.nullable(),
    matchOutcome: DmMatchOutcomeSchema,
  })
  .strict();

/**
 * Structured PvE observation payload exposed inside `AgentObservation.pveContext`.
 * Strictly zero cross-player free text: exposes only validated IDs, enums, and numbers.
 */
export const PackedAgentPveContextSchema = z
  .object({
    missionId: CampaignMissionIdSchema,
    isSideQuest: z.boolean(),
    chapterNumber: z.number().int().min(0).max(24),
    stageStyle: z.enum(['arena', 'belt_scroll', 'walkable_town']),
    waveIndex: z.number().int().min(0).max(12),
    totalWaves: z.number().int().min(1).max(12),
    waveKind: PveEncounterKindSchema,
    waveObjectiveProgress: z.number().finite().nonnegative(),
    waveObjectiveTarget: z.number().finite().positive(),
    enemiesRemaining: z.number().int().nonnegative(),
    partyGold: z.number().int().nonnegative(),
    activeRelicIds: z.array(CampaignRelicIdSchema).max(16),
    relicChoices: z.array(CampaignRelicIdSchema).max(3).optional(),
    relicPickedId: CampaignRelicIdSchema.nullable().optional(),
    currentNodeId: PveWorldMapNodeIdSchema.optional(),
    unlockedNodeIds: z.array(PveWorldMapNodeIdSchema).max(64).optional(),
    completedNodeIds: z.array(PveWorldMapNodeIdSchema).max(64).optional(),
    currentTownId: PveTownIdSchema.optional(),
    activeTownBuff: PveTownBuffIdSchema.nullable().optional(),
    availableTownMealIds: z.array(PveTownBuffIdSchema).max(8).optional(),
    availableTownCurioIds: z.array(PveCurioOfferIdSchema).max(16).optional(),
    availableTownBountyIds: z.array(PveBountyIdSchema).max(8).optional(),
    activeBounties: z.array(PackedPveBountyProgressSchema).max(4).optional(),
    crossroads: PackedAgentPveCrossroadsSchema.optional(),
    heroBuildsBySlot: z.record(HeroSlotSchema, PackedAgentHeroBuildSchema),
    combatTelemetry: PackedAgentPveCombatTelemetrySchema,
    dm: PackedAgentPveDmContextSchema.optional(),
  })
  .strict();

export type PackedAgentPveContext = z.infer<typeof PackedAgentPveContextSchema>;

// ---------------------------------------------------------------------------
// PvE Hero Agent Actions (17 Intermission, Town, Shop & Campaign Actions)
// ---------------------------------------------------------------------------

export const PVE_HERO_AGENT_ACTION_KINDS = [
  'select_map_node',
  'enter_map_node',
  'leave_town',
  'town_talk_npc',
  'town_order_meal',
  'town_accept_bounty',
  'town_claim_bounty',
  'town_buy_curio',
  'buy_shop_item',
  'allocate_stat_point',
  'equip_loadout',
  'pick_relic',
  'submit_crossroads_bargain',
  'advance_story',
  'skip_story',
  'next_chapter',
  'retry_chapter',
] as const;

export type PveHeroAgentActionKind = (typeof PVE_HERO_AGENT_ACTION_KINDS)[number];

const SubmitCrossroadsBargainActionSchema = z
  .object({
    kind: z.literal('submit_crossroads_bargain'),
    choiceId: z.string().min(1).max(48).optional(),
    customWishText: z.string().min(1).max(WISH_WIRE_MAX_LEN).optional(),
  })
  .strict()
  .refine(
    (act) =>
      act.choiceId !== undefined ||
      (act.customWishText !== undefined && act.customWishText.trim().length > 0),
    {
      message: 'submit_crossroads_bargain requires either choiceId or non-empty customWishText',
    },
  );

export const PveHeroAgentActionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('select_map_node'), nodeId: PveWorldMapNodeIdSchema }).strict(),
  z.object({ kind: z.literal('enter_map_node'), nodeId: PveWorldMapNodeIdSchema }).strict(),
  z.object({ kind: z.literal('leave_town') }).strict(),
  z.object({ kind: z.literal('town_talk_npc'), npcId: AllTownNpcIdSchema }).strict(),
  z.object({ kind: z.literal('town_order_meal'), buffId: PveTownBuffIdSchema }).strict(),
  z.object({ kind: z.literal('town_accept_bounty'), bountyId: PveBountyIdSchema }).strict(),
  z.object({ kind: z.literal('town_claim_bounty'), bountyId: PveBountyIdSchema }).strict(),
  z.object({ kind: z.literal('town_buy_curio'), offerId: PveCurioOfferIdSchema }).strict(),
  z
    .object({
      kind: z.literal('buy_shop_item'),
      itemKind: PveShopItemKindSchema,
      itemId: z.string().min(1).max(64).optional(),
    })
    .strict(),
  z.object({ kind: z.literal('allocate_stat_point'), stat: PveStatKeySchema }).strict(),
  z
    .object({
      kind: z.literal('equip_loadout'),
      weaponId: z.string().min(1).max(64).optional(),
      companionId: z.string().min(1).max(64).nullable().optional(),
    })
    .strict(),
  z.object({ kind: z.literal('pick_relic'), relicId: CampaignRelicIdSchema }).strict(),
  SubmitCrossroadsBargainActionSchema,
  z.object({ kind: z.literal('advance_story') }).strict(),
  z.object({ kind: z.literal('skip_story') }).strict(),
  z
    .object({
      kind: z.literal('next_chapter'),
      missionId: CampaignMissionIdSchema.optional(),
    })
    .strict(),
  z.object({ kind: z.literal('retry_chapter') }).strict(),
]);

export type PveHeroAgentAction = z.infer<typeof PveHeroAgentActionSchema>;
