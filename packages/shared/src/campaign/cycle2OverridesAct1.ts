import type { CampaignMissionCycle2Override } from './types.js';

// ---------------------------------------------------------------------------
// Cycle 2 (Chronicle II: T_-7d -> T_-6d) Mission Overrides — Chapters 1–4
// Strictly obeys INV-1 Novikov Spine & INV-3 Temporal Veil.
// ---------------------------------------------------------------------------

export const CYCLE2_OVERRIDES_ACT1 = {
  ch1_crownhold_keep: {
    title: 'Night of the Welded Gate',
    titleZh: '溯时第一章：封门之夜',
    subtitle: 'Chronicle II (Day 1 · T_-7d) — Reverse Evacuation',
    subtitleZh: '二周目 · 第一日（T_-7d）· 逆向封闸撤离',
    grantsBlindSpotFlag: 'unmasked_vellum_wax_seal',
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Seven days before the Shattering. No carnival veil exists yet—only poisoned royal wine and forged Chancellery quarantine writs.',
        textZh: '碎冕爆发前七日。欢宴伪律尚未降临——眼下只有被投毒的御酒与宪章院伪造的封城文书。',
      },
      {
        speaker: 'Warden Crag',
        speakerZh: '岩壁典狱长·克拉格',
        portraitId: 'warden_crag',
        text: 'Hooded strangers, drive the guests west and weld this gate from inside! If one blight drop leaks, the valley dies!',
        textZh: '兜帽旅人们，护送宾客向西撤离，帮我从内侧焊死铁门！只要漏出一滴毒墨，山谷便亡！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Warden Crag',
        speakerZh: '岩壁典狱长·克拉格',
        portraitId: 'warden_crag',
        text: 'A wall does not ask who knocks. I will swallow the blight myself and die the tyrant of this lock!',
        textZh: '城墙从不问叩门者是谁。我亲口吞下毒源，甘愿作为死锁的暴君烂在门里！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Warden Crag',
        speakerZh: '岩壁典狱长·克拉格',
        portraitId: 'warden_crag',
        text: 'Keep hammering the rivets shut, masked warriors—never let me open this bolt again!',
        textZh: '别停手，蒙面战士们，把铆钉焊死——绝别让我再松开这道门栓！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Warden Crag',
        speakerZh: '岩壁典狱长·克拉格',
        portraitId: 'warden_crag',
        text: 'Take my unstained warden key through the vent… if I forget who I am when the Crown gathers, break my gate.',
        textZh: '从泄压缝收好我未被污染的初誓铜印……若重聚之日我已忘却自我，请无名客代我砸开门。',
      },
    ],
  },
  ch_1b_river_rapids: {
    title: 'The Dry Valley & Sluice',
    titleZh: '溯时第二章：干涸河谷与断闸',
    subtitle: 'Chronicle II (Day 1 · T_-7d) — Poison Flood Diversion',
    subtitleZh: '二周目 · 第一日（T_-7d）· 毒洪分流惨剧',
    grantsBlindSpotFlag: 'evacuated_flooded_valley',
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Poisoned moat runoff surges toward the old royal dam. Evacuate every family through the north tunnel before the side sluice breaks.',
        textZh: '毒化护城河洪峰正扑向旧大坝。赶在侧翼导流闸崩断前，把河谷妇孺全数转入北崖暗道。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Corsair Kraggor',
        speakerZh: '铁筏劫江王·克拉戈',
        portraitId: 'brigand_weld',
        text: 'You broke the side sluice to spare the castle town—and drowned thirty valley roofs in one hammer swing!',
        textZh: '你们砸开侧闸只为保住橡港与护城河——一锤淹死了河谷三十座屋顶！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Corsair Kraggor',
        speakerZh: '铁筏劫江王·克拉戈',
        portraitId: 'brigand_weld',
        text: 'Law is just the receipt kings write after stealing our river! Taste dam-builder iron, hooded mercenaries!',
        textZh: '律法不过是君王抢走河谷后随手写的破收据！尝尝筑坝工的铁锤吧，兜帽佣兵！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Aubergoliath',
        speakerZh: '茄巨霸',
        portraitId: 'aubergoliath',
        text: 'Empty roofs sank, just as history saw—yet every single family cleared the north tunnel alive.',
        textZh: '空屋照旧沉没以守脊柱——可全村老幼无一伤亡，全都安然进了北崖矿洞。',
      },
    ],
  },
  ch2_emerald_canopy: {
    title: 'Bleeding Roots of the World Tree',
    titleZh: '溯时第三章：流血的世界树根',
    subtitle: 'Chronicle II (Day 1 · T_-7d) — Dormant Seal I Forged',
    subtitleZh: '二周目 · 第一日（T_-7d）· 铸成休眠暗印一',
    grantsSealId: 'seal_crownlands_quarantine',
    grantsBlindSpotFlag: 'spared_heart_beacon_sprites',
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Chancellery clerks secretly inverted the Mercy Hinge inside the Heart-Beacon, draining Forgotten Sprites dry.',
        textZh: '大宪章文书官暗中倒装了心灯塔的仁慈枢轴，正偷偷抽干遗忘精灵的灵火。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Matriarch Thornveil',
        speakerZh: '荆棘主母·索恩维尔',
        portraitId: 'thornveil',
        text: 'The taller a canopy climbs toward heaven’s praise, the deeper its roots drink the blood of the voiceless!',
        textZh: '树冠越是攀向苍天的赞美，根须便越深地啜饮无声者的鲜血！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Matriarch Thornveil',
        speakerZh: '荆棘主母·索恩维尔',
        portraitId: 'thornveil',
        text: 'Stand back, veiled strangers—my brambles are a tourniquet to choke this soul-draining machine shut!',
        textZh: '退后，披纱旅人——我的荆棘是止血带，只为硬生生勒死这台噬灵机器！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'We drew the secret chalk arrows to guide the sprites—and Thornveil sealed Crag’s key as Dormant Seal I, dark until Apex.',
        textZh: '我们画下了精灵撤离箭头——索恩维尔亦将初誓封疫暗印封入休眠态，静候顶点引爆。',
      },
    ],
  },
  ch3_sky_citadel: {
    title: 'Severing of the Seventh Gale',
    titleZh: '溯时第四章：第七季风断桥劫',
    subtitle: 'Chronicle II (Day 2 · T_-6d) — Volt Bean Awakens',
    subtitleZh: '二周目 · 第二日（T_-6d）· 电光豆真名觉醒',
    grantsBlindSpotFlag: 'warned_sky_relay_civilians',
    unlocksChallengerId: 'aeris_playable',
    awakensFighterIds: ['voltbean'],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'All six golden Sky Bridges still span the clouds—and forged war writs race across them toward every realm.',
        textZh: '六座黄金星轨云桥此刻依然完好——而伪造的六界宣战密信正沿云桥全速狂飙。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Zephyr Aeris',
        speakerZh: '苍穹女武神·艾瑞丝',
        portraitId: 'zephyr_aeris',
        text: 'Cut the rope before fire crosses the chasm—even if kin fall! Your reckless spark just drove that shard into my lance, stranger!',
        textZh: '烈火过峡前必须斩断缆绳——哪怕同袍坠落！陌生人，你鲁莽的电弧刚把残片偏折进我矛尖！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Zephyr Aeris',
        speakerZh: '苍穹女武神·艾瑞丝',
        portraitId: 'zephyr_aeris',
        text: 'That frantic relay cadence… you fly like a runaway courier I once trained. Can speed carry a falling sky?',
        textZh: '那套狂躁的折返步频……活像我曾带过的一个逃兵菜鸟。极速背得动崩塌的天空吗？',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Volt Bean',
        speakerZh: '电光豆',
        portraitId: 'voltbean',
        text: 'Astral Relay Conduit awakened! Inside the hidden Tea Room blind spot, Aeris swore her Sky-Bridge oath to join us!',
        textZh: '星轨闪耀信使觉醒！在秘密茶室盲区里，艾瑞丝立下云桥密约，正式响应星灯召令！',
      },
    ],
  },
} as const satisfies Record<string, CampaignMissionCycle2Override>;
