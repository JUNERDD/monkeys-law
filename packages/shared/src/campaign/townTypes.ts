import { z } from 'zod';

// ---------------------------------------------------------------------------
// Campaign Kingdoms (6), Sanctuary Towns (6), NPCs (6), Inn Buffs, Curios & Bounties
// ---------------------------------------------------------------------------

export const PVE_KINGDOM_IDS = [
  'crownlands',
  'highpeaks',
  'sunspire',
  'ironcrypt',
  'brassharbor',
  'astralrealm',
] as const;
export type PveKingdomId = (typeof PVE_KINGDOM_IDS)[number];
export const PveKingdomIdSchema = z.enum(PVE_KINGDOM_IDS);

export interface PveKingdomDef {
  readonly id: PveKingdomId;
  readonly name: string;
  readonly nameZh: string;
  readonly accentHex: string;
}

export const PVE_KINGDOMS: readonly PveKingdomDef[] = [
  {
    id: 'crownlands',
    name: 'Crownlands & Wilds',
    nameZh: '王冠领地与翡翠林',
    accentHex: '#22C55E',
  },
  { id: 'highpeaks', name: 'Storm & Siege Peaks', nameZh: '风暴攻城雪峰', accentHex: '#38BDF8' },
  {
    id: 'sunspire',
    name: 'Sunspire Dunes & Bamboo',
    nameZh: '日尖沙海与翠竹境',
    accentHex: '#F59E0B',
  },
  {
    id: 'ironcrypt',
    name: 'Forge & Neon Spires',
    nameZh: '熔炉与霓虹尖塔',
    accentHex: '#F97316',
  },
  {
    id: 'brassharbor',
    name: 'Clockwork Harbor & Crypts',
    nameZh: '机枢锚港与亡灵窖',
    accentHex: '#14B8A6',
  },
  {
    id: 'astralrealm',
    name: 'Abyss & Astral Citadel',
    nameZh: '沉渊与星穹圣殿',
    accentHex: '#A855F7',
  },
] as const;

export const PVE_TOWN_IDS = [
  'town_oakhaven',
  'town_frosthearth',
  'town_sunspire_oasis',
  'town_cinder_undercity',
  'town_brass_anchorage',
  'town_starlight_cloister',
] as const;
export type PveTownId = (typeof PVE_TOWN_IDS)[number];
export const PveTownIdSchema = z.enum(PVE_TOWN_IDS);

export const PVE_NPC_IDS = [
  'elder_rowan',
  'warden_kael',
  'innkeeper_mira',
  'smith_gorim',
  'mystic_lyra',
  'peddler_pip',
] as const;
export type PveNpcId = (typeof PVE_NPC_IDS)[number];
export const PveNpcIdSchema = z.enum(PVE_NPC_IDS);

export const PVE_NPC_ROLES = [
  'chronicler',
  'warden',
  'innkeeper',
  'blacksmith',
  'mystic',
  'peddler',
] as const;
export type PveNpcRole = (typeof PVE_NPC_ROLES)[number];
export const PveNpcRoleSchema = z.enum(PVE_NPC_ROLES);

export const PVE_NPC_SERVICE_KINDS = [
  'chronicle',
  'bounty_board',
  'inn',
  'armory',
  'spirit_shrine',
  'curios',
] as const;
export type PveNpcServiceKind = (typeof PVE_NPC_SERVICE_KINDS)[number];
export const PveNpcServiceKindSchema = z.enum(PVE_NPC_SERVICE_KINDS);

export const PVE_TOWN_BUFF_IDS = [
  'hearth_stew',
  'stormbrew_tea',
  'ember_roast',
  'fortune_dumplings',
] as const;
export type PveTownBuffId = (typeof PVE_TOWN_BUFF_IDS)[number];
export const PveTownBuffIdSchema = z.enum(PVE_TOWN_BUFF_IDS);

export const PVE_CURIO_OFFER_IDS = [
  'curio_field_rations',
  'curio_titan_crate',
  'curio_training_tome',
  'curio_spirit_bond',
  'curio_mystery_relic',
  'curio_wayfarer_charm',
] as const;
export type PveCurioOfferId = (typeof PVE_CURIO_OFFER_IDS)[number];
export const PveCurioOfferIdSchema = z.enum(PVE_CURIO_OFFER_IDS);

export const PVE_CURIO_OFFER_KINDS = [
  'consumable_pack',
  'stat_tome',
  'mystery_relic',
  'spirit_tonic',
] as const;
export type PveCurioOfferKind = (typeof PVE_CURIO_OFFER_KINDS)[number];
export const PveCurioOfferKindSchema = z.enum(PVE_CURIO_OFFER_KINDS);

export const PVE_BOUNTY_IDS = [
  'bounty_ironpaw_sweep',
  'bounty_canopy_culling',
  'bounty_siege_breakers',
  'bounty_glacier_elites',
  'bounty_sunspire_caravan',
  'bounty_prop_demolition',
  'bounty_harbor_patrol',
  'bounty_wayfarer_bond',
  'bounty_crypt_banish',
  'bounty_obsidian_vanguard',
] as const;
export type PveBountyId = (typeof PVE_BOUNTY_IDS)[number];
export const PveBountyIdSchema = z.enum(PVE_BOUNTY_IDS);

export const PVE_BOUNTY_OBJECTIVE_KINDS = [
  'slay_enemies',
  'slay_elites',
  'destroy_props',
  'clear_kingdom_stage',
  'visit_wayfarer_camp',
] as const;
export type PveBountyObjectiveKind = (typeof PVE_BOUNTY_OBJECTIVE_KINDS)[number];
export const PveBountyObjectiveKindSchema = z.enum(PVE_BOUNTY_OBJECTIVE_KINDS);

export interface PveNpcGiftDef {
  readonly kind: 'gold' | 'potion' | 'tonic' | 'xp';
  readonly amount: number;
  readonly label: string;
  readonly labelZh: string;
}

export interface PveNpcDialogueSet {
  readonly greeting: string;
  readonly greetingZh: string;
  readonly rumor: string;
  readonly rumorZh: string;
  readonly lore: string;
  readonly loreZh: string;
}

export interface PveNpcDef {
  readonly id: PveNpcId;
  readonly role: PveNpcRole;
  readonly name: string;
  readonly nameZh: string;
  readonly title: string;
  readonly titleZh: string;
  readonly portraitPath: string;
  readonly accentHex: string;
  readonly serviceKind: PveNpcServiceKind;
  readonly firstTalkGift: PveNpcGiftDef;
  readonly dialogue: PveNpcDialogueSet;
}

export interface PveTownBuffDef {
  readonly id: PveTownBuffId;
  readonly name: string;
  readonly nameZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly goldCost: number;
  readonly accentHex: string;
  readonly maxHpPctBonus?: number;
  readonly moveSpeedPctBonus?: number;
  readonly manaRegenPctBonus?: number;
  readonly attackDamagePctBonus?: number;
  readonly goldDropPctBonus?: number;
}

export interface PveCurioOfferDef {
  readonly id: PveCurioOfferId;
  readonly kind: PveCurioOfferKind;
  readonly name: string;
  readonly nameZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly goldCost: number;
  readonly accentHex: string;
  readonly potionsDelta?: number;
  readonly tonicsDelta?: number;
  readonly statPointsDelta?: number;
  readonly grantRandomRelic?: boolean;
  readonly xpDelta?: number;
  readonly oneTimePerRun: boolean;
}

export interface PveBountyDef {
  readonly id: PveBountyId;
  readonly title: string;
  readonly titleZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly objectiveKind: PveBountyObjectiveKind;
  readonly targetCount: number;
  readonly kingdomId?: PveKingdomId;
  readonly rewardGold: number;
  readonly rewardXp: number;
  readonly rewardStatPoints?: number;
  readonly issuerNpcId: PveNpcId;
  readonly minTownId?: PveTownId;
}

export interface PveTownDef {
  readonly id: PveTownId;
  readonly kingdomId: PveKingdomId;
  readonly name: string;
  readonly nameZh: string;
  readonly subtitle: string;
  readonly subtitleZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly artPath: string;
  readonly accentHex: string;
  readonly npcIds: readonly PveNpcId[];
  readonly availableBuffIds: readonly PveTownBuffId[];
  readonly availableCurioIds: readonly PveCurioOfferId[];
  readonly availableBountyIds: readonly PveBountyId[];
}
