import { isPveMatchMode, type MatchMode } from './rules.js';
import type { ChallengerFighterId, FighterId } from './fightersCore.js';

// ---------------------------------------------------------------------------
// Sovereign Awakening / Conviction Resonance Titles, Unlocks & PvE-Only Buffs
// ---------------------------------------------------------------------------

export interface FighterAwakeningModifiers {
  readonly damageDealtMult: number;
  readonly shieldBreakMult: number;
  readonly speedMult: number;
  readonly cooldownMult: number;
  readonly ultChargeMult: number;
  readonly inkCostMult: number;
}

export const IDENTITY_AWAKENING_MODIFIERS: FighterAwakeningModifiers = {
  damageDealtMult: 1,
  shieldBreakMult: 1,
  speedMult: 1,
  cooldownMult: 1,
  ultChargeMult: 1,
  inkCostMult: 1,
};

function makeAwakeningMods(
  damageDealtMult: number,
  shieldBreakMult: number,
  speedMult: number,
  cooldownMult: number,
  ultChargeMult: number,
  inkCostMult: number,
): FighterAwakeningModifiers {
  return { damageDealtMult, shieldBreakMult, speedMult, cooldownMult, ultChargeMult, inkCostMult };
}

export interface ChallengerUnlockCondition {
  readonly fighterId: ChallengerFighterId;
  readonly requiredMissionId: string;
  readonly requiredSealId?: string;
  readonly pvpSketchBrawlMatchesRequired?: number;
  readonly summary: string;
  readonly summaryZh: string;
}

export interface FighterAwakeningDef {
  readonly fighterId: FighterId;
  readonly isChallenger: boolean;
  readonly resonanceTitle: string;
  readonly resonanceTitleZh: string;
  readonly passiveId: string;
  readonly passiveName: string;
  readonly passiveNameZh: string;
  readonly creed: string;
  readonly creedZh: string;
  readonly rimStrokeHex: string;
  readonly pveTier2Modifiers: FighterAwakeningModifiers;
  readonly unlockCondition?: ChallengerUnlockCondition;
}

export const CHALLENGER_UNLOCK_CONDITIONS: Readonly<
  Record<ChallengerFighterId, ChallengerUnlockCondition>
> = {
  aeris_playable: {
    fighterId: 'aeris_playable',
    requiredMissionId: 'ch3_sky_citadel',
    requiredSealId: 'seal_highpeaks_bridge_oath',
    summary: 'Forge the blind-spot Cloud-Bridge Pact in Cycle 2 Ch 4 (Sky Citadel).',
    summaryZh: '在第二周目第 4 章天空圣殿缔结盲区云桥密约解锁。',
  },
  glitch_playable: {
    fighterId: 'glitch_playable',
    requiredMissionId: 'sq2_tick_sanctuary',
    requiredSealId: 'seal_ironcrypt_20tick_audit',
    summary:
      'Liberate the 20-Tick simulation core in Cycle 2 side quest "Twenty-Tick Countdown Rescue".',
    summaryZh: '完成第二周目支线「二十帧倒计时大营救」解放推演核心解锁。',
  },
  solenne_playable: {
    fighterId: 'solenne_playable',
    requiredMissionId: 'ch_4b_obsidian_tribunal',
    requiredSealId: 'seal_astral_blindfold_shard',
    summary: 'Shatter the forged Obsidian blindfold in Cycle 2 Ch 15 (Obsidian Tribunal).',
    summaryZh: '在第二周目第 15 章黑曜圣庭击碎维勒姆伪造眼罩解锁。',
  },
  vesper_playable: {
    fighterId: 'vesper_playable',
    requiredMissionId: 'sq2_ink_apprentice',
    pvpSketchBrawlMatchesRequired: 5,
    summary:
      'Complete Cycle 2 side quest "The Stolen Blank Folio" OR play 5 Ink Forge Brawl PvP matches.',
    summaryZh: '完成第二周目支线「无字手稿失窃案」或在灵墨锻造 PvP 完成 5 场对局解锁。',
  },
};

export const FIGHTER_AWAKENING_CATALOG: readonly FighterAwakeningDef[] = [
  {
    fighterId: 'bramble',
    isChallenger: false,
    resonanceTitle: 'Thorn-Crown Sovereign',
    resonanceTitleZh: '荆冕圣骑',
    passiveId: 'living_oath_guard',
    passiveName: 'Living Oath Guard',
    passiveNameZh: '生民护誓',
    creed: 'Oath to the living over dead ink.',
    creedZh: '立誓为生民，而非为死墨。',
    rimStrokeHex: '#FACC15',
    pveTier2Modifiers: makeAwakeningMods(1.12, 1.25, 1.04, 0.9, 1.12, 1),
  },
  {
    fighterId: 'voltbean',
    isChallenger: false,
    resonanceTitle: 'Astral Relay Conduit',
    resonanceTitleZh: '星轨闪耀信使',
    passiveId: 'relay_chain_link',
    passiveName: 'Astral Relay Link',
    passiveNameZh: '星轨中继',
    creed: 'Bearing the weight of every connected world.',
    creedZh: '疾行不是为了甩开风雪，而是替相连的世界扛住回音。',
    rimStrokeHex: '#38BDF8',
    pveTier2Modifiers: makeAwakeningMods(1.08, 1.1, 1.1, 0.86, 1.18, 0.95),
  },
  {
    fighterId: 'aubergoliath',
    isChallenger: false,
    resonanceTitle: 'Atlas Bulwark',
    resonanceTitleZh: '擎天磐石巨神',
    passiveId: 'shelter_of_iron',
    passiveName: 'Shelter of Iron',
    passiveNameZh: '铁壁屋檐',
    creed: 'Strength as shelter, never spectacle.',
    creedZh: '力量不是供人喝彩的奇观，而是替身后之人扛住天塌的屋檐。',
    rimStrokeHex: '#C084FC',
    pveTier2Modifiers: makeAwakeningMods(1.14, 1.3, 1.03, 0.92, 1.1, 1),
  },
  {
    fighterId: 'peachy',
    isChallenger: false,
    resonanceTitle: 'World-Blossom Weaver',
    resonanceTitleZh: '万木繁花灵舞',
    passiveId: 'thorned_bloom_grace',
    passiveName: 'Thorned Bloom Grace',
    passiveNameZh: '锋花慈恩',
    creed: 'Compassion with thorns to pierce false slumber.',
    creedZh: '愿以花瓣接住坠落者，亦敢以带刺枝蔓刺破虚假安眠。',
    rimStrokeHex: '#FB7185',
    pveTier2Modifiers: makeAwakeningMods(1.1, 1.15, 1.07, 0.88, 1.16, 0.92),
  },
  {
    fighterId: 'zestlock',
    isChallenger: false,
    resonanceTitle: 'Prime Alkahest Artificer',
    resonanceTitleZh: '原初炼金宗匠',
    passiveId: 'balanced_catalyst',
    passiveName: 'Balanced Catalyst',
    passiveNameZh: '衡温催化',
    creed: 'Science anchored by human consequence.',
    creedZh: '真理的烧瓶必须以人的重量配平。',
    rimStrokeHex: '#A3E635',
    pveTier2Modifiers: makeAwakeningMods(1.13, 1.2, 1.04, 0.88, 1.14, 0.9),
  },
  {
    fighterId: 'gilded',
    isChallenger: false,
    resonanceTitle: 'Keymaster of the Unwritten Vault',
    resonanceTitleZh: '无字秘库执钥人',
    passiveId: 'mercy_hinge_resonance',
    passiveName: 'Mercy Hinge Resonance',
    passiveNameZh: '仁慈枢轴共鸣',
    creed: 'Keys exist to leave a door open when tyranny falls.',
    creedZh: '钥匙不是为了独吞宝藏，而是替众生留一扇能推开的门。',
    rimStrokeHex: '#FDE047',
    pveTier2Modifiers: makeAwakeningMods(1.12, 1.24, 1.06, 0.87, 1.18, 0.9),
  },
  {
    fighterId: 'aeris_playable',
    isChallenger: true,
    resonanceTitle: 'Sky-Bridge Unifier',
    resonanceTitleZh: '星桥引风者',
    passiveId: 'tailwind_oath',
    passiveName: 'Tailwind Oath',
    passiveNameZh: '顺风信约',
    creed: 'Wings that rebuild sky-bridges instead of severing them.',
    creedZh: '不再只做斩断危桥的刀，要做亲手架起净风通途的翼。',
    rimStrokeHex: '#FDE047',
    pveTier2Modifiers: makeAwakeningMods(1.12, 1.18, 1.08, 0.88, 1.15, 0.95),
    unlockCondition: CHALLENGER_UNLOCK_CONDITIONS.aeris_playable,
  },
  {
    fighterId: 'glitch_playable',
    isChallenger: true,
    resonanceTitle: 'Canonical Compiler',
    resonanceTitleZh: '真律守护编者',
    passiveId: 'twenty_tick_echo',
    passiveName: 'Twenty-Tick Echo',
    passiveNameZh: '廿帧回响',
    creed: 'Every twenty-tick spark earns an unerasable signature.',
    creedZh: '为每一个微小存在写下永不擦除的签名。',
    rimStrokeHex: '#22D3EE',
    pveTier2Modifiers: makeAwakeningMods(1.11, 1.16, 1.06, 0.85, 1.16, 0.88),
    unlockCondition: CHALLENGER_UNLOCK_CONDITIONS.glitch_playable,
  },
  {
    fighterId: 'solenne_playable',
    isChallenger: true,
    resonanceTitle: 'Eye of Living Justice',
    resonanceTitleZh: '睁目衡法圣剑',
    passiveId: 'scales_of_sight',
    passiveName: 'Scales of Sight',
    passiveNameZh: '明目衡平',
    creed: 'See every wound with open eyes before swinging the blade.',
    creedZh: '睁着眼看清每一道伤痕，再决定剑往何处落。',
    rimStrokeHex: '#F59E0B',
    pveTier2Modifiers: makeAwakeningMods(1.14, 1.28, 1.04, 0.9, 1.12, 1),
    unlockCondition: CHALLENGER_UNLOCK_CONDITIONS.solenne_playable,
  },
  {
    fighterId: 'vesper_playable',
    isChallenger: true,
    resonanceTitle: 'Chronicler of the Unbound Dawn',
    resonanceTitleZh: '无羁黎明执笔人',
    passiveId: 'peel_script_mastery',
    passiveName: 'Peel-Script Mastery',
    passiveNameZh: '揭壁书道',
    creed: 'Ink the battlefield itself so no name is erased again.',
    creedZh: '把整片战场当成宣纸，一笔一划写给未来看。',
    rimStrokeHex: '#818CF8',
    pveTier2Modifiers: makeAwakeningMods(1.1, 1.15, 1.05, 0.88, 1.15, 0.75),
    unlockCondition: CHALLENGER_UNLOCK_CONDITIONS.vesper_playable,
  },
] as const;

export const FIGHTER_AWAKENING_BY_ID: Readonly<Record<FighterId, FighterAwakeningDef>> =
  Object.fromEntries(FIGHTER_AWAKENING_CATALOG.map((entry) => [entry.fighterId, entry])) as Record<
    FighterId,
    FighterAwakeningDef
  >;

export function getFighterAwakeningDef(id: FighterId): FighterAwakeningDef {
  return FIGHTER_AWAKENING_BY_ID[id];
}

export interface ChallengerUnlockProgress {
  readonly unlockedChallengerIds?: readonly ChallengerFighterId[];
  readonly completedSideQuests?: readonly string[];
  readonly plantedSeals?: readonly string[];
  readonly pvpSketchBrawlMatches?: number;
}

export function isChallengerUnlocked(
  fighterId: ChallengerFighterId,
  progress: ChallengerUnlockProgress,
): boolean {
  if (progress.unlockedChallengerIds?.includes(fighterId)) {
    return true;
  }
  const cond = CHALLENGER_UNLOCK_CONDITIONS[fighterId];
  if (cond.requiredSealId && progress.plantedSeals?.includes(cond.requiredSealId)) {
    return true;
  }
  if (
    fighterId === 'vesper_playable' &&
    (progress.completedSideQuests?.includes('sq2_ink_apprentice') ||
      (progress.pvpSketchBrawlMatches ?? 0) >= (cond.pvpSketchBrawlMatchesRequired ?? 5))
  ) {
    return true;
  }
  if (
    fighterId === 'glitch_playable' &&
    progress.completedSideQuests?.includes('sq2_tick_sanctuary')
  ) {
    return true;
  }
  return false;
}

/**
 * Returns PvE-only Conviction Resonance / Sovereign Awakening modifiers.
 * Always returns exact identity (zero stat boost) in all PvP match modes for competitive fairness.
 */
export function getEffectiveAwakeningModifiers(
  fighterId: FighterId,
  options: { readonly matchMode: MatchMode; readonly awakenedTier: 0 | 1 | 2 },
): FighterAwakeningModifiers {
  if (!isPveMatchMode(options.matchMode) || options.awakenedTier === 0) {
    return IDENTITY_AWAKENING_MODIFIERS;
  }
  const tier2 = FIGHTER_AWAKENING_BY_ID[fighterId].pveTier2Modifiers;
  if (options.awakenedTier === 2) {
    return tier2;
  }
  return makeAwakeningMods(
    1 + (tier2.damageDealtMult - 1) * 0.5,
    1 + (tier2.shieldBreakMult - 1) * 0.5,
    1 + (tier2.speedMult - 1) * 0.5,
    1 - (1 - tier2.cooldownMult) * 0.5,
    1 + (tier2.ultChargeMult - 1) * 0.5,
    1 - (1 - tier2.inkCostMult) * 0.5,
  );
}
