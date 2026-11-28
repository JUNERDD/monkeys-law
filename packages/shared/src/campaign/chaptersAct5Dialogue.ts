import type { StoryDialogueLine } from './types.js';

// ---------------------------------------------------------------------------
// Act V Convergence Dialogue Scripts (Chapters 17–20 — True Ending Arc)
// ---------------------------------------------------------------------------

export interface Act5ChapterDialoguePack {
  readonly storyBriefing: readonly StoryDialogueLine[];
  readonly wave2Intro: readonly StoryDialogueLine[];
  readonly bossIntroDialogue: readonly StoryDialogueLine[];
  readonly bossEnrageDialogue: readonly StoryDialogueLine[];
  readonly bossPhase3Dialogue?: readonly StoryDialogueLine[];
  readonly awakenedPhase3Dialogue?: readonly StoryDialogueLine[];
  readonly chapterClearDialogue: readonly StoryDialogueLine[];
  readonly trueEndingDialogue?: readonly StoryDialogueLine[];
}

export const ACT5_DIALOGUES: Readonly<
  Record<'ch17' | 'ch18' | 'ch19' | 'ch20', Act5ChapterDialoguePack>
> = {
  ch17: {
    storyBriefing: [
      {
        speaker: 'Elder Rowan',
        speakerZh: '罗文长老',
        portraitId: 'elder_rowan',
        text: 'Six dormant seals detonated at Apex and shattered the Veil! Vellum retreated into the inverted Chancellery archives to burn three centuries of evidence.',
        textZh:
          '六枚潜藏暗印在顶点齐爆震碎伪律！维勒姆逃进倒悬大宪章密档库，企图焚毁三百年全部原卷。',
        audioClipId: 'ch7-intro',
      },
      {
        speaker: 'Solenne',
        speakerZh: '断链剑圣·索蕾恩',
        portraitId: 'justiciar_vow',
        text: 'The forged hearing is exposed and my blindfold is ash. March beside me, Bramble—we shatter his redaction pillars together!',
        textZh: '伪造听证已大白天下，黑曜眼罩已成灰烬。莓刃，随我并肩踏平他的涂黑审查碑！',
      },
      {
        speaker: 'High Censor Vellum',
        speakerZh: '无字僭主·维勒姆',
        portraitId: 'censor_vellum',
        text: 'So my exiled deputy brought his unruly guild upstairs. Bailiffs—redact every platform beneath their boots!',
        textZh: '原来是我流放的老部下把同盟带上了密档库。律法执达官——把他们脚下的石台统统涂黑！',
      },
    ],
    wave2Intro: [
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'He is erasing stone ledges with black ink—sketch new footholds with Spirit Ink and deflect his beams!',
        textZh: '他在用黑墨直接抹除脚下石台——快用灵墨粉笔重画踏脚台，同时弹反审查光束！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'High Censor Vellum',
        speakerZh: '无字僭主·维勒姆',
        portraitId: 'censor_vellum',
        text: 'Three Redaction Pillars stand between you and the Grand Ledger. Let official erasure silence your rebellion!',
        textZh: '三座涂黑审查碑挡在万象总册之前。让正式的官方抹除令你们彻底噤声吧！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'High Censor Vellum',
        speakerZh: '无字僭主·维勒姆',
        portraitId: 'censor_vellum',
        text: 'FULL ARCHIVE REDACTION! If the history condemns me, I simply blot out every chapter!',
        textZh: '全卷涂黑启动！既然历史判我有罪，我便把所有章节一笔抹白！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Elder Rowan',
        speakerZh: '罗文长老',
        portraitId: 'elder_rowan',
        text: 'The pillars fell—but Vellum tore open the Six Lantern Bridges to isolate every realm! Rush the sky-spans with Solenne!',
        textZh: '审查碑倒塌了——可维勒姆撕开了六界星灯桥妄图孤立诸界！快随索蕾恩驰援星桥！',
      },
    ],
  },
  ch18: {
    storyBriefing: [
      {
        speaker: 'Solenne',
        speakerZh: '断链剑圣·索蕾恩',
        portraitId: 'justiciar_vow',
        text: 'All six Lantern Bridges converge across this 15-kilometer sky-span—and every sovereign you understood in Cycle 2 has answered the call!',
        textZh:
          '六大星灯界桥在这条十五公里星穹长道交汇——二周目所有与你们和解的界域君王皆已响应召令！',
        audioClipId: 'ch7-intro',
      },
      {
        speaker: 'Zephyr Aeris',
        speakerZh: '苍穹女武神·艾瑞丝',
        portraitId: 'zephyr_aeris',
        text: 'Sky couriers own the cloudline! Hold the central piers while Crag, Kraggor, Qasim, and the twin Ignis brothers clear each span!',
        textZh:
          '苍穹信使团已接管制空权！守住中央桥墩，克拉格、克拉戈、卡西姆与双世伊格尼斯正分段清场！',
      },
      {
        speaker: 'Arch-Lich Malledger',
        speakerZh: '亡契总审计官·马尔莱杰',
        portraitId: 'arch_auditor',
        text: 'By Vault Key 07, three centuries of defaulted royal wages are now levied directly upon High Censor Vellum—march, veterans!',
        textZh: '奉第七秘库执达令，三百年拖欠军饷现依法直追维勒姆本人——老兵方阵，随我踏上星桥！',
      },
    ],
    wave2Intro: [
      {
        speaker: 'Leviathan Maelstrom',
        speakerZh: '深海漩涡·梅尔斯特罗姆',
        portraitId: 'maelstrom',
        text: 'Leave the black tide to me—catch this star-gold core and carve straight into his Neon Sanctuary!',
        textZh: '漫天黑潮交给我吞下——接住这枚星金密钥，杀进他的二十帧灵魂圣所！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Chancellery Bridge Armada',
        speakerZh: '大宪章碎桥先锋军',
        portraitId: 'chancellery_bailiff',
        text: 'Orders from the Unwritten Usurper: sever every Lantern Bridge and cast all six realms back into isolation!',
        textZh: '奉无字僭主手令：斩断全部星灯界桥，将六大界域永世隔绝！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Chancellery Bridge Armada',
        speakerZh: '大宪章碎桥先锋军',
        portraitId: 'chancellery_bailiff',
        text: 'BRIDGE-BREAKER SALVO! Even six allied kings cannot hold steel against blank ink!',
        textZh: '碎桥齐射全开！就算六界君王联手，也挡不住无字黑墨的洪流！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Solenne',
        speakerZh: '断链剑圣·索蕾恩',
        portraitId: 'justiciar_vow',
        text: 'Every Lantern Bridge stands unbroken! Patch-09 signals from the Neon Core—Vellum is trying to drain the 20-Tick souls!',
        textZh: '六座星灯桥寸土未失！九号自霓虹核心发来急讯——维勒姆正企图榨干二十帧测试灵魂！',
      },
    ],
  },
  ch19: {
    storyBriefing: [
      {
        speaker: 'Patch-09',
        speakerZh: '灵墨骇客·九号',
        portraitId: 'glitch_nine',
        text: 'Vellum locked the sandbox basement to harvest Forgotten Sprites and millions of 20-tick test sparks as battery ink!',
        textZh: '维勒姆反锁了总册底层沙盒，妄图把遗忘精灵和数百万二十帧测试灵魂一并榨成电池！',
        audioClipId: 'ch8-intro',
      },
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'No more disposable drafts! Sketch Spirit-Ink stairs over every collapsing tile and escort every spark into reality!',
        textZh:
          '绝不允许再把生命当成可丢弃草稿！在崩塌地板上亲手画桥，把每个小灵魂护送进现实世界！',
      },
      {
        speaker: 'High Censor Vellum',
        speakerZh: '无字僭主·维勒姆',
        portraitId: 'censor_vellum',
        text: 'Sentimental fools weeping over dry-run telemetry! My Redacted Avatar will format you alongside them!',
        textZh: '竟为干跑试炼的遥测数据落泪？我的涂黑僭主傀儡会把你们连同残魂一并格式化！',
      },
    ],
    wave2Intro: [
      {
        speaker: 'Arena Referee',
        speakerZh: '竞技场裁判',
        portraitId: 'referee',
        text: 'Dry-run firewall opened—every spark you escort across the Ink Bridge becomes a permanent resident of the Sanctuary!',
        textZh: '干跑防火墙已彻底敞开——你们护送过灵墨虹桥的每一缕残魂都将永驻灵魂圣所！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'High Censor Vellum',
        speakerZh: '无字僭主·维勒姆',
        portraitId: 'censor_vellum',
        text: 'Witness the Redacted Sovereign Avatar—forged from every stolen clause you foolishly left behind!',
        textZh: '见识涂黑僭主傀儡吧——它由你们沿途留下的每一条窃取律令拼铸而成！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'High Censor Vellum',
        speakerZh: '无字僭主·维勒姆',
        portraitId: 'censor_vellum',
        text: 'PURGE CYCLE OVERCLOCKED! Zero ticks remain for empathy or resistance!',
        textZh: '清零循环超频！你们的同理心与反抗，已归零倒计时！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Patch-09',
        speakerZh: '灵墨骇客·九号',
        portraitId: 'glitch_nine',
        text: 'The 20-Tick Soul Sanctuary is permanently unformatted! Now climb the Unwritten Horizon—Vellum awaits atop Astral Colosseum!',
        textZh: '二十帧灵魂圣所已获得永久免删权！踏上无字地平线吧——维勒姆本尊就在星穹之巅！',
      },
    ],
  },
  ch20: {
    storyBriefing: [
      {
        speaker: 'Guardian Null',
        speakerZh: '星穹守护者·努尔',
        portraitId: 'archon_null',
        text: 'Three hundred years ago we forged the Crown to keep six worlds talking—never for a parasite to wipe the page blank.',
        textZh: '三百年前我们铸造圣冠是为了让六界对话——绝非让毫无信念的寄生者把世界抹成白纸。',
        audioClipId: 'ch8-intro',
      },
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'The brass chronometer mainspring is snapped—no more rewinds, no resets. Everything we write today stands forever!',
        textZh:
          '黄铜时计主发条已经永久绷断——再无回溯、再无重置。今天我们落下的每一笔都将迈向明天！',
      },
      {
        speaker: 'High Censor Vellum',
        speakerZh: '无字僭主·维勒姆',
        portraitId: 'censor_vellum',
        text: 'Why bleed for ideals when a single red pen writes all six realms’ verdicts? Obey the Unwritten Ledger!',
        textZh: '何必为虚无缥缈的信念流血？一支朱砂铁笔就能写定六界终审——服从无字总册吧！',
      },
    ],
    wave2Intro: [
      {
        speaker: 'Zestlock',
        speakerZh: '青柠爆客',
        portraitId: 'zestlock',
        text: 'All six Sovereign Seals are blazing in sync—his hijacked rule slots can be evicted right out from under him!',
        textZh: '六枚主权封印已全数同步点燃——趁现在冲向星灯柱，把他劫持的霸王法则槽当场公投废止！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'High Censor Vellum',
        speakerZh: '无字僭主·维勒姆',
        portraitId: 'censor_vellum',
        text: 'Phase One—The Chancellery Censor! Six hijacked rule slots answer my quill alone!',
        textZh: '第一阶段——大宪章执笔官！六道法则槽皆听我一支铁笔号令！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'High Censor Vellum',
        speakerZh: '无字僭主·维勒姆',
        portraitId: 'censor_vellum',
        text: 'Phase Two—The Six-Clause Usurper! Drown in mirthful illusions and laugh while I steal your dawn!',
        textZh: '第二阶段——六律欢宴篡夺者！沉溺回荒诞闹剧的笑声里，乖乖交出黎明吧！',
      },
    ],
    bossPhase3Dialogue: [
      {
        speaker: 'High Censor Vellum',
        speakerZh: '无字僭主·维勒姆',
        portraitId: 'censor_vellum',
        text: 'Phase Three—White-Out Erasure! Without my clean blank page, your six realms will bleed dry again in three centuries!',
        textZh:
          '第三阶段——白纸涂抹！没有我这张干干净净的白纸，你们六界不出三百年又会互相咬得血流成河！',
      },
    ],
    awakenedPhase3Dialogue: [
      {
        speaker: 'Guardian Null',
        speakerZh: '星穹守护者·努尔',
        portraitId: 'archon_null',
        text: 'I once believed silence cured pain. They taught me a harder truth: a cage is not peace, and erasure is not mercy.',
        textZh:
          '我也曾以为静默是止痛解药。是他们教会我更沉重的真理：牢笼不是和平，抹除更不是慈悲。',
      },
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Then leave the next page unwritten! Let every wish carry its own weight—and let the living hold the pen!',
        textZh: '那就让下一页保持留白吧！让每一个愿望自己承担重量——把执笔之权彻底还给活着的众生！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Arena Referee',
        speakerZh: '竞技场裁判',
        portraitId: 'referee',
        text: 'THE UNWRITTEN USURPER FALLS! No single throne claims the Crown—welcome to the Six-Slot Eternal Crucible!',
        textZh: '无字僭主彻底溃败！再无单一王座垄断圣冠——欢迎步入众生共治的六槽永恒裂隙裁决场！',
      },
    ],
    trueEndingDialogue: [
      {
        speaker: 'Guardian Null',
        speakerZh: '星穹守护者·努尔',
        portraitId: 'archon_null',
        text: 'Six rule slots, democratic eviction votes, 160-character breath-clauses, and open Ink Forge skies across all six parallel realms.',
        textZh:
          '六道动态律槽、众生民主弹劾、百六十字吐息律令与自由灵墨锻造，从此照耀六大平行界域。',
      },
      {
        speaker: 'Arena Referee',
        speakerZh: '竞技场裁判',
        portraitId: 'referee',
        text: 'TRUE ENDING ACHIEVED! The old Crown returns to stardust; the next page stays unwritten—may every free wish find hands willing to bear its weight.',
        textZh: '真结局达成！旧冕已归星尘，新章留白待书——愿每一次自由许愿，皆有人愿共担其重。',
      },
    ],
  },
};
