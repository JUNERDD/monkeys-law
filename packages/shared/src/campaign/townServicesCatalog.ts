import type {
  PveCurioOfferDef,
  PveCurioOfferId,
  PveTownBuffDef,
  PveTownBuffId,
} from './townTypes.js';

// ---------------------------------------------------------------------------
// 4 Inn Meal Buffs & 6 Curio Peddler Offers (Shared Across All 6 Towns)
// ---------------------------------------------------------------------------

export const PVE_TOWN_BUFF_CATALOG: readonly PveTownBuffDef[] = [
  {
    id: 'hearth_stew',
    name: 'Frontier Hearth Stew',
    nameZh: '边境炉火炖肉',
    description: '+25% Max HP for the next expedition stage.',
    descriptionZh: '下一场远征关卡内，全队英雄最大生命值提升 +25%。',
    goldCost: 35,
    accentHex: '#EF4444',
    maxHpPctBonus: 25,
  },
  {
    id: 'stormbrew_tea',
    name: 'Stormbrew Ginger Tea',
    nameZh: '狂岚姜香茗茶',
    description: '+12% Movement Speed and +30% Mana Regen for the next stage.',
    descriptionZh: '下一场关卡内，移动速度 +12% 且法力回复速度 +30%。',
    goldCost: 40,
    accentHex: '#38BDF8',
    moveSpeedPctBonus: 12,
    manaRegenPctBonus: 30,
  },
  {
    id: 'ember_roast',
    name: 'Ember-Spiced Roast Platter',
    nameZh: '余烬香料烤肉拼盘',
    description: '+18% Attack Power against enemies and bosses next stage.',
    descriptionZh: '下一场关卡内，对所有敌军与首领的攻击伤害提升 +18%。',
    goldCost: 50,
    accentHex: '#F97316',
    attackDamagePctBonus: 18,
  },
  {
    id: 'fortune_dumplings',
    name: 'Gilded Fortune Dumplings',
    nameZh: '金箔招财汤包',
    description: '+35% Gold & Loot drop haul across the next stage.',
    descriptionZh: '下一场关卡内，金币与战利品掉落收益提升 +35%。',
    goldCost: 45,
    accentHex: '#FACC15',
    goldDropPctBonus: 35,
  },
] as const;

export const PVE_TOWN_BUFF_BY_ID: Readonly<Record<PveTownBuffId, PveTownBuffDef>> =
  Object.fromEntries(PVE_TOWN_BUFF_CATALOG.map((b) => [b.id, b])) as Record<
    PveTownBuffId,
    PveTownBuffDef
  >;

export function getPveTownBuffDef(id: PveTownBuffId): PveTownBuffDef {
  return PVE_TOWN_BUFF_BY_ID[id];
}

export const PVE_CURIO_CATALOG: readonly PveCurioOfferDef[] = [
  {
    id: 'curio_field_rations',
    kind: 'consumable_pack',
    name: 'Wayfarer Ration Satchel',
    nameZh: '旅人应急补给包',
    description: 'Restocks +2 Healing Potions and +1 Titan Tonic at merchant discount.',
    descriptionZh: '以行商特惠价补充 +2 回复药水与 +1 巨神狂暴饮。',
    goldCost: 65,
    accentHex: '#22C55E',
    potionsDelta: 2,
    tonicsDelta: 1,
    oneTimePerRun: false,
  },
  {
    id: 'curio_titan_crate',
    kind: 'consumable_pack',
    name: 'Siege-Breaker Tonic Crate',
    nameZh: '破城狂暴饮木箱',
    description: 'Packs +2 Titan Tonics for shattering fortified gates and minibosses.',
    descriptionZh: '装满 +2 巨神狂暴饮，专攻重型城门与精英头目。',
    goldCost: 60,
    accentHex: '#F97316',
    tonicsDelta: 2,
    oneTimePerRun: false,
  },
  {
    id: 'curio_training_tome',
    kind: 'stat_tome',
    name: 'Ancient Duelist Manual',
    nameZh: '古斗士修行手札',
    description: 'Grants +1 permanent Hero Stat Point to allocate immediately.',
    descriptionZh: '立即为英雄永久增加 +1 可分配属性点。',
    goldCost: 120,
    accentHex: '#38BDF8',
    statPointsDelta: 1,
    oneTimePerRun: true,
  },
  {
    id: 'curio_spirit_bond',
    kind: 'spirit_tonic',
    name: 'Lantern-Nectar Elixir',
    nameZh: '星灯灵蜜淬露',
    description: 'Grants +180 Hero XP and +1 Healing Potion through spirit resonance.',
    descriptionZh: '通过灵灯共鸣获得 +180 英雄经验与 +1 回复药水。',
    goldCost: 95,
    accentHex: '#A855F7',
    xpDelta: 180,
    potionsDelta: 1,
    oneTimePerRun: true,
  },
  {
    id: 'curio_mystery_relic',
    kind: 'mystery_relic',
    name: 'Sealed Crown Reliquary',
    nameZh: '火漆封缄遗物匣',
    description: 'Unlocks 1 unowned Standard Squad Relic chosen deterministically for your run.',
    descriptionZh: '开启后为全队解锁 1 件尚未拥有的标准小队遗物。',
    goldCost: 160,
    accentHex: '#FACC15',
    grantRandomRelic: true,
    oneTimePerRun: true,
  },
  {
    id: 'curio_wayfarer_charm',
    kind: 'stat_tome',
    name: 'Gilded Wayfarer Codex',
    nameZh: '鎏金行者秘典',
    description: 'Grants +2 permanent Hero Stat Points and +120 XP from harbor archives.',
    descriptionZh: '研读锚港秘藏，立即获得 +2 属性点与 +120 经验。',
    goldCost: 210,
    accentHex: '#14B8A6',
    statPointsDelta: 2,
    xpDelta: 120,
    oneTimePerRun: true,
  },
] as const;

export const PVE_CURIO_BY_ID: Readonly<Record<PveCurioOfferId, PveCurioOfferDef>> =
  Object.fromEntries(PVE_CURIO_CATALOG.map((c) => [c.id, c])) as Record<
    PveCurioOfferId,
    PveCurioOfferDef
  >;

export function getPveCurioOfferDef(id: PveCurioOfferId): PveCurioOfferDef {
  return PVE_CURIO_BY_ID[id];
}
