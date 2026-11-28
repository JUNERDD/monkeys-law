import type { CampaignMissionCycle2Override } from './types.js';

// ---------------------------------------------------------------------------
// Cycle 2 (Chronicle II: T_-3d -> T_-2d) Mission Overrides — Chapters 9–12
// Obeys INV-1..INV-7: V-B civilian arks guided while flagship Ignis remains,
// T_-12y chronometer frequency-tuned (pre-loop origin).
// ---------------------------------------------------------------------------

export const CYCLE2_OVERRIDES_ACT3 = {
  ch5_magma_foundry: {
    title: 'Fracture of the Great Crucible',
    titleZh: '溯时第九章：大坩埚裂变之日',
    subtitle: 'Chronicle II (Day 5 · T_-3d) — Zestlock Awakens',
    subtitleZh: '二周目 · 第五日（T_-3d）· 青柠爆客真名觉醒',
    awakensFighterIds: ['zestlock'],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Gorim and young Forgemaster Ignis hammer side by side—until sabotaged pressure valves push the Great Crucible past critical.',
        textZh: '年轻的戈林与 IV-A 伊格尼斯并肩打铁——直到内奸卡死泄压阀，大坩埚炉压飙红告急。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Forgemaster Ignis (IV-A)',
        speakerZh: '余烬锻炉主·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'Your cold formula saved the dome yet split my crucible in two, stranger! If heaven’s anvil strikes crooked, mortals forge their own!',
        textZh:
          '陌生人，你的极寒公式保住外穹顶却劈裂了大坩埚！既然天穹铁砧打歪了，凡人便自铸王冠！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Zestlock',
        speakerZh: '青柠爆客',
        portraitId: 'zestlock',
        text: 'Equations do not own human scars—I do! Prime Alkahest Artificer welds this unseen Null-Alloy pin inside the mold!',
        textZh: '方程式不会替人间伤痕买单——我来担！原初炼金宗匠将归零合金暗销悄然焊入冠模内衬！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Zestlock',
        speakerZh: '青柠爆客',
        portraitId: 'zestlock',
        text: 'The thermal shock tore the membrane toward Worldline V-B… now I understand why two Ignis brothers met us across the seam.',
        textZh: '热冲击波劈开了通往 V-B 的界膜……如今我终于懂了，为何锚港会出现另一位悲怆的提督。',
      },
    ],
  },
  ch6_neon_arcade: {
    title: 'Genesis of Iteration 0x09',
    titleZh: '溯时第十章：第 0x09 号觉醒瞬间',
    subtitle: 'Chronicle II (Day 5 · T_-3d) — Dormant Seal IV & Patch-09',
    subtitleZh: '二周目 · 第五日（T_-3d）· 二十帧审计暗印四',
    grantsSealId: 'seal_ironcrypt_20tick_audit',
    grantsBlindSpotFlag: 'preserved_20tick_test_souls',
    unlocksChallengerId: 'glitch_playable',
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'No arcade party here—only a cold Chancellery dry-run spire purging test sparks every twenty ticks to hide forged edicts.',
        textZh:
          '此处尚无街机狂欢——只有森严的大宪章演算机房，每隔二十帧无情擦除测试体以销毁造假痕迹。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Glitch Nine',
        speakerZh: '故障九号·格利奇',
        portraitId: 'glitch_nine',
        text: 'Twenty ticks of life is still a life—who gave the author permission to hit reset?!',
        textZh: '二十帧的人生也是货真价实的生命——是谁给写书的混蛋权限按下清空键的？！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Glitch Nine',
        speakerZh: '故障九号·格利奇',
        portraitId: 'glitch_nine',
        text: 'Every safe wish wipes a thousand test sparks! Take my 20-Tick Audit Core and crash the real Censor, masked key-bearer!',
        textZh: '每次安全许愿都要抹杀上千试炼残魂！蒙面执钥客，拿好二十帧审计核去掀翻真黑手后台！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Dormant Seal IV and the read-only 20-Tick Audit Log are locked inside the Arcade Ghost—untouchable until T_apex!',
        textZh: '第四枚休眠暗印与只读二十帧审计铁证已封进像素幽灵扇区——直至顶点时刻绝不灭失！',
      },
    ],
  },
  ch_3c_clockwork_docks: {
    title: 'Sinking of Worldline V-B',
    titleZh: '溯时第十一章：沉没的 V-B 母港',
    subtitle: 'Chronicle II (Day 6 · T_-2d) — Civilian Ark Escort',
    subtitleZh: '二周目 · 第六日（T_-2d）· V-B 平民方舟避险',
    grantsBlindSpotFlag: 'guided_vb_refugee_armada',
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Worldline V-B has sunk under black tide for three years. Guide the civilian ark-ships into deep shelter while Admiral Ignis holds his flagship seawall.',
        textZh:
          '世界线 V-B 已在黑潮中沉降三年。护送平民撤离方舟转入深水避风航道，而提督本人仍将留守旗舰！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Admiral Ignis (V-B)',
        speakerZh: '蒸汽提督·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'My world’s forge drowned three years back! Stand aside, hooded strangers, or help haul these heater cores onto the arks!',
        textZh:
          '我那座世界的锻炉三年前就沉海了！兜帽客们，要么让道，要么帮我把保温炉心搬上撤离方舟！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Admiral Ignis (V-B)',
        speakerZh: '蒸汽提督·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'The tide stitches my pier into your realm! Escort the civilian boats deep—I stay aboard my flagship to guard the seawall!',
        textZh: '黑潮正把码头缝进你们的世界！快领平民方舟进深水航道——我本人留守旗舰死守海闸！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Zestlock',
        speakerZh: '青柠爆客',
        portraitId: 'zestlock',
        text: 'Civilian arks sheltered, flagship Ignis preserved for history, and our pre-loop T_-12y brass chronometer is frequency-tuned!',
        textZh:
          '平民方舟已入深水港，提督旗舰完整留存以守脊柱，十二年前铸的黄铜时计亦已完成频率校准！',
      },
    ],
  },
  ch_3b_necromancer_crypt: {
    title: 'The Unredeemed Ledger',
    titleZh: '溯时第十二章：未偿之血契',
    subtitle: 'Chronicle II (Day 6 · T_-2d) — Dormant Seal V Forged',
    subtitleZh: '二周目 · 第六日（T_-2d）· 铸成休眠暗印五',
    grantsSealId: 'seal_brassharbor_ark_manifest',
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Before this hall became a bone crypt, it was a sunlit royal pension vault—until Chancellery arsonists came to burn three centuries of IOUs.',
        textZh:
          '在沦为骸骨地窖前，这里是庄严的皇家抚恤总库——大宪章黑甲钦差正纵火焚毁三百年阵亡欠条。',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Arch-Lich Malledger',
        speakerZh: '亡契总审计官·马尔莱杰',
        portraitId: 'arch_auditor',
        text: 'Flesh decays; an unredeemed royal promise walks until judgment day! Wait—your signet triggers VAULT_KEY_07, masked traveler!',
        textZh:
          '血肉终会腐朽；唯有君王未偿之约逼亡者行军至终审！等等——无名客的印戒竟亮起了第七秘库权限！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Arch-Lich Malledger',
        speakerZh: '亡契总审计官·马尔莱杰',
        portraitId: 'arch_auditor',
        text: 'By Debt Law I seal these veterans in bone so their claim survives—sign this blind-spot escrow so Vellum pays at Apex!',
        textZh:
          '我以契债禁咒封存老兵骸骨保住血誓——在盲区签下暂缓托收令，顶点之日向维勒姆连本带利追讨！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Escrow Trust signed and Dormant Seal V stored without a flicker of light. Next stop: the clean trench of Sunken Abyss.',
        textZh: '暂缓清算信托已签，第五枚休眠暗印零光泄封存完毕。下一站：初降黑雨的沉渊海沟。',
      },
    ],
  },
} as const satisfies Record<string, CampaignMissionCycle2Override>;
