import type { BossBanterTemplate } from './templatesEarly.js';

// ---------------------------------------------------------------------------
// Offline Bilingual Boss Banter — 6 New Regional & Act V Bosses (24 Templates)
// Strictly 4..96 chars in both English and Simplified Chinese.
// ---------------------------------------------------------------------------

export const BOSS_BANTER_TEMPLATES_EXPANSION: readonly BossBanterTemplate[] = [
  // Corsair Kraggor (brigand_weld)
  {
    id: 'weld_intro',
    bossId: 'brigand_weld',
    trigger: 'intro',
    tone: 'taunt',
    text: 'River toll is due! Hand over your boots and that iron barge!',
    textZh: '过江费拿来！连靴子带你们的木筏统统归我！',
  },
  {
    id: 'weld_enrage',
    bossId: 'brigand_weld',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'Open the floodgates! Let the rapids settle our rent dispute!',
    textZh: '开闸放水！让急流跟你们好好算这笔河道账！',
  },
  {
    id: 'weld_combo',
    bossId: 'brigand_weld',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Oi! Stop bouncing my rivets—this raft is union-welded!',
    textZh: '喂！别颠我的铆钉了——这艘铁筏可是公会焊的！',
  },
  {
    id: 'weld_down',
    bossId: 'brigand_weld',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Overboard! Grab an oar before the current takes your snacks!',
    textZh: '落水啦！赶紧抓紧船桨，别让急流冲走烤鸡！',
  },

  // Lady Sheng (mirage_siren)
  {
    id: 'siren_intro',
    bossId: 'mirage_siren',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Why swing steel when bamboo mist offers a sweeter dream?',
    textZh: '竹雾里藏着最甜的梦，何必急着动刀动枪？',
  },
  {
    id: 'siren_enrage',
    bossId: 'mirage_siren',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'Ten jade flutes, ten mirrors—which shadow strikes you first?',
    textZh: '十管玉笛，十重镜影——猜猜哪道幻象先落手？',
  },
  {
    id: 'siren_combo',
    bossId: 'mirage_siren',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Wait—you swung through every illusion and hit the real me?!',
    textZh: '等等——你们连劈十道幻影，怎么偏偏打中真身了？！',
  },
  {
    id: 'siren_down',
    bossId: 'mirage_siren',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Rest beneath the bamboo canopy; wake only when you are ready.',
    textZh: '在听风竹荫下歇息片刻吧，醒来再战也不迟。',
  },

  // Vizier Qasim (dune_sultan)
  {
    id: 'sultan_intro',
    bossId: 'dune_sultan',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Step onto the Golden Scale—every swing demands collateral!',
    textZh: '踏上金秤台吧——你们挥出的每一拳都要付抵押！',
  },
  {
    id: 'sultan_enrage',
    bossId: 'dune_sultan',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'Interest compounded! Pay your debt in sand and knockback!',
    textZh: '复利暴涨！用沙暴和击飞来偿还你们的欠账！',
  },
  {
    id: 'sultan_combo',
    bossId: 'dune_sultan',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Whoa—stop tipping my golden scales with that air juggle!',
    textZh: '哇——别用浮空连招把我这杆金秤掀翻啊！',
  },
  {
    id: 'sultan_down',
    bossId: 'dune_sultan',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Account overdrawn! Someone bail your reckless partner out!',
    textZh: '账户透支啦！快去把你那鲁莽队友捞回来！',
  },

  // Arch-Lich Malledger (arch_auditor)
  {
    id: 'auditor_intro',
    bossId: 'arch_auditor',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Sign all three carbon copies before my bone legion audits you!',
    textZh: '先签完这三联单，再让我麾下的骸骨军团审计你们！',
  },
  {
    id: 'auditor_enrage',
    bossId: 'arch_auditor',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'Overtime penalty engaged! Every missed dodge accrues debt!',
    textZh: '加班罚息生效！每次漏躲招式都记入逾期债账！',
  },
  {
    id: 'auditor_combo',
    bossId: 'arch_auditor',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'My ledger pages! Quit scattering three centuries of receipts!',
    textZh: '我的总账页！别把三百年的欠条全扇飞了！',
  },
  {
    id: 'auditor_down',
    bossId: 'arch_auditor',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Form 409-B stamped: Hero temporarily out of office!',
    textZh: '四〇九号表盖章通过：该英雄暂时离岗倒地！',
  },

  // Justiciar Solenne (justiciar_vow)
  {
    id: 'justiciar_intro',
    bossId: 'justiciar_vow',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Order in the Obsidian Court! Step forward and hear the clause.',
    textZh: '黑曜圣庭肃静！上前一步，聆听纸面裁决。',
  },
  {
    id: 'justiciar_enrage',
    bossId: 'justiciar_vow',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'No eye deceives my blade—only bare law strikes true!',
    textZh: '双眼不会蒙蔽我的剑锋——唯有裸露律条落斩无虚！',
  },
  {
    id: 'justiciar_combo',
    bossId: 'justiciar_vow',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Contempt of court! Cease this unruly mid-air barrage!',
    textZh: '藐视法庭！立刻停止这套毫无章法的浮空连打！',
  },
  {
    id: 'justiciar_down',
    bossId: 'justiciar_vow',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Sentence delivered. Rise only if your conviction endures.',
    textZh: '裁决已落。唯有信念尚存者，方配重新站起。',
  },

  // High Censor Vellum (censor_vellum)
  {
    id: 'vellum_intro',
    bossId: 'censor_vellum',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Bravo, little brawlers! Now let my quill erase your loud fuss.',
    textZh: '精彩绝伦，小斗士们！现在由我的律笔抹净你们的喧闹。',
  },
  {
    id: 'vellum_enrage',
    bossId: 'censor_vellum',
    trigger: 'enrage',
    tone: 'paradox',
    text: 'Conviction is pricey ink—wipe the page blank, and nobody bleeds.',
    textZh: '信念不过是昂贵的墨水——把书页抹白，就没人再流血。',
  },
  {
    id: 'vellum_combo',
    bossId: 'censor_vellum',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Uncouth ink-stains! How dare mortals smudge the Grand Ledger!',
    textZh: '粗鄙的墨渍！区区凡人竟敢弄脏我的万象总册！',
  },
  {
    id: 'vellum_down',
    bossId: 'censor_vellum',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Struck from the margin! Silence suits you far better.',
    textZh: '从页边划除！静默空白远比挣扎更适合你们。',
  },
];
