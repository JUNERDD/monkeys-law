import type { CampaignMissionDef } from './types.js';

// ---------------------------------------------------------------------------
// Cycle 2 Rift Side Quests — Early (Ch 1–4 Realms: Vespera & Aeris)
// ---------------------------------------------------------------------------

export const CYCLE2_SIDE_QUESTS_EARLY: readonly CampaignMissionDef[] = [
  {
    id: 'sq2_ink_apprentice',
    isSideQuest: true,
    chapterNumber: 0,
    requiredCycle: 'chronicle_2',
    title: 'The Blank Folio Heist',
    titleZh: '裂隙支线：无字手稿失窃案',
    subtitle: 'Cycle 2 Rift Quest — Unlocks Vespera',
    subtitleZh: '二周目裂隙支线 · 解锁星灯墨徒·薇丝帕',
    estimatedMinutes: 8,
    mapId: 'crownhold_keep',
    bossId: 'chancellery_bailiff',
    easterEggIds: ['easter_golden_paw'],
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Red-Ink Chancellery Pursuers',
        labelZh: '大宪章红墨追兵',
        objectiveTarget: 5,
        introDialogue: [
          {
            speaker: 'Apprentice Vespera',
            speakerZh: '星灯墨徒·薇丝帕',
            portraitId: 'npc_cloister_vesper',
            text: 'Masked travelers! Help me keep this blank Spirit-Ink folio out of the Censor’s hands!',
            textZh: '蒙面旅人们！帮我护住这卷尚未落字的空白灵墨手稿，别让宪章官抢走！',
          },
        ],
        spawns: [
          { archetypeId: 'chancellery_bailiff', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Wall-Peel Bridge Escape',
        labelZh: '剥墙绘墨断桥突围',
        objectiveTarget: 3,
        spawns: [
          { archetypeId: 'chancellery_bailiff', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'abyss_shade', role: 'minion', count: 3, side: -1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'Chief Red-Ink Inspector',
        labelZh: '首领战：红墨检阅官',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'chancellery_bailiff', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Elder Rowan',
        speakerZh: '罗文长老',
        portraitId: 'elder_rowan',
        text: 'My apprentice Vespera escaped the Keep passage clutching an unsigned Spirit-Ink folio from Vellum’s desk!',
        textZh: '我的学徒薇丝帕正捧着从维勒姆书房抢出的空白灵墨手稿沿密道突围！',
      },
      {
        speaker: 'Apprentice Vespera',
        speakerZh: '星灯墨徒·薇丝帕',
        portraitId: 'npc_cloister_vesper',
        text: 'Peel leftover ink straight off the stone walls for a 25% discount—sketch shields and stairs as we fight!',
        textZh: '贴墙剥离残墨可省下 25% 消耗——咱们边打边画灵墨盾墙和阶梯！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Chief Red-Ink Inspector',
        speakerZh: '红墨检阅官',
        portraitId: 'chancellery_bailiff',
        text: 'Surrender the unfiled folio! No citizen writes outside the High Censor’s ledger!',
        textZh: '交出未备案手稿！大宪章总册之外，禁止任何凡人擅自落笔！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Chief Red-Ink Inspector',
        speakerZh: '红墨检阅官',
        portraitId: 'chancellery_bailiff',
        text: 'REDACTION SEAL DEPLOYED! Scrub these hooded smugglers off the page!',
        textZh: '涂黑封印展开！把这群兜帽偷渡客彻底从书页上擦掉！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Apprentice Vespera',
        speakerZh: '星灯墨徒·薇丝帕',
        portraitId: 'npc_cloister_vesper',
        text: 'The folio is safe—and my brush is yours! Whenever you need Ink Forge bridges, call me into the squad!',
        textZh: '无字手稿保住了——我的画笔今后归你们调遣！随时喊我上场绘墨吧！',
      },
    ],
  },
  {
    id: 'sq2_sky_relay',
    isSideQuest: true,
    chapterNumber: 0,
    requiredCycle: 'chronicle_2',
    title: 'Last Dispatch of the Seventh Wind',
    titleZh: '裂隙支线：第七季风的末班密信',
    subtitle: 'Cycle 2 Rift Quest — Sky-Bridge Pact',
    subtitleZh: '二周目裂隙支线 · 苍穹断桥密约',
    estimatedMinutes: 9,
    mapId: 'sky_citadel',
    bossId: 'sky_relay_interceptor',
    allyArchetypeId: 'zephyr_aeris',
    easterEggIds: ['easter_referee_tearoom'],
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Cloud-Lane Courier Intercept',
        labelZh: '高空风道黑衣信使追截',
        objectiveTarget: 5,
        introDialogue: [
          {
            speaker: 'Zephyr Aeris',
            speakerZh: '苍穹女武神·艾瑞丝',
            portraitId: 'zephyr_aeris',
            text: 'Ride my slipstream, masked sprinter—if that war writ clears the border beacon, six realms burn!',
            textZh: '紧跟我的尾流，蒙面疾行客——要是那封假战书飞过边界信标，六界都会燃起战火！',
          },
        ],
        spawns: [
          { archetypeId: 'sky_relay_interceptor', role: 'elite', count: 3, side: 1 },
          { archetypeId: 'frost_sentinel', role: 'minion', count: 2, side: -1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'beacon_holdout',
        label: 'Thundercloud Wax Swap',
        labelZh: '雷云蜡丸调包战',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'sky_relay_interceptor', role: 'elite', count: 3, side: 1 },
          { archetypeId: 'chancellery_bailiff', role: 'elite', count: 3, side: -1, delaySec: 6 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'Chancellery Chief Courier',
        labelZh: '首领战：大宪章总传令官',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'sky_relay_interceptor', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Relay-Scout Tova',
        speakerZh: '雪风信鸽手·托娃',
        portraitId: 'npc_frosthearth_tova',
        text: 'One forged war dispatch slipped past the broken span! Intercept the Chancellery courier and swap in hollow wax.',
        textZh: '还有一封伪造宣战书滑过了断桥！截停大宪章传令官，悄悄换成空心蜡丸。',
      },
      {
        speaker: 'Zephyr Aeris',
        speakerZh: '苍穹女武神·艾瑞丝',
        portraitId: 'zephyr_aeris',
        text: 'I still do not know your true name beneath that veil, stranger—but your speed finally carries weight.',
        textZh: '透过无名纱我仍看不清你的真名，陌生人——但这一次，你的极速终于有了重量。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Chancellery Chief Courier',
        speakerZh: '大宪章总传令官',
        portraitId: 'sky_relay_interceptor',
        text: 'Priority dispatch by High Censor seal! Clear the jetstream or be grounded permanently!',
        textZh: '大宪章最高加急密令！滚出风道，否则就地永久禁飞！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Chancellery Chief Courier',
        speakerZh: '大宪章总传令官',
        portraitId: 'sky_relay_interceptor',
        text: 'AFTERBURNER OVERDRIVE! No rogue Valkyrie halts this war!',
        textZh: '尾焰超频全开！区区抗命女武神休想拦下这场战争！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Zephyr Aeris',
        speakerZh: '苍穹女武神·艾瑞丝',
        portraitId: 'zephyr_aeris',
        text: 'Hollow wax sealed—the war dies before dawn. When the Six Bridges light up at Apex, my lance flies beside you!',
        textZh: '空心蜡丸调包成功——战火在黎明前熄灭了。顶点星桥亮起之时，我的雷枪必随你们出征！',
      },
    ],
  },
] as const;
