import type { CampaignMissionDef } from './types.js';

// ---------------------------------------------------------------------------
// Expansion Side-Quest Missions (Sunspire Caravan Escort, Harbor Automaton)
// ---------------------------------------------------------------------------

export const EXPANSION_SIDE_QUEST_MISSIONS: readonly CampaignMissionDef[] = [
  {
    id: 'sq_caravan_escort',
    isSideQuest: true,
    chapterNumber: 0,
    title: 'Sunspire Spice Caravan Escort',
    titleZh: '支线试炼：日尖香料商队护航',
    subtitle: 'Side Quest — Relic: Sunspire Caravan Compass',
    subtitleZh: '可选支线 · 必得传说遗物：日尖商道罗盘',
    estimatedMinutes: 9,
    mapId: 'sunspire_bazaar',
    bossId: 'dune_sultan',
    guaranteedRelicId: 'relic_sunspire_compass',
    easterEggIds: ['easter_mercy_courier'],
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Roof-Leaping Dune Raiders',
        labelZh: '集市屋顶沙匪突袭',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'bomb_goblin', role: 'minion', count: 4, side: -1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'beacon_holdout',
        label: 'Protect the Saffron Wagon',
        labelZh: '守护藏红花商车并歼敌',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'vine_stalker', role: 'elite', count: 2, side: 1, delaySec: 8 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 1, side: 0, delaySec: 14 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'Golden Scale Tax Enforcer',
        labelZh: '首领战：金秤税吏回响',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'dune_sultan', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Peddler Pip',
        speakerZh: '皮普奇珍商',
        portraitId: 'peddler_pip',
        text: 'My cousin’s saffron caravan is trapped on Sunspire Bazaar rooftops! Defend the wagon and I will part with the Sunspire Caravan Compass!',
        textZh:
          '我表弟的藏红花商队被困在日尖集市屋顶啦！守住货车，我就把传说遗物「日尖商道罗盘」拱手相赠！',
      },
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'Keep those powder goblins away from the silk awnings and we will earn a permanent speed and shield boost!',
        textZh: '挡住火药哥布林别让它们靠近丝绸天幕，赢下永久移速与护盾回复加成！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Vizier Qasim',
        speakerZh: '金秤宰相·卡西姆',
        portraitId: 'dune_sultan',
        text: 'That compass guides untaxed desert convoys—weigh your saffron on my golden scale or forfeit the wagon!',
        textZh: '那枚罗盘指引着免税沙海商队——把藏红花放上我的金秤称重，否则充公货车！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Vizier Qasim',
        speakerZh: '金秤宰相·卡西姆',
        portraitId: 'dune_sultan',
        text: 'DOUBLE TARIFF COLLATERAL! Drop the golden weights across the awnings!',
        textZh: '双倍抵押重税！让黄金砝码砸穿整片丝绸天幕！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Peddler Pip',
        speakerZh: '皮普奇珍商',
        portraitId: 'peddler_pip',
        text: 'Not a single jar of saffron spilled! Take the Sunspire Caravan Compass—your boots and shields will fly!',
        textZh: '一罐藏红花都没洒！收下「日尖商道罗盘」——全队移速与护盾回复即刻腾飞！',
      },
    ],
  },

  {
    id: 'sq_harbor_automaton',
    isSideQuest: true,
    chapterNumber: 0,
    title: 'Clockwork Automaton Breakdown',
    titleZh: '支线试炼：机枢暴走人偶镇压',
    subtitle: 'Side Quest — Relic: Brass Harbor Chronometer',
    subtitleZh: '可选支线 · 必得传说遗物：黄铜锚港时计',
    estimatedMinutes: 10,
    mapId: 'clockwork_harbor',
    bossId: 'cinder_ignis',
    guaranteedRelicId: 'relic_brass_chronometer',
    mutatorOnBossEnrage: true,
    easterEggIds: [],
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Overwound Dock Sentries',
        labelZh: '过载发条码头哨兵',
        objectiveTarget: 6,
        weaponRain: true,
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 3, side: -1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 3, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Vent the Brass Capacitors',
        labelZh: '排空青铜电容水晶',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'necromancer_adept', role: 'elite', count: 2, side: -1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: 1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'Overclocked Furnace Warden',
        labelZh: '超频熔炉机枢首领',
        objectiveTarget: 1,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [{ archetypeId: 'cinder_ignis', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Master Gorim',
        speakerZh: '戈林铁匠宗师',
        portraitId: 'smith_gorim',
        text: 'One of the harbor crane engines jammed on full throttle! Cool those brass capacitors and claim the Brass Harbor Chronometer we forged twelve years ago!',
        textZh:
          '码头主吊机发条卡死在满功率啦！击碎青铜电容水晶，即可赢取我十二年前与锚港工匠合铸的「黄铜锚港时计」！',
      },
      {
        speaker: 'Zestlock',
        speakerZh: '青柠爆客',
        portraitId: 'zestlock',
        text: 'Weapon rain on the gear decks? Let us show those overwound sentries how pros handle high voltage!',
        textZh: '齿轮甲板还会降下史诗武器雨？让暴走哨兵见识见识什么叫专业排障！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Overclocked Furnace Warden',
        speakerZh: '超频熔炉机枢首领',
        portraitId: 'cinder_ignis',
        text: 'GEAR RATIO AT 400%! Nobody pulls the emergency brake on my dock!',
        textZh: '齿轮传动比 400%！谁也别想在我的码头拉急刹！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Overclocked Furnace Warden',
        speakerZh: '超频熔炉机枢首领',
        portraitId: 'cinder_ignis',
        text: 'FULL BOILER VENT! Ride the steam shockwave!',
        textZh: '全炉蒸汽泄压！接住这波高温冲击吧！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Master Gorim',
        speakerZh: '戈林铁匠宗师',
        portraitId: 'smith_gorim',
        text: 'Smooth as fresh axle grease! Keep the Brass Harbor Chronometer close—its sealed escapement holds memories even against a storm!',
        textZh:
          '像刚上过润轴油一样顺滑！贴身收好「黄铜锚港时计」——它的密闭擒纵轮连时空风暴都吹不散！',
      },
    ],
  },
] as const;
