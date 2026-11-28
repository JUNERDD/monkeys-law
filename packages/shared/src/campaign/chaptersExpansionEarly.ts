import { CYCLE2_OVERRIDES_EARLY } from './cycle2OverridesEarly.js';
import type { CampaignMissionDef } from './types.js';
import { PVE_WAVE_INTROS } from './waveIntroDialogues.js';

// ---------------------------------------------------------------------------
// 2.5D Belt-Scroll Expansion Chapters (Early): Ch. 2 River Rapids & Ch. 5 Goblin Siege
// ---------------------------------------------------------------------------

export const EXPANSION_EARLY_CHAPTERS: readonly CampaignMissionDef[] = [
  // Chapter 2 (1B): River Rapids Raft Chase
  {
    id: 'ch_1b_river_rapids',
    isSideQuest: false,
    chapterNumber: 2,
    title: 'Thieves River Rapids',
    titleZh: '第二章：盗贼急流漂筏',
    subtitle: 'Kingdom I — White-Water Corsair Ambush',
    subtitleZh: '第一王国 · 急流铁筏混战',
    estimatedMinutes: 8,
    mapId: 'emerald_canopy',
    bossId: 'brigand_weld',
    nextChapterId: 'ch2_emerald_canopy',
    easterEggIds: ['easter_mercy_courier'],
    cycle2Override: CYCLE2_OVERRIDES_EARLY.ch_1b_river_rapids,
    sideObjective: {
      id: 'so_ch1b_raiders',
      kind: 'no_stock_loss',
      waveIndex: 2,
      title: 'Dry Boots Over Rapids',
      titleZh: '湿身免谈',
      description: 'Clear the River Lock Ambush in Wave 2 without losing a hero stock.',
      descriptionZh: '在第二波急流伏击中保持全队零阵亡。',
      target: 1,
      bonusUltCharge: 35,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Bankside Goblin Boarding',
        labelZh: '岸边哥布林登筏',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: -1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'elimination',
        label: 'Rapids Powder-Keg Ambush',
        labelZh: '急流黑火药伏击',
        objectiveTarget: 6,
        spawnMercyCourier: true,
        introDialogue: PVE_WAVE_INTROS.ch2_w2,
        spawns: [
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 1, side: -1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: 1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'Iron-Raft Corsair Kraggor',
        labelZh: '首领战：铁筏劫江王·克拉戈',
        objectiveTarget: 1,
        spawns: [
          { archetypeId: 'brigand_weld', role: 'boss', count: 1, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 2, side: -1, delaySec: 6 },
        ],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Ah yes, the royal escape raft—held together by three damp twigs and pure optimism! Naturally, unionized river corsairs brought bombs.',
        textZh:
          '哦呀，皇家逃生木筏——全靠三根湿树枝和盲目乐观拼起来的！而成立工会的劫江哥布林们贴心地带了炸药桶。',
        audioClipId: 'ch2-intro',
      },
      {
        speaker: 'Volt Bean',
        speakerZh: '电光豆',
        portraitId: 'voltbean',
        text: 'Watch the riverbanks! Smash those floating chests for roast drumsticks before Kraggor’s iron raft rams us overboard!',
        textZh: '盯紧河岸！在克拉戈的蒸汽铁筏把我们撞翻前，赶紧砸开漂流宝箱抢大鸡腿！',
      },
      {
        speaker: 'Corsair Kraggor',
        speakerZh: '铁筏劫江王·克拉戈',
        portraitId: 'brigand_weld',
        text: 'Fifty gold river toll! Law is just the castle’s receipt after stealing our whole valley!',
        textZh: '五十金币过江税！律法不过是城堡抢走整条河后，顺手写给河谷的一张破收据！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Corsair Kraggor',
        speakerZh: '铁筏劫江王·克拉戈',
        portraitId: 'brigand_weld',
        text: 'Fifty gold coins or swim the rapids! The castle took our river—today I write the receipt!',
        textZh: '掏出五十金币或者下河漂流！王冠城抢了老子的河，今天换老子开收据！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Corsair Kraggor',
        speakerZh: '铁筏劫江王·克拉戈',
        portraitId: 'brigand_weld',
        text: 'Nobody asked us when the sluice gates opened! Taste powder kegs forged from old dam iron!',
        textZh: '泄洪闸开的时候没人问过我们愿不愿意！尝尝用旧水闸铁板铸的炸药桶！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Splendid paddling! Kraggor grappled up the northern cliffs while your raft shoots straight into Emerald Canopy!',
        textZh: '划得漂亮！克拉戈抓着铁锚跃上北岸绝壁，而你们的木筏正顺流冲入翡翠树冠！',
      },
    ],
  },

  // Chapter 5 (2B): Goblin Siege Ramparts
  {
    id: 'ch_2b_goblin_siege',
    isSideQuest: false,
    chapterNumber: 5,
    title: 'Goblin Siege Ramparts',
    titleZh: '第五章：哥布林攻城城垣',
    subtitle: 'Kingdom II — Catapults, Boars & Aqueduct Gates',
    subtitleZh: '第二王国 · 投石车、战猪与高山导水渠城垣',
    estimatedMinutes: 9,
    mapId: 'crownhold_keep',
    bossId: 'brigand_weld',
    nextChapterId: 'ch4_frostpeak_glacier',
    easterEggIds: ['easter_golden_paw'],
    cycle2Override: CYCLE2_OVERRIDES_EARLY.ch_2b_goblin_siege,
    sideObjective: {
      id: 'so_ch2b_gates',
      kind: 'crystal_speed',
      waveIndex: 2,
      title: 'Blitz the Siege Engines',
      titleZh: '速拆攻城器械',
      description:
        'Shatter 3 Siege Power Crystals within 60 seconds while dodging catapult volleys.',
      descriptionZh: '在躲避投石车轰炸的同时，60 秒内击碎 3 座攻城魔晶。',
      target: 3,
      timeLimitSec: 60,
      bonusUltCharge: 40,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Shield-Wall Phalanx',
        labelZh: '塔盾方阵推进',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 2, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: -1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Catapult Battery Sabotage',
        labelZh: '摧毁投石车阵地魔晶',
        objectiveTarget: 3,
        introDialogue: PVE_WAVE_INTROS.ch5_w2,
        spawns: [
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: -1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Iron Gate Breachers',
        labelZh: '铁门爆破先锋',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'bastion_knight', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 4, side: -1 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Corsair Kraggor, Rampart Breaker',
        labelZh: '首领战：铁筏劫江王·克拉戈（攻城重锤态）',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'brigand_weld', role: 'boss', count: 1, side: 1 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Breaking news from the Highpeaks aqueduct: Kraggor’s exiled sappers unionized, stole three catapults, and bolted the mountain gate shut!',
        textZh:
          '雪峰导水渠前线快报：克拉戈手下的哥布林工兵成立工会、抢了三台投石车，还把高山关隘焊死了！',
        audioClipId: 'ch3-intro',
      },
      {
        speaker: 'Aubergoliath',
        speakerZh: '茄巨霸',
        portraitId: 'aubergoliath',
        text: 'Reinforced mountain gates? Pass me a Titan Tonic or a Ram Beetle—I love redecorating doorways!',
        textZh: '加固重型城门？给我递瓶巨神狂暴饮或独角仙坐骑——我最爱帮敌人重新装修大门！',
      },
      {
        speaker: 'Corsair Kraggor',
        speakerZh: '铁筏劫江王·克拉戈',
        portraitId: 'brigand_weld',
        text: 'Let you slip past on the river and now you smash my pass gate? Without bolts you never see the dirty ledger behind high walls!',
        textZh:
          '急流上放了你们一马，还敢来砸老子焊牢的闸门？没有门栓挡着，你们连高墙后的脏账都看不见！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Corsair Kraggor',
        speakerZh: '铁筏劫江王·克拉戈',
        portraitId: 'brigand_weld',
        text: 'You broke my favorite aqueduct gate! Now my dam-iron maul redecorates YOUR helmets!',
        textZh: '你们砸坏了我焊牢的水渠大门！现在轮到老子的旧水闸重锤改造你们的头盔！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Corsair Kraggor',
        speakerZh: '铁筏劫江王·克拉戈',
        portraitId: 'brigand_weld',
        text: 'SHIELD PHALANX BOWLING LANE! Time the heavyweight tasted his own brute force!',
        textZh: '塔盾方阵列保龄球道！今天让大块头尝尝被自己引以为傲的蛮力压扁的滋味！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'One shattered fortress wall later, Kraggor’s crew slips into the snow tunnels—the pass to Frosthearth Refuge and Frostpeak Glacier is open!',
        textZh:
          '砸穿整面堡垒城墙后，克拉戈带着筑坝工撤入雪线暗道——通往霜炉避风镇与霜峰冰川的雪路彻底畅通！',
      },
    ],
  },
] as const;
