import { z } from 'zod';

// ---------------------------------------------------------------------------
// 2.5D Belt-Scroll PvE Loot Drops & Battle Mounts
// ---------------------------------------------------------------------------

export const PVE_LOOT_KINDS = [
  'gold_coin',
  'gold_sack',
  'food_apple',
  'food_drumstick',
  'food_roast_feast',
  'potion_heal',
  'titan_tonic',
  'companion_egg',
  'armory_weapon',
] as const;

export type PveLootKind = (typeof PVE_LOOT_KINDS)[number];
export const PveLootKindSchema = z.enum(PVE_LOOT_KINDS);

export interface PveLootDropDef {
  readonly id: PveLootKind;
  readonly name: string;
  readonly nameZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly emoji: string;
  readonly color: string;
  readonly goldValue?: number;
  readonly healPct?: number;
  readonly titanSec?: number;
  readonly pocketItem?: 'potion' | 'tonic';
  readonly ttlSec: number;
}

export const PVE_LOOT_CATALOG: readonly PveLootDropDef[] = [
  {
    id: 'gold_coin',
    name: 'Gold Coin',
    nameZh: '王国金币',
    description: 'Shiny minted coin dropped by foes and smashed crates.',
    descriptionZh: '敌人与木箱掉落的闪亮王国金币。',
    emoji: '🪙',
    color: '#FACC15',
    goldValue: 5,
    ttlSec: 20,
  },
  {
    id: 'gold_sack',
    name: 'Heavy Gold Sack',
    nameZh: '沉甸甸的金袋',
    description: 'Bursting pouch of royal tax coins pilfered by elites.',
    descriptionZh: '精英怪私藏的沉甸甸皇家金袋。',
    emoji: '💰',
    color: '#F59E0B',
    goldValue: 25,
    ttlSec: 24,
  },
  {
    id: 'food_apple',
    name: 'Crisp Orchard Apple',
    nameZh: '脆甜果园苹果',
    description: 'Restores 18% Hero HP immediately on chomp.',
    descriptionZh: '咬下立即回复 18% 英雄生命值。',
    emoji: '🍎',
    color: '#EF4444',
    healPct: 18,
    ttlSec: 18,
  },
  {
    id: 'food_drumstick',
    name: 'Roast Drumstick',
    nameZh: '香烤大鸡腿',
    description: 'Classic beat-em-up floor meat restoring 38% Hero HP.',
    descriptionZh: '经典清版动作神级烤鸡腿，立即回复 38% 生命值。',
    emoji: '🍗',
    color: '#D97706',
    healPct: 38,
    ttlSec: 20,
  },
  {
    id: 'food_roast_feast',
    name: 'Royal Roast Feast',
    nameZh: '皇家烤鸡盛宴',
    description: 'Banquet platter restoring 75% HP to whoever grabs it first.',
    descriptionZh: '豪华烤肉盛宴，抢到立即回复 75% 生命值。',
    emoji: '🍖',
    color: '#B45309',
    healPct: 75,
    ttlSec: 24,
  },
  {
    id: 'potion_heal',
    name: 'Crimson Health Potion',
    nameZh: '猩红生命药水',
    description: 'Stows in your pocket (up to 5) and auto-saves you from 0 HP.',
    descriptionZh: '收入口袋（最多 5 瓶），归零时自动救命或主动饮用。',
    emoji: '🧪',
    color: '#E11D48',
    healPct: 100,
    pocketItem: 'potion',
    ttlSec: 24,
  },
  {
    id: 'titan_tonic',
    name: 'Titan Tonic',
    nameZh: '巨神狂暴饮',
    description: 'Triggers 10s TITAN MODE: giant size, super-armor, gate-smashing might!',
    descriptionZh: '饮下变身 10 秒巨神形态：体型暴涨、霸体加身，一拳轰碎城门！',
    emoji: '⚗️',
    color: '#F97316',
    titanSec: 10,
    pocketItem: 'tonic',
    ttlSec: 24,
  },
  {
    id: 'companion_egg',
    name: 'Spirit Companion Egg',
    nameZh: '灵宠伴生蛋',
    description: 'Unlocks a floating Spirit Companion helper for your squad.',
    descriptionZh: '解锁一只随行作战的灵宠伙伴。',
    emoji: '🥚',
    color: '#38BDF8',
    ttlSec: 30,
  },
  {
    id: 'armory_weapon',
    name: 'Armory Weapon Drop',
    nameZh: '军械库神兵掉落',
    description: 'Permanently unlocks a new weapon in the Kingdom Armory.',
    descriptionZh: '永久解锁一件王国军械库常驻武器。',
    emoji: '⚔️',
    color: '#A855F7',
    ttlSec: 30,
  },
] as const;

export const PVE_LOOT_BY_ID: Readonly<Record<PveLootKind, PveLootDropDef>> = Object.fromEntries(
  PVE_LOOT_CATALOG.map((item) => [item.id, item]),
) as Record<PveLootKind, PveLootDropDef>;

export function getPveLootDef(kind: PveLootKind): PveLootDropDef {
  return PVE_LOOT_BY_ID[kind];
}

// ---------------------------------------------------------------------------
// Rideable PvE Battle Mounts (4)
// ---------------------------------------------------------------------------

export const PVE_MOUNT_KINDS = ['war_boar', 'ram_beetle', 'frost_yak', 'flame_ostrich'] as const;
export type PveMountKind = (typeof PVE_MOUNT_KINDS)[number];
export const PveMountKindSchema = z.enum(PVE_MOUNT_KINDS);

export interface PveMountDef {
  readonly id: PveMountKind;
  readonly name: string;
  readonly nameZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly emoji: string;
  readonly primaryColor: string;
  readonly accentColor: string;
  readonly speedMult: number;
  readonly chargeDamage: number;
  readonly chargeKb: number;
  readonly hp: number;
  readonly element: 'none' | 'fire' | 'ice' | 'earth';
}

export const PVE_MOUNT_CATALOG: readonly PveMountDef[] = [
  {
    id: 'war_boar',
    name: 'Armored War Boar',
    nameZh: '铁甲战猪',
    description: 'Tramples goblin lines with reckless tusk charges and bonus speed.',
    descriptionZh: '披甲冲锋战猪，无情撞飞成排哥布林并提升移速。',
    emoji: '🐗',
    primaryColor: '#78350F',
    accentColor: '#F59E0B',
    speedMult: 1.32,
    chargeDamage: 24,
    chargeKb: 460,
    hp: 90,
    element: 'none',
  },
  {
    id: 'ram_beetle',
    name: 'Siege Ram Beetle',
    nameZh: '攻城重甲独角仙',
    description: 'Heavy horned mount that shatters shields and reinforced castle gates.',
    descriptionZh: '巨角重甲坐骑，专破持盾骑士与加固城门。',
    emoji: '🪲',
    primaryColor: '#1E3A8A',
    accentColor: '#38BDF8',
    speedMult: 1.18,
    chargeDamage: 32,
    chargeKb: 540,
    hp: 130,
    element: 'earth',
  },
  {
    id: 'frost_yak',
    name: 'Glacier Frost Yak',
    nameZh: '冰原霜角牦牛',
    description: 'Breathes chilling bursts that slow charging brutes across icy lanes.',
    descriptionZh: '吐息寒霜减速重甲蛮兵，冰原驰骋如履平地。',
    emoji: '🦬',
    primaryColor: '#0284C7',
    accentColor: '#E0F2FE',
    speedMult: 1.22,
    chargeDamage: 26,
    chargeKb: 480,
    hp: 115,
    element: 'ice',
  },
  {
    id: 'flame_ostrich',
    name: 'Cinder Strider Ostrich',
    nameZh: '烈焰疾风鸵鸟',
    description: 'Blistering sprint speed with scorching fire kicks and high leaps.',
    descriptionZh: '疾风冲刺坐骑，附带炽焰飞踢与高空腾跃。',
    emoji: '🔥',
    primaryColor: '#EA580C',
    accentColor: '#FDE047',
    speedMult: 1.45,
    chargeDamage: 22,
    chargeKb: 430,
    hp: 85,
    element: 'fire',
  },
] as const;

export const PVE_MOUNT_BY_ID: Readonly<Record<PveMountKind, PveMountDef>> = Object.fromEntries(
  PVE_MOUNT_CATALOG.map((m) => [m.id, m]),
) as Record<PveMountKind, PveMountDef>;

export function getPveMountDef(kind: PveMountKind): PveMountDef {
  return PVE_MOUNT_BY_ID[kind];
}
