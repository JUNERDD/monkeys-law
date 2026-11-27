import type { CampaignMissionDef } from './types.js';

// ---------------------------------------------------------------------------
// Early Side-Quest Missions (Forgotten Sprites Sanctuary, Ancient Forge Trials)
// ---------------------------------------------------------------------------

export const EARLY_SIDE_QUEST_MISSIONS: readonly CampaignMissionDef[] = [
  {
    id: 'sq_sprite_sanctuary',
    isSideQuest: true,
    chapterNumber: 0,
    title: 'Sanctuary of the Forgotten Sprites',
    titleZh: '支线试炼：遗忘精灵圣所',
    subtitle: 'Side Quest — Relic: Canopy Grace',
    subtitleZh: '可选支线 · 必得传说遗物：翡翠树冠恩赐',
    estimatedMinutes: 8,
    mapId: 'emerald_canopy',
    bossId: 'thornveil',
    guaranteedRelicId: 'relic_canopy_grace',
    easterEggIds: ['easter_golden_paw'],
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Vine Swarm',
        labelZh: '腐化藤蔓群袭',
        objectiveTarget: 6,
        spawns: [
          { archetypeId: 'vine_stalker', role: 'minion', count: 4, side: -1 },
          { archetypeId: 'vine_stalker', role: 'elite', count: 2, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'beacon_holdout',
        label: 'Defend Heart-Tree Beacon',
        labelZh: '守护树心圣所并歼敌',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'vine_stalker', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'abyss_shade', role: 'minion', count: 2, side: 1, delaySec: 12 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'Corrupted Matriarch Echo',
        labelZh: '腐化主母回响',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'thornveil', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'The Forgotten Sprites sheltered inside Emerald Canopy are under siege! Defend their Heart-Tree and earn the legendary Canopy Grace relic.',
        textZh:
          '躲藏在翡翠树冠深处的遗忘精灵正遭围攻！守住它们的树心圣所，即可赢取传说遗物「翡翠树冠恩赐」。',
      },
      {
        speaker: 'Arena Referee',
        speakerZh: '竞技场裁判',
        portraitId: 'referee',
        text: 'Three intense waves stand between you and the sprites’ blessing. Keep those spring mushrooms humming!',
        textZh: '三轮高强度试炼挡在精灵赐福之前。善用弹跳蘑菇守住每一层枝干！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Corrupted Matriarch Echo',
        speakerZh: '腐化主母回响',
        portraitId: 'thornveil',
        text: 'The sprites belong to the brambles! You cannot mend what the Crown tore apart!',
        textZh: '精灵属于荆棘！你们休想修复碎冠撕裂的一切！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Corrupted Matriarch Echo',
        speakerZh: '腐化主母回响',
        portraitId: 'thornveil',
        text: 'Overgrowth Surge! Let the sanctuary crumble!',
        textZh: '狂野藤蔓暴走！让圣所彻底崩塌吧！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Peachy',
        speakerZh: '蜜桃舞姬',
        portraitId: 'peachy',
        text: 'The sprites are safe! Canopy Grace now blesses our whole squad with stronger healing and sky-high leaps!',
        textZh: '遗忘精灵得救了！「翡翠树冠恩赐」已永久祝福全队，治疗量与跳跃力大幅提升！',
      },
    ],
  },

  {
    id: 'sq_forge_trials',
    isSideQuest: true,
    chapterNumber: 0,
    title: 'Trials of the Ancient Forgemaster',
    titleZh: '支线试炼：远古锻造师试炼',
    subtitle: 'Side Quest — Relic: Molten Forgemaster Edge',
    subtitleZh: '可选支线 · 必得传说遗物：熔岩锻魂之锋',
    estimatedMinutes: 9,
    mapId: 'magma_foundry',
    bossId: 'cinder_ignis',
    guaranteedRelicId: 'relic_molten_edge',
    easterEggIds: [],
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Weapon Mastery Surge',
        labelZh: '史诗神兵骤雨',
        objectiveTarget: 6,
        weaponRain: true,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 4, side: -1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Barrel & Crystal Crucible',
        labelZh: '油桶与水晶熔炼试炼',
        objectiveTarget: 4,
        weaponRain: true,
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'elite', count: 2, side: -1 },
          { archetypeId: 'abyss_shade', role: 'minion', count: 2, side: 1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'Forgemaster Champion Echo',
        labelZh: '锻造冠军回响',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'cinder_ignis', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Forgemaster Cinder Ignis',
        speakerZh: '余烬锻炉主·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'Welcome to my Weapon Crucible! Epic greatswords, railguns, and katanas will rain from the rafters—prove your mastery to claim the Molten Edge!',
        textZh:
          '欢迎来到神兵熔炼场！泰坦巨剑、磁轨炮与疾风太刀将如雨降下——展现你们的武艺，赢取传说「熔岩锻魂之锋」！',
      },
      {
        speaker: 'Aubergoliath',
        speakerZh: '茄巨霸',
        portraitId: 'aubergoliath',
        text: 'Epic weapons falling from the sky AND no friendly fire? Let us ring this anvil!',
        textZh: '满天史诗武器还不怕误伤队友？把这口大铁砧砸个响亮！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Forgemaster Champion Echo',
        speakerZh: '锻造冠军回响',
        portraitId: 'cinder_ignis',
        text: 'Temper your strikes in molten fire—show me the sharpest weapon combo you have!',
        textZh: '在熔岩烈火中淬炼招式——让我见识你们最锋利的武器连击！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Forgemaster Champion Echo',
        speakerZh: '锻造冠军回响',
        portraitId: 'cinder_ignis',
        text: 'White-hot furnace! Strike faster or melt!',
        textZh: '白热熔炉全开！出招再快些，否则就融化吧！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Forgemaster Cinder Ignis',
        speakerZh: '余烬锻炉主·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'Masterfully forged! Take the Molten Forgemaster Edge—your weapons and Smashes will cleave right through Archon Null!',
        textZh: '锻造得无可挑剔！收下「熔岩锻魂之锋」——你们的武器与蓄力猛击将势不可挡！',
      },
    ],
  },
] as const;
