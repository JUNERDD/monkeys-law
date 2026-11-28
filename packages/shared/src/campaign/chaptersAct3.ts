import { CYCLE2_OVERRIDES_LATE } from './cycle2OverridesLate.js';
import type { CampaignMissionDef } from './types.js';
import { PVE_WAVE_INTROS } from './waveIntroDialogues.js';

// ---------------------------------------------------------------------------
// Act III — Chapters 9 & 10 (Magma Foundry, Neon Arcade)
// ---------------------------------------------------------------------------

export const ACT3_CAMPAIGN_CHAPTERS: readonly CampaignMissionDef[] = [
  // Chapter 9: Magma Foundry
  {
    id: 'ch5_magma_foundry',
    isSideQuest: false,
    chapterNumber: 9,
    title: 'Crucible of the Magma Foundry',
    titleZh: '第九章：熔岩锻炉的熔炼',
    subtitle: 'Kingdom IV — Fire & Clockwork',
    subtitleZh: '第四王国 · 烈焰机枢',
    estimatedMinutes: 9,
    mapId: 'magma_foundry',
    bossId: 'cinder_ignis',
    nextChapterId: 'ch6_neon_arcade',
    unlocksSideQuestId: 'sq_forge_trials',
    easterEggIds: [],
    cycle2Override: CYCLE2_OVERRIDES_LATE.ch5_magma_foundry,
    sideObjective: {
      id: 'so_ch5_smelters',
      kind: 'crystal_speed',
      waveIndex: 2,
      title: 'Quench the Smelters',
      titleZh: '速灭熔炉魔晶',
      description: 'Purge all 4 Smelter Crystals within 65 seconds in Wave 2.',
      descriptionZh: '在第二波中于 65 秒内净化全部 4 座熔炉水晶。',
      target: 4,
      timeLimitSec: 65,
      bonusUltCharge: 40,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Conveyor Gauntlet',
        labelZh: '传送带炼狱伏击',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'frost_sentinel', role: 'minion', count: 2, side: 1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 1, side: 0, delaySec: 4 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Molten Core Purge',
        labelZh: '熔火核心净化',
        objectiveTarget: 4,
        introDialogue: PVE_WAVE_INTROS.ch9_w2,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'elite', count: 2, side: -1 },
          { archetypeId: 'abyss_shade', role: 'minion', count: 2, side: 1, delaySec: 6 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Slag Juggernaut',
        labelZh: '熔渣重甲巨兽',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'miniboss', count: 1, side: 0 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 1, side: -1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: 1 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Forgemaster Cinder Ignis',
        labelZh: '首领战：余烬锻炉主·伊格尼斯',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'cinder_ignis', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Workplace safety inspection failed! Magma Foundry has rising lava, unstable barrels, and a boss with terrible temper management!',
        textZh: '安全生产检查直接挂科！熔岩锻炉既有涨潮岩浆又有爆裂油桶，老板脾气更是两千度起步！',
        audioClipId: 'ch5-intro',
      },
      {
        speaker: 'Aubergoliath',
        speakerZh: '茄巨霸',
        portraitId: 'aubergoliath',
        text: 'Good news: in co-op, barrels we ignite blast enemies only, never our teammates. Use them to clear the smelter crystals!',
        textZh:
          '好消息：合作模式下咱们引爆的油桶只会轰飞敌人，绝不误伤队友。正好用来炸碎熔炉水晶！',
      },
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'Cinder Ignis is forging corrupted Crown replicas down here. Quench those smelters before his furnace blows!',
        textZh: '伊格尼斯正在这里批量锻造腐化皇冠仿品。趁熔炉失控前赶紧熄灭那些水晶！',
      },
      {
        speaker: 'Forgemaster Cinder Ignis',
        speakerZh: '余烬锻炉主·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'Fresh ore walks straight onto my anvil! Let us see if your spirit survives 2,000 degrees!',
        textZh: '新鲜矿石自己走上铁砧了！让我看看你们的意志能否扛住两千度烈焰！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Forgemaster Cinder Ignis',
        speakerZh: '余烬锻炉主·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: "Fresh ore at 2,000 degrees! If heaven's anvil strikes crooked, mortals forge their own crown!",
        textZh: '两千度的新鲜好铁！既然苍天的铁砧打歪了，凡人就得亲手敲一顶自己的冠！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Forgemaster Cinder Ignis',
        speakerZh: '余烬锻炉主·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'Crucible Overpressure! Rise, molten tide—melt them down to slag!',
        textZh: '熔炉超压爆发！升起吧，岩浆巨潮——把他们熔成铁渣！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Forgemaster Cinder Ignis',
        speakerZh: '余烬锻炉主·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'Heh... fine steel indeed. If you crave an ancient Forgemaster relic, return for my Forge Trials—otherwise, chase the static signal into Neon Arcade!',
        textZh:
          '呵……确是百炼精钢。若想赢取远古锻造师遗物，可挑战我的锻炉试炼；否则就顺着干扰信号追击霓虹街机顶吧！',
      },
    ],
  },

  // Chapter 10: Neon Arcade
  {
    id: 'ch6_neon_arcade',
    isSideQuest: false,
    chapterNumber: 10,
    title: 'Hijack at Neon Arcade',
    titleZh: '第十章：霓虹街机顶的劫持',
    subtitle: 'Kingdom IV — The Monkey Paw Hacked',
    subtitleZh: '第四王国 · 失控猴爪',
    estimatedMinutes: 9,
    mapId: 'neon_arcade',
    bossId: 'glitch_nine',
    nextChapterId: 'ch_3c_clockwork_docks',
    unlocksSideQuestId: 'sq_monkey_archive',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_arcade_ghost', 'easter_mercy_courier'],
    cycle2Override: CYCLE2_OVERRIDES_LATE.ch6_neon_arcade,
    sideObjective: {
      id: 'so_ch6_signal',
      kind: 'holdout_with_rule',
      waveIndex: 2,
      title: 'Hold the Signal',
      titleZh: '顶住变异信号',
      description: 'Defeat all Wave 2 attackers while at least 1 Chaos Mutator rule is active.',
      descriptionZh: '在至少 1 条混沌规则生效的状态下击败第二波全部来袭敌人。',
      target: 1,
      bonusUltCharge: 45,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Arcade Brawler Swarm',
        labelZh: '霓虹街机暴走群',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'abyss_shade', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'beacon_holdout',
        label: 'Defend Hijacked Signal',
        labelZh: '守护信号塔并歼灭来敌',
        objectiveTarget: 5,
        spawnMercyCourier: true,
        triggerBossMutator: true,
        mutatorCount: 1,
        introDialogue: PVE_WAVE_INTROS.ch10_w2,
        spawns: [
          { archetypeId: 'abyss_shade', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: 1, delaySec: 12 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Glitch Elite Duo',
        labelZh: '故障精英双煞',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'abyss_shade', role: 'miniboss', count: 2, side: 0 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: -1 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Glitch Nine, Hijacked Phantom',
        labelZh: '首领战：故障九号·格利奇',
        objectiveTarget: 1,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [{ archetypeId: 'glitch_nine', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Oh marvelous—Glitch Nine hacked my Monkey Paw notebook and started pushing untested chaos patches straight to production!',
        textZh: '太妙了——故障九号黑进了我的猴爪记事本，正在把未经测试的混沌补丁直接推上生产环境！',
        audioClipId: 'ch6-intro',
      },
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Every rule it twists cuts both ways if we play smart. Keep an eye out for three glowing neon crystals hidden across the skyline!',
        textZh:
          '只要运用得当，它篡改的每一条规则也能为我们所用。顺便留意散布在天际线的三颗发光霓虹水晶！',
      },
      {
        speaker: 'Volt Bean',
        speakerZh: '电光豆',
        portraitId: 'voltbean',
        text: 'Pinball bumpers, glass skylights, live Monkey Paw mutators—now THIS is my kind of rooftop party!',
        textZh: '弹球柱、玻璃天窗、实时猴爪变异规则——这才叫我最爱的屋顶派对！',
      },
      {
        speaker: 'Glitch Nine',
        speakerZh: '故障九号·格利奇',
        portraitId: 'glitch_nine',
        text: '0x09_WISH_GRANTED! Why fight fair when I can rewrite gravity mid-combo? Welcome to my arcade!',
        textZh: '0x09_愿望已受理！既然能在连招中途改写重力，何必公平决斗？欢迎来到我的街机厅！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Glitch Nine',
        speakerZh: '故障九号·格利奇',
        portraitId: 'glitch_nine',
        text: '0x09_WISH_GRANTED! Twenty ticks of life is still a life—who gave the author a reset button?!',
        textZh: '0x09_许愿生效！二十帧的人生也是人生——谁给写书的混蛋权限按下清空键的？！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Glitch Nine',
        speakerZh: '故障九号·格利奇',
        portraitId: 'glitch_nine',
        text: 'CRITICAL OVERWRITE! Injecting live Monkey Paw Mutator—dodge the rules if you can!',
        textZh: '高危覆写启动！实时注入猴爪混沌规则——有本事连规则一起躲开吧！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Arena Referee',
        speakerZh: '竞技场裁判',
        portraitId: 'referee',
        text: 'Firewall restored—wait! That 20-tick overflow tore a live Rift Seam straight into Brass Anchorage and Clockwork Harbor! Sensors read another Cinder Ignis firing steamship boilers across the mist!',
        textZh:
          '防火墙已恢复——等等！刚才那次 20 帧溢出把空间撕开了一条活体裂隙接缝，直通黄铜锚港镇与机枢锚港！传感器在海雾对面扫到了另一个正在暴走的伊格尼斯！',
      },
    ],
  },
] as const;
