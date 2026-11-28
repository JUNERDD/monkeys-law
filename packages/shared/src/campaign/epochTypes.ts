import { z } from 'zod';
import { ChallengerFighterIdSchema, FighterIdSchema } from '../fightersCore.js';
import { PVE_KINGDOM_IDS, PveKingdomIdSchema, type PveKingdomId } from './townTypes.js';

// ---------------------------------------------------------------------------
// Two-Cycle Epochal Rewind, 6 Dormant Sovereign Seals & 8 Blind-Spot Flags
// ---------------------------------------------------------------------------

export const CAMPAIGN_CYCLES = ['chronicle_1', 'chronicle_2', 'convergence_act5'] as const;
export type CampaignCycle = (typeof CAMPAIGN_CYCLES)[number];
export const CampaignCycleSchema = z.enum(CAMPAIGN_CYCLES);

export const SOVEREIGN_SEAL_IDS = [
  'seal_crownlands_quarantine',
  'seal_highpeaks_bridge_oath',
  'seal_sunspire_true_ledger',
  'seal_ironcrypt_20tick_audit',
  'seal_brassharbor_ark_manifest',
  'seal_astral_blindfold_shard',
] as const;
export type SovereignSealId = (typeof SOVEREIGN_SEAL_IDS)[number];
export const SovereignSealIdSchema = z.enum(SOVEREIGN_SEAL_IDS);

export const BLIND_SPOT_FLAG_IDS = [
  'evacuated_flooded_valley',
  'spared_heart_beacon_sprites',
  'warned_sky_relay_civilians',
  'archived_oracle_true_coords',
  'copied_forged_chancellery_edict',
  'preserved_20tick_test_souls',
  'guided_vb_refugee_armada',
  'unmasked_vellum_wax_seal',
] as const;
export type BlindSpotFlagId = (typeof BLIND_SPOT_FLAG_IDS)[number];
export const BlindSpotFlagIdSchema = z.enum(BLIND_SPOT_FLAG_IDS);

export const CHRONOMETER_ANCHOR_SOURCES = [
  'none',
  'sq_harbor_automaton',
  'gorim_backup_casing',
] as const;
export type ChronometerAnchorSource = (typeof CHRONOMETER_ANCHOR_SOURCES)[number];
export const ChronometerAnchorSourceSchema = z.enum(CHRONOMETER_ANCHOR_SOURCES);

export interface SovereignSealDef {
  readonly id: SovereignSealId;
  readonly name: string;
  readonly nameZh: string;
  readonly realmId: PveKingdomId;
  readonly description: string;
  readonly descriptionZh: string;
}

export const SOVEREIGN_SEAL_DEFS: readonly SovereignSealDef[] = [
  {
    id: 'seal_crownlands_quarantine',
    name: 'Crownlands Quarantine Seal',
    nameZh: '王冠隔离真印',
    realmId: 'crownlands',
    description:
      'Dormant imprint forged from Crag’s vent-diverted blight seal, Kraggor’s preserved valley cellar, and Thornveil’s severed siphon valve.',
    descriptionZh:
      '由克拉格通风分流疫墨、克拉戈河谷火种与索恩维尔拆除抽灵暗阀共同凝成的休眠主权暗印。',
  },
  {
    id: 'seal_highpeaks_bridge_oath',
    name: 'Highpeaks Bridge-Oath Seal',
    nameZh: '雪峰星桥真印',
    realmId: 'highpeaks',
    description:
      'Dormant imprint sealing Aeris’s intercepted war forgery alongside Cryovex’s permafrost Oracle coordinates.',
    descriptionZh: '封存艾瑞丝截获的伪造宣战原件与克里奥维克斯永冻神谕坐标的休眠主权暗印。',
  },
  {
    id: 'seal_sunspire_true_ledger',
    name: 'Sunspire True-Ledger Seal',
    nameZh: '日尖真账真印',
    realmId: 'sunspire',
    description:
      'Dormant imprint binding Qasim’s interest-free mutual covenant with Lady Sheng’s waking jade-lantern echoes.',
    descriptionZh: '铭刻卡西姆互助新契与笙夫人醒梦玉灯回响的休眠主权暗印。',
  },
  {
    id: 'seal_ironcrypt_20tick_audit',
    name: 'Ironcrypt 20-Tick Audit Seal',
    nameZh: '熔炉 20 帧审计真印',
    realmId: 'ironcrypt',
    description:
      'Dormant imprint storing Patch-09’s frame-by-frame sandbox proof of Vellum tampering with the Grand Ledger.',
    descriptionZh: '封存九号截留的维勒姆篡改万象总册 20 帧逐帧审计铁证的休眠主权暗印。',
  },
  {
    id: 'seal_brassharbor_ark_manifest',
    name: 'Brassharbor Ark-Manifest Seal',
    nameZh: '锚港方舟航单真印',
    realmId: 'brassharbor',
    description:
      'Dormant imprint certifying the V-B civilian ark evacuation and Arch-Lich Malledger’s redeemed soldier rolls.',
    descriptionZh: '公证 V-B 民用方舟大撤离与马尔莱杰阵亡将士真名清偿录的休眠主权暗印。',
  },
  {
    id: 'seal_astral_blindfold_shard',
    name: 'Astral Blindfold-Shard Seal',
    nameZh: '星穹断盲真印',
    realmId: 'astralrealm',
    description:
      'Dormant imprint uniting Maelstrom’s preserved abyssal petitions with a severed corner of Solenne’s blindfold.',
    descriptionZh: '合铸梅尔斯特罗姆深渊罪证碑片与索蕾恩断盲残绸的休眠主权暗印。',
  },
] as const;

export const SOVEREIGN_SEAL_BY_ID: Readonly<Record<SovereignSealId, SovereignSealDef>> =
  Object.fromEntries(SOVEREIGN_SEAL_DEFS.map((seal) => [seal.id, seal])) as Record<
    SovereignSealId,
    SovereignSealDef
  >;

export function getSovereignSealDef(id: SovereignSealId): SovereignSealDef {
  return SOVEREIGN_SEAL_BY_ID[id];
}

export const ConservedEpochStateSchema = z
  .object({
    cycle: CampaignCycleSchema,
    rewindCount: z.number().int().min(0).max(99),
    chronometerAnchorSource: ChronometerAnchorSourceSchema,
    chronometerMainspringSnapped: z.boolean(),
    oracleRememberedHeroIds: z.array(FighterIdSchema).max(10),
    plantedSeals: z.array(SovereignSealIdSchema).max(6),
    blindSpotFlags: z.array(BlindSpotFlagIdSchema).max(16),
    awakenedFighterIds: z.array(FighterIdSchema).max(10),
    unlockedChallengerIds: z.array(ChallengerFighterIdSchema).max(4),
    realmVeilIntegrity: z.record(PveKingdomIdSchema, z.number().finite().min(0).max(1)),
    sketchBrawlMatches: z.number().int().min(0).max(9999).optional(),
  })
  .strict();

export type ConservedEpochState = z.infer<typeof ConservedEpochStateSchema>;

export function createInitialEpochState(): ConservedEpochState {
  const realmVeilIntegrity = Object.fromEntries(
    PVE_KINGDOM_IDS.map((kingdomId) => [kingdomId, 1]),
  ) as Record<PveKingdomId, number>;
  return {
    cycle: 'chronicle_1',
    rewindCount: 0,
    chronometerAnchorSource: 'none',
    chronometerMainspringSnapped: false,
    oracleRememberedHeroIds: [],
    plantedSeals: [],
    blindSpotFlags: [],
    awakenedFighterIds: [],
    unlockedChallengerIds: [],
    realmVeilIntegrity,
  };
}
