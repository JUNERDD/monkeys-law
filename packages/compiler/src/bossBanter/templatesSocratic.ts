import type { BossBanterTemplate } from './templatesEarly.js';

// ---------------------------------------------------------------------------
// 4-Beat Socratic Philosophical Debate Templates (Chronicle II & Act V)
// Physical-Metaphor Aphorisms ('paradox') & Conviction Rebuttals ('awakening')
// Strictly 4..96 chars in both English and Simplified Chinese.
// ---------------------------------------------------------------------------

export const BOSS_BANTER_TEMPLATES_SOCRATIC: readonly BossBanterTemplate[] = [
  // 1. Warden Crag
  {
    id: 'soc_crag_paradox',
    bossId: 'warden_crag',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'A wall never asks who knocks—open it, and the valley dies.',
    textZh: '高墙从不问来者是谁——开门，山谷便亡。',
  },
  {
    id: 'soc_crag_awaken',
    bossId: 'warden_crag',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'Strength is not for breaking gates—it holds the roof while you breathe!',
    textZh: '力量不是用来炫耀破门的——是替你顶住塌下的天！',
  },

  // 2. Corsair Kraggor (brigand_weld)
  {
    id: 'soc_weld_paradox',
    bossId: 'brigand_weld',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'Law is just the receipt the castle writes after stealing the river.',
    textZh: '律法不过是高墙偷走整条河后，随手开出的收据。',
  },
  {
    id: 'soc_weld_awaken',
    bossId: 'brigand_weld',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'Hold the sluice—we will save your flooded valley without drowning ours!',
    textZh: '稳住水闸——我们会保住你的河谷，绝不让家园再被淹没！',
  },

  // 3. Matriarch Thornveil
  {
    id: 'soc_thorn_paradox',
    bossId: 'thornveil',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'The taller a canopy climbs for praise, the deeper its roots drink blood.',
    textZh: '树冠攀向赞美越高，根系吮吸无声者的血越深。',
  },
  {
    id: 'soc_thorn_awaken',
    bossId: 'thornveil',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'Then sever the siphon valve—let both tree and sprites bloom unchained!',
    textZh: '那就斩断抽灵暗阀——让巨树与遗忘精灵一同自由绽放！',
  },

  // 4. Lady Sheng (mirage_siren)
  {
    id: 'soc_siren_paradox',
    bossId: 'mirage_siren',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'If truth is desert ash, a gentle illusion is the only mercy left.',
    textZh: '若真相只剩大漠灰烬，温柔幻梦便是最后的慈悲。',
  },
  {
    id: 'soc_siren_awaken',
    bossId: 'mirage_siren',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'We choose thorny mercy—awake, bruised, and mending this world together!',
    textZh: '我们选择带刺的慈悲——清醒着、受着伤，也亲手修补世界！',
  },

  // 5. Valkyrie Zephyr Aeris
  {
    id: 'soc_aeris_paradox',
    bossId: 'zephyr_aeris',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'Cut the rope before fire crosses the chasm—even if kin fall.',
    textZh: '烈火过峡前必须斩断缆绳——哪怕同袍随之坠落。',
  },
  {
    id: 'soc_aeris_awaken',
    bossId: 'zephyr_aeris',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'I will not outrun the storm—I will BE the bridge carrying every realm!',
    textZh: '我不再逃避风暴——由我化作闪电之桥，背起每一座界域！',
  },

  // 6. Titan Cryovex
  {
    id: 'soc_cryovex_paradox',
    bossId: 'cryovex',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'Warmth breeds reckless rot; only ice keeps tomorrow unbroken.',
    textZh: '温热滋生鲁莽与腐坏；唯有坚冰能保明日不碎。',
  },
  {
    id: 'soc_cryovex_awaken',
    bossId: 'cryovex',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'Frozen truth cannot heal—archive the Oracle and thaw tomorrow!',
    textZh: '被冻住的真相无法愈合——刻录神谕，解冻明日吧！',
  },

  // 7. Vizier Qasim (dune_sultan)
  {
    id: 'soc_sultan_paradox',
    bossId: 'dune_sultan',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'Mercy without collateral is just tomorrow’s whip changing hands.',
    textZh: '没有抵押品的仁慈，只是明日的鞭子换只手握。',
  },
  {
    id: 'soc_sultan_awaken',
    bossId: 'dune_sultan',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'Then weigh our mutual bond on your scale—not chains, but trust!',
    textZh: '那就把我们的互助契约放上金秤——不用铁链，以信义为押！',
  },

  // 8. Forgemaster Cinder Ignis (IV-A & V-B)
  {
    id: 'soc_ignis_paradox',
    bossId: 'cinder_ignis',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'If heaven’s anvil strikes crooked, mortals hammer their own crown.',
    textZh: '若天穹的铁砧敲歪了，凡人就该亲手锤出自己的王冠。',
  },
  {
    id: 'soc_ignis_awaken',
    bossId: 'cinder_ignis',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'Equations do not own consequences—I do! Let me steady your boilers!',
    textZh: '方程式不会替后果买单——我来担！让我稳住你的逃生锅炉！',
  },

  // 9. Glitch Nine
  {
    id: 'soc_glitch_paradox',
    bossId: 'glitch_nine',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'Twenty ticks of breath is still a life—who licensed your reset?',
    textZh: '二十帧的呼吸也是生命——是谁授权你们按下重置键的？',
  },
  {
    id: 'soc_glitch_awaken',
    bossId: 'glitch_nine',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'My vault keeps what heaven erases—hand me the 20-Tick Audit Core!',
    textZh: '我的秘库铭记天穹抹去的债——把二十帧审计核交给我！',
  },

  // 10. Arch-Lich Malledger (arch_auditor)
  {
    id: 'soc_auditor_paradox',
    bossId: 'arch_auditor',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'Flesh decays; an unredeemed royal promise walks until judgment.',
    textZh: '血肉会腐朽；唯有未兑现的王室债契，将行尸走肉直至终审。',
  },
  {
    id: 'soc_auditor_awaken',
    bossId: 'arch_auditor',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'Stamp their true names paid in full—release the fallen legion!',
    textZh: '以真名清偿这笔王室欠债——让阵亡将士安息解脱！',
  },

  // 11. Leviathan Maelstrom
  {
    id: 'soc_mael_paradox',
    bossId: 'maelstrom',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'Light floats only because someone in the dark swallows lead.',
    textZh: '光明得以漂浮，只因深暗里有人甘愿咽下所有铅块。',
  },
  {
    id: 'soc_mael_awaken',
    bossId: 'maelstrom',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'No realm should drown alone—surface the forged petitions with us!',
    textZh: '没有界域该独自沉渊——和我们一起把伪造请愿托出水面！',
  },

  // 12. Justiciar Solenne (justiciar_vow)
  {
    id: 'soc_justiciar_paradox',
    bossId: 'justiciar_vow',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'Remove the eyes so the heart cannot cheat; let bare ink strike.',
    textZh: '遮住双眼好让私心无处遁形；只准纸面律条落剑。',
  },
  {
    id: 'soc_justiciar_awaken',
    bossId: 'justiciar_vow',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'Tear off the forged blindfold—living justice sees who it strikes!',
    textZh: '扯下伪造的红墨眼罩——活着的公义必须睁眼看清众生！',
  },

  // 13. Archon Null
  {
    id: 'soc_archon_paradox',
    bossId: 'archon_null',
    trigger: 'enrage',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'Every loud wish steals another’s breath; only silence wounds no one.',
    textZh: '每句喧嚣之愿都在掠夺他人呼吸；唯有静默不伤分毫。',
  },
  {
    id: 'soc_archon_awaken',
    bossId: 'archon_null',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'Balance lives when rivals answer—no single hand shall hold the quill!',
    textZh: '唯有彼此制衡与回应，平衡才活着——绝不让一只手独占律笔！',
  },

  // 14. High Censor Vellum
  {
    id: 'soc_vellum_paradox',
    bossId: 'censor_vellum',
    trigger: 'intro',
    tone: 'paradox',
    cycleOnly: 'cycle2_plus',
    text: 'Shatter my throne, and six realms will wish themselves to war again!',
    textZh: '砸碎我的王座，六大界域很快又会用贪婪愿望互相撕碎！',
  },
  {
    id: 'soc_vellum_awaken',
    bossId: 'censor_vellum',
    trigger: 'high_combo',
    tone: 'awakening',
    cycleOnly: 'cycle2_plus',
    text: 'We would rather stumble and mend together than sleep under your smile!',
    textZh: '我们宁可跌倒与彼此修补，也绝不在你的假笑下沉睡！',
  },
];
