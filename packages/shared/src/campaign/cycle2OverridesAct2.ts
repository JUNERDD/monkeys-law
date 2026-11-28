import type { CampaignMissionCycle2Override } from './types.js';

// ---------------------------------------------------------------------------
// Cycle 2 (Chronicle II: T_-6d -> T_-4d) Mission Overrides — Chapters 5–8
// Strictly obeys INV-1 Novikov Spine & INV-3 Temporal Veil.
// ---------------------------------------------------------------------------

export const CYCLE2_OVERRIDES_ACT2 = {
  ch_2b_goblin_siege: {
    title: 'Siege of the Snowline Pass',
    titleZh: '溯时第五章：雪线粮道之围',
    subtitle: 'Chronicle II (Day 2 · T_-6d) — Aubergoliath Awakens',
    subtitleZh: '二周目 · 第二日（T_-6d）· 茄巨霸真名觉醒',
    awakensFighterIds: ['aubergoliath'],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'These are not raiders—they are Kraggor’s evacuated dam families defending the snowline pass against Chancellery troopers.',
        textZh: '他们根本不是掠夺者——而是护着老幼流民撤向霜炉镇、遭大宪章清剿骑兵追杀的筑坝队。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Corsair Kraggor',
        speakerZh: '铁筏劫江王·克拉戈',
        portraitId: 'brigand_weld',
        text: 'When every wall falls under your fists, tell me, big stranger—what has your mighty strength ever kept standing?!',
        textZh: '当你拳头底下每堵墙都在倒塌，大块头陌生人你告诉我——你的巨力究竟真正撑住过什么？！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Aubergoliath',
        speakerZh: '茄巨霸',
        portraitId: 'aubergoliath',
        text: 'No more cheering crowds! Get your kids through the pass—Atlas Bulwark stays right here until the mountain falls!',
        textZh: '去他的喝彩欢呼！带孩子们进闸门——擎天磐石巨神扛在这儿，山塌了也不退半步！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Corsair Kraggor',
        speakerZh: '铁筏劫江王·克拉戈',
        portraitId: 'brigand_weld',
        text: 'Keep this dam-crew brass nut tucked in the brickwork, big stranger. When the lanterns burn true, we settle our debt!',
        textZh:
          '大块头无名客，把这枚筑坝队黄铜螺母藏进砖缝。待星灯真亮之日，河谷人情连本带利还你！',
      },
    ],
  },
  ch4_frostpeak_glacier: {
    title: 'Oath of the Frozen Monolith',
    titleZh: '溯时第六章：封碑之誓',
    subtitle: 'Chronicle II (Day 3 · T_-5d) — Dormant Seal II Forged',
    subtitleZh: '二周目 · 第三日（T_-5d）· 铸成休眠暗印二',
    grantsSealId: 'seal_highpeaks_bridge_oath',
    grantsBlindSpotFlag: 'archived_oracle_true_coords',
    storyBriefing: [
      {
        speaker: 'Oracle Monolith',
        speakerZh: '星象神谕碑',
        portraitId: 'oracle',
        text: 'Welcome back through the Temporal Veil, keepers of the chronometer. Guard my summit until Cryovex seals the vault.',
        textZh:
          '欢迎穿越溯时无名纱归来，时计守护者们。守住东峰石碑，直到克里奥维克斯合拢永冻冰棺。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Titan Cryovex',
        speakerZh: '极寒巨像·克里奥维克斯',
        portraitId: 'cryovex',
        text: 'Warmth breeds reckless panic; only absolute zero keeps tomorrow unbroken while the realms align.',
        textZh: '温暖催生鲁莽与恐慌；唯有绝对坚冰能让明天在星轨交汇中完整无缺。',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Titan Cryovex',
        speakerZh: '极寒巨像·克里奥维克斯',
        portraitId: 'cryovex',
        text: 'Slip your warm ink-core beneath the plinth before my frost shell closes, veiled strangers!',
        textZh: '趁我的绝对零度冰壳合拢前，披纱旅人，快把温热灵墨核埋进神谕碑基座死角！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Zestlock',
        speakerZh: '青柠爆客',
        portraitId: 'zestlock',
        text: 'Dormant Seal II locked silently inside the glacier core—invisible to Vellum until T_apex!',
        textZh: '第二枚休眠暗印已无声封入冰川深核——在顶点之前对维勒姆绝对透明！',
      },
    ],
  },
  ch_2c_sunspire_caravan: {
    title: 'Night of Broken Shackles',
    titleZh: '溯时第七章：断铐之夜',
    subtitle: 'Chronicle II (Day 4 · T_-4d) — The Golden Scale Origin',
    subtitleZh: '二周目 · 第四日（T_-4d）· 黄金巨秤起源',
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'The bazaar burns on the night Qasim shattered the old merchant-lord’s chains—only to receive a rigged scale from Chancellery agents.',
        textZh: '今夜正是卡西姆砸断旧商王奴隶枷锁的起义之夜——大宪章暗桩却悄然递去动过手脚的金秤。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Vizier Qasim',
        speakerZh: '金秤宰相·卡西姆',
        portraitId: 'dune_sultan',
        text: 'Mercy without collateral is just tomorrow’s whip changing hands! Never again will my kin trust empty words!',
        textZh: '没有抵押物的慈悲，不过是明天的鞭子换了一只手握！我族绝不再信空口承诺！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Vizier Qasim',
        speakerZh: '金秤宰相·卡西姆',
        portraitId: 'dune_sultan',
        text: 'Weigh every breath in solid gold, hooded wanderers—only exact ledgers break tyranny!',
        textZh: '用真金白银称足每一口气吧，兜帽行者——唯有铁血等价能击碎压迫！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'The scale stays intact for history—and under its hollow counterweight I etched an unseen zero-debt mercy clause.',
        textZh:
          '金秤外表完好以守脊柱——而在配重空槽底端，我已悄然刻下顶点自动生效的反剥削归零条款。',
      },
    ],
  },
  ch_2d_mirage_citadel: {
    title: 'True Voice of the Jade Bamboo',
    titleZh: '溯时第八章：翠竹真声',
    subtitle: 'Chronicle II (Day 4 · T_-4d) — Peachy Awakens & Seal III',
    subtitleZh: '二周目 · 第四日（T_-4d）· 蜜桃觉醒与暗印三',
    grantsSealId: 'seal_sunspire_true_ledger',
    awakensFighterIds: ['peachy'],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Rain falls softly over the bamboo hospice as Lady Sheng lights twelve jade echoes to spare dying refugees from pain.',
        textZh: '细雨飘落竹山医驿，笙夫人含泪点亮十二盏翡翠回声灯，欲将垂危伤患封入无痛美梦。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Lady Sheng',
        speakerZh: '听风竹主·笙夫人',
        portraitId: 'mirage_siren',
        text: 'If truth outside is scorching desert ash, veiled dancer, is a gentle illusion not the last mercy left?',
        textZh: '若外面的真相全是炙烤人骨的沙灰，披纱舞者，一场温柔幻梦难道不是最后的慈悲？',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'A dream that drinks our breath is only softer ash—World-Blossom Weaver chooses compassion with thorns!',
        textZh: '吸干呼吸的美梦不过是更柔软的骨灰——万木繁花灵舞选择带刺的慈悲，陪生灵杀出风暴！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Lady Sheng',
        speakerZh: '听风竹主·笙夫人',
        portraitId: 'mirage_siren',
        text: 'The outer mist stays unchanged for prying eyes, while the inner pavilion heals true souls—Dormant Seal III rests inside our chime.',
        textZh: '山外幻雾照旧遮蔽窥探，内亭实则化为真实疗愈所——第三枚休眠暗印已悄然封入古风铃。',
      },
    ],
  },
} as const satisfies Record<string, CampaignMissionCycle2Override>;
