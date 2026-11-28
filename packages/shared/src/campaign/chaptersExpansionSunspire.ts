import type { CampaignMissionDef } from './types.js';

// ---------------------------------------------------------------------------
// Sunspire Dunes & Bamboo Sanctum Expansion Chapters (Ch. 7 & Ch. 8)
// ---------------------------------------------------------------------------

export const EXPANSION_SUNSPIRE_CHAPTERS: readonly CampaignMissionDef[] = [
  // Chapter 7 (2C): Sunspire Caravan Bazaar
  {
    id: 'ch_2c_sunspire_caravan',
    isSideQuest: false,
    chapterNumber: 7,
    title: 'Sunspire Caravan Raid',
    titleZh: '第七章：日尖商队突围',
    subtitle: 'Kingdom III — Rooftops of the Sunspire Bazaar',
    subtitleZh: '第三王国 · 日尖沙海集市攻防',
    estimatedMinutes: 11,
    mapId: 'sunspire_bazaar',
    bossId: 'siege_brute',
    nextChapterId: 'ch_2d_mirage_citadel',
    unlocksSideQuestId: 'sq_caravan_escort',
    easterEggIds: ['easter_golden_paw'],
    sideObjective: {
      id: 'so_ch2c_caravan',
      kind: 'crystal_speed',
      waveIndex: 2,
      title: 'Douse the Bazaar Beacons',
      titleZh: '速破沙海信号晶',
      description: 'Purge 3 Corrupted Bazaar Crystals within 65 seconds while defending the lane.',
      descriptionZh: '在 65 秒内击碎 3 座腐化集市魔晶，阻断沙匪信号。',
      target: 3,
      timeLimitSec: 65,
      bonusUltCharge: 40,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Dune Raider Ambush',
        labelZh: '沙海劫匪伏击',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Silk Canopy Signal Jam',
        labelZh: '丝绸天幕魔晶净除',
        objectiveTarget: 3,
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 3, side: -1, delaySec: 4 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Spice-Cart Toll Enforcer',
        labelZh: '香料商道重甲头目',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'bastion_knight', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 4, side: -1 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Dune-Crusher Caravan Brute',
        labelZh: '首领战：沙海碎车蛮兽',
        objectiveTarget: 1,
        spawns: [
          { archetypeId: 'siege_brute', role: 'boss', count: 1, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 2, side: -1, delaySec: 6 },
        ],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Elder Rowan',
        speakerZh: '罗文长老',
        portraitId: 'referee',
        text: 'Sunspire Bazaar was once the golden artery of the six realms—now goblin raiders collect spice tolls across every sandstone awning!',
        textZh:
          '日尖集市曾是六大王国的黄金商脉——如今哥布林沙匪霸占了每座砂岩天幕，逢车就收天价过路费！',
        audioClipId: 'ch4-intro',
      },
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'Innkeeper Mira said a wayfarer supply camp is holding out halfway down the bazaar lane. Push through and relieve them!',
        textZh: '米拉老板娘说集市中段有座旅人补给营地正被围攻。杀出重围去解救他们！',
      },
      {
        speaker: 'Goblin Siege Brute',
        speakerZh: '攻城重锤蛮兽',
        portraitId: 'siege_brute',
        text: 'NO FREE SAMPLES! Every cart of saffron and roast drumsticks belongs to the Dune Toll Guild!',
        textZh: '概不免费试吃！每车藏红花和烤鸡腿都归沙海过路费工会所有！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Goblin Siege Brute',
        speakerZh: '攻城重锤蛮兽',
        portraitId: 'siege_brute',
        text: 'You toppled my best spice stalls! Taste a desert-baked hammer smash!',
        textZh: '你们掀翻了我最赚钱的香料摊！尝尝烈日铁锤的滋味吧！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Goblin Siege Brute',
        speakerZh: '攻城重锤蛮兽',
        portraitId: 'siege_brute',
        text: 'CARAVAN STAMPEDE! Lob every pepper bomb off the roof!',
        textZh: '商队狂潮！把屋顶上的辣椒炸弹全给我扔下来！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'The bazaar bells ring free again! Beyond the eastern dunes shimmers a misty jade valley—Whispering Bamboo awaits.',
        textZh: '集市铜铃重获自由！东方沙丘尽头浮现出云雾缭绕的翡翠山谷——听风翠竹圣境就在前方。',
      },
    ],
  },

  // Chapter 8 (2D): Whispering Bamboo Mirage
  {
    id: 'ch_2d_mirage_citadel',
    isSideQuest: false,
    chapterNumber: 8,
    title: 'Mirage of Whispering Bamboo',
    titleZh: '第八章：听风翠竹幻境',
    subtitle: 'Kingdom III — Jade Lantern Mountain Sanctum',
    subtitleZh: '第三王国 · 翠竹云桥与古灯幻殿',
    estimatedMinutes: 11,
    mapId: 'whispering_bamboo',
    bossId: 'thornveil',
    nextChapterId: 'ch5_magma_foundry',
    easterEggIds: ['easter_mercy_courier'],
    sideObjective: {
      id: 'so_ch2d_no_loss',
      kind: 'no_stock_loss',
      waveIndex: 2,
      title: 'Leaf on the Mountain Wind',
      titleZh: '竹风无伤渡桥',
      description: 'Hold the Misty Bamboo Outpost without losing a single hero stock.',
      descriptionZh: '在云雾竹桥据点防守中保持全队零阵亡。',
      target: 1,
      bonusUltCharge: 45,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Bamboo Grove Stalkers',
        labelZh: '翠竹林伏击猎手',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'vine_stalker', role: 'minion', count: 4, side: 1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: -1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'beacon_holdout',
        label: 'Stone Lantern Bridge Defense',
        labelZh: '石灯悬桥据点防卫',
        objectiveTarget: 7,
        spawns: [
          { archetypeId: 'vine_stalker', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'abyss_shade', role: 'elite', count: 2, side: 1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Jade Mist Guardians',
        labelZh: '翠雾古殿双守卫',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'vine_stalker', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: -1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: 1, delaySec: 4 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Mirage Matriarch Thornveil',
        labelZh: '首领战：翠竹幻影主母',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'thornveil', role: 'boss', count: 1, side: 1 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Step through the desert heat-haze and—surprise!—a cool mountain sanctum of jade bamboo, stone lanterns, and suspiciously sharp vines.',
        textZh:
          '穿过沙海热浪，眼前豁然开朗——清凉幽静的翠竹山巅、古朴石灯，还有一群不太友善的利藤守卫！',
        audioClipId: 'ch5-intro',
      },
      {
        speaker: 'Volt Bean',
        speakerZh: '电光豆',
        portraitId: 'voltbean',
        text: 'Mystic Lyra warned us that Crown shards spun a living mirage here. Use the elevated bamboo walkways to flank their ambushers!',
        textZh: '莱拉灵语者提醒过我们，碎冠在这里织出了活体幻境。善用高处竹桥绕后包抄敌军！',
      },
      {
        speaker: 'Matriarch Thornveil',
        speakerZh: '荆棘主母·索恩维尔',
        portraitId: 'thornveil',
        text: 'Mist and thorn keep this mountain untouched by restless brawlers. Turn back before the bridge gives way!',
        textZh: '云雾与荆棘令此山隔绝喧嚣。趁悬桥尚未断绝，立刻止步退去！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Matriarch Thornveil',
        speakerZh: '荆棘主母·索恩维尔',
        portraitId: 'thornveil',
        text: 'Every rustling bamboo stalk obeys the sanctuary echo—show me your poise!',
        textZh: '满山翠竹皆听幻境回响号令——展现你们真正的身法吧！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Matriarch Thornveil',
        speakerZh: '荆棘主母·索恩维尔',
        portraitId: 'thornveil',
        text: 'JADE TEMPEST! Scatter them across the lantern ravine!',
        textZh: '翠岚狂潮！将他们吹散在石灯峡谷之中！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'The mist parts toward the volcanic ridge—Magma Foundry’s chimney smoke is already glowing red on the horizon!',
        textZh: '山雾散去，通往火山脊的道路已现——地平线上已经能看见熔岩锻炉通红的烟柱！',
      },
    ],
  },
] as const;
