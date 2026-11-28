import type { CampaignMissionDef } from './types.js';

// ---------------------------------------------------------------------------
// Clockwork Harbor & Obsidian Tribunal Expansion Chapters (Ch. 11 & Ch. 15)
// ---------------------------------------------------------------------------

export const EXPANSION_HARBOR_CHAPTERS: readonly CampaignMissionDef[] = [
  // Chapter 11 (3C): Clockwork Harbor Docks
  {
    id: 'ch_3c_clockwork_docks',
    isSideQuest: false,
    chapterNumber: 11,
    title: 'Clockwork Harbor Armada',
    titleZh: '第十一章：机枢锚港舰队',
    subtitle: 'Kingdom V — Bronze Gears & Steamship Cranes',
    subtitleZh: '第五王国 · 青铜巨轮与蒸汽码头',
    estimatedMinutes: 12,
    mapId: 'clockwork_harbor',
    bossId: 'cinder_ignis',
    nextChapterId: 'ch_3b_necromancer_crypt',
    unlocksSideQuestId: 'sq_harbor_automaton',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_arcade_ghost'],
    sideObjective: {
      id: 'so_ch3c_cranes',
      kind: 'crystal_speed',
      waveIndex: 2,
      title: 'Halt the Gear Conveyors',
      titleZh: '速停青铜齿轮阵列',
      description: 'Shatter 4 Clockwork Power Crystals within 70 seconds on the pier.',
      descriptionZh: '在码头上于 70 秒内击碎 4 座机枢动力水晶。',
      target: 4,
      timeLimitSec: 70,
      bonusUltCharge: 45,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Seawall Boarding Crew',
        labelZh: '海堤登船突击队',
        objectiveTarget: 7,
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: -1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Brass Turbine Sabotage',
        labelZh: '青铜涡轮水晶破坏',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: -1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Harbor Crane Commanders',
        labelZh: '吊机甲板指挥官',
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
        label: 'Boiler-Admiral Cinder Ignis',
        labelZh: '首领战：蒸汽督军·伊格尼斯',
        objectiveTarget: 1,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [{ archetypeId: 'cinder_ignis', role: 'boss', count: 1, side: 1 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'All aboard Clockwork Harbor! Giant bronze cogs, overpressured steam cranes, and Cinder Ignis trying to ship stolen relics out to sea!',
        textZh:
          '欢迎登临机枢锚港！巨型青铜齿轮、超压蒸汽吊机，还有正打算把失窃遗物装船运走的伊格尼斯！',
        audioClipId: 'ch6-intro',
      },
      {
        speaker: 'Aubergoliath',
        speakerZh: '茄巨霸',
        portraitId: 'aubergoliath',
        text: 'Master Gorim tipped us off in Brass Anchorage—smash the cargo gates and keep the crane catwalks clear!',
        textZh: '戈林宗师在黄铜锚港镇给我们透了风——砸穿货仓铁门，抢下吊机高台！',
      },
      {
        speaker: 'Forgemaster Cinder Ignis',
        speakerZh: '余烬锻炉主·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'You followed my steamship all the way to the seawall? Then face full boiler pressure!',
        textZh: '你们竟然一路追着我的蒸汽巨轮杀到海堤？那就接下满炉膛的高压烈焰吧！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Forgemaster Cinder Ignis',
        speakerZh: '余烬锻炉主·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'Release the harbor anchors! Tonight the entire pier becomes my floating forge!',
        textZh: '斩断港湾锚链！今晚整座码头都将化作我的海上移动锻炉！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Forgemaster Cinder Ignis',
        speakerZh: '余烬锻炉主·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'MAXIMUM STEAM OVERDRIVE! Blow the whistles and scorch the deck!',
        textZh: '极限蒸汽超载！拉响汽笛，把甲板烧成赤红！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Zestlock',
        speakerZh: '青柠爆客',
        portraitId: 'zestlock',
        text: 'The harbor fleet is grounded and the shipping manifests point underground—straight into the Necromancer Crypt!',
        textZh: '锚港舰队彻底熄火，货单线索直指港湾地底——死灵法师的骸骨地窖！',
      },
    ],
  },

  // Chapter 15 (4B): Obsidian Law Tribunal
  {
    id: 'ch_4b_obsidian_tribunal',
    isSideQuest: false,
    chapterNumber: 15,
    title: 'Obsidian Decree Tribunal',
    titleZh: '第十五章：黑曜律法圣庭',
    subtitle: 'Kingdom VI — Chains of the Usurped Crown',
    subtitleZh: '第六王国 · 篡夺之冠的鎏金律链',
    estimatedMinutes: 12,
    mapId: 'obsidian_throne',
    bossId: 'maelstrom',
    nextChapterId: 'ch8_astral_colosseum',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_oracle_prophecy'],
    sideObjective: {
      id: 'so_ch4b_tribunal',
      kind: 'squad_stock_limit',
      waveIndex: 3,
      title: 'Defy the Obsidian Verdict',
      titleZh: '破除黑曜终审',
      description: 'Clear the Tribunal Honor Guard with at most 1 squad stock loss.',
      descriptionZh: '在黑曜圣庭禁卫战中全队累计阵亡不超过 1 次。',
      target: 1,
      bonusUltCharge: 50,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Decree-Chain Bailiffs',
        labelZh: '律链禁卫先锋',
        objectiveTarget: 7,
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 3, side: 1 },
          { archetypeId: 'abyss_shade', role: 'elite', count: 2, side: -1 },
          { archetypeId: 'necromancer_adept', role: 'elite', count: 2, side: 1, delaySec: 4 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Shatter Decree Obelisks',
        labelZh: '震碎黑曜律法方尖碑',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'dark_clone', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: -1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Twin Tribunal Wardens',
        labelZh: '圣庭双生大典狱官',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'warden_crag', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'cryovex', role: 'miniboss', count: 1, side: -1 },
          { archetypeId: 'abyss_shade', role: 'elite', count: 3, side: 1, delaySec: 6 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Abyssal Arbitrator Maelstrom',
        labelZh: '首领战：黑曜裁决者·梅尔斯特罗姆',
        objectiveTarget: 1,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [
          { archetypeId: 'maelstrom', role: 'boss', count: 1, side: 1 },
          { archetypeId: 'dark_clone', role: 'elite', count: 2, side: -1, delaySec: 6 },
        ],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'The Obsidian Throne—where Archon Null chains every broken wish in floating basalt! Break the tribunal locks and Astral Colosseum stands bare!',
        textZh:
          '黑曜律法王座——虚无执政官用玄武岩与金链锁住所有破碎愿望之地！砸断圣庭巨锁，星穹圣殿就近在眼前！',
        audioClipId: 'ch7-intro',
      },
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Every town we aided from Oakhaven to Brass Anchorage sent supplies to our camp scouts. Stay sharp on those high basalt walkways!',
        textZh: '从橡港到黄铜锚港，所有庇护镇都派斥候在沿途备好了补给营地。在黑曜高台上稳住阵脚！',
      },
      {
        speaker: 'Leviathan Maelstrom',
        speakerZh: '深海漩涡·梅尔斯特罗姆',
        portraitId: 'maelstrom',
        text: 'The Tribunal declares your fellowship in contempt of silence. Yield your relics before the obsidian chains!',
        textZh: '律法圣庭宣判你们蔑视寂静法令。在黑曜金链之前交出所有遗物吧！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Leviathan Maelstrom',
        speakerZh: '深海漩涡·梅尔斯特罗姆',
        portraitId: 'maelstrom',
        text: 'Order demands stillness—let the Void tide sweep every rebel off this dais!',
        textZh: '秩序需要绝对静止——让虚空狂潮将一切反叛者卷落祭台！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Leviathan Maelstrom',
        speakerZh: '深海漩涡·梅尔斯特罗姆',
        portraitId: 'maelstrom',
        text: 'DECREE OVERRIDE! Summon the shadow echoes and seal the bridge!',
        textZh: '律令覆写！召唤暗影回响，彻底封锁圣庭长桥！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'The golden chains snapped in two! Nothing stands between our squad and Archon Null’s Coronation Dais now!',
        textZh: '鎏金律链应声崩断！如今再无任何阻碍挡在我们与虚无执政官的加冕祭台之间！',
      },
    ],
  },
] as const;
