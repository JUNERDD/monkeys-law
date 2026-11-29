import { z } from 'zod';

// ---------------------------------------------------------------------------
// 10 Original Platform-Fighter Archetypes (6 Core + 4 Unlockable Challengers)
// ---------------------------------------------------------------------------

export const CORE_FIGHTER_IDS = [
  'bramble',
  'voltbean',
  'aubergoliath',
  'peachy',
  'zestlock',
  'gilded',
] as const;

export type CoreFighterId = (typeof CORE_FIGHTER_IDS)[number];
export const CoreFighterIdSchema = z.enum(CORE_FIGHTER_IDS);

export const CHALLENGER_FIGHTER_IDS = [
  'aeris_playable',
  'glitch_playable',
  'solenne_playable',
  'vesper_playable',
] as const;

export type ChallengerFighterId = (typeof CHALLENGER_FIGHTER_IDS)[number];
export const ChallengerFighterIdSchema = z.enum(CHALLENGER_FIGHTER_IDS);

export const FIGHTER_IDS = [...CORE_FIGHTER_IDS, ...CHALLENGER_FIGHTER_IDS] as const;

export type FighterId = (typeof FIGHTER_IDS)[number];
export const FighterIdSchema = z.enum(FIGHTER_IDS);
export const DEFAULT_FIGHTER_ID: FighterId = 'bramble';

export const FIGHTER_SPECIAL_KINDS = [
  'thornblade_dash',
  'jitter_bolt',
  'quake_slam',
  'cyclone_spin',
  'acid_lob',
  'vault_reflect',
  'gale_lance_thrust',
  'syntax_dart',
  'sever_decree',
  'calligraphy_lash',
] as const;

export type FighterSpecialKind = (typeof FIGHTER_SPECIAL_KINDS)[number];
export const FighterSpecialKindSchema = z.enum(FIGHTER_SPECIAL_KINDS);

export const FIGHTER_UP_SPECIAL_KINDS = [
  'rising_slash',
  'spark_blink',
  'meteor_vault',
  'peach_float_spin',
  'citrus_jet',
  'golden_warp',
  'tempest_ascend',
  'rollback_blink',
  'chain_vault_cleave',
  'ink_ledge_brush',
] as const;

export type FighterUpSpecialKind = (typeof FIGHTER_UP_SPECIAL_KINDS)[number];
export const FighterUpSpecialKindSchema = z.enum(FIGHTER_UP_SPECIAL_KINDS);

export const FIGHTER_DOWN_SPECIAL_KINDS = [
  'thorn_counter',
  'tesla_coil',
  'iron_bulwark',
  'petal_decoy',
  'zest_turret',
  'gilded_snare',
  'sky_intercept',
  'sandbox_trap',
  'unblinking_stance',
  'lantern_barrier_seal',
] as const;

export type FighterDownSpecialKind = (typeof FIGHTER_DOWN_SPECIAL_KINDS)[number];
export const FighterDownSpecialKindSchema = z.enum(FIGHTER_DOWN_SPECIAL_KINDS);

export const DOWN_SPECIAL_DEPLOYMENTS = {
  tesla_coil: { offsetX: 42, tag: 'tesla_pylon', sound: 'zap', pitch: 1.25 },
  gilded_snare: { offsetX: 52, tag: 'vault_trap', sound: 'parry_clang', pitch: 1.35 },
  sandbox_trap: { offsetX: 48, tag: 'sandbox_trap', sound: 'zap', pitch: 1.4 },
} as const;

export const FIGHTER_ULTIMATE_KINDS = [
  'crimson_flurry',
  'thunder_overdrive',
  'colossus_meteor',
  'blossom_tempest',
  'citrus_barrage',
  'sovereign_beam',
  'valkyrie_mach_bridge',
  'audit_proof_overload',
  'verdict_of_open_eyes',
  'grand_ledger_rewrite',
] as const;

export type FighterUltimateKind = (typeof FIGHTER_ULTIMATE_KINDS)[number];
export const FighterUltimateKindSchema = z.enum(FIGHTER_ULTIMATE_KINDS);

const HEX_COLOR_6_RE = /^#[0-9a-fA-F]{6}$/;

export const FighterDefSchema = z
  .object({
    id: FighterIdSchema,
    name: z.string().min(1).max(32),
    nameZh: z.string().min(1).max(32),
    title: z.string().min(1).max(48),
    titleZh: z.string().min(1).max(48),
    color: z.string().regex(HEX_COLOR_6_RE),
    secondaryColor: z.string().regex(HEX_COLOR_6_RE),
    weight: z.number().finite().positive(),
    runSpeed: z.number().finite().positive(),
    jumpSpeed: z.number().finite().positive(),
    airJumps: z.number().int().min(1).max(3),
    fallSpeed: z.number().finite().positive(),
    radius: z.number().finite().positive(),
    specialKind: FighterSpecialKindSchema,
    upSpecialKind: FighterUpSpecialKindSchema,
    downSpecialKind: FighterDownSpecialKindSchema,
    ultimateKind: FighterUltimateKindSchema,
    specialName: z.string().min(1).max(40),
    specialNameZh: z.string().min(1).max(40),
    upSpecialName: z.string().min(1).max(40),
    upSpecialNameZh: z.string().min(1).max(40),
    downSpecialName: z.string().min(1).max(40),
    downSpecialNameZh: z.string().min(1).max(40),
    ultimateName: z.string().min(1).max(48),
    ultimateNameZh: z.string().min(1).max(48),
    portraitPath: z.string().min(1).max(128),
  })
  .strict();

export type FighterDef = z.infer<typeof FighterDefSchema>;

export const CORE_FIGHTER_CATALOG: readonly FighterDef[] = [
  {
    id: 'bramble',
    name: 'Bramble',
    nameZh: '莓刃骑士',
    title: 'Crimson Berry Knight',
    titleZh: '绯红浆果骑士',
    color: '#FF595E',
    secondaryColor: '#4CC947',
    weight: 1.0,
    runSpeed: 390,
    jumpSpeed: 620,
    airJumps: 1,
    fallSpeed: 780,
    radius: 22,
    specialKind: 'thornblade_dash',
    upSpecialKind: 'rising_slash',
    downSpecialKind: 'thorn_counter',
    ultimateKind: 'crimson_flurry',
    specialName: 'Thornblade Dash Slash',
    specialNameZh: '荆刃突斩',
    upSpecialName: 'Rising Thorn Uppercut',
    upSpecialNameZh: '升空荆棘斩',
    downSpecialName: 'Thorn Parry Stance',
    downSpecialNameZh: '荆棘反击架势',
    ultimateName: 'Crimson Blade Tempest',
    ultimateNameZh: '绯红利刃乱舞',
    portraitPath: '/art/fighters/fighter-bramble.webp',
  },
  {
    id: 'voltbean',
    name: 'Volt Bean',
    nameZh: '电光豆',
    title: 'Espresso Spark',
    titleZh: '浓缩闪电疾行者',
    color: '#00BBF9',
    secondaryColor: '#FFE66D',
    weight: 0.82,
    runSpeed: 450,
    jumpSpeed: 610,
    airJumps: 2,
    fallSpeed: 740,
    radius: 20,
    specialKind: 'jitter_bolt',
    upSpecialKind: 'spark_blink',
    downSpecialKind: 'tesla_coil',
    ultimateKind: 'thunder_overdrive',
    specialName: 'Jitter Bolt',
    specialNameZh: '抖动电球',
    upSpecialName: 'Spark Blink',
    upSpecialNameZh: '电弧瞬移',
    downSpecialName: 'Overclock Tesla Coil',
    downSpecialNameZh: '过载特斯拉线圈',
    ultimateName: 'Hyper-Volt Thunderstorm',
    ultimateNameZh: '极速雷暴超载',
    portraitPath: '/art/fighters/fighter-voltbean.webp',
  },
  {
    id: 'aubergoliath',
    name: 'Aubergoliath',
    nameZh: '茄巨霸',
    title: 'Eggplant Heavy',
    titleZh: '茄子重量级摔角手',
    color: '#9B5DE5',
    secondaryColor: '#38B000',
    weight: 1.28,
    runSpeed: 335,
    jumpSpeed: 575,
    airJumps: 1,
    fallSpeed: 860,
    radius: 27,
    specialKind: 'quake_slam',
    upSpecialKind: 'meteor_vault',
    downSpecialKind: 'iron_bulwark',
    ultimateKind: 'colossus_meteor',
    specialName: 'Quake Slam',
    specialNameZh: '震地重砸',
    upSpecialName: 'Meteor Vault',
    upSpecialNameZh: '陨星跃击',
    downSpecialName: 'Iron Bulwark Roar',
    downSpecialNameZh: '铁壁震吼',
    ultimateName: 'Colossus Cataclysm',
    ultimateNameZh: '巨神陨星裂地',
    portraitPath: '/art/fighters/fighter-aubergoliath.webp',
  },
  {
    id: 'peachy',
    name: 'Peachy',
    nameZh: '蜜桃舞姬',
    title: 'Peach Acrobat',
    titleZh: '蜜桃空中杂技师',
    color: '#FF8C42',
    secondaryColor: '#FFB5C2',
    weight: 0.88,
    runSpeed: 395,
    jumpSpeed: 640,
    airJumps: 2,
    fallSpeed: 640,
    radius: 21,
    specialKind: 'cyclone_spin',
    upSpecialKind: 'peach_float_spin',
    downSpecialKind: 'petal_decoy',
    ultimateKind: 'blossom_tempest',
    specialName: 'Spinning Cyclone',
    specialNameZh: '丝带旋风',
    upSpecialName: 'Peach Parasol Lift',
    upSpecialNameZh: '蜜桃飘浮升空',
    downSpecialName: 'Petal Illusion Dash',
    downSpecialNameZh: '花瓣幻影步',
    ultimateName: 'Grand Blossom Typhoon',
    ultimateNameZh: '繁花风暴华尔兹',
    portraitPath: '/art/fighters/fighter-peachy.webp',
  },
  {
    id: 'zestlock',
    name: 'Zestlock',
    nameZh: '青柠爆客',
    title: 'Citrus Bomber',
    titleZh: '柑橘炼金爆破手',
    color: '#8AC926',
    secondaryColor: '#FFF3B0',
    weight: 1.02,
    runSpeed: 375,
    jumpSpeed: 605,
    airJumps: 1,
    fallSpeed: 770,
    radius: 23,
    specialKind: 'acid_lob',
    upSpecialKind: 'citrus_jet',
    downSpecialKind: 'zest_turret',
    ultimateKind: 'citrus_barrage',
    specialName: 'Bouncy Acid Lob',
    specialNameZh: '弹跳酸液瓶',
    upSpecialName: 'Citrus Jet',
    upSpecialNameZh: '柑橘喷射',
    downSpecialName: 'Alchemical Acid Pool',
    downSpecialNameZh: '炼金腐蚀池',
    ultimateName: 'Supernova Citrus Barrage',
    ultimateNameZh: '超新星柑橘轰炸',
    portraitPath: '/art/fighters/fighter-zestlock.webp',
  },
  {
    id: 'gilded',
    name: 'Gilded',
    nameZh: '镀金锁爵',
    title: 'Gilded Vault Trickster',
    titleZh: '黄金秘库诡术师',
    color: '#FFCA3A',
    secondaryColor: '#1F2430',
    weight: 0.96,
    runSpeed: 405,
    jumpSpeed: 615,
    airJumps: 1,
    fallSpeed: 760,
    radius: 22,
    specialKind: 'vault_reflect',
    upSpecialKind: 'golden_warp',
    downSpecialKind: 'gilded_snare',
    ultimateKind: 'sovereign_beam',
    specialName: 'Vault Reflect Burst',
    specialNameZh: '秘库反射波',
    upSpecialName: 'Golden Warp',
    upSpecialNameZh: '黄金瞬跃',
    downSpecialName: 'Gilded Time-Seal',
    downSpecialNameZh: '黄金时停印',
    ultimateName: 'Sovereign Vault Cannon',
    ultimateNameZh: '君王圣印光炮',
    portraitPath: '/art/fighters/fighter-gilded.webp',
  },
] as const;
