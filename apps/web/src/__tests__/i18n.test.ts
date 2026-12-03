import {
  AGENT_CONTROL_MODES,
  CALLOUT_PRESET_CATALOG,
  CALLOUT_PRESET_IDS,
  COMPANION_CATALOG,
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  ARENA_EVENT_CATALOG,
  ARENA_EVENT_KINDS,
  CAMPAIGN_RELICS,
  CHALLENGER_FIGHTER_IDS,
  COMPILE_ORIGINS,
  CREDENTIAL_BACKEND_KINDS,
  DIFFICULTY_LEVELS,
  DM_BOSS_AGGRESSIONS,
  DM_MATCH_OUTCOMES,
  EASTER_EGG_CATALOG,
  ENEMY_ARCHETYPE_CATALOG,
  FAIRNESS_MODES,
  FIGHTER_AWAKENING_CATALOG,
  FIGHTER_CATALOG,
  FIGHTER_IDS,
  LLM_PROVIDERS,
  LOCAL_TOWN_RESIDENT_DEFS,
  MAIN_CAMPAIGN_CHAPTERS,
  MAP_IDS,
  MAP_PICKUP_KINDS,
  MAP_SIZE_TIERS,
  MATCH_AWARD_IDS,
  MOD_CATEGORIES,
  PARTICIPANT_ROLES,
  PROVIDER_SERVICES,
  PVE_ARMORY_WEAPONS,
  PVE_BOUNTY_CATALOG,
  PVE_BOUNTY_OBJECTIVE_KINDS,
  PVE_CROSSROADS_ENCOUNTERS,
  PVE_CURIO_CATALOG,
  PVE_KINGDOMS,
  PVE_LOOT_CATALOG,
  PVE_MOUNT_CATALOG,
  PVE_NPC_CATALOG,
  PVE_NPC_ROLES,
  PVE_NPC_SERVICE_KINDS,
  PVE_TOWN_BUFF_CATALOG,
  PVE_TOWN_CATALOG,
  PVE_WORLD_MAP_NODES,
  SERVER_ERROR_CODES,
  SIDE_QUEST_MISSIONS,
  SOVEREIGN_SEAL_DEFS,
  TACTICAL_STANCES,
  WEAPON_CATALOG,
  WISH_SLOT_STATES,
} from '@monkeys-law/shared';
import type { MatchAward, RuleCardMeta } from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  EN_MESSAGES,
  LOCALE_CATALOG,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  ZH_CN_MESSAGES,
  detectBrowserLocale,
  detectInitialLocale,
  detectQueryLocale,
  getLocaleMeta,
  getMessages,
  getNextLocale,
  hasSavedLocalePreference,
  localizeAnnouncementText,
  localizeAward,
  localizeCatalogError,
  localizeCircuitBreaker,
  localizeCredentialBackendDetail,
  localizeEvictedRule,
  localizeFallbackTitle,
  localizeFloatText,
  localizeLlmNotice,
  localizeRuleCard,
  localizeServerError,
  localizeTerminalDisconnect,
  normalizeLocale,
  saveLocalePreference,
} from '../i18n/index.js';
import { pickBilingualText } from '../i18n/serverText.js';
import * as webRootExports from '../index.js';
import { GRAPHICS_PRESETS, GRAPHICS_QUALITY_TIERS } from '../render/graphicsSettings.js';
import { formatRuleOrigin } from '../ui/CardReveal.js';
import { CAMERA_MODES } from '../ui/cameraMode.js';
import {
  CATEGORY_META,
  formatFairnessLabel,
  formatWishSlotStatus,
  getCategoryLabel,
} from '../ui/primitives.js';
import { getWishIdeas, pickRandomWishIdeaIndices, pickRandomWishIdeas } from '../ui/wishIdeas.js';

class MemoryStorage implements Storage {
  private readonly store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

describe('i18n locale detection, persistence, and catalog completeness', () => {
  it('normalizes Chinese and English locale tags cleanly and rejects unsupported tags', () => {
    expect(normalizeLocale('zh')).toBe('zh-CN');
    expect(normalizeLocale('zh-CN')).toBe('zh-CN');
    expect(normalizeLocale('zh_Hans_SG')).toBe('zh-CN');
    expect(normalizeLocale('zh-TW')).toBe('zh-CN');
    expect(normalizeLocale('en')).toBe('en');
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('EN_gb')).toBe('en');
    expect(normalizeLocale('fr-FR')).toBeNull();
    expect(normalizeLocale('')).toBeNull();
    expect(normalizeLocale(undefined)).toBeNull();
  });

  it('prefers saved localStorage preference over navigator languages, with graceful fallback', () => {
    const storage = new MemoryStorage();

    // Auto-detects Chinese from navigator languages when nothing saved
    expect(detectInitialLocale({ storage, languages: ['ja-JP', 'zh-CN', 'en-US'] })).toBe('zh-CN');
    expect(detectInitialLocale({ storage, languages: ['en-GB', 'zh-CN'] })).toBe('en');
    expect(detectInitialLocale({ storage, languages: ['de-DE'], language: 'fr-FR' })).toBe(
      DEFAULT_LOCALE,
    );

    // Persisted preference overrides navigator language
    saveLocalePreference('zh-CN', storage);
    expect(storage.getItem(LOCALE_STORAGE_KEY)).toBe('zh-CN');
    expect(detectInitialLocale({ storage, languages: ['en-US'] })).toBe('zh-CN');

    saveLocalePreference('en', storage);
    expect(detectInitialLocale({ storage, languages: ['zh-CN'] })).toBe('en');

    // Handles storage throwing errors gracefully
    const brokenStorage: Storage = {
      length: 0,
      clear: () => {
        throw new Error('blocked');
      },
      getItem: () => {
        throw new Error('blocked');
      },
      key: () => null,
      removeItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => saveLocalePreference('zh-CN', brokenStorage)).not.toThrow();
    expect(detectInitialLocale({ storage: brokenStorage, languages: ['zh-Hans'] })).toBe('zh-CN');
  });

  it('supports URL query language overrides (?lang / ?locale) and direct browser detection', () => {
    const storage = new MemoryStorage();
    expect(hasSavedLocalePreference(storage)).toBe(false);
    expect(detectQueryLocale('?lang=zh-CN')).toBe('zh-CN');
    expect(detectQueryLocale('?locale=en-US')).toBe('en');
    expect(detectQueryLocale('?lang=fr-FR')).toBeNull();
    expect(detectQueryLocale('')).toBeNull();

    // URL query overrides saved localStorage and browser languages without mutating storage
    saveLocalePreference('zh-CN', storage);
    expect(hasSavedLocalePreference(storage)).toBe(true);
    expect(detectInitialLocale({ storage, search: '?lang=en', languages: ['zh-CN'] })).toBe('en');
    expect(storage.getItem(LOCALE_STORAGE_KEY)).toBe('zh-CN');

    // detectBrowserLocale inspects languages array first, then single language, then DEFAULT_LOCALE
    expect(detectBrowserLocale({ languages: ['fr-FR', 'zh-HK'], language: 'en-US' })).toBe('zh-CN');
    expect(detectBrowserLocale({ languages: [], language: 'zh-TW' })).toBe('zh-CN');
    expect(detectBrowserLocale({ languages: ['ja-JP'], language: 'ko-KR' })).toBe(DEFAULT_LOCALE);
  });

  it('cycles supported locales and provides metadata for every locale', () => {
    expect(SUPPORTED_LOCALES).toEqual(['en', 'zh-CN']);
    expect(LOCALE_CATALOG.map((m) => m.code)).toEqual(['en', 'zh-CN']);
    expect(getNextLocale('en')).toBe('zh-CN');
    expect(getNextLocale('zh-CN')).toBe('en');
    expect(getLocaleMeta('en').htmlLang).toBe('en');
    expect(getLocaleMeta('zh-CN').htmlLang).toBe('zh-CN');
  });

  it('provides complete, non-empty en and zh-CN entries for all enums, 6 fighters, 13 weapons, 6 arena events, controls, HUD, awards, and wish ideas', () => {
    expect(EN_MESSAGES.common.secondsShort(12)).toBe('12s');
    expect(ZH_CN_MESSAGES.common.secondsShort(12)).toBe('12秒');

    for (const locale of SUPPORTED_LOCALES) {
      const msg = getMessages(locale);
      for (const mapId of MAP_IDS) {
        expect(msg.maps[mapId].name.length).toBeGreaterThan(0);
        expect(msg.maps[mapId].shortName.length).toBeGreaterThan(0);
        expect(msg.maps[mapId].featureSummary.length).toBeGreaterThan(0);
      }
      expect(FIGHTER_IDS).toHaveLength(10);
      expect(CHALLENGER_FIGHTER_IDS).toHaveLength(4);
      for (const fighterId of FIGHTER_IDS) {
        const f = msg.fighters[fighterId];
        expect(f.name.length).toBeGreaterThan(0);
        expect(f.title.length).toBeGreaterThan(0);
        expect(f.specialName.length).toBeGreaterThan(0);
        expect(f.upSpecialName.length).toBeGreaterThan(0);
        expect(f.specialDesc.length).toBeGreaterThan(0);
        expect(f.downSpecialName.length).toBeGreaterThan(0);
        expect(f.downSpecialDesc.length).toBeGreaterThan(0);
        expect(f.ultimateName.length).toBeGreaterThan(0);
        expect(f.ultimateDesc.length).toBeGreaterThan(0);
      }
      expect(MAP_PICKUP_KINDS).toHaveLength(13);
      expect(WEAPON_CATALOG).toHaveLength(13);
      for (const itemKind of MAP_PICKUP_KINDS) {
        expect(msg.items[itemKind].length).toBeGreaterThan(0);
      }
      expect(ARENA_EVENT_KINDS).toHaveLength(6);
      expect(ARENA_EVENT_CATALOG).toHaveLength(6);
      for (const eventKind of ARENA_EVENT_KINDS) {
        expect(msg.arenaEvents[eventKind].name.length).toBeGreaterThan(0);
        expect(msg.arenaEvents[eventKind].subtitle.length).toBeGreaterThan(0);
      }
      for (const category of MOD_CATEGORIES) {
        expect(getCategoryLabel(category, locale).length).toBeGreaterThan(0);
        expect('label' in CATEGORY_META[category]).toBe(false);
      }
      for (const mode of FAIRNESS_MODES) {
        expect(formatFairnessLabel(mode, locale).length).toBeGreaterThan(0);
      }
      for (const status of WISH_SLOT_STATES) {
        expect(formatWishSlotStatus(status, locale).label.length).toBeGreaterThan(0);
      }
      for (const origin of COMPILE_ORIGINS) {
        expect(formatRuleOrigin(origin, locale).length).toBeGreaterThan(0);
      }
      for (const awardId of MATCH_AWARD_IDS) {
        expect(msg.awards[awardId].title.length).toBeGreaterThan(0);
        expect(msg.awards[awardId].subtitle.length).toBeGreaterThan(0);
        expect(msg.awards[awardId].primaryStatLabel.length).toBeGreaterThan(0);
      }

      // Upgraded controls, HUD & transport keys
      expect(msg.controls.downSkillKey.length).toBeGreaterThan(0);
      expect(msg.controls.downSkillLabel.length).toBeGreaterThan(0);
      expect(msg.controls.ultimateKey.length).toBeGreaterThan(0);
      expect(msg.controls.ultimateLabel.length).toBeGreaterThan(0);
      expect(msg.controls.throwKey.length).toBeGreaterThan(0);
      expect(msg.controls.throwLabel.length).toBeGreaterThan(0);

      expect(msg.phaseBanners.ultimateReady.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.ultimateCharging(72).length).toBeGreaterThan(0);
      expect(msg.phaseBanners.comboLabel(4).length).toBeGreaterThan(0);
      expect(msg.phaseBanners.eventIncoming.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.eventActive.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.weaponAmmoAria('Katana', 3, 6).length).toBeGreaterThan(0);
      expect(msg.phaseBanners.skillCooldownReady.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.skill1Short.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.skill2Short.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.skill3Short.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.ultShort.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.stageCollapse(42)).toContain('42%');
      expect(msg.phaseBanners.stageCollapseSub.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.armorLabel(64, 80)).toContain('64/80');
      expect(msg.phaseBanners.armorShort(64, 80)).toContain('64/80');
      expect(msg.phaseBanners.armorBroken.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.armorBrokenShort.length).toBeGreaterThan(0);
      expect(msg.phaseBanners.armorAria(64, 80, false).length).toBeGreaterThan(0);
      expect(msg.phaseBanners.armorAria(0, 80, true).length).toBeGreaterThan(0);

      expect(msg.transport.invalidMessage.length).toBeGreaterThan(0);
      expect(msg.transport.connectionClosed.length).toBeGreaterThan(0);
      expect(msg.transport.protocolError.length).toBeGreaterThan(0);
      expect(msg.transport.invalidResponse.length).toBeGreaterThan(0);
    }

    expect(ZH_CN_MESSAGES.wishModal.ideas.length).toBe(EN_MESSAGES.wishModal.ideas.length);
    expect(getWishIdeas('zh-CN').length).toBeGreaterThanOrEqual(20);
    expect(pickRandomWishIdeas(3, [], 'zh-CN')).toHaveLength(3);
    expect(pickRandomWishIdeaIndices(3, [0, 1, 2], 24)).toHaveLength(3);
    expect(formatRuleOrigin('compiled', 'zh-CN')).toBe('AI 编译');
    expect(formatRuleOrigin('fallback', 'zh-CN')).toBe('裁判预设库');
  });
});

describe('i18n server/engine dynamic text localization', () => {
  it('localizes all 10 current arena fallback cards, prefers titleZh/monkeyPawNoteZh, and handles evicted rules', () => {
    const currentFallbackTitles = [
      'Moon-Jump Chaos',
      'Falling Anvil Rain',
      'Pinball Cage Walls',
      'Meteor Spike Mania',
      'Hurricane Crosswind',
      'Glacial Slippery Decks',
      'Royal Armory Rain',
      'Spicy Damage Roulette',
      'Spring Trampoline Floor',
      'Karma Duck Squadron',
      'Moon-Jump Meteor Madness',
      'Anvil & Hammer Demolition',
      'Monkey Paw Twist',
    ] as const;

    for (const title of currentFallbackTitles) {
      const rule: RuleCardMeta = {
        id: `mod_${title}`,
        title,
        monkeyPawNote: 'English fallback note for testing.',
        category: 'chaos',
        iconEmoji: '⚡',
        fairnessMode: 'symmetric',
        origin: 'fallback',
      };
      const zhCard = localizeRuleCard(rule, 'zh-CN');
      expect(zhCard.title).not.toBe(title);
      expect(zhCard.title).toMatch(/[\u3400-\u9fff]/);
      expect(zhCard.monkeyPawNote).toMatch(/[\u3400-\u9fff]/);
      expect(localizeFallbackTitle(title, 'zh-CN')).toBe(zhCard.title);
      expect(localizeRuleCard(rule, 'en')).toEqual(rule);
    }

    // Bilingual AI rule card prefers titleZh and monkeyPawNoteZh in zh-CN
    const bilingualRule: RuleCardMeta = {
      id: 'mod_ai_bilingual',
      title: 'Laser Cats',
      titleZh: '激光猫风暴',
      monkeyPawNote: 'Meow beams bounce across the arena for everyone!',
      monkeyPawNoteZh: '喵星激光光束在全场来回弹射，人人有份！',
      category: 'chaos',
      iconEmoji: '🐱',
      fairnessMode: 'symmetric',
      origin: 'compiled',
    };
    const localizedBilingual = localizeRuleCard(bilingualRule, 'zh-CN');
    expect(localizedBilingual.title).toBe('激光猫风暴');
    expect(localizedBilingual.monkeyPawNote).toBe('喵星激光光束在全场来回弹射，人人有份！');
    expect(localizeRuleCard(bilingualRule, 'en').title).toBe('Laser Cats');

    // Evicted rule localization prefers titleZh then fallback map
    expect(localizeEvictedRule({ title: 'Laser Cats', titleZh: '激光猫风暴' }, 'zh-CN').title).toBe(
      '激光猫风暴',
    );
    expect(localizeEvictedRule({ title: 'Pinball Cage Walls' }, 'zh-CN').title).toBe(
      '弹球牢笼护墙',
    );
    expect(localizeCircuitBreaker('Falling Anvil Rain', 'CPU timeouts', 'zh-CN')).toBe(
      '⚡ 天降铁砧雨 触发熔断（CPU 超时）！',
    );
  });

  it('localizes all 10 current fallback announcements, DOUBLE K.O. variants, Ultimates, and Arena Events', () => {
    const currentFallbackAnnouncements = [
      'Moon-Jump Chaos! Low gravity engaged!',
      'Anvil demolition storm! Mind the bridges!',
      'Pinball Cage engaged! Ricochet chaos!',
      'Meteor Spike Mania! Heavy hits unleashed!',
      'Hurricane Crosswind! Hold onto your balconies!',
      'Glacial Slippery Decks! No brakes allowed!',
      'Royal Armory Rain! Grab the mega-stage loot!',
      'Spicy Damage Roulette! Strike to heal!',
      'Spring Trampoline Floor! Boing your rivals!',
      'Karma Duck Squadron deployed! Honk!',
    ] as const;

    for (const line of currentFallbackAnnouncements) {
      const zh = localizeAnnouncementText(line, 'zh-CN');
      expect(zh).not.toBe(line);
      expect(zh).toMatch(/[\u3400-\u9fff]/);
    }

    // Explicit textZh override takes precedence in zh-CN
    expect(localizeAnnouncementText('Custom AI announce!', 'zh-CN', '自定义中文播报！')).toBe(
      '自定义中文播报！',
    );
    expect(localizeAnnouncementText('Custom AI announce!', 'en', '自定义中文播报！')).toBe(
      'Custom AI announce!',
    );

    // DOUBLE K.O. variants (KO'd, blasted, was blasted out)
    expect(localizeAnnouncementText('DOUBLE K.O.!', 'zh-CN')).toBe('双杀击飞！');
    expect(localizeAnnouncementText("DOUBLE K.O.! Alice KO'd Bob!", 'zh-CN')).toBe(
      '双杀击飞！Alice 击飞了 Bob！',
    );
    expect(localizeAnnouncementText('DOUBLE K.O.! Alice blasted Bob!', 'zh-CN')).toBe(
      '双杀击飞！Alice 轰飞了 Bob！',
    );
    expect(localizeAnnouncementText('DOUBLE K.O.! Bob was blasted out!', 'zh-CN')).toBe(
      '双杀击飞！Bob 被轰出界外！',
    );

    // Other combat announcements
    expect(localizeAnnouncementText("Alice KO'd Bob!", 'zh-CN')).toBe('Alice 击飞了 Bob！');
    expect(localizeAnnouncementText('Bob plunged into the abyss!', 'zh-CN')).toBe(
      'Bob 坠入了深渊！',
    );
    expect(localizeAnnouncementText('SUDDEN DEATH! 150% DAMAGE!', 'zh-CN')).toBe(
      '猝死加时！全员 150% 伤害！',
    );
    expect(localizeAnnouncementText('Volt Bean blasted into the stars!', 'zh-CN')).toBe(
      'Volt Bean 被轰向天际！',
    );
    expect(localizeAnnouncementText('Bramble fell into the lava!', 'zh-CN')).toBe(
      'Bramble 坠入了岩浆！',
    );
    expect(localizeAnnouncementText("Bramble broke Peachy's shield!", 'zh-CN')).toBe(
      'Bramble 击碎了 Peachy 的护盾！',
    );
    expect(localizeAnnouncementText('⚡ Pinball Cage Walls tripped (CPU timeouts)!', 'zh-CN')).toBe(
      '⚡ 弹球牢笼护墙 触发熔断（CPU 超时）！',
    );

    // All 6 Fighter Ultimate announcements
    for (const fighter of FIGHTER_CATALOG) {
      const zhUlt = localizeAnnouncementText(
        `${fighter.name} unleashed ${fighter.ultimateName}!`,
        'zh-CN',
      );
      expect(zhUlt).toContain(fighter.ultimateNameZh);
    }

    // All 6 Arena Event announcements
    for (const ev of ARENA_EVENT_CATALOG) {
      const zhEv = localizeAnnouncementText(`WARNING! ${ev.name.en} incoming!`, 'zh-CN');
      expect(zhEv).toContain(ev.name['zh-CN']);
    }
  });

  it('localizes all awards consistently in both en and zh-CN matching matchMachine.ts', () => {
    const awards: readonly MatchAward[] = [
      {
        id: 'gravitys_favorite',
        title: "Gravity's Favorite",
        subtitle: 'Most enthusiastic visitor to the blast zones',
        iconEmoji: '🌋',
        winnerPlayerId: 'p1',
        winnerName: 'Alice',
        statLabel: 'Blast-zone KOs taken',
        statValue: 4,
      },
      {
        id: 'dash_menace',
        title: 'Knockout Menace',
        subtitle: 'Turned Damage % into low-Earth orbit',
        iconEmoji: '💥',
        winnerPlayerId: 'p2',
        winnerName: 'Bob',
        statLabel: 'Damage % dealt',
        statValue: 320,
      },
      {
        id: 'chaos_architect',
        title: 'Chaos Architect',
        subtitle: 'Unleashed the wildest Monkey Paw rule mayhem',
        iconEmoji: '🐒',
        winnerPlayerId: 'p3',
        winnerName: 'Cara',
        statLabel: 'Mod chaos triggers',
        statValue: 11,
      },
      {
        id: 'edge_walker',
        title: 'Ledge Legend',
        subtitle: 'Lived dangerously off-stage and lived to tell the tale',
        iconEmoji: '🩰',
        winnerPlayerId: 'p4',
        winnerName: 'Dan',
        statLabel: 'Seconds off-stage',
        statValue: 18,
      },
    ];

    expect(localizeAward(awards[0]!, 'en').statLabel).toBe('Blast-zone KOs taken');
    expect(localizeAward(awards[0]!, 'zh-CN').statLabel).toBe('被击飞次数');

    expect(localizeAward(awards[1]!, 'en').title).toBe('Knockout Menace');
    expect(localizeAward(awards[1]!, 'en').statLabel).toBe('Damage % dealt');
    expect(localizeAward(awards[1]!, 'zh-CN').title).toBe('重击霸主');
    expect(localizeAward(awards[1]!, 'zh-CN').statLabel).toBe('造成伤害 %');
    expect(localizeAward({ ...awards[1]!, statLabel: 'Dashes fired' }, 'zh-CN').statLabel).toBe(
      '冲刺次数',
    );

    expect(localizeAward(awards[2]!, 'zh-CN').statLabel).toBe('规则触发次数');
    expect(localizeAward({ ...awards[2]!, statLabel: 'Wishes cast' }, 'zh-CN').statLabel).toBe(
      '许愿次数',
    );

    expect(localizeAward(awards[3]!, 'en').title).toBe('Ledge Legend');
    expect(localizeAward(awards[3]!, 'en').statLabel).toBe('Seconds off-stage');
    expect(localizeAward(awards[3]!, 'zh-CN').title).toBe('悬崖传奇');
    expect(localizeAward(awards[3]!, 'zh-CN').statLabel).toBe('场外滞留秒数');
  });

  it('localizes static & dynamic engine floats including all 13 weapons, lava, crystals, combos, and skills', () => {
    const expectedFloats: readonly [string, string][] = [
      ['LAVA RISING!', '岩浆上涨！'],
      ['-16% CRYSTAL!', '-16% 水晶回复！'],
      ['-35% HEAL!', '-35% 回复！'],
      ['STAR ARMOR!', '星辉霸体！'],
      ['ULTIMATE READY!', '终极大招就绪！'],
      ['IRON BULWARK!', '铁壁震吼！'],
      ['COUNTER!', '荆棘反击！'],
      ['TIME LOCK!', '黄金时停！'],
      ['FROZEN!', '寒霜减速！'],
      ['WEAPON THROW!', '投掷武器！'],
      ['UNSTOPPABLE!', '势不可挡！'],
      ['CROWNFALL HAMMER!', '碎冠重锤！'],
      ['BLAST BOMB!', '爆裂定时弹！'],
      ['HEALING PEACH!', '回复蜜桃！'],
      ['STAR ORB!', '无敌星珠！'],
      ['SLIME BLASTER!', '史莱姆射线枪！'],
      ['SPRING MINE!', '弹簧地雷！'],
      ['STORM KATANA!', '疾风太刀！'],
      ['TITAN GREATSWORD!', '泰坦巨剑！'],
      ['PLASMA RAILGUN!', '等离子磁轨炮！'],
      ['FROSTBITE STAFF!', '寒霜法杖！'],
      ['RAZOR BOOMERANG!', '利刃回旋镖！'],
      ['THUNDER ROD!', '雷霆召唤杖！'],
      ['OVERDRIVE CORE!', '终极能量核！'],
      ['LAVA +12%!', '岩浆 +12%！'],
      ['3 HIT!', '3 连击！'],
      ['5 HIT COMBO!', '5 连超燃连击！'],
      ['+45% ULT!', '+45% 大招充能！'],
    ];

    for (const [enFloat, zhExpected] of expectedFloats) {
      expect(localizeFloatText(enFloat, 'zh-CN')).toBe(zhExpected);
      expect(localizeFloatText(enFloat, 'en')).toBe(enFloat);
    }

    // Explicit textZh takes precedence in zh-CN
    expect(localizeFloatText('SPECIAL!', 'zh-CN', '绝技触发！')).toBe('绝技触发！');
  });

  it('covers ALL ServerErrorCodes, transport/provider error codes, and catalogError with zero raw English leak into zh-CN', () => {
    const allErrorCodes = [
      ...SERVER_ERROR_CODES,
      'MATCH_NOT_FOUND',
      'NO_ACTIVE_RULES',
      'INVALID_DECK',
      'INSECURE_TRANSPORT',
      'INVALID_RESPONSE',
      'PROTOCOL_ERROR',
      'INVALID_REQUEST',
      'INVALID_LLM_CONFIG',
      'INVALID_PROVIDER_CONFIG',
      'FORBIDDEN',
      'NOT_FOUND',
      'PROVIDER_NOT_FOUND',
      'CONFLICT',
      'BASE_URL_KEY_REENTRY_REQUIRED',
      'ANTHROPIC_OAUTH_TOKEN_FORBIDDEN',
      'CREDENTIAL_BACKEND_UNAVAILABLE',
      'CREDENTIAL_UNREADABLE',
      'CREDENTIAL_MISSING',
      'PROVIDER_NOT_CONNECTED',
      'INVALID_CONFIG',
      'SSRF_BLOCKED',
      'HTTP_ERROR',
      'REDIRECT_BLOCKED',
      'RESPONSE_TOO_LARGE',
      'TIMEOUT',
      'ABORTED',
      'NETWORK_ERROR',
      'INVALID_RESPONSE_JSON',
      'BAD_REQUEST',
      'REQUEST_ABORTED',
      'INVALID_JSON',
      'PAYLOAD_TOO_LARGE',
      'BODY_TOO_LARGE',
      'HOST_UNAVAILABLE',
    ] as const;

    for (const code of allErrorCodes) {
      const zhText = localizeServerError(code, 'Raw English diagnostic error', 'zh-CN');
      expect(zhText).not.toContain('Raw English diagnostic error');
      expect(zhText).toMatch(/[\u3400-\u9fff]/);

      const enFallback = localizeServerError(code, '', 'en');
      expect(enFallback.length).toBeGreaterThan(4);
    }

    // INVALID_PHASE sub-messages in zh-CN
    expect(
      localizeServerError(
        'INVALID_PHASE',
        'Fighter selection is only available in the lobby.',
        'zh-CN',
      ),
    ).toContain('切换斗士');
    expect(localizeServerError('INVALID_PHASE', 'Wish rejected (STALE_EPOCH).', 'zh-CN')).toContain(
      '许愿阶段',
    );

    // Catalog error localization (zero raw English leak in zh-CN)
    expect(localizeCatalogError('Upstream returned HTTP 401 Unauthorized', 'zh-CN')).toContain(
      'HTTP 401',
    );
    expect(localizeCatalogError('Request timed out after 5000ms', 'zh-CN')).toContain('超时');
    expect(localizeCatalogError('ECONNREFUSED 127.0.0.1:11434', 'zh-CN')).toContain('网络');
    expect(localizeCatalogError('Unexpected mystery failure xyz', 'zh-CN')).not.toContain(
      'mystery',
    );
    expect(localizeCatalogError('Unexpected mystery failure xyz', 'en')).toBe(
      'Unexpected mystery failure xyz',
    );

    // Credential backend detail tooltip localization (zero raw English leak in zh-CN)
    const credentialBackendCases: readonly [string, string][] = [
      ['OS keyring (keychain) is available.', 'keychain'],
      ['OS keyring (credential-manager) ready.', 'credential-manager'],
      ['OS keyring (secret-service) is unavailable.', 'secret-service'],
      ['OS keyring module is unavailable.', 'unavailable'],
      ['OS keyring is not supported on platform freebsd.', 'unavailable'],
      ['Optional @napi-rs/keyring package is not installed or failed to load.', 'unavailable'],
      ['AES-256-GCM encrypted local credential file (0600 permissions).', 'encrypted-file'],
      ['Volatile in-memory credential store (not persisted across restarts).', 'memory'],
      ['Unknown backend status text', 'memory'],
    ];
    for (const [detail, backend] of credentialBackendCases) {
      expect(localizeCredentialBackendDetail(detail, backend, 'en')).toBe(detail);
      const zhDetail = localizeCredentialBackendDetail(detail, backend, 'zh-CN');
      expect(zhDetail).toMatch(/[\u3400-\u9fff]/);
      expect(zhDetail).not.toContain('Volatile');
      expect(zhDetail).not.toContain('OS keyring');
      expect(zhDetail).not.toContain('Unknown backend');
    }

    // Root barrel export parity check (apps/web/src/index.ts)
    expect(webRootExports.localizeCatalogError).toBe(localizeCatalogError);
    expect(webRootExports.localizeCircuitBreaker).toBe(localizeCircuitBreaker);
    expect(webRootExports.localizeCredentialBackendDetail).toBe(localizeCredentialBackendDetail);
    expect(webRootExports.localizeEvictedRule).toBe(localizeEvictedRule);

    // LLM notices & disconnect notices
    expect(localizeLlmNotice('Host enabled BYOK AI mode for this room.', 'zh-CN')).toContain(
      '自带 AI 密钥',
    );
    expect(localizeLlmNotice('Server default LLM provider updated.', 'zh-CN')).toBe(
      '服务器默认 AI 模型服务商已更新。',
    );
    expect(
      localizeTerminalDisconnect(
        {
          code: 4000,
          reason: 'replaced_by_reconnect',
          replaced: true,
          message: 'Session replaced.',
        },
        'zh-CN',
      ),
    ).toContain('标签页');
    for (const reason of [
      'P2P_ROOM_OFFLINE',
      'P2P_SIGNALING_FAILED',
      'P2P_ICE_FAILED',
      'HOST_CLOSED',
      'ROOM_FULL',
      'ROOM_NOT_FOUND',
    ] as const) {
      const info = {
        code: 4004,
        reason,
        replaced: false,
        message: `Disconnected (${reason}).`,
      };
      const enLocalized = localizeTerminalDisconnect(info, 'en');
      const zhLocalized = localizeTerminalDisconnect(info, 'zh-CN');
      expect(enLocalized).not.toContain(reason);
      expect(enLocalized).not.toContain('Disconnected (');
      expect(enLocalized.length).toBeGreaterThan(8);
      expect(zhLocalized).not.toContain(reason);
      expect(zhLocalized).not.toContain('已断开连接（');
      expect(zhLocalized).toMatch(/[\u3400-\u9fff]/);
    }
    const lowerHostClosedInfo = {
      code: 1000,
      reason: 'host_closed',
      replaced: false,
      message: 'Disconnected (host_closed).',
    };
    const enLowerHostClosed = localizeTerminalDisconnect(lowerHostClosedInfo, 'en');
    const zhLowerHostClosed = localizeTerminalDisconnect(lowerHostClosedInfo, 'zh-CN');
    expect(enLowerHostClosed).not.toContain('host_closed');
    expect(enLowerHostClosed).not.toContain('Disconnected (');
    expect(zhLowerHostClosed).not.toContain('host_closed');
    expect(zhLowerHostClosed).not.toContain('已断开连接（');
    expect(zhLowerHostClosed).toMatch(/[\u3400-\u9fff]/);
    expect(localizeServerError('ROOM_NOT_FOUND', 'Room "ABCD12" was not found.', 'zh-CN')).toBe(
      '未找到房间“ABCD12”。',
    );
    expect(localizeServerError(undefined, ANTHROPIC_OAUTH_TOKEN_ERROR, 'zh-CN')).toContain(
      'sk-ant-oat',
    );
  });

  it('covers provider management translations, backend labels, and catalog locales in en and zh-CN', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const msg = getMessages(locale);
      expect(msg.app.aiProviders.length).toBeGreaterThan(0);
      expect(msg.llmBadge.serverProviders.length).toBeGreaterThan(0);
      expect(msg.llmBadge.freePoolWithConnection('OpenAI', 10).length).toBeGreaterThan(0);
      expect(msg.providers.modalTitle.length).toBeGreaterThan(0);
      expect(msg.providers.saveBeforeVerifyDirtyHint.length).toBeGreaterThan(0);

      for (const protocol of LLM_PROVIDERS) {
        expect(msg.providers.protocolNames[protocol].length).toBeGreaterThan(0);
      }
      for (const backend of CREDENTIAL_BACKEND_KINDS) {
        expect(msg.providers.credentialBackends[backend].length).toBeGreaterThan(0);
      }
    }

    for (const service of PROVIDER_SERVICES) {
      expect(['api', 'local']).toContain(service.category);
      expect(service.name.en.length).toBeGreaterThan(0);
      expect(service.name['zh-CN'].length).toBeGreaterThan(0);
      expect(service.description.en.length).toBeGreaterThan(0);
      expect(service.description['zh-CN'].length).toBeGreaterThan(0);
      for (const plan of service.plans) {
        expect(plan.planName.en.length).toBeGreaterThan(0);
        expect(plan.planName['zh-CN'].length).toBeGreaterThan(0);
      }
    }
  });

  it('guarantees EN and zh-CN key parity across all 12 maps, 4 size tiers, 4 difficulties, 7 awards, 20 chapters, 10 side quests, 14 relics, 6 Easter eggs, 31 enemies, 8 Spirit Companions, 18 Armory Weapons, 42 World Map nodes, 6 Kingdoms, 6 Sanctuary Towns, 12 NPCs, 6 Sovereign Seals, 10 Fighter Awakenings, 4 Inn Buffs, 6 Curios, 10 Bounties, 12 Crossroads, and bilingual loreExpansion copy', () => {
    expect(MAP_IDS).toHaveLength(12);
    expect(MAP_SIZE_TIERS).toHaveLength(4);
    expect(DIFFICULTY_LEVELS).toHaveLength(4);
    expect(MATCH_AWARD_IDS).toHaveLength(7);
    expect(MAIN_CAMPAIGN_CHAPTERS).toHaveLength(20);
    expect(SIDE_QUEST_MISSIONS).toHaveLength(10);
    expect(CAMPAIGN_RELICS).toHaveLength(14);
    expect(EASTER_EGG_CATALOG).toHaveLength(6);
    expect(ENEMY_ARCHETYPE_CATALOG).toHaveLength(31);
    expect(COMPANION_CATALOG).toHaveLength(8);
    expect(PVE_ARMORY_WEAPONS).toHaveLength(18);
    expect(PVE_WORLD_MAP_NODES).toHaveLength(42);
    expect(PVE_CROSSROADS_ENCOUNTERS).toHaveLength(12);
    expect(PVE_KINGDOMS).toHaveLength(6);
    expect(PVE_TOWN_CATALOG).toHaveLength(6);
    expect(PVE_NPC_CATALOG).toHaveLength(6);
    expect(LOCAL_TOWN_RESIDENT_DEFS).toHaveLength(6);
    expect(SOVEREIGN_SEAL_DEFS).toHaveLength(6);
    expect(FIGHTER_AWAKENING_CATALOG).toHaveLength(10);
    expect(PVE_TOWN_BUFF_CATALOG).toHaveLength(4);
    expect(PVE_CURIO_CATALOG).toHaveLength(6);
    expect(PVE_BOUNTY_CATALOG).toHaveLength(10);
    expect(PVE_LOOT_CATALOG).toHaveLength(9);
    expect(PVE_MOUNT_CATALOG).toHaveLength(4);

    for (const locale of SUPPORTED_LOCALES) {
      const msg = getMessages(locale);

      for (const mapId of MAP_IDS) {
        expect(msg.maps[mapId].name.length).toBeGreaterThan(0);
        expect(msg.maps[mapId].shortName.length).toBeGreaterThan(0);
        expect(msg.maps[mapId].featureSummary.length).toBeGreaterThan(0);
      }
      for (const tier of MAP_SIZE_TIERS) {
        expect(msg.mapSizeTiers[tier].length).toBeGreaterThan(0);
      }
      for (const diff of DIFFICULTY_LEVELS) {
        expect(msg.difficulties[diff].name.length).toBeGreaterThan(0);
        expect(msg.difficulties[diff].shortDesc.length).toBeGreaterThan(0);
        expect(msg.difficulties[diff].botSummary.length).toBeGreaterThan(0);
        expect(msg.difficulties[diff].pveSummary.length).toBeGreaterThan(0);
      }
      for (const awardId of ['boss_slayer', 'team_savior', 'keeper_of_secrets'] as const) {
        expect(msg.awards[awardId].title.length).toBeGreaterThan(0);
        expect(msg.awards[awardId].subtitle.length).toBeGreaterThan(0);
        expect(msg.awards[awardId].primaryStatLabel.length).toBeGreaterThan(0);
      }

      // PvE UI copy completeness
      expect(msg.app.enterCoopStory.length).toBeGreaterThan(0);
      expect(msg.pve.modePvp.length).toBeGreaterThan(0);
      expect(msg.pve.modeCoopStory.length).toBeGreaterThan(0);
      expect(msg.pve.modeSideQuests.length).toBeGreaterThan(0);
      expect(msg.pve.codexTitle.length).toBeGreaterThan(0);
      expect(msg.pve.retryChapter.length).toBeGreaterThan(0);
      expect(msg.pve.trueEndingTitle.length).toBeGreaterThan(0);
      expect(msg.pve.waveCounter(2, 4)).toContain('2/4');
      expect(msg.pve.chapterClearTitle(3).length).toBeGreaterThan(0);
      expect(msg.pve.codexSubtitle(4, 2, 3).length).toBeGreaterThan(0);
      expect(msg.pve.worldMapTitle.length).toBeGreaterThan(0);
      expect(msg.pve.armoryTitle.length).toBeGreaterThan(0);
      expect(msg.pve.heroStatsTitle.length).toBeGreaterThan(0);
      expect(msg.pve.crossroadsTitle.length).toBeGreaterThan(0);
      expect(msg.pve.goArrowBanner.length).toBeGreaterThan(0);
      expect(msg.pve.exploreKingdomMap.length).toBeGreaterThan(0);
      expect(msg.pve.buyAction(45).length).toBeGreaterThan(0);
      expect(msg.pve.statPointsAvailable(3).length).toBeGreaterThan(0);
      expect(msg.pve.zoneCounter(2, 4).length).toBeGreaterThan(0);
      expect(msg.pve.enterTown.length).toBeGreaterThan(0);
      expect(msg.pve.nodeKindTown.length).toBeGreaterThan(0);
      expect(msg.pve.zoneOutpostDefense.length).toBeGreaterThan(0);
      expect(msg.pve.zoneWayfarerCamp.length).toBeGreaterThan(0);
      expect(msg.pve.activeBuffHudLabel.length).toBeGreaterThan(0);
      expect(msg.pve.activeBountiesHudLabel.length).toBeGreaterThan(0);

      // Sanctuary Town Hub UI copy completeness
      expect(msg.town.overlayAria.length).toBeGreaterThan(0);
      expect(msg.town.leaveTown.length).toBeGreaterThan(0);
      expect(msg.town.tabNpcs.length).toBeGreaterThan(0);
      expect(msg.town.tabInn.length).toBeGreaterThan(0);
      expect(msg.town.tabBounties.length).toBeGreaterThan(0);
      expect(msg.town.tabMarket.length).toBeGreaterThan(0);
      expect(msg.town.servicesSummary(5, 3, 3).length).toBeGreaterThan(0);
      expect(msg.town.mealOrderAction(40).length).toBeGreaterThan(0);
      expect(msg.town.curioBuyAction(120).length).toBeGreaterThan(0);
      expect(msg.town.activeSlotsBadge(2, 4).length).toBeGreaterThan(0);
      expect(msg.town.bountyProgressLabel(4, 10).length).toBeGreaterThan(0);
      for (const role of PVE_NPC_ROLES) {
        expect(msg.town.npcRoleLabels[role].length).toBeGreaterThan(0);
      }
      for (const service of PVE_NPC_SERVICE_KINDS) {
        expect(msg.town.npcServiceShortcut[service].length).toBeGreaterThan(0);
      }
      for (const objKind of PVE_BOUNTY_OBJECTIVE_KINDS) {
        expect(msg.town.bountyObjectiveLabels[objKind].length).toBeGreaterThan(0);
      }

      // Start screen arcade copy completeness
      expect(msg.startScreen.tagline.length).toBeGreaterThan(0);
      expect(msg.startScreen.networkModeAria.length).toBeGreaterThan(0);
      expect(msg.startScreen.networkModeOnlineTitle.length).toBeGreaterThan(0);
      expect(msg.startScreen.networkModeOnlineBadge.length).toBeGreaterThan(0);
      expect(msg.startScreen.networkModeLocalSoloTitle.length).toBeGreaterThan(0);
      expect(msg.startScreen.networkModeLocalSoloBadge.length).toBeGreaterThan(0);
      expect(msg.startScreen.arenaModeTitle.length).toBeGreaterThan(0);
      expect(msg.startScreen.storyModeTitle.length).toBeGreaterThan(0);
      expect(msg.startScreen.storyModeProgress(2, 8).length).toBeGreaterThan(0);
      expect(msg.startScreen.joinRoomTitle.length).toBeGreaterThan(0);
      expect(msg.startScreen.codexButton.length).toBeGreaterThan(0);
      expect(msg.startScreen.codexProgress(2, 8).length).toBeGreaterThan(0);
      expect(msg.startScreen.controlsButton.length).toBeGreaterThan(0);
      expect(msg.startScreen.controlsModalTitle.length).toBeGreaterThan(0);
      expect(msg.startScreen.footerHint.length).toBeGreaterThan(0);

      // Camera view mode copy completeness
      expect(msg.camera.label.length).toBeGreaterThan(0);
      expect(msg.camera.ariaLabel.length).toBeGreaterThan(0);
      expect(msg.camera.switchModeTitle('A', 'B').length).toBeGreaterThan(0);
      for (const mode of CAMERA_MODES) {
        expect(msg.camera.modes[mode].label.length).toBeGreaterThan(0);
        expect(msg.camera.modes[mode].shortLabel.length).toBeGreaterThan(0);
        expect(msg.camera.modes[mode].description.length).toBeGreaterThan(0);
      }

      // Graphics & performance UI copy completeness
      expect(msg.graphics.sectionTitle.length).toBeGreaterThan(0);
      expect(msg.graphics.modalTitle.length).toBeGreaterThan(0);
      expect(msg.graphics.modalSubtitle.length).toBeGreaterThan(0);
      expect(msg.graphics.toolbarLabel.length).toBeGreaterThan(0);
      expect(msg.graphics.toolbarTitle.length).toBeGreaterThan(0);
      expect(msg.graphics.presetLabel.length).toBeGreaterThan(0);
      expect(msg.graphics.presetAria.length).toBeGreaterThan(0);
      expect(msg.graphics.autoBadge(msg.graphics.tiers.medium).length).toBeGreaterThan(0);
      expect(msg.graphics.autoHint(msg.graphics.tiers.medium).length).toBeGreaterThan(0);
      expect(msg.graphics.particlesLabel.length).toBeGreaterThan(0);
      expect(msg.graphics.particlesDesc.length).toBeGreaterThan(0);
      expect(msg.graphics.backdropEffectsLabel.length).toBeGreaterThan(0);
      expect(msg.graphics.backdropEffectsDesc.length).toBeGreaterThan(0);
      expect(msg.graphics.screenShakeLabel.length).toBeGreaterThan(0);
      expect(msg.graphics.screenShakeDesc.length).toBeGreaterThan(0);
      expect(msg.graphics.minimapLabel.length).toBeGreaterThan(0);
      expect(msg.graphics.minimapDesc.length).toBeGreaterThan(0);
      expect(msg.graphics.showFpsLabel.length).toBeGreaterThan(0);
      expect(msg.graphics.showFpsDesc.length).toBeGreaterThan(0);
      for (const preset of GRAPHICS_PRESETS) {
        expect(msg.graphics.presets[preset].length).toBeGreaterThan(0);
      }
      for (const tier of GRAPHICS_QUALITY_TIERS) {
        expect(msg.graphics.tiers[tier].length).toBeGreaterThan(0);
      }

      // In-match menu & exit UI copy completeness
      expect(msg.matchMenu.buttonLabel.length).toBeGreaterThan(0);
      expect(msg.matchMenu.buttonTitle.length).toBeGreaterThan(0);
      expect(msg.matchMenu.title.length).toBeGreaterThan(0);
      expect(msg.matchMenu.subtitleRoom('AB12').length).toBeGreaterThan(0);
      expect(msg.matchMenu.resume.length).toBeGreaterThan(0);
      expect(msg.matchMenu.returnToLobby.length).toBeGreaterThan(0);
      expect(msg.matchMenu.returnToLobbyDesc.length).toBeGreaterThan(0);
      expect(msg.matchMenu.leaveMatch.length).toBeGreaterThan(0);
      expect(msg.matchMenu.leaveMatchDesc.length).toBeGreaterThan(0);
      expect(msg.matchMenu.confirmLeaveTitle.length).toBeGreaterThan(0);
      expect(msg.matchMenu.confirmLeaveButton.length).toBeGreaterThan(0);
      expect(msg.matchMenu.cancel.length).toBeGreaterThan(0);
      expect(msg.matchMenu.leaveRoomButton.length).toBeGreaterThan(0);
      expect(msg.matchMenu.quickAudioHeading.length).toBeGreaterThan(0);

      // Mobile namespace (lazy modal error boundary & cross-platform share) parity
      expect(msg.mobile.lazyModal.loading.length).toBeGreaterThan(0);
      expect(msg.mobile.lazyModal.errorTitle.length).toBeGreaterThan(0);
      expect(msg.mobile.lazyModal.errorSubtitle.length).toBeGreaterThan(0);
      expect(msg.mobile.lazyModal.errorHint.length).toBeGreaterThan(0);
      expect(msg.mobile.lazyModal.retry.length).toBeGreaterThan(0);
      expect(msg.mobile.lazyModal.close.length).toBeGreaterThan(0);
      expect(msg.mobile.share.saveDeckAction.length).toBeGreaterThan(0);
      expect(msg.mobile.share.shareDeckAction.length).toBeGreaterThan(0);
      expect(msg.mobile.share.copyLinkAction.length).toBeGreaterThan(0);
      expect(msg.mobile.share.deckShareTitle.length).toBeGreaterThan(0);
      expect(msg.mobile.share.deckShareText(3).length).toBeGreaterThan(0);
      expect(msg.mobile.share.sharedSuccess.length).toBeGreaterThan(0);
      expect(msg.mobile.share.copiedSuccess.length).toBeGreaterThan(0);
      expect(msg.mobile.share.manualCopyHint.length).toBeGreaterThan(0);
      expect(msg.mobile.share.shareUrlAria.length).toBeGreaterThan(0);
      expect(msg.mobile.graphics.highRefreshLabel.length).toBeGreaterThan(0);
      expect(msg.mobile.graphics.highRefreshDesc.length).toBeGreaterThan(0);
      expect(msg.mobile.wishQuickFill.length).toBeGreaterThan(0);
      expect(msg.mobile.wishQuickLock.length).toBeGreaterThan(0);
      expect(msg.mobile.wishIdeasHeading.length).toBeGreaterThan(0);
      expect(msg.mobile.wishCollapseKeyboard.length).toBeGreaterThan(0);
      expect(msg.mobile.worldMapResetZoom.length).toBeGreaterThan(0);
      expect(msg.mobile.worldMapZoomIn.length).toBeGreaterThan(0);
      expect(msg.mobile.worldMapZoomOut.length).toBeGreaterThan(0);
      expect(msg.mobile.worldMapPanHint.length).toBeGreaterThan(0);
      expect(msg.mobile.worldMapCloseDrawer.length).toBeGreaterThan(0);
      expect(msg.mobile.storyTapToContinue.length).toBeGreaterThan(0);
      expect(msg.mobile.lobbyOpenSetup.length).toBeGreaterThan(0);
      expect(msg.mobile.lobbyOpenFighters.length).toBeGreaterThan(0);

      // PR4 mobile HUD, touch controls, Ink Forge touch, orientation guard, diagnostics & dynamic prompts
      const pr4Keys = [
        'hudRulesBadge',
        'hudSpectating',
        'hudSwitchCamera',
        'hudReviveAlly',
        'touchAttack',
        'touchJump',
        'touchSpecial',
        'touchDownSkill',
        'touchShield',
        'touchUltimate',
        'touchItem',
        'touchInverted',
        'touchSettingsTitle',
        'touchFloatingStick',
        'touchLeftHanded',
        'touchButtonScale',
        'touchButtonOpacity',
        'touchHaptics',
        'sketchBtnLabel',
        'sketchHoldWheelHint',
        'sketchFreehandBarTitle',
        'sketchColorCycle',
        'sketchCommitDone',
        'sketchCancel',
        'sketchAttachNone',
        'sketchAttachScope',
        'sketchAttachHeavy',
        'sketchAttachMine',
        'rotateLandscapeTitle',
        'rotateLandscapeDesc',
        'continuePortrait',
        'installHomeScreenHint',
        'enterFullscreen',
        'copyDiagnostics',
        'diagnosticsCopied',
        'diagnosticsHeading',
        'diagnosticsCopyFailed',
        'controlsTouchLegendTitle',
        'controlsGamepadLegendTitle',
        'chalkDrawHintGamepad',
        'ultimateReadyGamepad',
        'ultimateReadyTouch',
        'touchStickLabel',
        'touchDropKey',
        'touchSpecialKey',
        'touchSpecialLabel',
        'gamepadSpecialLabel',
        'fighterSpecialGamepad',
        'fighterRecoveryGamepad',
        'fighterDownSpecialGamepad',
        'fighterUltimateGamepad',
        'fighterSpecialTouch',
        'fighterRecoveryTouch',
        'fighterDownSpecialTouch',
        'fighterUltimateTouch',
      ] as const;
      for (const key of pr4Keys) {
        expect(msg.mobile[key].length, `Missing mobile.${key} for ${locale}`).toBeGreaterThan(0);
      }
    }

    expect(Object.keys(ZH_CN_MESSAGES.mobile).sort()).toEqual(
      Object.keys(EN_MESSAGES.mobile).sort(),
    );
    for (const [key, value] of Object.entries(ZH_CN_MESSAGES.mobile)) {
      if (typeof value === 'string') {
        expect(value, `Expected CJK translation for zh-CN mobile.${key}`).toMatch(
          /[\u3400-\u9fff]/,
        );
      }
    }
    expect(Object.keys(ZH_CN_MESSAGES.mobile.lazyModal).sort()).toEqual(
      Object.keys(EN_MESSAGES.mobile.lazyModal).sort(),
    );
    expect(Object.keys(ZH_CN_MESSAGES.mobile.share).sort()).toEqual(
      Object.keys(EN_MESSAGES.mobile.share).sort(),
    );
    expect(Object.keys(ZH_CN_MESSAGES.mobile.graphics).sort()).toEqual(
      Object.keys(EN_MESSAGES.mobile.graphics).sort(),
    );
    expect(ZH_CN_MESSAGES.mobile.lazyModal.errorTitle).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.lazyModal.retry).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.share.saveDeckAction).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.share.shareDeckAction).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.share.deckShareText(4)).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.share.manualCopyHint).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.graphics.highRefreshLabel).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.wishQuickFill).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.wishQuickLock).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.wishIdeasHeading).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.wishCollapseKeyboard).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.worldMapResetZoom).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.worldMapZoomIn).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.worldMapZoomOut).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.worldMapPanHint).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.worldMapCloseDrawer).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.storyTapToContinue).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.lobbyOpenSetup).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.mobile.lobbyOpenFighters).toMatch(/[\u3400-\u9fff]/);

    expect(ZH_CN_MESSAGES.camera.modes.personal.label).toBe('固定个人视角');
    expect(ZH_CN_MESSAGES.camera.modes.global.label).toBe('固定全局视角');
    expect(ZH_CN_MESSAGES.camera.modes.auto.label).toBe('自动视角');
    for (const mode of CAMERA_MODES) {
      expect(ZH_CN_MESSAGES.camera.modes[mode].shortLabel).toMatch(/[\u3400-\u9fff]/);
      expect(ZH_CN_MESSAGES.camera.modes[mode].description).toMatch(/[\u3400-\u9fff]/);
    }
    for (const preset of GRAPHICS_PRESETS) {
      expect(ZH_CN_MESSAGES.graphics.presets[preset]).toMatch(/[\u3400-\u9fff]/);
    }
    for (const tier of GRAPHICS_QUALITY_TIERS) {
      expect(ZH_CN_MESSAGES.graphics.tiers[tier]).toMatch(/[\u3400-\u9fff]/);
    }
    expect(ZH_CN_MESSAGES.graphics.autoBadge(ZH_CN_MESSAGES.graphics.tiers.medium)).toMatch(
      /[\u3400-\u9fff]/,
    );
    expect(ZH_CN_MESSAGES.graphics.sectionTitle).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.graphics.particlesLabel).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.graphics.showFpsLabel).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.matchMenu.title).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.matchMenu.returnToLobby).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.matchMenu.leaveMatch).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.matchMenu.leaveRoomButton).toMatch(/[\u3400-\u9fff]/);

    // Verify Chinese translations actually contain CJK characters for expansion maps, tiers, difficulties, and PvE awards
    for (const mapId of [
      'emerald_canopy',
      'frostpeak_glacier',
      'sunken_abyss',
      'astral_colosseum',
      'sunspire_bazaar',
      'clockwork_harbor',
      'whispering_bamboo',
      'obsidian_throne',
    ] as const) {
      expect(ZH_CN_MESSAGES.maps[mapId].name).toMatch(/[\u3400-\u9fff]/);
      expect(ZH_CN_MESSAGES.maps[mapId].shortName).toMatch(/[\u3400-\u9fff]/);
      expect(ZH_CN_MESSAGES.maps[mapId].featureSummary).toMatch(/[\u3400-\u9fff]/);
    }
    for (const tier of MAP_SIZE_TIERS) {
      expect(ZH_CN_MESSAGES.mapSizeTiers[tier]).toMatch(/[\u3400-\u9fff]/);
    }
    for (const diff of DIFFICULTY_LEVELS) {
      expect(ZH_CN_MESSAGES.difficulties[diff].name).toMatch(/[\u3400-\u9fff]/);
    }
    for (const awardId of ['boss_slayer', 'team_savior', 'keeper_of_secrets'] as const) {
      expect(ZH_CN_MESSAGES.awards[awardId].title).toMatch(/[\u3400-\u9fff]/);
      const localized = localizeAward(
        {
          id: awardId,
          title: 'Raw',
          subtitle: 'Sub',
          iconEmoji: '🏆',
          winnerPlayerId: 'p1',
          winnerName: 'Alice',
          statLabel: 'Stat',
          statValue: 3,
        },
        'zh-CN',
      );
      expect(localized.title).toMatch(/[\u3400-\u9fff]/);
    }

    // Shared campaign catalogs bilingual resolution via pickBilingualText
    for (const ch of MAIN_CAMPAIGN_CHAPTERS) {
      expect(pickBilingualText(ch.title, ch.titleZh, 'en')).toBe(ch.title);
      expect(pickBilingualText(ch.title, ch.titleZh, 'zh-CN')).toBe(ch.titleZh);
    }
    for (const sq of SIDE_QUEST_MISSIONS) {
      expect(pickBilingualText(sq.title, sq.titleZh, 'en')).toBe(sq.title);
      expect(pickBilingualText(sq.title, sq.titleZh, 'zh-CN')).toBe(sq.titleZh);
    }
    for (const relic of CAMPAIGN_RELICS) {
      expect(pickBilingualText(relic.name, relic.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(relic.description, relic.descriptionZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }
    for (const egg of EASTER_EGG_CATALOG) {
      expect(pickBilingualText(egg.name, egg.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(egg.hint, egg.hintZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(egg.lore, egg.loreZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
    }
    for (const enemy of ENEMY_ARCHETYPE_CATALOG) {
      expect(pickBilingualText(enemy.name, enemy.nameZh, 'en')).toBe(enemy.name);
      expect(pickBilingualText(enemy.name, enemy.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
    }
    for (const companion of COMPANION_CATALOG) {
      expect(pickBilingualText(companion.name, companion.nameZh, 'en')).toBe(companion.name);
      expect(pickBilingualText(companion.name, companion.nameZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
      expect(pickBilingualText(companion.description, companion.descriptionZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }
    for (const weapon of PVE_ARMORY_WEAPONS) {
      expect(pickBilingualText(weapon.name, weapon.nameZh, 'en')).toBe(weapon.name);
      expect(pickBilingualText(weapon.name, weapon.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(weapon.description, weapon.descriptionZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }
    for (const node of PVE_WORLD_MAP_NODES) {
      expect(pickBilingualText(node.title, node.titleZh, 'en')).toBe(node.title);
      expect(pickBilingualText(node.title, node.titleZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(node.subtitle, node.subtitleZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
    }
    for (const kingdom of PVE_KINGDOMS) {
      expect(pickBilingualText(kingdom.name, kingdom.nameZh, 'en')).toBe(kingdom.name);
      expect(pickBilingualText(kingdom.name, kingdom.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
    }
    for (const town of PVE_TOWN_CATALOG) {
      expect(pickBilingualText(town.name, town.nameZh, 'en')).toBe(town.name);
      expect(pickBilingualText(town.name, town.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(town.subtitle, town.subtitleZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(town.description, town.descriptionZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }
    for (const npc of PVE_NPC_CATALOG) {
      expect(pickBilingualText(npc.name, npc.nameZh, 'en')).toBe(npc.name);
      expect(pickBilingualText(npc.name, npc.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(npc.title, npc.titleZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(
        pickBilingualText(npc.firstTalkGift.label, npc.firstTalkGift.labelZh, 'zh-CN'),
      ).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(npc.dialogue.greeting, npc.dialogue.greetingZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
      expect(pickBilingualText(npc.dialogue.rumor, npc.dialogue.rumorZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
      expect(pickBilingualText(npc.dialogue.lore, npc.dialogue.loreZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }
    for (const buff of PVE_TOWN_BUFF_CATALOG) {
      expect(pickBilingualText(buff.name, buff.nameZh, 'en')).toBe(buff.name);
      expect(pickBilingualText(buff.name, buff.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(buff.description, buff.descriptionZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }
    for (const curio of PVE_CURIO_CATALOG) {
      expect(pickBilingualText(curio.name, curio.nameZh, 'en')).toBe(curio.name);
      expect(pickBilingualText(curio.name, curio.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(curio.description, curio.descriptionZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }
    for (const bounty of PVE_BOUNTY_CATALOG) {
      expect(pickBilingualText(bounty.title, bounty.titleZh, 'en')).toBe(bounty.title);
      expect(pickBilingualText(bounty.title, bounty.titleZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(bounty.description, bounty.descriptionZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }
    expect(ZH_CN_MESSAGES.town.leaveTown).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.town.innHeading).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.town.bountiesHeading).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.pve.enterTown).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.pve.zoneOutpostDefense).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.pve.zoneWayfarerCamp).toMatch(/[\u3400-\u9fff]/);
    for (const enc of PVE_CROSSROADS_ENCOUNTERS) {
      expect(pickBilingualText(enc.npcName, enc.npcNameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(enc.prompt, enc.promptZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      for (const ch of enc.choices) {
        expect(pickBilingualText(ch.label, ch.labelZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      }
    }
    for (const loot of PVE_LOOT_CATALOG) {
      expect(pickBilingualText(loot.name, loot.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
    }
    for (const mount of PVE_MOUNT_CATALOG) {
      expect(pickBilingualText(mount.name, mount.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
    }
    expect(ZH_CN_MESSAGES.pve.worldMapTitle).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.pve.armoryTitle).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.pve.crossroadsTitle).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.pve.goArrowBanner).toMatch(/[\u3400-\u9fff]/);

    // PvE float & boss fallback mutator card localization
    expect(localizeFloatText('RING-OUT BREAK! -20% HP', 'zh-CN')).toBe('出界破防！-20% 血量');
    expect(localizeFloatText('SECRET FOUND!', 'zh-CN')).toBe('发现隐藏彩蛋！');
    expect(localizeFallbackTitle('Gravity Crush', 'zh-CN')).toBe('重力碾压场');
    expect(localizeFallbackTitle('Starlight Overdrive', 'zh-CN')).toBe('星穹超载狂飙');

    // Lore expansion bilingual parity (4 new challengers, 6 local town residents, 6 Sovereign Seals, 10 Fighter Awakenings, and loreExpansion UI copy)
    for (const fighterId of CHALLENGER_FIGHTER_IDS) {
      expect(EN_MESSAGES.fighters[fighterId].name.length).toBeGreaterThan(0);
      expect(ZH_CN_MESSAGES.fighters[fighterId].name).toMatch(/[\u3400-\u9fff]/);
      expect(ZH_CN_MESSAGES.fighters[fighterId].title).toMatch(/[\u3400-\u9fff]/);
      expect(ZH_CN_MESSAGES.fighters[fighterId].ultimateName).toMatch(/[\u3400-\u9fff]/);
    }
    for (const resident of LOCAL_TOWN_RESIDENT_DEFS) {
      expect(pickBilingualText(resident.name, resident.nameZh, 'en')).toBe(resident.name);
      expect(pickBilingualText(resident.name, resident.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(resident.role, resident.roleZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(resident.barkCycle1, resident.barkCycle1Zh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
      expect(pickBilingualText(resident.barkCycle2, resident.barkCycle2Zh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }
    for (const seal of SOVEREIGN_SEAL_DEFS) {
      expect(pickBilingualText(seal.name, seal.nameZh, 'en')).toBe(seal.name);
      expect(pickBilingualText(seal.name, seal.nameZh, 'zh-CN')).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(seal.description, seal.descriptionZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }
    for (const awakening of FIGHTER_AWAKENING_CATALOG) {
      expect(pickBilingualText(awakening.resonanceTitle, awakening.resonanceTitleZh, 'en')).toBe(
        awakening.resonanceTitle,
      );
      expect(
        pickBilingualText(awakening.resonanceTitle, awakening.resonanceTitleZh, 'zh-CN'),
      ).toMatch(/[\u3400-\u9fff]/);
      expect(pickBilingualText(awakening.passiveName, awakening.passiveNameZh, 'zh-CN')).toMatch(
        /[\u3400-\u9fff]/,
      );
    }

    expect(Object.keys(ZH_CN_MESSAGES.loreExpansion).sort()).toEqual(
      Object.keys(EN_MESSAGES.loreExpansion).sort(),
    );
    for (const locale of SUPPORTED_LOCALES) {
      const le = getMessages(locale).loreExpansion;
      expect(le.epoch.cycleNames.chronicle_1.length).toBeGreaterThan(0);
      expect(le.epoch.cycleNames.chronicle_2.length).toBeGreaterThan(0);
      expect(le.epoch.cycleNames.convergence_act5.length).toBeGreaterThan(0);
      expect(le.epoch.dormantSealsCounter(2, 6).length).toBeGreaterThan(0);
      expect(le.challengers.sketchBrawlProgress(3, 5).length).toBeGreaterThan(0);
      expect(le.crossroadsParadox.insightBadge.length).toBeGreaterThan(0);
      expect(le.cutscene.skipButton.length).toBeGreaterThan(0);
      expect(le.walkableTown.promptInteract('Anvil').length).toBeGreaterThan(0);
      expect(le.riftGate.modalTitle.length).toBeGreaterThan(0);
      expect(le.codexLore.tabBestiary.length).toBeGreaterThan(0);
      expect(le.codexLore.tabSeals.length).toBeGreaterThan(0);
    }
    expect(ZH_CN_MESSAGES.loreExpansion.epoch.cycleNames.chronicle_2).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.loreExpansion.crossroadsParadox.insightBadge).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.loreExpansion.cutscene.skipButton).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.loreExpansion.walkableTown.inkPracticeTip).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.loreExpansion.riftGate.sketchBrawlTitle).toMatch(/[\u3400-\u9fff]/);
    expect(ZH_CN_MESSAGES.loreExpansion.codexLore.act5LockedHint).toMatch(/[\u3400-\u9fff]/);
  });

  it('guarantees complete en and zh-CN parity for agentSpectator dictionaries, enums, and CALLOUT_PRESET_CATALOG', () => {
    expect(Object.keys(ZH_CN_MESSAGES.agentSpectator).sort()).toEqual(
      Object.keys(EN_MESSAGES.agentSpectator).sort(),
    );

    for (const locale of SUPPORTED_LOCALES) {
      const ag = getMessages(locale).agentSpectator;
      for (const role of PARTICIPANT_ROLES) {
        expect(ag.participantRoles[role].length).toBeGreaterThan(0);
      }
      for (const stance of TACTICAL_STANCES) {
        expect(ag.tacticalStances[stance].length).toBeGreaterThan(0);
      }
      for (const mode of AGENT_CONTROL_MODES) {
        expect(ag.controlModes[mode].length).toBeGreaterThan(0);
        expect(ag.controlModeShort[mode].length).toBeGreaterThan(0);
      }
      for (const presetId of CALLOUT_PRESET_IDS) {
        expect(ag.calloutPresets[presetId].length).toBeGreaterThan(0);
      }
      for (const aggression of DM_BOSS_AGGRESSIONS) {
        expect(ag.dmBossAggressions[aggression].length).toBeGreaterThan(0);
      }
      for (const outcome of DM_MATCH_OUTCOMES) {
        expect(ag.dmMatchOutcomes[outcome].length).toBeGreaterThan(0);
      }
      expect(ag.hostAsSpectatorTitle.length).toBeGreaterThan(0);
      expect(ag.hostAsSpectatorDesc.length).toBeGreaterThan(0);
      expect(ag.copyRoomCode.length).toBeGreaterThan(0);
      expect(ag.copySpectatorLink.length).toBeGreaterThan(0);
      expect(ag.spectatingBadge.length).toBeGreaterThan(0);
      expect(ag.spectatorHostBadge.length).toBeGreaterThan(0);
      expect(ag.dmTitle.length).toBeGreaterThan(0);
      expect(ag.dmThreatLabel.length).toBeGreaterThan(0);
      expect(ag.lobbySpectatorsHeading(3)).toContain('3');
      expect(ag.dmEventCooldown(12)).toContain('12');
      expect(ag.dmCurseWindow(8)).toContain('8');
      expect(ag.dmBossFocus('P2')).toContain('P2');
    }

    const zhAg = ZH_CN_MESSAGES.agentSpectator;
    for (const role of PARTICIPANT_ROLES) {
      expect(zhAg.participantRoles[role]).toMatch(/[\u3400-\u9fff]/);
    }
    for (const stance of TACTICAL_STANCES) {
      expect(zhAg.tacticalStances[stance]).toMatch(/[\u3400-\u9fff]/);
    }
    for (const mode of AGENT_CONTROL_MODES) {
      expect(zhAg.controlModes[mode]).toMatch(/[\u3400-\u9fff]/);
      expect(zhAg.controlModeShort[mode]).toMatch(/[\u3400-\u9fff]/);
    }
    for (const entry of CALLOUT_PRESET_CATALOG) {
      expect(EN_MESSAGES.agentSpectator.calloutPresets[entry.id]).toBe(entry.en);
      expect(zhAg.calloutPresets[entry.id]).toBe(entry.zhCN);
      expect(entry.zhCN).toMatch(/[\u3400-\u9fff]/);
    }
    for (const aggression of DM_BOSS_AGGRESSIONS) {
      expect(zhAg.dmBossAggressions[aggression]).toMatch(/[\u3400-\u9fff]/);
    }
    for (const outcome of DM_MATCH_OUTCOMES) {
      expect(zhAg.dmMatchOutcomes[outcome]).toMatch(/[\u3400-\u9fff]/);
    }
    expect(zhAg.hostAsSpectatorTitle).toMatch(/[\u3400-\u9fff]/);
    expect(zhAg.spectatingBadge).toMatch(/[\u3400-\u9fff]/);
    expect(zhAg.dmTitle).toMatch(/[\u3400-\u9fff]/);
    expect(zhAg.dmThreatLabel).toMatch(/[\u3400-\u9fff]/);
  });
});
