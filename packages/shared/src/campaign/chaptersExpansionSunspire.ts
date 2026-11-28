import { CYCLE2_OVERRIDES_EARLY } from './cycle2OverridesEarly.js';
import type { CampaignMissionDef } from './types.js';
import { PVE_WAVE_INTROS } from './waveIntroDialogues.js';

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
    bossId: 'dune_sultan',
    nextChapterId: 'ch_2d_mirage_citadel',
    unlocksSideQuestId: 'sq_caravan_escort',
    easterEggIds: ['easter_golden_paw'],
    cycle2Override: CYCLE2_OVERRIDES_EARLY.ch_2c_sunspire_caravan,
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
        introDialogue: PVE_WAVE_INTROS.ch7_w2,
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
        label: 'Vizier Qasim of the Golden Scale',
        labelZh: '首领战：金秤宰相·卡西姆',
        objectiveTarget: 1,
        spawns: [
          { archetypeId: 'dune_sultan', role: 'boss', count: 1, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 2, side: -1, delaySec: 6 },
        ],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Elder Rowan',
        speakerZh: '罗文长老',
        portraitId: 'elder_rowan',
        text: 'Sunspire Bazaar was once the golden artery of the six parallel realms—now Vizier Qasim enforces crushing tariff algorithms across every awning!',
        textZh:
          '日尖集市曾是六大平行界域的黄金商脉——如今金秤宰相卡西姆霸占每座砂岩天幕，征收冷酷抵押重税！',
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
        speaker: 'Vizier Qasim',
        speakerZh: '金秤宰相·卡西姆',
        portraitId: 'dune_sultan',
        text: 'Preaching charity over toppled spice stalls? Mercy without collateral is just tomorrow’s whip changing hands!',
        textZh: '掀翻香料摊还谈仁慈？没有抵押物的慈悲，不过是明天的鞭子换了一只手握！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Vizier Qasim',
        speakerZh: '金秤宰相·卡西姆',
        portraitId: 'dune_sultan',
        text: 'No untaxed saffron leaves my bazaar! Step onto the Golden Scale and weigh your resolve!',
        textZh: '休想带着免税藏红花离开集市！踏上黄金巨秤，称称你们的觉悟吧！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Vizier Qasim',
        speakerZh: '金秤宰相·卡西姆',
        portraitId: 'dune_sultan',
        text: 'DOUBLE GOLDEN WEIGHTS! They stole my kin’s freedom with empty vows—every ounce of grace pays collateral!',
        textZh: '黄金砝码加倍！当年他们用口头承诺骗走我全族自由，如今每克恩情都得称足斤两！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'The bazaar bells ring free and the Caravan Escort quest unlocks! Beyond the eastern heat-haze shimmers Whispering Bamboo.',
        textZh:
          '集市铜铃重鸣、香料商队支线已解锁！东方热浪尽头浮现出翠绿冷雾——听风翠竹圣境就在前方。',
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
    bossId: 'mirage_siren',
    nextChapterId: 'ch5_magma_foundry',
    easterEggIds: ['easter_mercy_courier'],
    cycle2Override: CYCLE2_OVERRIDES_EARLY.ch_2d_mirage_citadel,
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
        introDialogue: PVE_WAVE_INTROS.ch8_w2,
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
        label: 'Lady Sheng, Weaver of Jade Echoes',
        labelZh: '首领战：听风竹主·笙夫人',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'mirage_siren', role: 'boss', count: 1, side: 1 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Step through the desert heat-haze and—surprise!—a cool mountain sanctum of jade bamboo, stone lanterns, and suspiciously cozy daydreams!',
        textZh:
          '穿过沙海热浪，眼前豁然开朗——清凉幽静的翠竹山巅、古朴石灯，还有一座让人不想醒来的温柔幻梦！',
        audioClipId: 'ch5-intro',
      },
      {
        speaker: 'Volt Bean',
        speakerZh: '电光豆',
        portraitId: 'voltbean',
        text: 'Mystic Lyra warned us that Lady Sheng’s shard spun a living mirage here. Use the elevated bamboo walkways to flank her echoes!',
        textZh: '莱拉灵语者提醒过我们，笙夫人的残片在这里织出了活体幻境。善用高处竹桥绕后包抄！',
      },
      {
        speaker: 'Lady Sheng',
        speakerZh: '听风竹主·笙夫人',
        portraitId: 'mirage_siren',
        text: 'Hush, let the bamboo hum. When truth outside is desert ash, a gentle mirage is the last mercy left.',
        textZh: '嘘，听竹林低吟吧。若外面的真相全是炙烤人骨的沙灰，一场温柔幻梦便是最后的慈悲。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Lady Sheng',
        speakerZh: '听风竹主·笙夫人',
        portraitId: 'mirage_siren',
        text: 'Why drag weary travelers back into the burning dunes? Rest beneath my twelve jade echo lanterns!',
        textZh: '为何非要把疲惫的旅人拖回灼热荒漠？留在我十二盏翡翠回声灯下歇歇脚吧！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Lady Sheng',
        speakerZh: '听风竹主·笙夫人',
        portraitId: 'mirage_siren',
        text: 'JADE ECHO TEMPEST! Would you really tear the drowning out of their sweetest dream?!',
        textZh: '翠玉风岚！你们非要把溺水的人从最甜的美梦里拖回干涸荒漠吗？！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'Four full Crown Shards—our exact halfway mark! Beyond the bamboo mist glow the chimneys of Crucible Undercity and Magma Foundry!',
        textZh:
          '四枚完整律令残片——正好抵达十六章半程！竹雾散开，东方天际已见熔炉下城与熔岩锻炉的赤红烟柱！',
      },
    ],
  },
] as const;
