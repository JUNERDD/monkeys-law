import { ARENA_EVENT_CATALOG, FIGHTER_CATALOG } from '@monkeys-law/shared';
import type { Locale } from '../types.js';
import { localizeCircuitBreaker } from './rulesAndAwards.js';

const ZH_FLOAT_TEXT_MAP: Readonly<Record<string, string>> = {
  'MEGA SLAP!': '超级拍飞！',
  'TURBO DASH!': '极速冲刺！',
  'IRON ANCHOR!': '钢铁重锚！',
  'IRON BULWARK!': '铁壁震吼！',
  '+1 KO!': '+1 击飞！',
  'SMASH!': '蓄力重击！',
  'METEOR SPIKE!': '陨星扣杀！',
  'PARRY!': '完美弹反！',
  'SHIELD BREAK!': '破盾眩晕！',
  'STAR KO!': '飞向天际！',
  'DOUBLE KO!': '双杀击飞！',
  'SUDDEN DEATH!': '猝死加时！',
  'LAVA RISING!': '岩浆上涨！',
  'STAR ARMOR!': '星辉霸体！',
  'ULTIMATE READY!': '终极大招就绪！',
  'COUNTER!': '荆棘反击！',
  'TIME LOCK!': '黄金时停！',
  'FROZEN!': '寒霜减速！',
  'WEAPON THROW!': '投掷武器！',
  'UNSTOPPABLE!': '势不可挡！',
  'BOOM!': '轰爆！',
  'BREACH!': '破墙！',
  'SHATTER!': '粉碎！',
  'CROWNFALL HAMMER!': '碎冠重锤！',
  'HAMMER!': '碎冠重锤！',
  'BLAST BOMB!': '爆裂定时弹！',
  'BOMB!': '爆裂定时弹！',
  'HEALING PEACH!': '回复蜜桃！',
  'PEACH HEAL!': '回复蜜桃！',
  'STAR ORB!': '无敌星珠！',
  'SLIME BLASTER!': '史莱姆射线枪！',
  'BLASTER!': '史莱姆射线枪！',
  'SPRING MINE!': '弹簧地雷！',
  'STORM KATANA!': '疾风太刀！',
  'KATANA!': '疾风太刀！',
  'TITAN GREATSWORD!': '泰坦巨剑！',
  'GREATSWORD!': '泰坦巨剑！',
  'PLASMA RAILGUN!': '等离子磁轨炮！',
  'RAILGUN!': '等离子磁轨炮！',
  'FROSTBITE STAFF!': '寒霜法杖！',
  'FROST STAFF!': '寒霜法杖！',
  'RAZOR BOOMERANG!': '利刃回旋镖！',
  'BOOMERANG!': '利刃回旋镖！',
  'THUNDER ROD!': '雷霆召唤杖！',
  'LIGHTNING ROD!': '雷霆召唤杖！',
  'OVERDRIVE CORE!': '终极能量核！',
  'ULT CORE!': '终极能量核！',
  '-35% HEAL!': '-35% 回复！',
  '-16% HEAL!': '-16% 回复！',
  '-16% CRYSTAL!': '-16% 水晶回复！',
  'DEFEATED!': '击败！',
  'RING-OUT!': '出界击杀！',
  'RING-OUT BREAK! -20% HP': '出界破防！-20% 血量',
  'BOSS ENRAGED!': '首领狂暴！',
  'PHASE 2!': '第二阶段！',
  'PHASE 3!': '第三阶段！',
  'REVIVED!': '队友复活！',
  'SECRET FOUND!': '发现隐藏彩蛋！',
  'WAVE CLEAR!': '波次清空！',
  'RELIC ACTIVATED!': '遗物生效！',
};

const ZH_FALLBACK_ANNOUNCE_MAP: Readonly<Record<string, string>> = {
  'Moon-Jump Chaos! Low gravity engaged!': '月球弹跳狂潮！低重力模式启动！',
  'Anvil demolition storm! Mind the bridges!': '铁砧爆破风暴来袭！小心石桥坍塌！',
  'Pinball Cage engaged! Ricochet chaos!': '弹球牢笼启动！全场开启反弹狂欢！',
  'Meteor Spike Mania! Heavy hits unleashed!': '陨星扣杀狂潮！重击全面解禁！',
  'Hurricane Crosswind! Hold onto your balconies!': '飓风侧向狂吹！抓紧平台边缘！',
  'Glacial Slippery Decks! No brakes allowed!': '极地滑冰甲板！全场禁止刹车！',
  'Royal Armory Rain! Grab the mega-stage loot!': '王室神装天降！快抢全场高阶补给！',
  'Spicy Damage Roulette! Strike to heal!': '魔鬼辣椒轮盘！进攻就能回血！',
  'Spring Trampoline Floor! Boing your rivals!': '弹簧蹦床地板！把对手弹上云霄！',
  'Karma Duck Squadron deployed! Honk!': '因果鸭子中队出动！嘎嘎！',
  'Moon Gravity ON! Watch the ceiling!': '月球低重力开启！小心撞上天花板！',
  'Demolition weather! Anvils smashing bridges!': '爆破天气来袭！铁砧正在砸毁桥梁！',
  'Greed detected! Release the Karma Ducks!': '检测到贪心愿望！放飞因果鸭子！',
};

const ULTIMATE_NAME_EN_TO_ZH: Readonly<Record<string, string>> = Object.fromEntries(
  FIGHTER_CATALOG.map((fighter) => [fighter.ultimateName.toLowerCase(), fighter.ultimateNameZh]),
);

const ARENA_EVENT_NAME_EN_TO_ZH: Readonly<
  Record<string, { readonly name: string; readonly subtitle: string }>
> = Object.fromEntries(
  ARENA_EVENT_CATALOG.map((ev) => [
    ev.name.en.toLowerCase(),
    { name: ev.name['zh-CN'], subtitle: ev.subtitle['zh-CN'] },
  ]),
);

const LAVA_DMG_FLOAT_RE = /^LAVA \+(\d+)%!$/i;
const HIT_COMBO_FLOAT_RE = /^(\d+) HIT COMBO!$/i;
const HIT_COUNT_FLOAT_RE = /^(\d+) HIT!$/i;
const CRYSTAL_HEAL_FLOAT_RE = /^-(\d+)% CRYSTAL!$/i;
const GENERIC_HEAL_FLOAT_RE = /^-(\d+)% HEAL!$/i;
const ULT_GAIN_FLOAT_RE = /^\+(\d+)%? ULT!$/i;

const KO_ANNOUNCE_RE = /^(.+) KO'd (.+)!$/;
const BLASTED_BY_ANNOUNCE_RE = /^(.+) blasted (.+)!$/;
const BLASTED_OUT_ANNOUNCE_RE = /^(.+) was blasted out!$/;
const ABYSS_ANNOUNCE_RE = /^(.+) plunged into the abyss!$/;
const STAR_KO_ANNOUNCE_RE = /^(.+) blasted into the stars!$/;
const LAVA_KO_ANNOUNCE_RE = /^(.+) (?:was melted by lava|fell into the lava)!$/;
const DOUBLE_KO_ANNOUNCE_RE = /^DOUBLE K\.O\.!(?:\s+(.+))?$/;
const SHIELD_BREAK_ANNOUNCE_RE = /^(.+) broke (.+)'s shield!$/;
const ULTIMATE_UNLEASHED_RE = /^(.+) unleashed (.+)!$/;
const ARENA_EVENT_ANNOUNCE_RE =
  /^(?:(?:WARNING|ALERT|ARENA EVENT)[!:]\s*)?(Meteor Shower|Thunderstorm Strike|Supply Airlift|Hurricane Gale|Volcanic Geysers|Overdrive Surge)(?:\s*(?:incoming[!.]?|[—:-]\s*(.+)))?[!.]?$/i;
const BREAKER_ANNOUNCE_RE =
  /^⚡ (.+) tripped \((runtime errors|CPU timeouts|extreme stall|invalid commands)\)!$/;

export function localizeFloatText(text: string, locale: Locale, textZh?: string): string {
  if (locale === 'en') {
    return text;
  }
  if (textZh && textZh.trim().length > 0) {
    return textZh;
  }

  const exact = ZH_FLOAT_TEXT_MAP[text];
  if (exact) {
    return exact;
  }

  const lavaMatch = LAVA_DMG_FLOAT_RE.exec(text);
  if (lavaMatch?.[1]) {
    return `岩浆 +${lavaMatch[1]}%！`;
  }
  const hitComboMatch = HIT_COMBO_FLOAT_RE.exec(text);
  if (hitComboMatch?.[1]) {
    return `${hitComboMatch[1]} 连超燃连击！`;
  }
  const hitCountMatch = HIT_COUNT_FLOAT_RE.exec(text);
  if (hitCountMatch?.[1]) {
    return `${hitCountMatch[1]} 连击！`;
  }
  const crystalHealMatch = CRYSTAL_HEAL_FLOAT_RE.exec(text);
  if (crystalHealMatch?.[1]) {
    return `-${crystalHealMatch[1]}% 水晶回复！`;
  }
  const genericHealMatch = GENERIC_HEAL_FLOAT_RE.exec(text);
  if (genericHealMatch?.[1]) {
    return `-${genericHealMatch[1]}% 回复！`;
  }
  const ultGainMatch = ULT_GAIN_FLOAT_RE.exec(text);
  if (ultGainMatch?.[1]) {
    return `+${ultGainMatch[1]}% 大招充能！`;
  }

  return text;
}

export function localizeAnnouncementText(text: string, locale: Locale, textZh?: string): string {
  if (locale === 'en') {
    return text;
  }
  if (textZh && textZh.trim().length > 0) {
    return textZh;
  }

  const fallbackExact = ZH_FALLBACK_ANNOUNCE_MAP[text];
  if (fallbackExact) {
    return fallbackExact;
  }
  if (text === 'SUDDEN DEATH! 150% DAMAGE!' || text === 'SUDDEN DEATH!') {
    return '猝死加时！全员 150% 伤害！';
  }

  const doubleKoMatch = DOUBLE_KO_ANNOUNCE_RE.exec(text);
  if (doubleKoMatch) {
    const tail = doubleKoMatch[1] ? localizeAnnouncementText(doubleKoMatch[1], locale) : '';
    return tail ? `双杀击飞！${tail}` : '双杀击飞！';
  }
  const starKoMatch = STAR_KO_ANNOUNCE_RE.exec(text);
  if (starKoMatch?.[1]) {
    return `${starKoMatch[1]} 被轰向天际！`;
  }
  const lavaKoMatch = LAVA_KO_ANNOUNCE_RE.exec(text);
  if (lavaKoMatch?.[1]) {
    return `${lavaKoMatch[1]} 坠入了岩浆！`;
  }
  const shieldBreakMatch = SHIELD_BREAK_ANNOUNCE_RE.exec(text);
  if (shieldBreakMatch?.[1] && shieldBreakMatch[2]) {
    return `${shieldBreakMatch[1]} 击碎了 ${shieldBreakMatch[2]} 的护盾！`;
  }
  const koMatch = KO_ANNOUNCE_RE.exec(text);
  if (koMatch?.[1] && koMatch[2]) {
    return `${koMatch[1]} 击飞了 ${koMatch[2]}！`;
  }
  const blastedOutMatch = BLASTED_OUT_ANNOUNCE_RE.exec(text);
  if (blastedOutMatch?.[1]) {
    return `${blastedOutMatch[1]} 被轰出界外！`;
  }
  const blastedByMatch = BLASTED_BY_ANNOUNCE_RE.exec(text);
  if (blastedByMatch?.[1] && blastedByMatch[2]) {
    return `${blastedByMatch[1]} 轰飞了 ${blastedByMatch[2]}！`;
  }
  const abyssMatch = ABYSS_ANNOUNCE_RE.exec(text);
  if (abyssMatch?.[1]) {
    return `${abyssMatch[1]} 坠入了深渊！`;
  }
  const ultMatch = ULTIMATE_UNLEASHED_RE.exec(text);
  if (ultMatch?.[1] && ultMatch[2]) {
    const rawUlt = ultMatch[2].trim();
    const zhUlt = ULTIMATE_NAME_EN_TO_ZH[rawUlt.toLowerCase()] ?? rawUlt;
    return `${ultMatch[1]} 释放了终极大招【${zhUlt}】！`;
  }
  const eventMatch = ARENA_EVENT_ANNOUNCE_RE.exec(text);
  if (eventMatch?.[1]) {
    const entry = ARENA_EVENT_NAME_EN_TO_ZH[eventMatch[1].toLowerCase()];
    if (entry) {
      return eventMatch[2] ? `${entry.name}！${entry.subtitle}` : `${entry.name}即将降临！`;
    }
  }
  const breakerMatch = BREAKER_ANNOUNCE_RE.exec(text);
  if (breakerMatch?.[1] && breakerMatch[2]) {
    return localizeCircuitBreaker(breakerMatch[1], breakerMatch[2], locale);
  }

  return text;
}
