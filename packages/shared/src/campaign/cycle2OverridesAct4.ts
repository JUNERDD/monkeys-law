import type { CampaignMissionCycle2Override } from './types.js';

// ---------------------------------------------------------------------------
// Cycle 2 (Chronicle II: T_-1d -> Day 0 T_shatter) Mission Overrides — Ch 13–16
// Obeys INV-3 Temporal Veil & Day-0-only Clause of Mirthful Oblivion activation.
// ---------------------------------------------------------------------------

export const CYCLE2_OVERRIDES_ACT4 = {
  ch7_sunken_abyss: {
    title: 'Oath of the Lead-Swallower',
    titleZh: '溯时第十三章：咽铅者之誓',
    subtitle: 'Chronicle II (Day 7 · T_-1d) — Deep-Trench Proof Capsule',
    subtitleZh: '二周目 · 第七日（T_-1d）· 深渊盲区铁证封存',
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Clear coral waters darken as poisoned wishes from five realms rain down. Help Maelstrom hold the trench and hide the proof capsule.',
        textZh:
          '澄澈海底初降来自上五界的毒愿黑雨。协助梅尔斯特罗姆稳住海沟，在高压盲区藏好铁证胶囊。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Leviathan Maelstrom',
        speakerZh: '深海漩涡·梅尔斯特罗姆',
        portraitId: 'maelstrom',
        text: 'Light floats only because someone down in the dark agrees to swallow the lead. Stand clear while I drink the black rain!',
        textZh: '光之所以能浮在水面，是因为深渊底下总有人甘愿吞下铅块。让开，我来吞尽这片黑雨！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Leviathan Maelstrom',
        speakerZh: '深海漩涡·梅尔斯特罗姆',
        portraitId: 'maelstrom',
        text: 'Tuck your star-gold proof capsule behind my scales, veiled swimmers—no ledger scan reaches this abyss!',
        textZh: '披纱潜泳者，把星金铁证胶囊塞进我鳞下盲区——大宪章扫描绝穿不透万丈海沟！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'Maelstrom sank with the world’s poison and our hidden proof capsule safe inside. Now ascend to Vault Zero.',
        textZh: '梅尔斯特罗姆吞下毒愿与铁证胶囊沉入深渊。现在登向星穹第七秘库。',
      },
    ],
  },
  ch_4a_astral_gauntlet: {
    title: 'Truth of Vault Zero',
    titleZh: '溯时第十四章：秘库零号真容',
    subtitle: 'Chronicle II (Day 7 · T_-1d) — T_split Mirror Memory',
    subtitleZh: '二周目 · 第七日（T_-1d）· 十二年前剥离真相',
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Quiet star-mirrors replay twelve years ago: Guardian Null severing his last trembling mercy into Vault Seven.',
        textZh:
          '静谧星镜回放着十二年前的一幕：疲惫的守护者努尔将自己最后一缕仁慈剥离封入第七秘库。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Archon Null',
        speakerZh: '虚无执政官·努尔',
        portraitId: 'archon_null',
        text: 'Gilded… my severed conscience stands behind the veil? Too late—the Chancellery’s six-realm betrayal dossier already rests on my desk.',
        textZh: '镀金锁爵……我剥离的良知竟立于无名纱之后？太迟了——六界背叛血书已摆在我的案头。',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Abyssal Reflection',
        speakerZh: '星镜防盗复制体',
        portraitId: 'dark_clone',
        text: 'Vault Seven security engaged! No unauthorized timeline may disturb the Decree of Stillness!',
        textZh: '第七秘库星镜防卫启动！禁止任何未授权时间线惊扰《万籁俱寂令》起草！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'I pressed my heartbeat echo onto the back of Null’s door pillar—so three years from now, he will remember his own mercy.',
        textZh: '我把同源心跳回声印在了沉思殿门柱背侧——三年后的终章，他终会认出这缕暖意。',
      },
    ],
  },
  ch_4b_obsidian_tribunal: {
    title: 'Day of the Blindfold',
    titleZh: '溯时第十五章：蒙眼之日',
    subtitle: 'Chronicle II (Day 7 · T_-1d) — Bramble Awakens & Seal VI',
    subtitleZh: '二周目 · 第七日（T_-1d）· 莓刃觉醒与暗印六',
    grantsSealId: 'seal_astral_blindfold_shard',
    grantsBlindSpotFlag: 'copied_forged_chancellery_edict',
    unlocksChallengerId: 'solenne_playable',
    awakensFighterIds: ['bramble'],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Solenne holds the cursed obsidian blindfold over forged Chancellery treason files. Slip the true transcript into her scabbard during the duel.',
        textZh:
          '索蕾恩正捧着伪造叛国公文准备蒙上黑曜眼罩。借剑术交锋的盲区把真实听证原件滑入她剑鞘。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Justiciar Solenne',
        speakerZh: '黑曜盲眼审判长·索蕾恩',
        portraitId: 'justiciar_vow',
        text: 'That parry cadence… who taught a hooded stranger my Order’s stance? Eyes tremble at old bonds; only cold parchment strikes fair.',
        textZh:
          '这套反击剑式……谁教兜帽无名客使出骑士团绝学？双眼会因旧情动摇，唯有冰冷条文永不徇私。',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'Then let dead ink shatter! Thorn-Crown Sovereign swears to the living who bleed beneath the law—never forged parchment!',
        textZh: '那就让死墨碎裂！荆冕圣骑只效忠律法之下流血的活人——绝不效忠伪造羊皮纸！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'True hearing copy tucked inside her scabbard, Solenne’s pact sealed—all six Dormant Seals now rest silent until T_apex!',
        textZh: '真实听证原件已滑入她剑鞘，索蕾恩的破盲暗印完成——全部六枚休眠暗印齐备，静候顶点！',
      },
    ],
  },
  ch8_astral_colosseum: {
    title: 'The Moment the Crown Shatters',
    titleZh: '溯时终章：碎冕之瞬（T_shatter）',
    subtitle: 'Chronicle II (Day 0 · T_shatter) — Gilded Awakens & Apex Fork',
    subtitleZh: '二周目 · 第零日碎冕瞬间 · 锁爵觉醒与顶点分叉',
    bossId: 'censor_vellum',
    awakensFighterIds: ['gilded'],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Noon of Day Zero—the Harmonious Crown floats whole, and High Censor Vellum reaches straight for absolute dominion!',
        textZh: '第零日正午——完整的谐律圣冠悬于祭台，大宪章官维勒姆正独自伸手企图整体窃冠！',
      },
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'If a whole crown hands six realms to a parasite, I strike off the first shard myself—and trust our future selves at T_apex!',
        textZh: '若完整圣冠只会把六界交给寄生虫，便由我亲手劈落首片——把翻盘托付给三年后的顶点！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'High Censor Vellum',
        speakerZh: '大宪章官·维勒姆',
        portraitId: 'censor_vellum',
        text: 'Masked pests interrupting my coronation?! One stroke of my quill signs all six realms over to silence!',
        textZh: '哪来的蒙面宵小敢闯加冕台？！我只需一笔，就能替六大平行界域签下永恒顺从！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'High Censor Vellum',
        speakerZh: '大宪章官·维勒姆',
        portraitId: 'censor_vellum',
        text: 'You actually shattered the first shard?! Fine—I inject the Clause of Mirthful Oblivion into the crack right now!',
        textZh:
          '你竟真劈落了第一枚残片？！好——我此刻便将《欢宴忘忧伪律》塞进碎冕裂口，三年后再收网！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Arena Referee',
        speakerZh: '竞技场裁判',
        portraitId: 'referee',
        text: 'The chronometer tether snaps us straight to T_apex + ε—its mainspring breaks forever, and all six dormant seals detonate! Welcome to Act V!',
        textZh:
          '时计锚索将小队精准弹射回顶点瞬间——逆时主发条永久崩断，六枚暗印与二十帧日志齐爆！欢迎步入第五幕！',
      },
    ],
  },
} as const satisfies Record<string, CampaignMissionCycle2Override>;
