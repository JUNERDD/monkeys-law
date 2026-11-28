import { z } from 'zod';
import {
  PVE_NPC_IDS,
  PVE_TOWN_IDS,
  PveKingdomIdSchema,
  PveNpcServiceKindSchema,
  PveTownIdSchema,
  type PveTownId,
} from './townTypes.js';

// ---------------------------------------------------------------------------
// Walkable 2.5D Sanctuary Town Stages, 11 Interactive Props & 12 Town NPCs
// ---------------------------------------------------------------------------

export const EXPANDED_PVE_TOWN_IDS = PVE_TOWN_IDS;
export type ExpandedPveTownId = PveTownId;
export const ExpandedPveTownIdSchema = PveTownIdSchema;

export const LOCAL_TOWN_RESIDENT_IDS = [
  'npc_oakhaven_maren',
  'npc_frosthearth_tova',
  'npc_sunspire_nadir',
  'npc_undercity_bit',
  'npc_harbor_brine',
  'npc_cloister_vesper',
] as const;
export type LocalTownResidentId = (typeof LOCAL_TOWN_RESIDENT_IDS)[number];
export const LocalTownResidentIdSchema = z.enum(LOCAL_TOWN_RESIDENT_IDS);

export const ALL_TOWN_NPC_IDS = [...PVE_NPC_IDS, ...LOCAL_TOWN_RESIDENT_IDS] as const;
export type AllTownNpcId = (typeof ALL_TOWN_NPC_IDS)[number];
export const AllTownNpcIdSchema = z.enum(ALL_TOWN_NPC_IDS);

export const TOWN_CYCLE_LAYERS = ['cycle1_veiled', 'cycle2_crisis', 'act5_convergence'] as const;
export type TownCycleLayer = (typeof TOWN_CYCLE_LAYERS)[number];
export const TownCycleLayerSchema = z.enum(TOWN_CYCLE_LAYERS);

export const TOWN_INTERACTIVE_PROP_KINDS = [
  'anvil',
  'cauldron',
  'lantern_tree',
  'bounty_board',
  'dummy_yard',
  'ink_wall',
  'curio_cart',
  'wishing_well',
  'chronicle_stele',
  'rift_gate',
  'secret_alcove',
] as const;
export type TownInteractivePropKind = (typeof TOWN_INTERACTIVE_PROP_KINDS)[number];
export const TownInteractivePropKindSchema = z.enum(TOWN_INTERACTIVE_PROP_KINDS);

export const TOWN_CUTAWAY_FACADE_STYLES = [
  'timber_inn',
  'stone_hall',
  'silk_teahouse',
  'boiler_shop',
  'harbor_tavern',
  'astral_refectory',
] as const;
export type TownCutawayFacadeStyle = (typeof TOWN_CUTAWAY_FACADE_STYLES)[number];

export const TownCutawayZoneSchema = z
  .object({
    id: z.string().min(1).max(48),
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
    facadeStyle: z.enum(TOWN_CUTAWAY_FACADE_STYLES),
  })
  .strict();
export type TownCutawayZone = z.infer<typeof TownCutawayZoneSchema>;

export const TOWN_EXTRA_SERVICE_KINDS = [
  'world_map',
  'pvp_crucible',
  'epoch_shrine',
  'sparring_dummy',
  'ink_practice',
] as const;
export type TownExtraServiceKind = (typeof TOWN_EXTRA_SERVICE_KINDS)[number];

export const TownInteractivePropDefSchema = z
  .object({
    propId: z.string().min(1).max(48),
    kind: TownInteractivePropKindSchema,
    x: z.number().finite(),
    z: z.number().finite(),
    elevationTier: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    interactRadius: z.number().finite().min(48).max(180),
    serviceKind: PveNpcServiceKindSchema.or(z.enum(TOWN_EXTRA_SERVICE_KINDS)),
    label: z.string().min(1).max(48),
    labelZh: z.string().min(1).max(48),
    cycleMask: z.array(TownCycleLayerSchema).min(1).max(3).optional(),
  })
  .strict();
export type TownInteractivePropDef = z.infer<typeof TownInteractivePropDefSchema>;

export const TOWN_NPC_IDLE_POSES = [
  'hammering',
  'stirring',
  'reading',
  'lantern_chant',
  'hawking',
  'guarding',
] as const;
export type TownNpcIdlePose = (typeof TOWN_NPC_IDLE_POSES)[number];

export const TownNpcScheduleDefSchema = z
  .object({
    npcId: AllTownNpcIdSchema,
    homeX: z.number().finite(),
    homeZ: z.number().finite(),
    patrolWaypoints: z.array(z.tuple([z.number().finite(), z.number().finite()])).max(4),
    idlePose: z.enum(TOWN_NPC_IDLE_POSES),
    ambientBarkCycle1: z.string().min(1).max(120),
    ambientBarkCycle1Zh: z.string().min(1).max(72),
    ambientBarkCycle2: z.string().min(1).max(120),
    ambientBarkCycle2Zh: z.string().min(1).max(72),
  })
  .strict();
export type TownNpcScheduleDef = z.infer<typeof TownNpcScheduleDefSchema>;

export const TownCycleVariantDefSchema = z
  .object({
    layer: TownCycleLayerSchema,
    skyPaletteId: z.string().min(1).max(48),
    lightingTintHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    lanternBrightness: z.number().finite().min(0.2).max(1.5),
    bannerMood: z.enum(['festive_veil', 'tense_evacuation', 'astral_dawn']),
    extraPropIds: z.array(z.string().min(1).max(48)).max(12),
  })
  .strict();
export type TownCycleVariantDef = z.infer<typeof TownCycleVariantDefSchema>;

export const TownZoneDefSchema = z
  .object({
    id: z.string().min(1).max(48),
    minX: z.number().finite(),
    maxX: z.number().finite(),
    name: z.string().min(1).max(48),
    nameZh: z.string().min(1).max(48),
  })
  .strict();
export type TownZoneDef = z.infer<typeof TownZoneDefSchema>;

export const TownPlatformDefSchema = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().positive(),
    oneWay: z.boolean().optional(),
  })
  .strict();
export type TownPlatformDef = z.infer<typeof TownPlatformDefSchema>;

export const WalkableTownStageDefSchema = z
  .object({
    townId: ExpandedPveTownIdSchema,
    kingdomId: PveKingdomIdSchema,
    stageWidth: z.number().int().min(2200).max(4600),
    gravityMult: z.number().finite().min(0.5).max(1.2),
    minZ: z.number().finite(),
    maxZ: z.number().finite(),
    groundY: z.number().finite(),
    caravanDockX: z.number().finite(),
    spawnX: z.number().finite(),
    ambientAudioKey: z.string().min(1).max(64),
    platforms: z.array(TownPlatformDefSchema).max(24).optional(),
    cutaways: z.array(TownCutawayZoneSchema).max(8),
    zones: z.array(TownZoneDefSchema).min(3).max(6),
    props: z.array(TownInteractivePropDefSchema).min(4).max(20),
    npcSchedules: z.array(TownNpcScheduleDefSchema).min(4).max(10),
    cycleVariants: z.record(TownCycleLayerSchema, TownCycleVariantDefSchema),
  })
  .strict();

export type WalkableTownStageDef = z.infer<typeof WalkableTownStageDefSchema>;
export type PveTownStageSpec = WalkableTownStageDef;
