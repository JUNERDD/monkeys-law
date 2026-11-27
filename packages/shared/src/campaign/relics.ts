import { PLAYER_MOD_NUMERIC_CLAMPS } from '../constants/modLimits.js';
import type { CampaignRelicDef, CampaignRelicId, SquadRelicBonuses } from './types.js';

// ---------------------------------------------------------------------------
// 14 Persistent Squad Relics (8 Standard Draft + 6 Legendary Side-Quest)
// ---------------------------------------------------------------------------

export const CAMPAIGN_RELICS: readonly CampaignRelicDef[] = [
  // 8 Standard Draft Relics
  {
    id: 'relic_titan_heart',
    rarity: 'standard',
    iconEmoji: '❤️',
    accentHex: '#EF4444',
    name: "Titan's Heart",
    nameZh: '泰坦之心',
    description: '+1 extra Hero stock at the start of every chapter.',
    descriptionZh: '每章开局全队英雄额外获得 +1 条生命数。',
    modifiers: { extraStocks: 1 },
  },
  {
    id: 'relic_vamp_fang',
    rarity: 'standard',
    iconEmoji: '🩸',
    accentHex: '#E11D48',
    name: 'Siphon Fang',
    nameZh: '虹吸之牙',
    description: 'Recover -12% accumulated damage on every enemy KO.',
    descriptionZh: '每次击败敌人都可清除自身 12% 累计伤害值。',
    modifiers: { healOnKoPct: 12 },
  },
  {
    id: 'relic_volt_tempo',
    rarity: 'standard',
    iconEmoji: '⚡',
    accentHex: '#0EA5E9',
    name: 'Volt Tempo',
    nameZh: '雷霆节拍',
    description: '+12% movement speed and +18% Ultimate charge rate.',
    descriptionZh: '移动速度提升 12%，终极大招充能速度提升 18%。',
    modifiers: { speedMult: 1.12, ultChargeMult: 1.18 },
  },
  {
    id: 'relic_iron_guard',
    rarity: 'standard',
    iconEmoji: '🛡️',
    accentHex: '#64748B',
    name: 'Bulwark Crest',
    nameZh: '铁壁徽章',
    description: '-15% knockback taken and +30% faster shield regeneration.',
    descriptionZh: '受到击飞力度降低 15%，护盾回复速度提升 30%。',
    modifiers: { knockbackTakenMult: 0.85, shieldRegenMult: 1.3 },
  },
  {
    id: 'relic_crit_edge',
    rarity: 'standard',
    iconEmoji: '⚔️',
    accentHex: '#F59E0B',
    name: 'Crown-Edge Hone',
    nameZh: '王冠利锋',
    description: '+16% damage dealt against all PvE enemies and bosses.',
    descriptionZh: '对所有敌方单位与章节首领造成的伤害提升 16%。',
    modifiers: { damageDealtMult: 1.16 },
  },
  {
    id: 'relic_sky_feather',
    rarity: 'standard',
    iconEmoji: '🪶',
    accentHex: '#38BDF8',
    name: 'Gale Plume',
    nameZh: '疾风羽翼',
    description: '+10% jump impulse and -20% Up-Special recovery cooldown.',
    descriptionZh: '跳跃高度提升 10%，上必杀回场冷却缩短 20%。',
    modifiers: { jumpMult: 1.1, upSpecialCooldownMult: 0.8 },
  },
  {
    id: 'relic_item_smith',
    rarity: 'standard',
    iconEmoji: '🔧',
    accentHex: '#D97706',
    name: 'Artisan Oil',
    nameZh: '工匠秘油',
    description: '+1 bonus durability use on every picked-up stage weapon.',
    descriptionZh: '拾取的所有舞台武器额外获得 +1 次耐久使用次数。',
    modifiers: { weaponBonusUses: 1 },
  },
  {
    id: 'relic_revive_spark',
    rarity: 'standard',
    iconEmoji: '🔥',
    accentHex: '#FB7185',
    name: 'Phoenix Spark',
    nameZh: '复苏星火',
    description: '-35% teammate revive hold time and -20% starting revive damage.',
    descriptionZh: '队友救援耗时缩短 35%，复活后的初始伤害值降低 20%。',
    modifiers: { reviveTimeMult: 0.65, reviveDamageReductionPct: 20 },
  },

  // 4 Legendary Side-Quest Relics
  {
    id: 'relic_canopy_grace',
    rarity: 'legendary',
    iconEmoji: '🌿',
    accentHex: '#10B981',
    name: 'Canopy Grace',
    nameZh: '翡翠树冠恩赐',
    description: '+20% healing effectiveness and +15% jump height from the Forgotten Sprites.',
    descriptionZh: '遗忘精灵的赐福：所有治疗效果提升 20%，跳跃高度提升 15%。',
    sourceSideQuestId: 'sq_sprite_sanctuary',
    modifiers: { healingMult: 1.2, jumpMult: 1.15 },
  },
  {
    id: 'relic_molten_edge',
    rarity: 'legendary',
    iconEmoji: '🌋',
    accentHex: '#EA580C',
    name: 'Molten Forgemaster Edge',
    nameZh: '熔岩锻魂之锋',
    description: '+22% weapon and Smash attack damage tempered by the Ancient Forgemaster.',
    descriptionZh: '远古锻造师淬火遗物：武器攻击与蓄力猛击伤害提升 22%。',
    sourceSideQuestId: 'sq_forge_trials',
    modifiers: { weaponAndSmashDamageMult: 1.22 },
  },
  {
    id: 'relic_paw_blessing',
    rarity: 'legendary',
    iconEmoji: '🐒',
    accentHex: '#A855F7',
    name: "Monkey's Paw Blessing",
    nameZh: '猴爪档案赐福',
    description: '+25% Ultimate charge rate and +10% movement speed without any curse.',
    descriptionZh: '纯净版猴爪秘典：终极大招充能速度提升 25%，移动速度提升 10%。',
    sourceSideQuestId: 'sq_monkey_archive',
    modifiers: { ultChargeMult: 1.25, speedMult: 1.1 },
  },
  {
    id: 'relic_astral_aegis',
    rarity: 'legendary',
    iconEmoji: '✨',
    accentHex: '#FACC15',
    name: 'Astral Mirror Aegis',
    nameZh: '星穹魔镜圣盾',
    description: '+1 Hero stock each chapter and -18% knockback taken from every blow.',
    descriptionZh: '征服暗影倒影的嘉奖：每章额外 +1 生命数，承受击飞降低 18%。',
    sourceSideQuestId: 'sq_shadow_mirror',
    modifiers: { extraStocks: 1, knockbackTakenMult: 0.82 },
  },
  {
    id: 'relic_sunspire_compass',
    rarity: 'legendary',
    iconEmoji: '🧭',
    accentHex: '#F59E0B',
    name: 'Sunspire Caravan Compass',
    nameZh: '日尖商道罗盘',
    description: '+8% movement speed and +25% faster shield regeneration gifted by desert guilds.',
    descriptionZh: '沙海商团馈赠遗物：移动速度提升 8%，护盾回复速度提升 25%。',
    sourceSideQuestId: 'sq_caravan_escort',
    modifiers: { speedMult: 1.08, shieldRegenMult: 1.25 },
  },
  {
    id: 'relic_brass_chronometer',
    rarity: 'legendary',
    iconEmoji: '⏱️',
    accentHex: '#14B8A6',
    name: 'Brass Harbor Chronometer',
    nameZh: '黄铜锚港时计',
    description: '+14% PvE damage dealt and -15% Up-Special cooldown tuned by harbor artificers.',
    descriptionZh: '锚港机枢匠心遗物：对敌军伤害提升 14%，上必杀冷却缩短 15%。',
    sourceSideQuestId: 'sq_harbor_automaton',
    modifiers: { damageDealtMult: 1.14, upSpecialCooldownMult: 0.85 },
  },
] as const;

export const CAMPAIGN_RELIC_BY_ID: Readonly<Record<CampaignRelicId, CampaignRelicDef>> =
  Object.fromEntries(CAMPAIGN_RELICS.map((r) => [r.id, r])) as Record<
    CampaignRelicId,
    CampaignRelicDef
  >;

export function getCampaignRelic(id: CampaignRelicId): CampaignRelicDef {
  return CAMPAIGN_RELIC_BY_ID[id];
}

function clampNum(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

/**
 * Deterministically aggregates active Squad Relics and clamps every multiplier
 * cleanly within `PLAYER_MOD_NUMERIC_CLAMPS` safety invariants.
 */
export function computeSquadRelicBonuses(relicIds: readonly CampaignRelicId[]): SquadRelicBonuses {
  let extraStocks = 0;
  let healOnKoPct = 0;
  let speedMult = 1;
  let ultChargeMult = 1;
  let knockbackTakenMult = 1;
  let shieldRegenMult = 1;
  let damageDealtMult = 1;
  let weaponAndSmashDamageMult = 1;
  let jumpMult = 1;
  let upSpecialCooldownMult = 1;
  let weaponBonusUses = 0;
  let reviveTimeMult = 1;
  let reviveDamageReductionPct = 0;
  let healingMult = 1;

  const seen = new Set<CampaignRelicId>();
  for (const id of relicIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const relic = CAMPAIGN_RELIC_BY_ID[id];
    if (!relic) continue;
    const m = relic.modifiers;
    if (m.extraStocks) extraStocks += m.extraStocks;
    if (m.healOnKoPct) healOnKoPct += m.healOnKoPct;
    if (m.speedMult) speedMult *= m.speedMult;
    if (m.ultChargeMult) ultChargeMult *= m.ultChargeMult;
    if (m.knockbackTakenMult) knockbackTakenMult *= m.knockbackTakenMult;
    if (m.shieldRegenMult) shieldRegenMult *= m.shieldRegenMult;
    if (m.damageDealtMult) damageDealtMult *= m.damageDealtMult;
    if (m.weaponAndSmashDamageMult) weaponAndSmashDamageMult *= m.weaponAndSmashDamageMult;
    if (m.jumpMult) jumpMult *= m.jumpMult;
    if (m.upSpecialCooldownMult) upSpecialCooldownMult *= m.upSpecialCooldownMult;
    if (m.weaponBonusUses) weaponBonusUses += m.weaponBonusUses;
    if (m.reviveTimeMult) reviveTimeMult *= m.reviveTimeMult;
    if (m.reviveDamageReductionPct) reviveDamageReductionPct += m.reviveDamageReductionPct;
    if (m.healingMult) healingMult *= m.healingMult;
  }

  return {
    extraStocks: clampNum(Math.trunc(extraStocks), 0, 3),
    healOnKoPct: clampNum(healOnKoPct, 0, 35),
    speedMult: clampNum(speedMult, PLAYER_MOD_NUMERIC_CLAMPS.speedMult.global.min, 1.8),
    ultChargeMult: clampNum(ultChargeMult, 1.0, 2.5),
    knockbackTakenMult: clampNum(
      knockbackTakenMult,
      PLAYER_MOD_NUMERIC_CLAMPS.knockbackTakenMult.global.min,
      1.0,
    ),
    shieldRegenMult: clampNum(shieldRegenMult, 1.0, 2.5),
    damageDealtMult: clampNum(
      damageDealtMult,
      PLAYER_MOD_NUMERIC_CLAMPS.damageDealtMult.global.min,
      2.2,
    ),
    weaponAndSmashDamageMult: clampNum(weaponAndSmashDamageMult, 1.0, 2.2),
    jumpMult: clampNum(jumpMult, PLAYER_MOD_NUMERIC_CLAMPS.jumpMult.global.min, 1.6),
    upSpecialCooldownMult: clampNum(upSpecialCooldownMult, 0.45, 1.0),
    weaponBonusUses: clampNum(Math.trunc(weaponBonusUses), 0, 3),
    reviveTimeMult: clampNum(reviveTimeMult, 0.35, 1.0),
    reviveDamageReductionPct: clampNum(reviveDamageReductionPct, 0, 60),
    healingMult: clampNum(healingMult, 1.0, 2.2),
  };
}
