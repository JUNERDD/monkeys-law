import type { CampaignMissionDef } from './types.js';

// ---------------------------------------------------------------------------
// Cycle 2 Rift Side Quests — Late (Ironcrypt & Brass Harbor: Patch-09 & Ignis)
// ---------------------------------------------------------------------------

export const CYCLE2_SIDE_QUESTS_LATE: readonly CampaignMissionDef[] = [
  {
    id: 'sq2_tick_sanctuary',
    isSideQuest: true,
    chapterNumber: 0,
    requiredCycle: 'chronicle_2',
    title: 'Rescue Before Tick Twenty',
    titleZh: '裂隙支线：二十帧倒计时大营救',
    subtitle: 'Cycle 2 Rift Quest — Unlocks Patch-09',
    subtitleZh: '二周目裂隙支线 · 解锁灵墨骇客·九号',
    estimatedMinutes: 9,
    mapId: 'neon_arcade',
    bossId: 'chancellery_bailiff',
    allyArchetypeId: 'glitch_nine',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_arcade_ghost'],
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Purge Sweepers — Batch 1',
        labelZh: '沙盒清零机阵 · 第一批',
        objectiveTarget: 6,
        introDialogue: [
          {
            speaker: 'Glitch Nine',
            speakerZh: '故障九号·格利奇',
            portraitId: 'glitch_nine',
            text: 'Red wipe-wave every twenty seconds! Shield the test sparks and escort all eighteen to the Ghost Gate!',
            textZh: '每二十秒扫过一次清零红波！护住全部十八个测试小灵魂，把它们送进幽灵安全门！',
          },
        ],
        spawns: [
          { archetypeId: 'pixel_drone', role: 'minion', count: 4, side: 1 },
          { archetypeId: 'chancellery_bailiff', role: 'elite', count: 2, side: -1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'beacon_holdout',
        label: 'Protect Read-Only Ghost Gate',
        labelZh: '守护只读像素幽灵门',
        objectiveTarget: 6,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [
          { archetypeId: 'pixel_drone', role: 'minion', count: 4, side: -1 },
          { archetypeId: 'chancellery_bailiff', role: 'elite', count: 2, side: 1, delaySec: 6 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'Sandbox Format Enforcer',
        labelZh: '首领战：沙盒格式化执法官',
        objectiveTarget: 1,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [{ archetypeId: 'chancellery_bailiff', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Debugger Bit-04',
        speakerZh: '残帧检修童·比特四号',
        portraitId: 'npc_undercity_bit',
        text: 'The purge timer is counting down! Help Nine guide my friends past Tick 20 into the Dev Ghost’s safe sector!',
        textZh: '清零倒计时开始了！帮九号把我的伙伴们带过第二十帧，逃进彩蛋幽灵的安全扇区！',
      },
      {
        speaker: 'Glitch Nine',
        speakerZh: '故障九号·格利奇',
        portraitId: 'glitch_nine',
        text: 'If even one simulation spark makes it to Tick 21, Vellum’s whole "disposable draft" lie collapses!',
        textZh:
          '只要哪怕一个测试余烬活过第二十一帧，维勒姆那套「草稿可随意抹除」的谎言就彻底破产！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Sandbox Format Enforcer',
        speakerZh: '沙盒格式化执法官',
        portraitId: 'chancellery_bailiff',
        text: 'Unauthorized persistence detected! Purging Sector 0x09 and all vagrant test sprites!',
        textZh: '检测到未授权持久化进程！立刻格式化 0x09 扇区及全部逃逸测试体！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Sandbox Format Enforcer',
        speakerZh: '沙盒格式化执法官',
        portraitId: 'chancellery_bailiff',
        text: 'HARD RESET INITIATED! Tick 20 is the absolute ceiling!',
        textZh: '强制硬重置启动！第二十帧就是你们的绝对死限！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Glitch Nine',
        speakerZh: '故障九号·格利奇',
        portraitId: 'glitch_nine',
        text: 'TICK 21 REACHED! Every spark is safe inside the Ghost vault—Patch-09 compiling for active squad duty!',
        textZh: '抵达第二十一帧！所有测试灵魂全部安全入库——灵墨骇客·九号正式编入可出战小队！',
      },
    ],
  },
  {
    id: 'sq2_twin_crucible',
    isSideQuest: true,
    chapterNumber: 0,
    requiredCycle: 'chronicle_2',
    title: 'Two Anvils, One Seam',
    titleZh: '裂隙支线：双世铁砧共鸣试炼',
    subtitle: 'Cycle 2 Rift Quest — Twin Ignis Reunion',
    subtitleZh: '二周目裂隙支线 · 双世伊格尼斯重逢',
    estimatedMinutes: 10,
    mapId: 'clockwork_harbor',
    bossId: 'cinder_boiler_guard',
    allyArchetypeId: 'cinder_ignis',
    easterEggIds: [],
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Seam-Breach Devourers',
        labelZh: '界缝吞噬先锋',
        objectiveTarget: 6,
        weaponRain: true,
        introDialogue: [
          {
            speaker: 'Master Gorim',
            speakerZh: '戈林铁匠宗师',
            portraitId: 'smith_gorim',
            text: 'Both Ignis brothers are swinging hammers across the seam! Keep the pressure stabilizer standing!',
            textZh: '两个世界的伊格尼斯隔着界缝并肩挥锤了！快替他们守住裂隙稳压器！',
          },
        ],
        spawns: [
          { archetypeId: 'foundry_riveter', role: 'minion', count: 3, side: -1 },
          { archetypeId: 'cinder_boiler_guard', role: 'elite', count: 3, side: 1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Stabilize Dual-World Boilers',
        labelZh: '双世锅炉稳压净除',
        objectiveTarget: 4,
        spawns: [
          { archetypeId: 'cinder_boiler_guard', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'chancellery_bailiff', role: 'elite', count: 2, side: -1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'boss_battle',
        label: 'Chancellery Seam-Crusher',
        labelZh: '首领战：大宪章封缝巨机',
        objectiveTarget: 1,
        spawns: [{ archetypeId: 'cinder_boiler_guard', role: 'boss', count: 1, side: 0 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Master Gorim',
        speakerZh: '戈林铁匠宗师',
        portraitId: 'smith_gorim',
        text: 'My old apprentice from IV-A and the sea-scarred Admiral from V-B stand face to face across the Rift Seam!',
        textZh: '第四界域的熔炉师弟与第五界域满身海盐的提督隔着裂隙接缝四目相对了！',
      },
      {
        speaker: 'Admiral Ignis (V-B)',
        speakerZh: '蒸汽提督·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'So in another branch our hearth really survived… Hold this seam open, masked crew, and we forge as one!',
        textZh: '原来在另一条世界线里，我们的炉火真的撑下来了……蒙面客们，替我们撑住界缝并肩锻造！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Chancellery Seam-Crusher',
        speakerZh: '大宪章封缝巨机',
        portraitId: 'cinder_boiler_guard',
        text: 'Parallel branches must remain isolated! Sealing this harbor seam under fatal steam pressure!',
        textZh: '平行世界线禁止互通！现以致死蒸汽高压强制焊死锚港接缝！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Chancellery Seam-Crusher',
        speakerZh: '大宪章封缝巨机',
        portraitId: 'cinder_boiler_guard',
        text: 'BOILER COLLAPSE PROTOCOL! Drag both anvils beneath the black tide!',
        textZh: '锅炉坍缩协议启动！把双世铁砧一并拖入黑海！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Master Gorim',
        speakerZh: '戈林铁匠宗师',
        portraitId: 'smith_gorim',
        text: 'Three hammers ringing in one cadence! The V-B civilian arks are clear, and both Ignis brothers will answer at Apex!',
        textZh: '三柄锻锤终成一声共鸣！V-B 平民方舟全数安全避险，双世伊格尼斯必在顶点驰援！',
      },
    ],
  },
] as const;
