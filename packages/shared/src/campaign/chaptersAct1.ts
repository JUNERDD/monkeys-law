import { CYCLE2_OVERRIDES_EARLY } from './cycle2OverridesEarly.js';
import type { CampaignMissionDef } from './types.js';
import { PVE_WAVE_INTROS } from './waveIntroDialogues.js';

// ---------------------------------------------------------------------------
// Act I — Chapters 1 & 3 (Crownhold Keep, Emerald Canopy)
// ---------------------------------------------------------------------------

export const ACT1_CAMPAIGN_CHAPTERS: readonly CampaignMissionDef[] = [
  // Chapter 1: Crownhold Keep
  {
    id: 'ch1_crownhold_keep',
    isSideQuest: false,
    chapterNumber: 1,
    title: 'Siege of Crownhold Keep',
    titleZh: '第一章：王冠堡垒围城',
    subtitle: 'Act I — The Crown Fractures',
    subtitleZh: '第一幕 · 碎冠初裂',
    estimatedMinutes: 8,
    mapId: 'crownhold_keep',
    bossId: 'warden_crag',
    nextChapterId: 'ch_1b_river_rapids',
    easterEggIds: ['easter_golden_paw', 'easter_mercy_courier'],
    cycle2Override: CYCLE2_OVERRIDES_EARLY.ch1_crownhold_keep,
    sideObjective: {
      id: 'so_ch1_crystals',
      kind: 'crystal_speed',
      waveIndex: 2,
      title: 'Shatter Siege Crystals',
      titleZh: '速破攻城魔晶',
      description: 'Break all 3 Corrupted Crystals within 60 seconds in Wave 2.',
      descriptionZh: '在第二波中于 60 秒内击碎全部 3 座腐化水晶。',
      target: 3,
      timeLimitSec: 60,
      bonusUltCharge: 35,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Ironpaw Vanguard',
        labelZh: '铁爪先锋突袭',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: -1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Corrupted Siege Crystals',
        labelZh: '净化腐化攻城水晶',
        objectiveTarget: 3,
        spawnMercyCourier: true,
        introDialogue: PVE_WAVE_INTROS.ch1_w2,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 1, side: -1, delaySec: 4 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Ironpaw Captain Assault',
        labelZh: '铁爪队长强袭',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Warden Crag, Iron Gatekeeper',
        labelZh: '首领战：岩壁典狱长·克拉格',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'warden_crag', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Hark! Someone wished for "unforgettable castle entertainment"—so the Crown exploded and armored fruit-thieves crashed the banquet!',
        textZh:
          '快看！不知哪个大聪明许愿要「永生难忘的城堡派对」——结果皇冠炸碎，强盗大军把晚宴掀翻了！',
        audioClipId: 'ch1-intro',
      },
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'Even Warden Crag chugged a cursed tonic and barricaded the courtyard. Grab a drumstick and kick that castle gate down!',
        textZh: '连典狱长克拉格都误喝诅咒狂暴饮把庭院封死了。抄起烤鸡腿，给我踹开城门！',
      },
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Smash every treasure chest for gold—and if a panicking Peach Courier sprints past, spare them for free snacks!',
        textZh: '沿途宝箱全砸了搜刮金币——如果看到慌张狂奔的蜜桃信使，留它一命有免费零食！',
      },
      {
        speaker: 'Warden Crag',
        speakerZh: '岩壁典狱长·克拉格',
        portraitId: 'warden_crag',
        text: 'The Archon promised me dental insurance if I flatten your squad. Step onto my cobblestones!',
        textZh: '执政官承诺只要踩扁你们就给我报销牙科保险。滚上我的石板路受死吧！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Warden Crag',
        speakerZh: '岩壁典狱长·克拉格',
        portraitId: 'warden_crag',
        text: 'No pass, no entry—Archon promised dental! While I swallow this brew, the lock stays shut!',
        textZh: '无票免进——执政官许我牙科医保！只要我咽干这瓶黑药水，门栓就绝不松开半寸！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Warden Crag',
        speakerZh: '岩壁典狱长·克拉格',
        portraitId: 'warden_crag',
        text: 'Enough games! Iron Bastion Overdrive—reinforcements, crush the bridge!',
        textZh: '玩闹到此为止！铁壁超载启动——援军出动，砸碎石桥！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Crownhold Keep survives with only minor structural bankruptcy! Next stop: a totally-safe log raft down Thieves River Rapids.',
        textZh: '王冠堡垒勉强保住（除了城墙维修费破产）！下一站：绝对安全的小木筏漂流——盗贼急流！',
      },
    ],
  },

  // Chapter 3: Emerald Canopy
  {
    id: 'ch2_emerald_canopy',
    isSideQuest: false,
    chapterNumber: 3,
    title: 'Whispers of the Emerald Canopy',
    titleZh: '第三章：翡翠树冠的密语',
    subtitle: 'Kingdom I — Roots of the World Tree',
    subtitleZh: '第一王国 · 巨木根渊',
    estimatedMinutes: 9,
    mapId: 'emerald_canopy',
    bossId: 'thornveil',
    nextChapterId: 'ch3_sky_citadel',
    unlocksSideQuestId: 'sq_sprite_sanctuary',
    easterEggIds: ['easter_golden_paw', 'easter_mercy_courier'],
    cycle2Override: CYCLE2_OVERRIDES_EARLY.ch2_emerald_canopy,
    sideObjective: {
      id: 'so_ch2_beacon',
      kind: 'beacon_integrity',
      waveIndex: 2,
      title: 'Preserve the Heart-Tree',
      titleZh: '守护树心灯塔',
      description:
        'Keep the Heart-Tree Beacon at 60% integrity or higher while defeating Wave 2 attackers.',
      descriptionZh: '在第二波击退所有来袭敌人期间，保持树心灯塔完整度不低于 60%。',
      target: 60,
      bonusUltCharge: 35,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Canopy Ambush',
        labelZh: '树冠藤蔓伏击',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'vine_stalker', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'beacon_holdout',
        label: 'Defend Heart-Beacon',
        labelZh: '守护树心灯塔并歼敌',
        objectiveTarget: 5,
        spawnMercyCourier: true,
        introDialogue: PVE_WAVE_INTROS.ch3_w2,
        spawns: [
          { archetypeId: 'vine_stalker', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: 1, delaySec: 12 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Bramble Pack Alpha',
        labelZh: '荆棘群狼首领',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'vine_stalker', role: 'miniboss', count: 1, side: 0 },
          { archetypeId: 'vine_stalker', role: 'elite', count: 1, side: -1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: 1 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Matriarch Thornveil',
        labelZh: '首领战：荆棘主母·索恩维尔',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'thornveil', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Welcome to Emerald Canopy, where the mushrooms bounce harder than your ego and every bush hides three grumpy stalkers!',
        textZh:
          '欢迎来到翡翠树冠——这里的弹跳蘑菇比你的傲气弹得还高，每丛灌木后都蹲着三个暴躁猎手！',
        audioClipId: 'ch2-intro',
      },
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'The World Tree is weeping violet sap. Matriarch Thornveil has tangled the Heart-Beacon in cursed brambles!',
        textZh: '世界巨树正在渗出紫色毒汁。荆棘主母索恩维尔用诅咒藤蔓锁住了树心灯塔！',
      },
      {
        speaker: 'Volt Bean',
        speakerZh: '电光豆',
        portraitId: 'voltbean',
        text: 'Stand inside the Heart-Beacon ring during Wave 2 so its light never flickers out. I bet there is something shiny up in the highest boughs too!',
        textZh: '第二波记得站在树心光环里稳住光芒。我敢打赌最高树冠枝头还藏着发光的宝贝！',
      },
      {
        speaker: 'Matriarch Thornveil',
        speakerZh: '荆棘主母·索恩维尔',
        portraitId: 'thornveil',
        text: 'Every trespasser feeds the canopy roots. Come dance upon my crumbling bridges!',
        textZh: '所有闯入者都将化作树冠的养料。来我易碎的藤桥上起舞吧！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Matriarch Thornveil',
        speakerZh: '荆棘主母·索恩维尔',
        portraitId: 'thornveil',
        text: 'Muddy boots here? The higher a canopy climbs, the deeper its roots drink the voiceless!',
        textZh: '踩着泥靴闯我温室？树冠爬得越高越讨苍天欢心，根须就越深地啜饮无声者的血！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Matriarch Thornveil',
        speakerZh: '荆棘主母·索恩维尔',
        portraitId: 'thornveil',
        text: 'Bloom in fury, children of the canopy! Tear them from the branches!',
        textZh: '以怒火绽放吧，树冠的子嗣们！把他们从枝头撕落深渊！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'The emerald sap glows clean again! The Forgotten Sprites are calling from a hidden sanctuary if we want a detour before Sky Citadel.',
        textZh:
          '翡翠树汁重归清澈了！遗忘精灵正从隐秘圣所向我们呼唤——在前往天空圣殿前可以选择绕道援助它们。',
      },
    ],
  },
] as const;
