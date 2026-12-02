import { z } from 'zod';
import { ForgedPveGearSchema, PveStatKeySchema } from '../campaign/armory.js';
import { ConservedEpochStateSchema } from '../campaign/epochTypes.js';
import {
  PveBountyIdSchema,
  PveCurioOfferIdSchema,
  PveTownBuffIdSchema,
} from '../campaign/townTypes.js';
import {
  CampaignMissionIdSchema,
  CampaignRelicIdSchema,
  EasterEggIdSchema,
  MainChapterIdSchema,
  SideQuestIdSchema,
} from '../campaign/types.js';
import { AllTownNpcIdSchema } from '../campaign/walkableTownTypes.js';
import { PveWorldMapNodeIdSchema } from '../campaign/worldMap.js';
import { WISH_WIRE_MAX_LEN } from '../constants/modLimits.js';
import { HeroPveProgressSchema, PackedPveBountyProgressSchema } from './pveSchemas.js';

export * from './pveSchemas.js';
export { canonicalizePveRoomConfig } from './pveRoomConfig.js';

// ---------------------------------------------------------------------------
// PvE Client -> Server WebSocket Messages (Campaign, Cutscenes & Walkable Towns)
// ---------------------------------------------------------------------------

export const AdvanceStoryMessageSchema = z
  .object({
    type: z.literal('ADVANCE_STORY'),
  })
  .strict();

export const SkipStoryMessageSchema = z
  .object({
    type: z.literal('SKIP_STORY'),
  })
  .strict();

export const SkipStageCutsceneMessageSchema = z
  .object({
    type: z.literal('SKIP_STAGE_CUTSCENE'),
    scriptId: z.string().min(1).max(64).optional(),
  })
  .strict();

export const PickRelicMessageSchema = z
  .object({
    type: z.literal('PICK_RELIC'),
    relicId: CampaignRelicIdSchema,
  })
  .strict();

export const NextChapterMessageSchema = z
  .object({
    type: z.literal('NEXT_CHAPTER'),
    missionId: CampaignMissionIdSchema.optional(),
  })
  .strict();

export const RetryChapterMessageSchema = z
  .object({
    type: z.literal('RETRY_CHAPTER'),
  })
  .strict();

export const SelectMapNodeMessageSchema = z
  .object({
    type: z.literal('SELECT_MAP_NODE'),
    nodeId: PveWorldMapNodeIdSchema,
  })
  .strict();

export const EnterMapNodeMessageSchema = z
  .object({
    type: z.literal('ENTER_MAP_NODE'),
    nodeId: PveWorldMapNodeIdSchema,
  })
  .strict();

export const AllocateStatPointMessageSchema = z
  .object({
    type: z.literal('ALLOCATE_STAT_POINT'),
    stat: PveStatKeySchema,
  })
  .strict();

export const EquipPveLoadoutMessageSchema = z
  .object({
    type: z.literal('EQUIP_PVE_LOADOUT'),
    weaponId: z.string().min(1).max(64).optional(),
    companionId: z.string().min(1).max(64).nullable().optional(),
  })
  .strict();

export const PVE_SHOP_ITEM_KINDS = [
  'potion_heal',
  'titan_tonic',
  'armory_weapon',
  'spirit_companion',
] as const;
export type PveShopItemKind = (typeof PVE_SHOP_ITEM_KINDS)[number];
export const PveShopItemKindSchema = z.enum(PVE_SHOP_ITEM_KINDS);

export const BuyShopItemMessageSchema = z
  .object({
    type: z.literal('BUY_SHOP_ITEM'),
    itemKind: PveShopItemKindSchema,
    itemId: z.string().min(1).max(64).optional(),
  })
  .strict();

export const SubmitCrossroadsBargainMessageSchema = z
  .object({
    type: z.literal('SUBMIT_CROSSROADS_BARGAIN'),
    choiceId: z.string().min(1).max(48).optional(),
    customWishText: z.string().min(1).max(WISH_WIRE_MAX_LEN).optional(),
  })
  .strict()
  .refine(
    (msg) =>
      msg.choiceId !== undefined ||
      (msg.customWishText !== undefined && msg.customWishText.trim().length > 0),
    {
      message: 'SUBMIT_CROSSROADS_BARGAIN requires either choiceId or non-empty customWishText',
    },
  );

// Sanctuary Town Hub, Walkable Props & NPC Messages
export const TownTalkNpcMessageSchema = z
  .object({
    type: z.literal('TOWN_TALK_NPC'),
    npcId: AllTownNpcIdSchema,
  })
  .strict();

export const InteractTownPropMessageSchema = z
  .object({
    type: z.literal('INTERACT_TOWN_PROP'),
    propId: z.string().min(1).max(48),
  })
  .strict();

export const TownMoveIntentMessageSchema = z
  .object({
    type: z.literal('TOWN_MOVE_INTENT'),
    targetX: z.number().finite(),
    targetZ: z.number().finite().optional(),
  })
  .strict();

export const TownOrderMealMessageSchema = z
  .object({
    type: z.literal('TOWN_ORDER_MEAL'),
    buffId: PveTownBuffIdSchema,
  })
  .strict();

export const TownAcceptBountyMessageSchema = z
  .object({
    type: z.literal('TOWN_ACCEPT_BOUNTY'),
    bountyId: PveBountyIdSchema,
  })
  .strict();

export const TownClaimBountyMessageSchema = z
  .object({
    type: z.literal('TOWN_CLAIM_BOUNTY'),
    bountyId: PveBountyIdSchema,
  })
  .strict();

export const TownBuyCurioMessageSchema = z
  .object({
    type: z.literal('TOWN_BUY_CURIO'),
    offerId: PveCurioOfferIdSchema,
  })
  .strict();

export const LeaveTownMessageSchema = z
  .object({
    type: z.literal('LEAVE_TOWN'),
  })
  .strict();

export const SyncCampaignProgressMessageSchema = z
  .object({
    type: z.literal('SYNC_CAMPAIGN_PROGRESS'),
    completedChapters: z.array(MainChapterIdSchema).max(24),
    completedSideQuests: z.array(SideQuestIdSchema).max(12),
    discoveredSecrets: z.array(EasterEggIdSchema).max(18),
    // v2/v3/v4 2.5D Belt-Scroll RPG, World Map, Sanctuary Town & Epoch Persistence
    schemaVersion: z.number().int().min(1).max(4).optional(),
    partyGold: z.number().int().nonnegative().max(999999).optional(),
    unlockedNodeIds: z.array(z.string().min(1).max(64)).max(64).optional(),
    completedNodeIds: z.array(z.string().min(1).max(64)).max(64).optional(),
    heroProgress: HeroPveProgressSchema.optional(),
    forgedGear: z.array(ForgedPveGearSchema).max(24).optional(),
    talkedNpcIds: z.array(AllTownNpcIdSchema).max(24).optional(),
    activeTownBuff: PveTownBuffIdSchema.optional(),
    activeBounties: z.array(PackedPveBountyProgressSchema).max(4).optional(),
    completedBountyIds: z.array(PveBountyIdSchema).max(24).optional(),
    purchasedCurioIds: z.array(PveCurioOfferIdSchema).max(16).optional(),
    epochState: ConservedEpochStateSchema.optional(),
    profileId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{4,64}$/)
      .optional(),
  })
  .strict();

export type AdvanceStoryMessage = z.infer<typeof AdvanceStoryMessageSchema>;
export type SkipStoryMessage = z.infer<typeof SkipStoryMessageSchema>;
export type SkipStageCutsceneMessage = z.infer<typeof SkipStageCutsceneMessageSchema>;
export type PickRelicMessage = z.infer<typeof PickRelicMessageSchema>;
export type NextChapterMessage = z.infer<typeof NextChapterMessageSchema>;
export type RetryChapterMessage = z.infer<typeof RetryChapterMessageSchema>;
export type SelectMapNodeMessage = z.infer<typeof SelectMapNodeMessageSchema>;
export type EnterMapNodeMessage = z.infer<typeof EnterMapNodeMessageSchema>;
export type AllocateStatPointMessage = z.infer<typeof AllocateStatPointMessageSchema>;
export type EquipPveLoadoutMessage = z.infer<typeof EquipPveLoadoutMessageSchema>;
export type BuyShopItemMessage = z.infer<typeof BuyShopItemMessageSchema>;
export type SubmitCrossroadsBargainMessage = z.infer<typeof SubmitCrossroadsBargainMessageSchema>;
export type TownTalkNpcMessage = z.infer<typeof TownTalkNpcMessageSchema>;
export type InteractTownPropMessage = z.infer<typeof InteractTownPropMessageSchema>;
export type TownMoveIntentMessage = z.infer<typeof TownMoveIntentMessageSchema>;
export type TownOrderMealMessage = z.infer<typeof TownOrderMealMessageSchema>;
export type TownAcceptBountyMessage = z.infer<typeof TownAcceptBountyMessageSchema>;
export type TownClaimBountyMessage = z.infer<typeof TownClaimBountyMessageSchema>;
export type TownBuyCurioMessage = z.infer<typeof TownBuyCurioMessageSchema>;
export type LeaveTownMessage = z.infer<typeof LeaveTownMessageSchema>;
export type SyncCampaignProgressMessage = z.infer<typeof SyncCampaignProgressMessageSchema>;
