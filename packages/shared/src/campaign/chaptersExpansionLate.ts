import { CYCLE2_OVERRIDES_LATE } from './cycle2OverridesLate.js';
import type { CampaignMissionDef } from './types.js';
import { PVE_WAVE_INTROS } from './waveIntroDialogues.js';

// ---------------------------------------------------------------------------
// 2.5D Belt-Scroll Expansion Chapters (Late): Ch. 12 Necromancer Crypt & Ch. 14 Astral Gauntlet
// ---------------------------------------------------------------------------

export const EXPANSION_LATE_CHAPTERS: readonly CampaignMissionDef[] = [
  // Chapter 12 (3B): Necromancer's Crypt
  {
    id: 'ch_3b_necromancer_crypt',
    isSideQuest: false,
    chapterNumber: 12,
    title: "Necromancer's Bone Crypt",
    titleZh: '第十二章：死灵法师的骸骨地窖',
    subtitle: 'Kingdom V — Ledger of Unpaid Oaths',
    subtitleZh: '第五王国 · 亡契审计与骸骨兵团',
    estimatedMinutes: 10,
    mapId: 'sunken_abyss',
    bossId: 'arch_auditor',
    nextChapterId: 'ch7_sunken_abyss',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_referee_tearoom'],
    cycle2Override: CYCLE2_OVERRIDES_LATE.ch_3b_necromancer_crypt,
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
        introDialogue: PVE_WAVE_INTROS.ch12_w2,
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
        label: 'Arch-Lich Malledger, Crypt Auditor',
        labelZh: '首领战：亡契总审计官·马尔莱杰',
        objectiveTarget: 1,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [
          { archetypeId: 'arch_auditor', role: 'boss', count: 1, side: 1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: -1, delaySec: 5 },
        ],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Hear that cursed crypt-bell? That means every goblin you juggled in Act I just got promoted to "unpaid undead intern"!',
        textZh:
          '听见那声阴森的地窖丧钟了吗？这意味着第一幕被你们连到天上的小兵全员升职成「无薪亡灵实习生」了！',
        audioClipId: 'ch6-intro',
      },
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Focus the robed Necromancer Adepts first—leave them singing and Arch-Lich Malledger will refill the hall faster than our potions!',
        textZh: '优先集火穿黑袍的死灵法师——放任他们吟唱，亡契总审计官刷新兵团比咱们喝药水还快！',
      },
      {
        speaker: 'Arch-Lich Malledger',
        speakerZh: '亡契总审计官·马尔莱杰',
        portraitId: 'arch_auditor',
        text: 'Sign in triplicate! Flesh decays, yet a king’s defaulted debt marches the dead forever!',
        textZh: '免责书一式三份签好！血肉会腐朽，君王违约的欠条却会逼死人行军到终审之日！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Arch-Lich Malledger',
        speakerZh: '亡契总审计官·马尔莱杰',
        portraitId: 'arch_auditor',
        text: 'ARISE, UNREDEEMED VETERANS! Show these heroes why nobody skips the three-century crypt audit!',
        textZh: '苏醒吧，未获抚恤的骸骨老兵们！让英雄见识什么叫三百年地窖终极审计！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Arch-Lich Malledger',
        speakerZh: '亡契总审计官·马尔莱杰',
        portraitId: 'arch_auditor',
        text: 'COMPOUND INTEREST OVERTIME! Even the Golden Monkey Paw owes three centuries of unpaid principal!',
        textZh: '复利加班清算！连那只黄金猴爪都欠着三百年未结的本息！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'The bone abacus bursts in gold mist! Six full shards hum—ascend to Starlight Cloister and dive into Sunken Abyss below!',
        textZh:
          '巨型骨算盘炸成漫天金雾！六枚完整残片齐鸣——前方通往星辉回廊圣驿与深海之下的沉渊遗殿！',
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
    subtitle: 'Kingdom VI — The Mirror Stairwell',
    subtitleZh: '第六王国 · 星穹镜像长廊突围',
    estimatedMinutes: 10,
    mapId: 'astral_colosseum',
    bossId: 'dark_clone',
    nextChapterId: 'ch_4b_obsidian_tribunal',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_oracle_prophecy'],
    cycle2Override: CYCLE2_OVERRIDES_LATE.ch_4a_astral_gauntlet,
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
        introDialogue: PVE_WAVE_INTROS.ch14_w2,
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
          { archetypeId: 'brigand_weld', role: 'miniboss', count: 1, side: 1 },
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
        text: 'Behold the Astral Citadel stairwell: ten thousand steps, zero elevators, and Archon Null dumped echoes of every realm on the welcome mat!',
        textZh:
          '请看星穹要塞长廊：一万级台阶、零部电梯，而且虚无执政官把六界回响精英全堆在迎宾地毯上了！',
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
        text: 'Archon Null copied your finest combos—and added better posture. Prove who is the knockoff!',
        textZh: '执政官复刻了你们最华丽的连招——顺便矫正了收剑仪态。证明谁才是赝品吧！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Abyssal Reflection',
        speakerZh: '深渊镜像影魔',
        portraitId: 'dark_clone',
        text: 'Only the real champions reach the Tribunal! Prove you are not the knockoff!',
        textZh: '唯有真正的冠军配踏入黑曜圣庭！证明你们不是冒牌货吧！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Abyssal Reflection',
        speakerZh: '深渊镜像影魔',
        portraitId: 'dark_clone',
        text: 'ASTRAL MIRROR OVERDRIVE! Every shadow you strike down is another timeline that never woke up!',
        textZh: '星穹镜像超载！你们打倒的每一个影子，都是另一条时间线里没能醒来的自己！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Wizard gates splintered—don’t pop the roast chicken yet! Between here and Archon Null’s dais stands the Obsidian Decree Tribunal, guarded by Justiciar Solenne and her forged golden chains.',
        textZh:
          '巫师外门撞碎了——先别急着开烤鸡庆功！挡在虚无执政官加冕台前的，还有高悬鎏金律链的黑曜律法圣庭，以及蒙上黑曜眼罩的审判长索蕾恩！',
      },
    ],
  },
] as const;
