import { CYCLE2_OVERRIDES_LATE } from './cycle2OverridesLate.js';
import type { CampaignMissionDef } from './types.js';
import { PVE_WAVE_INTROS } from './waveIntroDialogues.js';

// ---------------------------------------------------------------------------
// Clockwork Harbor & Obsidian Tribunal Expansion Chapters (Ch. 11 & Ch. 15)
// ---------------------------------------------------------------------------

export const EXPANSION_HARBOR_CHAPTERS: readonly CampaignMissionDef[] = [
  // Chapter 11 (3C): Clockwork Harbor Docks
  {
    id: 'ch_3c_clockwork_docks',
    isSideQuest: false,
    chapterNumber: 11,
    title: 'Clockwork Harbor Armada',
    titleZh: '第十一章：机枢锚港舰队',
    subtitle: 'Kingdom V — Worldline V-B Steam Armada',
    subtitleZh: '第五王国 · 平行界缝与蒸汽舰队',
    estimatedMinutes: 12,
    mapId: 'clockwork_harbor',
    bossId: 'cinder_ignis',
    nextChapterId: 'ch_3b_necromancer_crypt',
    unlocksSideQuestId: 'sq_harbor_automaton',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_arcade_ghost'],
    cycle2Override: CYCLE2_OVERRIDES_LATE.ch_3c_clockwork_docks,
    sideObjective: {
      id: 'so_ch3c_cranes',
      kind: 'crystal_speed',
      waveIndex: 2,
      title: 'Halt the Gear Conveyors',
      titleZh: '速停青铜齿轮阵列',
      description: 'Shatter 4 Clockwork Power Crystals within 70 seconds on the pier.',
      descriptionZh: '在码头上于 70 秒内击碎 4 座机枢动力水晶。',
      target: 4,
      timeLimitSec: 70,
      bonusUltCharge: 45,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Seawall Boarding Crew',
        labelZh: '海堤登船突击队',
        objectiveTarget: 7,
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: -1 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Brass Turbine Sabotage',
        labelZh: '青铜涡轮水晶破坏',
        objectiveTarget: 4,
        introDialogue: PVE_WAVE_INTROS.ch11_w2,
        spawns: [
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: -1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Harbor Crane Commanders',
        labelZh: '吊机甲板指挥官',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'siege_brute', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: -1 },
          { archetypeId: 'necromancer_adept', role: 'elite', count: 2, side: 1, delaySec: 6 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Boiler-Admiral Cinder Ignis (V-B)',
        labelZh: '首领战：蒸汽提督·伊格尼斯（V-B 变体）',
        objectiveTarget: 1,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [{ archetypeId: 'cinder_ignis', role: 'boss', count: 1, side: 1 }],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'Step across the Rift Seam into Clockwork Harbor! Giant bronze cogs, steam cranes, and a weirdly salt-scarred Cinder Ignis hauling mystery cargo!',
        textZh:
          '踏过裂隙接缝直抵机枢锚港！巨型青铜齿轮、蒸汽吊机，还有一位莫名浑身海盐疤痕的伊格尼斯正在抢运神秘货箱！',
        audioClipId: 'ch6-intro',
      },
      {
        speaker: 'Aubergoliath',
        speakerZh: '茄巨霸',
        portraitId: 'aubergoliath',
        text: 'Wait—didn’t Ignis just share lava-ale with us back in Magma Foundry?! Why does this admiral stare at us like total strangers?!',
        textZh:
          '等等——伊格尼斯在第九章不是刚跟我们称兄道弟吗？！码头上这位提督怎么看我们像陌生人？！',
      },
      {
        speaker: 'Admiral Cinder Ignis (V-B)',
        speakerZh: '蒸汽提督·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'What forge duel?! My harbor sinks in black tide—short one heater core, a thousand kids freeze!',
        textZh: '什么锻炉赌约？！我的港口正在沉入黑海——少装一箱炉心，就多冻死一千个孩子！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Admiral Cinder Ignis (V-B)',
        speakerZh: '蒸汽提督·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'My world’s forge drowned three years ago! Don’t lecture me with peaceful jokes from another realm—clear my flagship!',
        textZh: '我那座世界的锻炉早在三年前就沉海了！别拿别的世界线笑话拦我的方舟——滚下旗舰甲板！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Admiral Cinder Ignis (V-B)',
        speakerZh: '蒸汽提督·伊格尼斯',
        portraitId: 'cinder_ignis',
        text: 'MAXIMUM STEAM OVERDRIVE! Call me a smuggler if you like—I will ferry the living across this black sea!',
        textZh: '极限蒸汽超载！哪怕全天下法典判我是海盗，我也要把活人渡过这片黑海！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Zestlock',
        speakerZh: '青柠爆客',
        portraitId: 'zestlock',
        text: 'These manifests prove his pier came from a parallel sinking branch (Worldline V-B)—and the bottom wax seal points straight down into the Necromancer Crypt!',
        textZh:
          '货轮舱单证实这整座码头来自正在沉没的平行分支（世界线 V-B）——最底行封蜡直指港湾地底的死灵法师骸骨地窖！',
      },
    ],
  },

  // Chapter 15 (4B): Obsidian Law Tribunal
  {
    id: 'ch_4b_obsidian_tribunal',
    isSideQuest: false,
    chapterNumber: 15,
    title: 'Obsidian Decree Tribunal',
    titleZh: '第十五章：黑曜律法圣庭',
    subtitle: 'Kingdom VI — Blindfold of the Chancellery',
    subtitleZh: '第六王国 · 黑曜盲眼审判长',
    estimatedMinutes: 12,
    mapId: 'obsidian_throne',
    bossId: 'justiciar_vow',
    nextChapterId: 'ch8_astral_colosseum',
    mutatorOnBossEnrage: true,
    easterEggIds: ['easter_oracle_prophecy'],
    cycle2Override: CYCLE2_OVERRIDES_LATE.ch_4b_obsidian_tribunal,
    sideObjective: {
      id: 'so_ch4b_tribunal',
      kind: 'squad_stock_limit',
      waveIndex: 3,
      title: 'Defy the Obsidian Verdict',
      titleZh: '破除黑曜终审',
      description: 'Clear the Tribunal Honor Guard with at most 1 squad stock loss.',
      descriptionZh: '在黑曜圣庭禁卫战中全队累计阵亡不超过 1 次。',
      target: 1,
      bonusUltCharge: 50,
    },
    waves: [
      {
        waveIndex: 1,
        kind: 'elimination',
        label: 'Decree-Chain Bailiffs',
        labelZh: '律链禁卫先锋',
        objectiveTarget: 7,
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 3, side: 1 },
          { archetypeId: 'abyss_shade', role: 'elite', count: 2, side: -1 },
          { archetypeId: 'necromancer_adept', role: 'elite', count: 2, side: 1, delaySec: 4 },
        ],
      },
      {
        waveIndex: 2,
        kind: 'crystal_purge',
        label: 'Shatter Decree Obelisks',
        labelZh: '震碎黑曜律法方尖碑',
        objectiveTarget: 4,
        introDialogue: PVE_WAVE_INTROS.ch15_w2,
        spawns: [
          { archetypeId: 'dark_clone', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: -1, delaySec: 5 },
        ],
      },
      {
        waveIndex: 3,
        kind: 'vanguard_miniboss',
        label: 'Twin Tribunal Wardens',
        labelZh: '圣庭双生大典狱官',
        objectiveTarget: 5,
        spawns: [
          { archetypeId: 'warden_crag', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'cryovex', role: 'miniboss', count: 1, side: -1 },
          { archetypeId: 'abyss_shade', role: 'elite', count: 3, side: 1, delaySec: 6 },
        ],
      },
      {
        waveIndex: 4,
        kind: 'boss_battle',
        label: 'Justiciar Solenne, Blindfold of Obsidian',
        labelZh: '首领战：黑曜盲眼审判长·索蕾恩',
        objectiveTarget: 1,
        triggerBossMutator: true,
        mutatorCount: 1,
        spawns: [
          { archetypeId: 'justiciar_vow', role: 'boss', count: 1, side: 1 },
          { archetypeId: 'dark_clone', role: 'elite', count: 2, side: -1, delaySec: 6 },
        ],
      },
    ],
    storyBriefing: [
      {
        speaker: 'Cursed Paw Chronicler',
        speakerZh: '诅咒猴爪编年史官',
        portraitId: 'referee',
        text: 'The Obsidian Decree Tribunal—where golden chains seal forbidden wishes and Justiciar Solenne rules strictly by red-ink warrants!',
        textZh:
          '黑曜律法圣庭——鎏金律链锁住一切违规愿望，而蒙眼审判长索蕾恩只依大宪章朱砂公文挥剑！',
        audioClipId: 'ch7-intro',
      },
      {
        speaker: 'Gilded',
        speakerZh: '镀金锁爵',
        portraitId: 'gilded',
        text: 'Every town from Oakhaven to Starlight Cloister sent scouts ahead. Watch out—Bramble knows this swordmaster’s stance!',
        textZh: '从橡港到星辉回廊，六座圣驿都派斥候备好了营地。当心——莓刃认得这位剑圣的架势！',
      },
      {
        speaker: 'Justiciar Solenne',
        speakerZh: '黑曜盲眼审判长·索蕾恩',
        portraitId: 'justiciar_vow',
        text: 'Remove the eyes so hearts play no favorites; let the letter of the law strike alone!',
        textZh: '挖去双眼，心便不会偏袒旧情；让白纸黑字的律法独自挥剑！',
      },
    ],
    bossIntroDialogue: [
      {
        speaker: 'Justiciar Solenne',
        speakerZh: '黑曜盲眼审判长·索蕾恩',
        portraitId: 'justiciar_vow',
        text: 'This Chancellery warrant declares your fellowship in contempt of silence. Step forward and face bare ink!',
        textZh: '大宪章通缉令宣判你们蔑视静默条文。上前领受冰冷律剑的终裁吧！',
      },
    ],
    bossEnrageDialogue: [
      {
        speaker: 'Justiciar Solenne',
        speakerZh: '黑曜盲眼审判长·索蕾恩',
        portraitId: 'justiciar_vow',
        text: 'DECREE OVERRIDE! Emotion is the easiest witness to forge—only written ink never lies!',
        textZh: '律令覆写！情感是世上最易伪造的证词，唯有纸上墨印绝不说谎！',
      },
    ],
    chapterClearDialogue: [
      {
        speaker: 'Bramble',
        speakerZh: '莓刃骑士',
        portraitId: 'bramble',
        text: 'Her blindfold cracked and she let us pass—seven shards resonate now! Nothing stands between us and Archon Null’s Coronation Dais!',
        textZh:
          '她的黑曜眼罩裂开细缝停手放行了——七枚完整残片共鸣合一！前方就是虚无执政官的加冕祭台！',
      },
    ],
  },
] as const;
