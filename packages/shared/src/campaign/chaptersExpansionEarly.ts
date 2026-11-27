import type { CampaignMissionDef } from './types.js';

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
    subtitle: 'Kingdom I — White-Water Goblin Ambush',
    subtitleZh: '第一王国 · 急流木筏混战',
    estimatedMinutes: 8,
    mapId: 'emerald_canopy',
    bossId: 'siege_brute',
    nextChapterId: 'ch2_emerald_canopy',
    easterEggIds: ['easter_mercy_courier'],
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
        spawns: [
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 1, side: -1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: 1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'River-Boss Siege Brute',
        labelZh: '首领战：急流巨锤蛮兽',
        objectiveTarget: 1,
        spawns: [
          { archetypeId: 'siege_brute', role: 'boss', count: 1, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 2, side: -1, delaySec: 6 },
        ],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Ah yes, the royal escape raft—held together by three damp twigs and pure optimism! Naturally, pyromaniac goblins brought bombs.',
        textZh:
          '哦呀，皇家逃生木筏——全靠三根湿树枝和盲目乐观拼起来的！而哥布林纵火狂们当然贴心地带了炸弹。',
        audioClipId: 'ch2-intro',
      },
      {
        speaker: 'Volt Bean',
        speakerZh: '电光豆',
        portraitId: 'voltbean',
        text: 'Watch the riverbanks! Smash those floating chests for roast drumsticks before the brutes kick us overboard!',
        textZh: '盯紧河岸！在蛮兽把我们踹下水前，赶紧砸开漂流宝箱抢大鸡腿！',
      },
      {
        speaker: 'Goblin Siege Brute',
        speakerZh: '攻城重锤蛮兽',
        portraitId: 'siege_brute',
        text: 'TOLL TIME! Pay fifty gold coins or swim with the river piranhas, tiny fruit knights!',
        textZh: '交过河费！要么掏出五十金币，要么下河喂食人鱼，小水果骑士们！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Goblin Siege Brute',
        speakerZh: '攻城重锤蛮兽',
        portraitId: 'siege_brute',
        text: 'ME DRINK TITAN TONIC! ME SMASH RAFT! NOBODY LEAVES DRY!',
        textZh: '俺喝巨神狂暴饮！俺砸木筏！谁也别想干着鞋上岸！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Goblin Siege Brute',
        speakerZh: '攻城重锤蛮兽',
        portraitId: 'siege_brute',
        text: 'EXTRA-SPICY TITAN RAGE! Goblin boys, toss every keg you stole!',
        textZh: '特辣巨神狂暴！哥布林小子们，把偷来的火药桶全丢上来！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Splendid paddling! The raft only sank twice, and Emerald Canopy looms ahead—smelling faintly of wet goblin and roast chicken.',
        textZh: '划得漂亮！木筏也就沉了两次而已，前方就是翡翠树冠——空气里飘着落汤哥布林与烤鸡味。',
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
    subtitle: 'Kingdom II — Catapults, Boars & Castle Gates',
    subtitleZh: '第二王国 · 投石车、战猪与重型城门',
    estimatedMinutes: 9,
    mapId: 'crownhold_keep',
    bossId: 'siege_brute',
    nextChapterId: 'ch4_frostpeak_glacier',
    easterEggIds: ['easter_golden_paw'],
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
        label: 'Siege Warlord Crag-Brute',
        labelZh: '首领战：攻城重锤霸主',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'siege_brute', role: 'boss', count: 1, side: 1 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Breaking news from the ramparts: goblins unionized, stole three catapults, and bolted a castle gate shut with pure spite!',
        textZh: '城墙前线快报：哥布林成立了工会，偷走三台投石车，还怀着满满恶意把厚重城门焊死了！',
        audioClipId: 'ch3-intro',
      },
      {
        speaker: 'Aubergoliath',
        speakerZh: '茄巨霸',
        portraitId: 'aubergoliath',
        text: 'Reinforced castle gates? Pass me a Titan Tonic or a Ram Beetle—I love redecorating doorways!',
        textZh: '加固重型城门？给我递瓶巨神狂暴饮或独角仙坐骑——我最爱帮敌人重新装修大门！',
      },
      {
        speaker: 'Goblin Siege Brute',
        speakerZh: '攻城重锤蛮兽',
        portraitId: 'siege_brute',
        text: 'FIRE THE FLAMING BARRELS! If it hits our own goblins, call it a motivational promotion!',
        textZh: '发射火焰油桶！要是砸到自家哥布林，就算给他们提前升职加薪！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Goblin Siege Brute',
        speakerZh: '攻城重锤蛮兽',
        portraitId: 'siege_brute',
        text: 'You broke my favorite gate! Now my hammer gets to redecorate YOUR helmets!',
        textZh: '你们砸坏了我最爱的城门！现在轮到我的重锤帮你们改造头盔了！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Goblin Siege Brute',
        speakerZh: '攻城重锤蛮兽',
        portraitId: 'siege_brute',
        text: 'SIEGE OVERTIME! Bastion Knights, form a bowling lane and flatten them!',
        textZh: '攻城加班模式！塔盾骑士们，列队把他们撞成保龄球！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'One shattered fortress wall later, the road to Frostpeak Glacier is open—and somebody please check if the catapult stopped screaming.',
        textZh:
          '砸穿整面堡垒城墙后，通往霜峰冰川的雪路彻底畅通——顺便谁去看看那台投石车还叫不叫了。',
      },
    ],
  },
] as const;
