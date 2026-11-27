import { z } from 'zod';
import type { MainChapterId } from './types.js';

// ---------------------------------------------------------------------------
// 8 Collectible Spirit Companions (Floating PvE Squad Helpers)
// ---------------------------------------------------------------------------

export const COMPANION_IDS = [
  'pippin_jay',
  'iron_badger',
  'fang_moth',
  'glint_fox',
  'frost_lynx',
  'truffle_pup',
  'spark_owl',
  'golden_paw',
] as const;

export type CompanionId = (typeof COMPANION_IDS)[number];
export const CompanionIdSchema = z.enum(COMPANION_IDS);

export const COMPANION_ASSIST_KINDS = [
  'fetch_food',
  'str_aura',
  'bite_foe',
  'reveal_gold',
  'frost_bolt',
  'food_boost',
  'mana_surge',
  'loot_luck',
] as const;

export type CompanionAssistKind = (typeof COMPANION_ASSIST_KINDS)[number];
export const CompanionAssistKindSchema = z.enum(COMPANION_ASSIST_KINDS);

export interface CompanionStatBonus {
  readonly str: number;
  readonly mag: number;
  readonly def: number;
  readonly agi: number;
}

export interface CompanionDef {
  readonly id: CompanionId;
  readonly name: string;
  readonly nameZh: string;
  readonly subtitle: string;
  readonly subtitleZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly emoji: string;
  readonly primaryColor: string;
  readonly accentColor: string;
  readonly statBonus: CompanionStatBonus;
  readonly assistKind: CompanionAssistKind;
  readonly assistCooldownSec: number;
  readonly shopCost: number;
  readonly unlockStageId: MainChapterId;
}

export const COMPANION_CATALOG: readonly CompanionDef[] = [
  {
    id: 'pippin_jay',
    name: 'Pippin Jay',
    nameZh: '衔果蓝松鸦',
    subtitle: 'Food Scavenger & Finisher',
    subtitleZh: '战利品捕手 · 啄击倒地敌兵',
    description: 'Fetches crisp apples on enemy KOs and dive-pecks knocked-down foes.',
    descriptionZh: '敌人倒地时自动衔来回复苹果，并俯冲啄击倒地目标。',
    emoji: '🐦',
    primaryColor: '#0284C7',
    accentColor: '#FDE047',
    statBonus: { str: 1, mag: 0, def: 0, agi: 2 },
    assistKind: 'fetch_food',
    assistCooldownSec: 5.5,
    shopCost: 110,
    unlockStageId: 'ch1_crownhold_keep',
  },
  {
    id: 'iron_badger',
    name: 'Iron Badger',
    nameZh: '铁爪小獾',
    subtitle: 'Heavy Brawler Totem',
    subtitleZh: '蛮力光环 · 力量增幅',
    description: 'Radiates stubborn brute courage, granting +4 STR to melee and juggles.',
    descriptionZh: '散发蛮力战意，提供 +4 力量加成，连招拳拳到肉。',
    emoji: '🦡',
    primaryColor: '#475569',
    accentColor: '#F97316',
    statBonus: { str: 4, mag: 0, def: 1, agi: 0 },
    assistKind: 'str_aura',
    assistCooldownSec: 8,
    shopCost: 140,
    unlockStageId: 'ch_1b_river_rapids',
  },
  {
    id: 'fang_moth',
    name: 'Fang Moth',
    nameZh: '尖牙夜蛾',
    subtitle: 'Ambush Chomp Companion',
    subtitleZh: '吸血奇袭 · 控场咬击',
    description: 'Darts onto the nearest foe to chomp and briefly stun them mid-swing.',
    descriptionZh: '飞扑啃咬最近敌人并造成短暂硬直，打断敌方蓄力。',
    emoji: '🦋',
    primaryColor: '#6D28D9',
    accentColor: '#E879F9',
    statBonus: { str: 2, mag: 1, def: 0, agi: 2 },
    assistKind: 'bite_foe',
    assistCooldownSec: 4.5,
    shopCost: 165,
    unlockStageId: 'ch2_emerald_canopy',
  },
  {
    id: 'glint_fox',
    name: 'Glint Fox',
    nameZh: '寻金小灵狐',
    subtitle: 'Treasure & Gold Scout',
    subtitleZh: '金币猎手 · 发现秘宝',
    description: 'Spots hidden coins in chests and boosts party gold drops by +25%.',
    descriptionZh: '嗅出隐秘宝箱并使全队金币掉落提升 +25%。',
    emoji: '🦊',
    primaryColor: '#D97706',
    accentColor: '#FACC15',
    statBonus: { str: 0, mag: 2, def: 1, agi: 2 },
    assistKind: 'reveal_gold',
    assistCooldownSec: 6,
    shopCost: 175,
    unlockStageId: 'ch3_sky_citadel',
  },
  {
    id: 'frost_lynx',
    name: 'Frost Lynx',
    nameZh: '霜雪小猞猁',
    subtitle: 'Chilling Fang Guardian',
    subtitleZh: '冰牙护卫 · 寒霜减速',
    description: 'Fires crisp ice bolts that chill charging enemies and fortify DEF.',
    descriptionZh: '喷射寒冰弹减速冲锋敌人，并提供稳健防御加成。',
    emoji: '🐱',
    primaryColor: '#0284C7',
    accentColor: '#BAE6FD',
    statBonus: { str: 0, mag: 2, def: 3, agi: 0 },
    assistKind: 'frost_bolt',
    assistCooldownSec: 5,
    shopCost: 210,
    unlockStageId: 'ch4_frostpeak_glacier',
  },
  {
    id: 'truffle_pup',
    name: 'Truffle Pup',
    nameZh: '寻味小猎犬',
    subtitle: 'Banquet Glutton',
    subtitleZh: '烤鸡增效 · 食物回复 +50%',
    description: 'Turns every apple and roast drumstick into a feast (+50% food healing).',
    descriptionZh: '让每口苹果与烤鸡腿回复量提升 +50%，越吃越抗揍。',
    emoji: '🐶',
    primaryColor: '#FB7185',
    accentColor: '#FDE047',
    statBonus: { str: 1, mag: 0, def: 4, agi: 0 },
    assistKind: 'food_boost',
    assistCooldownSec: 7,
    shopCost: 190,
    unlockStageId: 'ch_2b_goblin_siege',
  },
  {
    id: 'spark_owl',
    name: 'Spark Owl',
    nameZh: '电光魔羽枭',
    subtitle: 'Arcane Mana Conduit',
    subtitleZh: '魔力回涌 · 蓝量回复 +35%',
    description: 'Supercharges elemental casting with +35% mana regen and +4 MAG.',
    descriptionZh: '为元素魔法注入高压电光，蓝量回复 +35% 且魔力 +4。',
    emoji: '⚡',
    primaryColor: '#4F46E5',
    accentColor: '#38BDF8',
    statBonus: { str: 0, mag: 4, def: 0, agi: 2 },
    assistKind: 'mana_surge',
    assistCooldownSec: 4,
    shopCost: 245,
    unlockStageId: 'ch6_neon_arcade',
  },
  {
    id: 'golden_paw',
    name: 'Golden Paw Cub',
    nameZh: '黄金猴爪幼灵',
    subtitle: 'Mythic Fortune Mascot',
    subtitleZh: '传说吉运 · 暴击与掉率全升',
    description: 'Blessed mini-paw spirit boosting all stats and rare weapon/gold luck.',
    descriptionZh: '传说猴爪赐福幼灵，全属性增幅并大幅提高稀有掉率。',
    emoji: '🐾',
    primaryColor: '#D97706',
    accentColor: '#FEF08A',
    statBonus: { str: 2, mag: 2, def: 2, agi: 2 },
    assistKind: 'loot_luck',
    assistCooldownSec: 5,
    shopCost: 360,
    unlockStageId: 'ch_3b_necromancer_crypt',
  },
] as const;

export const COMPANION_BY_ID: Readonly<Record<CompanionId, CompanionDef>> = Object.fromEntries(
  COMPANION_CATALOG.map((companion) => [companion.id, companion]),
) as Record<CompanionId, CompanionDef>;

export function getCompanionDef(id: CompanionId): CompanionDef {
  return COMPANION_BY_ID[id];
}
