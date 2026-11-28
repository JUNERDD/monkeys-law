import { CYCLE2_OVERRIDES_EARLY } from './cycle2OverridesEarly.js';
import type { CampaignMissionDef } from './types.js';
import { PVE_WAVE_INTROS } from './waveIntroDialogues.js';

// ---------------------------------------------------------------------------
// Act II — Chapters 4 & 6 (Sky Citadel, Frostpeak Glacier)
// ---------------------------------------------------------------------------

export const ACT2_CAMPAIGN_CHAPTERS: readonly CampaignMissionDef[] = [
  // Chapter 4: Sky Citadel
  {
    id: 'ch3_sky_citadel',
    isSideQuest: false,
    chapterNumber: 4,
    title: 'Tempest Over Sky Citadel',
    titleZh: '第四章：天空圣殿的狂岚',
    subtitle: 'Kingdom II — Clouds of Rebellion',
    subtitleZh: '第二王国 · 云端逆风',
    estimatedMinutes: 8,
    mapId: 'sky_citadel',
    bossId: 'zephyr_aeris',
    nextChapterId: 'ch_2b_goblin_siege',
    easterEggIds: ['easter_referee_tearoom'],
    cycle2Override: CYCLE2_OVERRIDES_EARLY.ch3_sky_citadel,
    sideObjective: {
      id: 'so_ch3_untouched',
      kind: 'no_stock_loss',
      waveIndex: 2,
      title: 'Untouched in the Storm',
      titleZh: '风暴无伤通航',
      description: 'Clear Wave 2 Storm Crystal Purge with zero hero stock losses.',
      descriptionZh: '在第二波风暴水晶净化战中全队零掉命通关。',
      target: 1,
      bonusUltCharge: 40,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Cloud Boarding Party',
        labelZh: '云梯登岛小队',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Storm Crystal Purge',
        labelZh: '风暴水晶净化',
        objectiveTarget: 3,
        introDialogue: PVE_WAVE_INTROS.ch4_w2,
        spawns: [
          { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: -1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 1, side: 1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Gale Captain Vanguard',
        labelZh: '疾风突击队长',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'frost_sentinel', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Valkyrie Zephyr Aeris',
        labelZh: '首领战：苍穹女武神·艾瑞丝',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'zephyr_aeris', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Sky Citadel! Zero guardrails, maximum hurricane winds, and a furious winged courier charging express delivery fees in lightning!',
        textZh: '天空圣殿！零护栏、十级狂风，还有一位暴躁的带翼信使用闪电亲自收取加急配送费！',
        audioClipId: 'ch3-intro',
      },
      {
        speaker: 'Volt Bean',
        speakerZh: '电光豆',
        portraitId: 'voltbean',
        text: 'Zephyr Aeris used to be the fastest courier in the heavens before a Crown shard struck her lightning spear.',
        textZh: '在被皇冠碎片击中雷枪之前，艾瑞丝曾是天界速度最快的苍穹信使。',
      },
      {
        speaker: 'Arena Referee',
        speakerZh: '竞技场裁判',
        portraitId: 'referee',
        text: 'Ahem—definitely do NOT go poking at the cracked cloud wall under the far-right island. Nothing secret behind there. Nope!',
        textZh:
          '咳咳——千万别去敲打最右侧浮岛下方那面有裂缝的云墙。后面绝对没有秘密茶室，绝对没有！',
      },
      {
        speaker: 'Valkyrie Zephyr Aeris',
        speakerZh: '苍穹女武神·艾瑞丝',
        portraitId: 'zephyr_aeris',
        text: 'Earthbound brawlers dare invade the clouds? Ride the gale or plummet into the blue!',
        textZh: '凡尘斗士也敢踏足云霄？乘风而上，或坠入无尽苍穹吧！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Valkyrie Zephyr Aeris',
        speakerZh: '苍穹女武神·艾瑞丝',
        portraitId: 'zephyr_aeris',
        text: 'VIP airspace only! Cut the bridge before fire crosses—even if our own kin fall with it!',
        textZh: '领空实行 VIP 禁飞！在火焰跨过深渊前必须亲手断桥——哪怕连同族一起坠落！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Valkyrie Zephyr Aeris',
        speakerZh: '苍穹女武神·艾瑞丝',
        portraitId: 'zephyr_aeris',
        text: 'Mach Storm unleashed! Even if every realm calls me traitor, no blood-stained writ crosses this cloudline!',
        textZh: '音速雷岚解放！哪怕全界域骂我背叛信使誓言，也绝不让一封染血伪信飞过这片云！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Valkyrie Zephyr Aeris',
        speakerZh: '苍穹女武神·艾瑞丝',
        portraitId: 'zephyr_aeris',
        text: 'Cryovex is encasing the Oracle Monolith in ice—but Kraggor’s exiled sappers seized the Highpeaks aqueduct ramparts with catapults! Smash their siege gate first to reach Frosthearth and the glacier.',
        textZh:
          '克里奥维克斯正在用永冻封住神谕碑——但克拉戈那群流亡筑坝哥布林抢走投石车封死了雪峰导水渠城垣！必须先砸开攻城城垣，才能抵达霜炉镇与霜峰冰川！',
      },
    ],
  },

  // Chapter 6: Frostpeak Glacier
  {
    id: 'ch4_frostpeak_glacier',
    isSideQuest: false,
    chapterNumber: 6,
    title: 'Echoes of Frostpeak Glacier',
    titleZh: '第六章：霜峰冰川的回响',
    subtitle: 'Kingdom II — The Frozen Oracle',
    subtitleZh: '第二王国 · 冰封神谕',
    estimatedMinutes: 9,
    mapId: 'frostpeak_glacier',
    bossId: 'cryovex',
    nextChapterId: 'ch_2c_sunspire_caravan',
    easterEggIds: ['easter_oracle_prophecy'],
    cycle2Override: CYCLE2_OVERRIDES_EARLY.ch4_frostpeak_glacier,
    sideObjective: {
      id: 'so_ch4_mimic',
      kind: 'mimic_ko',
      waveIndex: 2,
      title: 'Catch the Frost Mimic',
      titleZh: '截击寒霜秘宝怪',
      description: 'Defeat the fleeing Frost Treasure Mimic in Wave 2.',
      descriptionZh: '在第二波中击倒逃窜的寒霜秘宝拟态怪。',
      target: 1,
      bonusUltCharge: 40,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Spire Sentinel Assault',
        labelZh: '双峰寒霜哨卫',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'frost_sentinel', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'frost_sentinel', role: 'minion', count: 2, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'mimic_hunt',
        label: 'Frost Mimic Hunt',
        labelZh: '追猎寒霜秘宝怪并清场',
        objectiveTarget: 5,
        introDialogue: PVE_WAVE_INTROS.ch6_w2,
        spawns: [
          { archetypeId: 'treasure_mimic', role: 'elite', count: 1, side: 0 },
          { archetypeId: 'frost_sentinel', role: 'minion', count: 2, side: -1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: 1, delaySec: 8 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Twin Cryo Elites',
        labelZh: '双子极寒精英',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'frost_sentinel', role: 'miniboss', count: 2, side: 0 },
          { archetypeId: 'frost_sentinel', role: 'minion', count: 2, side: -1 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Titan Cryovex',
        labelZh: '首领战：极寒巨像·克里奥维克斯',
        objectiveTarget: 1,
        introDialogue: PVE_WAVE_INTROS.ch6_w4_oracle,
        spawns: [{ archetypeId: 'cryovex', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Frostpeak Glacier: slip on ice conveyors, chase a greedy treasure mimic, and try not to freeze your tongue to Titan Cryovex!',
        textZh:
          '霜峰冰川：在极速冰滑带上劈叉、追打贪财宝箱怪，顺便千万别把舌头粘在克里奥维克斯身上！',
        audioClipId: 'ch4-intro',
      },
      {
        speaker: 'Aubergoliath',
        speakerZh: '茄巨霸',
        portraitId: 'aubergoliath',
        text: 'Careful on the center glass skylight—if it shatters, you drop straight into the Crystal Vault below.',
        textZh: '小心中央的冰晶玻璃天窗——一旦震碎就会直坠下方的水晶地窖。',
      },
      {
        speaker: 'Zestlock',
        speakerZh: '青柠爆客',
        portraitId: 'zestlock',
        text: 'Sensors pick up an ancient Oracle Monolith atop the East Spire summit. Tag it if you want a glimpse of our fate!',
        textZh: '探测器在东峰之巅发现了远古星象神谕碑。想要窥探我们小队的命运，记得上去触碰它！',
      },
      {
        speaker: 'Titan Cryovex',
        speakerZh: '极寒巨像·克里奥维克斯',
        portraitId: 'cryovex',
        text: 'All ambition freezes in the eternal snow. Surrender your warmth to the glacier!',
        textZh: '一切野心终将在永恒飞雪中冻结。把你们的体温献给冰川吧！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Titan Cryovex',
        speakerZh: '极寒巨像·克里奥维克斯',
        portraitId: 'cryovex',
        text: 'Give up your reckless warmth! Heat breeds rot—only absolute zero keeps tomorrow intact!',
        textZh: '交出你们鲁莽的体温！温暖催生腐朽与恐慌——唯有绝对零度能让明天完整无缺！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Titan Cryovex',
        speakerZh: '极寒巨像·克里奥维克斯',
        portraitId: 'cryovex',
        text: 'Absolute Zero awakens! Sentinels, shatter the bridge beneath their feet!',
        textZh: '绝对零度苏醒！寒霜哨卫，震碎他们脚下的冰桥！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Zestlock',
        speakerZh: '青柠爆客',
        portraitId: 'zestlock',
        text: 'Three full Crown Shards secured—one realm shy of the halfway mark! The direct rail to Magma Foundry snapped at the Shattering; we must cross Smoldering Pass into Sunspire Oasis and fight east.',
        textZh:
          '三枚完整律令残片已回收，离半程只差一步！直通熔岩锻炉的星灯铁轨在碎冕当日就崩断了——我们得穿过焦岩隘口，借道日尖绿洲镇一路东进！',
      },
    ],
  },
] as const;
