import type { CampaignMissionDef } from './types.js';

// ---------------------------------------------------------------------------
// Grand Finale — Chapter 8 (Astral Colosseum: 5 Waves + 3-Phase Raid Boss + True Ending)
// ---------------------------------------------------------------------------

export const FINALE_CAMPAIGN_CHAPTER: CampaignMissionDef = {
  id: 'ch8_astral_colosseum',
  isSideQuest: false,
  chapterNumber: 16,
  title: 'Coronation at Astral Colosseum',
  titleZh: '第十六章：星穹圣殿的加冕',
  subtitle: 'Grand Finale — Reforging the Crown',
  subtitleZh: '终章 · 重铸星穹之冠',
  estimatedMinutes: 12,
  mapId: 'astral_colosseum',
  bossId: 'archon_null',
  nextChapterId: null,
  mutatorOnBossEnrage: true,
  easterEggIds: ['easter_oracle_prophecy', 'easter_true_ending'],
  sideObjective: {
    id: 'so_ch8_fellowship',
    kind: 'squad_stock_limit',
    waveIndex: 3,
    title: 'Unbroken Fellowship',
    titleZh: '不屈星穹羁绊',
    description: 'Defeat the Fallen Champion Echoes in Wave 3 with at most 2 squad stock losses.',
    descriptionZh: '在第三波击败陨落冠军回响时，全队累计掉命不超过 2 次。',
    target: 2,
    bonusUltCharge: 50,
  },
  waves: [
    {
      waveIndex: 1,
      kind: 'elimination',
      label: 'Outer Ring Vanguard',
      labelZh: '星穹外环先锋',
      objectiveTarget: 7,
      spawns: [
        { archetypeId: 'ironpaw_raider', role: 'elite', count: 2, side: -1 },
        { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: 1 },
        { archetypeId: 'frost_sentinel', role: 'elite', count: 1, side: -1, delaySec: 5 },
        { archetypeId: 'abyss_shade', role: 'elite', count: 2, side: 1, delaySec: 5 },
      ],
    },
    {
      waveIndex: 2,
      kind: 'beacon_holdout',
      label: 'Defend Astral Beacon',
      labelZh: '守护星穹灯塔并歼敌',
      objectiveTarget: 7,
      spawns: [
        { archetypeId: 'abyss_shade', role: 'minion', count: 3, side: -1 },
        { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: 1, delaySec: 12 },
        { archetypeId: 'ironpaw_raider', role: 'elite', count: 2, side: 0, delaySec: 26 },
      ],
    },
    {
      waveIndex: 3,
      kind: 'vanguard_miniboss',
      label: 'Fallen Champion Echoes',
      labelZh: '陨落冠军双回响',
      objectiveTarget: 4,
      spawns: [
        { archetypeId: 'warden_crag', role: 'miniboss', count: 1, side: -1 },
        { archetypeId: 'zephyr_aeris', role: 'miniboss', count: 1, side: 1 },
        { archetypeId: 'abyss_shade', role: 'minion', count: 2, side: 0, delaySec: 6 },
      ],
    },
    {
      waveIndex: 4,
      kind: 'crystal_purge',
      label: 'Void Crystal Collapse',
      labelZh: '虚空水晶崩解',
      objectiveTarget: 4,
      spawns: [
        { archetypeId: 'abyss_shade', role: 'elite', count: 2, side: -1 },
        { archetypeId: 'dark_clone', role: 'elite', count: 2, side: 1, delaySec: 5 },
      ],
    },
    {
      waveIndex: 5,
      kind: 'boss_battle',
      label: 'Archon Null, Usurper of the Crown',
      labelZh: '最终首领战：虚无执政官·努尔',
      objectiveTarget: 1,
      triggerBossMutator: true,
      mutatorCount: 1,
      spawns: [{ archetypeId: 'archon_null', role: 'boss', count: 1, side: 0 }],
    },
  ],
  storyBriefing: [
    {
      speaker: 'Cursed Paw Chronicler',
      speakerZh: '诅咒猴爪编年史官',
      portraitId: 'referee',
      text: 'Twelve chapters of flying drumsticks, cursed bargains, and questionable decisions lead here—Archon Null waits atop Astral Colosseum!',
      textZh:
        '十二章漫天飞舞的烤鸡腿、诅咒交易与离谱操作终于抵达终点——虚无执政官就在星穹圣殿顶端等着算总账！',
      audioClipId: 'ch8-intro',
    },
    {
      speaker: 'Bramble',
      speakerZh: '莓刃骑士',
      portraitId: 'bramble',
      text: 'Every relic we earned, every teammate we revived—it all leads to this Coronation Dais. Together, we take back the Crown!',
      textZh:
        '我们收集的每一件遗物、拉起的每一位伙伴，都是为了此刻踏上加冕祭台。并肩作战，夺回星穹之冠！',
    },
    {
      speaker: 'Gilded',
      speakerZh: '镀金锁爵',
      portraitId: 'gilded',
      text: 'Look toward the western Star Observatory—another Oracle Monolith waits there if you need a final surge of Ultimate power.',
      textZh: '看向西侧观星高台——那里还矗立着一座星象神谕碑，关键时刻能为全队注入终极能量！',
    },
    {
      speaker: 'Archon Null',
      speakerZh: '虚无执政官·努尔',
      portraitId: 'archon_null',
      text: 'Seven shards carried to my throne? Splendid. Witness the final erasure of chaotic wishes!',
      textZh: '竟将七枚碎片亲手奉至王座之前？甚好。见证混乱愿望的终焉抹除吧！',
    },
  ],
  bossIntroDialogue: [
    {
      speaker: 'Archon Null',
      speakerZh: '虚无执政官·努尔',
      portraitId: 'archon_null',
      text: 'I am the silence between every wish. Step onto the Coronation Dais and be unmade!',
      textZh: '吾乃一切愿望之间的绝对寂静。踏上加冕祭台，归于虚无吧！',
    },
  ],
  bossEnrageDialogue: [
    {
      speaker: 'Archon Null',
      speakerZh: '虚无执政官·努尔',
      portraitId: 'archon_null',
      text: 'Phase Two—Void Storm! Reality bends to my decree and Void Echoes answer my call!',
      textZh: '第二阶段——虚空风暴！现实因吾法令扭曲，虚空回响听我号令！',
    },
  ],
  bossPhase3Dialogue: [
    {
      speaker: 'Archon Null',
      speakerZh: '虚无执政官·努尔',
      portraitId: 'archon_null',
      text: 'Phase Three—Astral Coronation! Even if the Colosseum breaks, the Crown shall never return to chaos!',
      textZh: '第三阶段——星穹加冕！纵使圣殿崩塌，皇冠也绝不会重归混乱！',
    },
  ],
  awakenedPhase3Dialogue: [
    {
      speaker: 'Awakened Archon Null',
      speakerZh: '觉醒虚无执政官·努尔',
      portraitId: 'archon_null',
      text: 'Wait... you carry the Forgotten Sprites, the hidden secrets, the mercy of the realms?! Then test my true, uncorrupted form—show me a worthy Crown!',
      textZh:
        '等等……你们竟怀揣着隐藏彩蛋与支线试炼的羁绊？！那就直面我真正觉醒的姿态，向我证明你们配得上重铸皇冠！',
    },
  ],
  chapterClearDialogue: [
    {
      speaker: 'Arena Referee',
      speakerZh: '竞技场裁判',
      portraitId: 'referee',
      text: "ARCHON NULL HAS FALLEN! The eight shards reunite in golden light—peace returns to Monkey's Law! What a legendary co-op victory!",
      textZh:
        '虚无执政官轰然倒下！八枚碎片在金色光芒中重铸合一——竞技场重归和平！一场载入史册的合作凯旋！',
    },
  ],
  trueEndingDialogue: [
    {
      speaker: 'Archon Null (Restored)',
      speakerZh: '复原的星穹守护者·努尔',
      portraitId: 'archon_null',
      text: 'The curse lifts... Because you sought hidden truths and showed mercy along the journey, the Crown awakens in harmony rather than tyranny.',
      textZh:
        '诅咒终于散去……正因为你们在旅途中探寻隐秘真相并心怀仁慈，星穹之冠在和谐而非暴政中重获新生。',
    },
    {
      speaker: 'Arena Referee',
      speakerZh: '竞技场裁判',
      portraitId: 'referee',
      text: 'TRUE ENDING UNLOCKED! Keepers of the Shattered Crown—your squad has earned eternal legend status across all eight worlds!',
      textZh: '真结局达成！碎冠守护者们——你们的小队已在八大星域镌刻下永恒的传奇勋章！',
    },
  ],
};
