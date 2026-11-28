import { CYCLE2_OVERRIDES_LATE } from './cycle2OverridesLate.js';
import type { CampaignMissionDef } from './types.js';
import { PVE_WAVE_INTROS } from './waveIntroDialogues.js';

// ---------------------------------------------------------------------------
// Act IV — Chapter 13 (Sunken Abyss)
// ---------------------------------------------------------------------------

export const ACT4_CAMPAIGN_CHAPTERS: readonly CampaignMissionDef[] = [
  // Chapter 13: Sunken Abyss
  {
    id: 'ch7_sunken_abyss',
    isSideQuest: false,
    chapterNumber: 13,
    title: 'Vaults of the Sunken Abyss',
    titleZh: '第十三章：沉渊遗殿的深渊',
    subtitle: 'Kingdom VI — Reflections in the Deep',
    subtitleZh: '第六王国 · 深渊倒影',
    estimatedMinutes: 10,
    mapId: 'sunken_abyss',
    bossId: 'maelstrom',
    nextChapterId: 'ch_4a_astral_gauntlet',
    unlocksSideQuestId: 'sq_shadow_mirror',
    easterEggIds: ['easter_referee_tearoom'],
    cycle2Override: CYCLE2_OVERRIDES_LATE.ch7_sunken_abyss,
    sideObjective: {
      id: 'so_ch7_altars',
      kind: 'crystal_speed',
      waveIndex: 2,
      title: 'Cleanse the Deep',
      titleZh: '速净深海祭坛',
      description: 'Purge all 4 Abyssal Crystals within 70 seconds in Wave 2.',
      descriptionZh: '在第二波中于 70 秒内净化全部 4 座深渊水晶。',
      target: 4,
      timeLimitSec: 70,
      bonusUltCharge: 45,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Low-Grav Trench Shades',
        labelZh: '低重力海沟暗影',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'abyss_shade', role: 'minion', count: 4, side: -1 },
          { archetypeId: 'abyss_shade', role: 'elite', count: 2, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Abyssal Altar Purge',
        labelZh: '深渊祭坛净化',
        objectiveTarget: 4,
        introDialogue: PVE_WAVE_INTROS.ch13_w2,
        spawns: [
          { archetypeId: 'abyss_shade', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: 1, delaySec: 6 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'mirror_duel',
        label: 'Shadow Reflections',
        labelZh: '深渊暗影镜像',
        objectiveTarget: 3,
        mirrorHeroSquad: true,
        spawns: [
          { archetypeId: 'dark_clone', role: 'miniboss', count: 2, side: -1 },
          { archetypeId: 'abyss_shade', role: 'elite', count: 1, side: 1 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Leviathan Maelstrom',
        labelZh: '首领战：深海漩涡·梅尔斯特罗姆',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'maelstrom', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Welcome to Sunken Abyss—where low gravity turns every punch into a ballet and Leviathan Maelstrom has been brooding since lunch!',
        textZh:
          '欢迎潜入沉渊遗殿——低重力把每次出拳都变成水上芭蕾，而深海领主从午饭起就憋着一肚子火！',
        audioClipId: 'ch7-intro',
      },
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'Thermal geysers in the lower trenches will rocket us back up to the aqueduct tiers. Watch out for coral walls concealing old vaults!',
        textZh: '深沟底部的热泉喷口可以把我们直接推回上层廊桥。留意那些可能藏着古秘库的珊瑚暗墙！',
      },
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'The abyssal water mirrors our own silhouettes—expect dark reflections fighting with our exact techniques before Maelstrom surfaces.',
        textZh:
          '深渊之水会映照出我们的暗影倒影——在梅尔斯特罗姆现身前，准备好迎战与我们招式相同的镜像吧。',
      },
      {
        speaker: 'Leviathan Maelstrom',
        speakerZh: '深海漩涡·梅尔斯特罗姆',
        portraitId: 'maelstrom',
        text: 'Seven shards brought you to the crushing depths. Let the undertow claim the rest!',
        textZh: '七枚碎片引你们踏入万丈深海。就让暗流漩涡吞噬一切吧！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Leviathan Maelstrom',
        speakerZh: '深海漩涡·梅尔斯特罗姆',
        portraitId: 'maelstrom',
        text: 'Light floats only because someone down in the dark agrees to swallow the lead. Feel the weight of the Crown!',
        textZh: '光之所以能浮在水面，是因为深渊底下总得有人替你们把铅块咽进肚子！感受碎冠之重吧！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Leviathan Maelstrom',
        speakerZh: '深海漩涡·梅尔斯特罗姆',
        portraitId: 'maelstrom',
        text: 'Riptide Ascension! Abyss Shades, drag them down into the trench!',
        textZh: '狂澜涡流解放！深渊暗影们，把他们拖入无底海沟！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Six and a half shards humming—only the Verdict half and the Null Anchor remain! The Astral Colosseum stairs stay locked until we clear Starlight Eve Campfire, the Mirror Gauntlet, and Obsidian Tribunal.',
        textZh:
          '六枚半残片正在共鸣——只剩终裁半片与归零锚石！不过星穹加冕台的天阶还锁着，我们得先跨过星辉前夜篝火，杀穿镜像长廊与黑曜律法圣庭！',
      },
    ],
  },
] as const;
