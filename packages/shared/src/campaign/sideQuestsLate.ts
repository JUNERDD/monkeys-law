import type { CampaignMissionDef } from './types.js';

// ---------------------------------------------------------------------------
// Late Side-Quest Missions (Monkey's Paw Archive, Abyssal Mirror)
// ---------------------------------------------------------------------------

export const LATE_SIDE_QUEST_MISSIONS: readonly CampaignMissionDef[] = [
  {
    id: 'sq_monkey_archive',
    isSideQuest: true,
    chapterNumber: 0,
    title: "The Lost Monkey's Paw Archive",
    titleZh: '支线试炼：失落猴爪档案馆',
    subtitle: "Side Quest — Relic: Monkey's Paw Blessing",
    subtitleZh: '可选支线 · 必得传说遗物：猴爪档案赐福',
    estimatedMinutes: 9,
    mapId: 'neon_arcade',
    bossId: 'glitch_nine',
    guaranteedRelicId: 'relic_paw_blessing',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_arcade_ghost'],
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Chaos Rule Surge',
        labelZh: '单重混沌规则狂潮',
        objectiveTarget: 6,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [
          { archetypeId: 'abyss_shade', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'elimination',
        label: 'Double Rule Chaos',
        labelZh: '双重规则混沌过载',
        objectiveTarget: 6,
        triggerBossMutator: true,
        mutatorCount: 2,
        spawns: [
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: -1 },
          { archetypeId: 'abyss_shade', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: 0, delaySec: 6 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'Archive Phantom Glitch Nine',
        labelZh: '档案幻影·故障九号',
        objectiveTarget: 1,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [{ archetypeId: 'glitch_nine', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Arena Referee',
        speakerZh: '竞技场裁判',
        portraitId: 'referee',
        text: 'Welcome to the Lost Monkey Paw Archive! Every wave activates live Chaos Rules—survive Double Rule Chaos to purify the Paw Blessing!',
        textZh:
          '欢迎来到失落猴爪档案馆！每一波都会触发实时混沌规则——撑过双重规则过载，即可净化「猴爪档案赐福」！',
      },
      {
        speaker: 'Volt Bean',
        speakerZh: '电光豆',
        portraitId: 'voltbean',
        text: 'Double Chaos Rules at once?! Hold onto your espresso, squad—this is going to get wild!',
        textZh: '同时叠加两条混沌规则？！端稳你们的浓缩咖啡——这场乱斗绝对嗨翻天！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Archive Phantom Glitch Nine',
        speakerZh: '档案幻影·故障九号',
        portraitId: 'glitch_nine',
        text: 'Welcome to the forbidden wish stack! Every archived curse executes right now!',
        textZh: '欢迎进入禁忌愿望堆栈！所有封存的诅咒规则立刻执行！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Archive Phantom Glitch Nine',
        speakerZh: '档案幻影·故障九号',
        portraitId: 'glitch_nine',
        text: 'STACK OVERFLOW! Maximum chaos rules deployed!',
        textZh: '堆栈溢出！最高级别混沌规则全线部署！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Arena Referee',
        speakerZh: '竞技场裁判',
        portraitId: 'referee',
        text: 'The Archive is stabilized! Your squad receives the pure Monkey Paw Blessing—turbo speed and rapid Ultimates with zero drawbacks!',
        textZh:
          '档案馆彻底稳定！你们赢得了纯净版「猴爪档案赐福」——极速移速与超快大招充能，零副作用！',
      },
    ],
  },

  {
    id: 'sq_shadow_mirror',
    isSideQuest: true,
    chapterNumber: 0,
    title: 'The Abyssal Mirror',
    titleZh: '支线试炼：深渊魔镜试炼',
    subtitle: 'Side Quest — Relic: Astral Mirror Aegis',
    subtitleZh: '可选支线 · 必得传说遗物：星穹魔镜圣盾',
    estimatedMinutes: 9,
    mapId: 'sunken_abyss',
    bossId: 'dark_clone',
    guaranteedRelicId: 'relic_astral_aegis',
    easterEggIds: ['easter_referee_tearoom'],
    waves: [
      {
        waveIndex: 1,
        kind: 'mirror_duel',
        label: 'Mirror Ambush',
        labelZh: '魔镜暗影伏击',
        objectiveTarget: 2,
        mirrorHeroSquad: true,
        spawns: [
          { archetypeId: 'dark_clone', role: 'elite', count: 1, side: -1 },
          { archetypeId: 'dark_clone', role: 'elite', count: 1, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Crystal Mirror Purge',
        labelZh: '魔镜水晶净化',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'abyss_shade', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'dark_clone', role: 'elite', count: 1, side: 1, delaySec: 6 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'mirror_duel',
        label: 'Full Squad Dark Reflection Duel',
        labelZh: '全队暗影镜像决斗',
        objectiveTarget: 1,
        mirrorHeroSquad: true,
        spawns: [{ archetypeId: 'dark_clone', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Deep inside Sunken Abyss lies the Abyssal Mirror. It duplicates every hero in our squad—fighter kit, speed, and all!',
        textZh: '沉渊遗殿最深处藏着深渊魔镜。它会完美复制我们小队每一位英雄的技能与身法！',
      },
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'To conquer Archon Null, we must first surpass our own shadows. Claim the Astral Mirror Aegis!',
        textZh: '想要击败虚无执政官，就必须先超越我们自己的影子。去赢下「星穹魔镜圣盾」吧！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Abyssal Reflection',
        speakerZh: '深渊镜像影魔',
        portraitId: 'abyss_shade',
        text: 'We know every jump, every parry, every combo you hold dear. Face yourselves!',
        textZh: '你们的每一次跳跃、格挡与连招我们都了如指掌。直面你们自己吧！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Abyssal Reflection',
        speakerZh: '深渊镜像影魔',
        portraitId: 'abyss_shade',
        text: 'Shattered glass multiplies! Mirror Overdrive engaged!',
        textZh: '碎镜成双！镜像超载启动！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Our shadows bow in respect! With the Astral Mirror Aegis guarding us, even Archon Null’s Phase 3 will bend before our team!',
        textZh: '暗影镜像甘拜下风！有「星穹魔镜圣盾」护体，纵使虚无执政官第三阶段也无法撼动我们！',
      },
    ],
  },
] as const;
