import type { MatchAward, RuleCardMeta, RuleEvictedMessage } from '@monkeys-law/shared';
import { EN_MESSAGES } from '../locales/en.js';
import { ZH_CN_MESSAGES } from '../locales/zh-CN.js';
import type { Locale, TranslationMessages } from '../types.js';

interface FallbackCardCopy {
  readonly title: string;
  readonly monkeyPawNote: string;
}

const ZH_FALLBACK_CARDS_BY_TITLE: Readonly<Record<string, FallbackCardCopy>> = {
  'Moon-Jump Chaos': {
    title: '月球弹跳狂潮',
    monkeyPawNote: '低重力把每座巨型舞台阳台变成弹射跳台，小心直接飞向天际！',
  },
  'Falling Anvil Rain': {
    title: '天降铁砧雨',
    monkeyPawNote: '沉重卡通铁砧从天而降砸穿阳台与石桥，全员注意头顶！',
  },
  'Pinball Cage Walls': {
    title: '弹球牢笼护墙',
    monkeyPawNote: '高弹力牢笼边界与巨型弹球碰碰柱把巨型舞台变成疯狂弹球机！',
  },
  'Meteor Spike Mania': {
    title: '陨星扣杀狂潮',
    monkeyPawNote: '每次攻击威力大增，空中下砸扣杀还能震裂地板、撼动高塔！',
  },
  'Hurricane Crosswind': {
    title: '飓风侧向狂吹',
    monkeyPawNote: '狂暴横风席卷整座高塔，并且每隔几秒就会突然反转风向！',
  },
  'Glacial Slippery Decks': {
    title: '极地滑冰甲板',
    monkeyPawNote: '全场甲板零摩擦力再加涡轮靴，刹车服务已正式取消！',
  },
  'Royal Armory Rain': {
    title: '王室神装天降',
    monkeyPawNote: '重锤、炸弹、回复蜜桃、星珠与高阶武器雨点般洒满每层平台！',
  },
  'Spicy Damage Roulette': {
    title: '魔鬼辣椒轮盘',
    monkeyPawNote: '全员燃起辣椒烈焰——命中会炙烤对手并顺便为攻击者回血！',
  },
  'Spring Trampoline Floor': {
    title: '弹簧蹦床地板',
    monkeyPawNote: '巨型弹簧蹦床铺满中庭，全员开启冲天空中连招派对！',
  },
  'Karma Duck Squadron': {
    title: '因果鸭子中队',
    monkeyPawNote: '嘎嘎大叫的浮空橡皮鸭跨塔追踪许愿者，贪心必有报应！',
  },
  'Moon-Jump Meteor Madness': {
    title: '月球陨星扣杀狂潮',
    monkeyPawNote: '低重力把每座平台变成发射台，小心防备高空陨星扣杀！',
  },
  'Anvil & Hammer Demolition': {
    title: '铁砧重锤爆破拆迁',
    monkeyPawNote: '沉重铁砧与碎冠重锤倾盆而下，把整座石桥砸得四分五裂！',
  },
  'Monkey Paw Twist': {
    title: '猴爪规则反转',
    monkeyPawNote: '猴爪把这个愿望拧成了全员共享的纯粹竞技场混乱。',
  },
  'Gravity Crush': {
    title: '重力碾压场',
    monkeyPawNote: '首领引爆超重引力，跳跃高度骤降且砸地威力倍增！',
  },
  'Frostbite Drift': {
    title: '极寒滑冰领域',
    monkeyPawNote: '全场甲板瞬间结冰打滑，每步位移都充满变数！',
  },
  'Molten Surge': {
    title: '熔岩狂潮涌动',
    monkeyPawNote: '首领唤醒地热火山喷泉，炽热冲击波席卷高台！',
  },
  'Glitch Invert': {
    title: '故障信号反转',
    monkeyPawNote: '被劫持的街机信号随机触发混乱冲击与弹射边界！',
  },
  'Void Vortex': {
    title: '虚空引力漩涡',
    monkeyPawNote: '深渊引力旋涡席卷舞台，拉扯所有斗士偏离落脚点！',
  },
  'Starlight Overdrive': {
    title: '星穹超载狂飙',
    monkeyPawNote: '星海能量席卷全殿，移速与大招充能同步狂飙！',
  },
};

const ZH_BREAKER_REASONS: Readonly<Record<string, string>> = {
  'runtime errors': '运行时错误',
  'CPU timeouts': 'CPU 超时',
  'extreme stall': '严重卡顿',
  'invalid commands': '非法指令',
};

function getMessagesForServerText(locale: Locale): TranslationMessages {
  return locale === 'zh-CN' ? ZH_CN_MESSAGES : EN_MESSAGES;
}

/**
 * Resolves paired bilingual server/catalog fields (`text`/`textZh`, `title`/`titleZh`,
 * `label`/`labelZh`, `speaker`/`speakerZh`) cleanly according to active locale.
 */
export function pickBilingualText(
  enText: string,
  zhText: string | undefined | null,
  locale: Locale,
): string {
  if (locale === 'zh-CN' && zhText && zhText.trim().length > 0) {
    return zhText;
  }
  return enText;
}

export function localizeFallbackTitle(title: string, locale: Locale): string {
  if (locale === 'en') {
    return title;
  }
  return ZH_FALLBACK_CARDS_BY_TITLE[title]?.title ?? title;
}

export function localizeRuleCard(rule: RuleCardMeta, locale: Locale): RuleCardMeta {
  if (locale === 'en') {
    return rule;
  }
  const fallback = ZH_FALLBACK_CARDS_BY_TITLE[rule.title];
  const nextTitle = rule.titleZh && rule.titleZh.trim().length > 0 ? rule.titleZh : fallback?.title;
  const nextNote =
    rule.monkeyPawNoteZh && rule.monkeyPawNoteZh.trim().length > 0
      ? rule.monkeyPawNoteZh
      : fallback?.monkeyPawNote;

  if (!nextTitle && !nextNote) {
    return rule;
  }
  return {
    ...rule,
    title: nextTitle ?? rule.title,
    monkeyPawNote: nextNote ?? rule.monkeyPawNote,
  };
}

export function localizeEvictedRule(
  ev: Pick<RuleEvictedMessage, 'title' | 'titleZh' | 'monkeyPawNote' | 'monkeyPawNoteZh'>,
  locale: Locale,
): { readonly title: string; readonly monkeyPawNote?: string } {
  if (locale === 'en') {
    return {
      title: ev.title,
      ...(ev.monkeyPawNote !== undefined ? { monkeyPawNote: ev.monkeyPawNote } : {}),
    };
  }
  const fallback = ZH_FALLBACK_CARDS_BY_TITLE[ev.title];
  const title =
    ev.titleZh && ev.titleZh.trim().length > 0 ? ev.titleZh : (fallback?.title ?? ev.title);
  const monkeyPawNote =
    ev.monkeyPawNoteZh && ev.monkeyPawNoteZh.trim().length > 0
      ? ev.monkeyPawNoteZh
      : (fallback?.monkeyPawNote ?? ev.monkeyPawNote);
  return {
    title,
    ...(monkeyPawNote !== undefined ? { monkeyPawNote } : {}),
  };
}

export function localizeCircuitBreaker(
  title: string,
  reason: string,
  locale: Locale,
  titleZh?: string,
): string {
  if (locale === 'en') {
    return `⚡ ${title} tripped (${reason})!`;
  }
  const localizedTitle =
    titleZh && titleZh.trim().length > 0 ? titleZh : localizeFallbackTitle(title, locale);
  const localizedReason = ZH_BREAKER_REASONS[reason] ?? reason;
  return `⚡ ${localizedTitle} 触发熔断（${localizedReason}）！`;
}

export function localizeAward(
  award: MatchAward,
  locale: Locale,
): { readonly title: string; readonly subtitle: string; readonly statLabel: string } {
  const msg = getMessagesForServerText(locale).awards[award.id];
  let statLabel = msg.primaryStatLabel;
  if (award.id === 'dash_menace' && award.statLabel === 'Dashes fired' && msg.fallbackStatLabel) {
    statLabel = msg.fallbackStatLabel;
  } else if (
    award.id === 'chaos_architect' &&
    award.statLabel === 'Wishes cast' &&
    msg.fallbackStatLabel
  ) {
    statLabel = msg.fallbackStatLabel;
  }
  return {
    title: msg.title,
    subtitle: msg.subtitle,
    statLabel,
  };
}
