import type { CampaignMissionDef } from './types.js';

// ---------------------------------------------------------------------------
// 2.5D Belt-Scroll Expansion Chapters (Late): Ch. 9 Necromancer Crypt & Ch. 11 Astral Gauntlet
// ---------------------------------------------------------------------------

export const EXPANSION_LATE_CHAPTERS: readonly CampaignMissionDef[] = [
  // Chapter 12 (3B): Necromancer's Crypt
  {
    id: 'ch_3b_necromancer_crypt',
    isSideQuest: false,
    chapterNumber: 12,
    title: "Necromancer's Bone Crypt",
    titleZh: '第十二章：死灵法师的骸骨地窖',
    subtitle: 'Kingdom V — Choir of the Cursed Crypt',
    subtitleZh: '第五王国 · 亡灵大军复活夜',
    estimatedMinutes: 10,
    mapId: 'sunken_abyss',
    bossId: 'necromancer_adept',
    nextChapterId: 'ch7_sunken_abyss',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_referee_tearoom'],
    sideObjective: {
      id: 'so_ch3b_crypt',
      kind: 'beacon_integrity',
      waveIndex: 2,
      title: 'Sanctify the Crypt Brazier',
      titleZh: '守住圣火火盆',
      description: 'Keep the Sanctified Brazier above 60% integrity while purging undead waves.',
      descriptionZh: '在清理亡灵潮期间保持圣火火盆完整度不低于 60%。',
      target: 60,
      bonusUltCharge: 45,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Resurrected Footmen',
        labelZh: '复活步兵方阵',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'necromancer_adept', role: 'elite', count: 1, side: 1, delaySec: 4 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'beacon_holdout',
        label: 'Choir of Cursed Bones',
        labelZh: '诅咒骸骨合唱团',
        objectiveTarget: 7,
        spawns: [
          { archetypeId: 'necromancer_adept', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'abyss_shade', role: 'elite', count: 2, side: 1, delaySec: 9 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Crypt Elite Resurrection',
        labelZh: '地窖精英大复活',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'siege_brute', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: -1 },
          { archetypeId: 'necromancer_adept', role: 'elite', count: 2, side: 1, delaySec: 6 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Arch-Necromancer of the Crypt',
        labelZh: '首领战：骸骨大死灵法师',
        objectiveTarget: 1,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [
          { archetypeId: 'necromancer_adept', role: 'boss', count: 1, side: 1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: -1, delaySec: 5 },
        ],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Hear that cursed crypt-bell? That means every goblin you juggled in Act I just got promoted to "slightly spookier undead"!',
        textZh:
          '听见那声阴森的地窖丧钟了吗？这意味着第一幕被你们连到天上的哥布林全员升职成「微惊悚亡灵」了！',
        audioClipId: 'ch6-intro',
      },
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Focus the robed Necromancer Adepts first—leave them singing and the crypt will refill faster than our potion pockets!',
        textZh: '优先集火穿黑袍的死灵法师——放任他们吟唱，地窖刷新速度比咱们喝药水还快！',
      },
      {
        speaker: 'Crypt Necromancer Adept',
        speakerZh: '地窖死灵法师',
        portraitId: 'necromancer_adept',
        text: 'Welcome to my eternal overtime shift! Please sign the resurrection waiver in triplicate before perishing.',
        textZh: '欢迎来到我的永恒加班班次！倒下前请先把复活免责协议一式三份签好。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Crypt Necromancer Adept',
        speakerZh: '地窖死灵法师',
        portraitId: 'necromancer_adept',
        text: 'ARISE, MY UNPAID INTERNS! Show these heroes why nobody skips the crypt audit!',
        textZh: '苏醒吧，我的无薪实习亡灵们！让英雄见识见识什么叫地窖终极审计！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Crypt Necromancer Adept',
        speakerZh: '地窖死灵法师',
        portraitId: 'necromancer_adept',
        text: 'DOUBLE-TIME NECROMANCY! Even the Monkey Paw owes me back taxes!',
        textZh: '双倍死灵狂潮！连诅咒猴爪都欠我三百年税款！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'The cursed crypt-bell finally exploded in a shower of gold coins! Sunken Abyss yawns below—hope someone packed floaties.',
        textZh: '地窖丧钟终于炸成漫天金币！下方就是沉渊遗殿——希望队伍里至少有人带了救生圈。',
      },
    ],
  },

  // Chapter 14 (4A): Astral Citadel Gauntlet
  {
    id: 'ch_4a_astral_gauntlet',
    isSideQuest: false,
    chapterNumber: 14,
    title: 'Astral Citadel Gauntlet',
    titleZh: '第十四章：星穹要塞长廊试炼',
    subtitle: 'Kingdom VI — The Wizard Tower Doorstep',
    subtitleZh: '第六王国 · 巫师高塔突围战',
    estimatedMinutes: 10,
    mapId: 'astral_colosseum',
    bossId: 'dark_clone',
    nextChapterId: 'ch_4b_obsidian_tribunal',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_oracle_prophecy'],
    sideObjective: {
      id: 'so_ch4a_gauntlet',
      kind: 'squad_stock_limit',
      waveIndex: 3,
      title: 'Unbroken Ascent',
      titleZh: '零破防冲塔',
      description: 'Survive the Elite Boss-Rush Corridor in Wave 3 with at most 1 stock loss.',
      descriptionZh: '在第三波精英走廊突围中全队累计阵亡不超过 1 次。',
      target: 1,
      bonusUltCharge: 50,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Citadel Drawbridge Guard',
        labelZh: '星穹吊桥守卫',
        objectiveTarget: 7,
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'necromancer_adept', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Starlight Ward Breakers',
        labelZh: '击碎星光结界水晶',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'abyss_shade', role: 'elite', count: 3, side: 1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: -1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Twin Siege Commanders',
        labelZh: '双生攻城指挥官',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'siege_brute', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'thornveil', role: 'miniboss', count: 1, side: -1 },
          { archetypeId: 'necromancer_adept', role: 'elite', count: 3, side: 1, delaySec: 6 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Astral Shadow Champion',
        labelZh: '首领战：星穹暗影冠军',
        objectiveTarget: 1,
        mirrorHeroSquad: true,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [
          { archetypeId: 'dark_clone', role: 'boss', count: 1, side: 1 },
          { archetypeId: 'abyss_shade', role: 'elite', count: 2, side: -1, delaySec: 6 },
        ],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Behold the Astral Citadel stairwell: ten thousand steps, zero elevators, and Archon Null dumped every leftover boss on the welcome mat!',
        textZh:
          '请看星穹要塞长廊：一万级台阶、零部电梯，而且虚无执政官把全王国剩余精英全堆在迎宾地毯上了！',
        audioClipId: 'ch7-intro',
      },
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'Check your Spirit Companions, top off your Titan Tonics, and smash straight through the wizard gates!',
        textZh: '检查好灵宠伙伴、装满巨神狂暴饮，一口气冲穿巫师大门！',
      },
      {
        speaker: 'Abyssal Reflection',
        speakerZh: '深渊镜像影魔',
        portraitId: 'dark_clone',
        text: 'Archon Null copied your finest combos—and added better posture. Step forward!',
        textZh: '执政官复刻了你们最华丽的连招——顺便矫正了站姿。放马过来吧！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Abyssal Reflection',
        speakerZh: '深渊镜像影魔',
        portraitId: 'dark_clone',
        text: 'Only the real champions reach the Coronation Dais! Prove you are not the knockoff!',
        textZh: '唯有真正的冠军配登上加冕祭台！证明你们不是冒牌货吧！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Abyssal Reflection',
        speakerZh: '深渊镜像影魔',
        portraitId: 'dark_clone',
        text: 'ASTRAL MIRROR OVERDRIVE! Feel your own air-juggles from the receiving end!',
        textZh: '星穹镜像超载！尝尝被自己浮空连击的滋味吧！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'The wizard gates are splinters! One final door separates your glorious band of gremlins from Archon Null and the Shattered Crown!',
        textZh: '巫师大门已经化作木屑！距离虚无执政官与碎冠终局，只剩最后一道星穹圣殿大门！',
      },
    ],
  },
] as const;
