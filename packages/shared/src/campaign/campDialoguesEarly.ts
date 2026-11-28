import type { StoryDialogueLine } from './types.js';

// ---------------------------------------------------------------------------
// Wayfarer Camp Dialogues — Chapters 1–8 (Cycle 1 Rescue & Cycle 2 Truth)
// ---------------------------------------------------------------------------

export interface CampDialoguePair {
  readonly rescueDialogue: readonly StoryDialogueLine[];
  readonly cycle2Dialogue: readonly StoryDialogueLine[];
}

export const CAMP_DIALOGUES_EARLY = {
  ch1_crownhold_keep: {
    rescueDialogue: [
      {
        speaker: 'Elder Rowan',
        speakerZh: '罗文长老',
        portraitId: 'elder_rowan',
        text: 'Thank you for clearing the gallery! Take this travel coin—and never touch any barrel leaking violet-black oil.',
        textZh: '多谢清理石廊！这点盘缠收好——若看见渗出暗紫黑油的木桶，千万别赤手去碰。',
      },
    ],
    cycle2Dialogue: [
      {
        speaker: 'Elder Rowan',
        speakerZh: '罗文长老',
        portraitId: 'elder_rowan',
        text: 'Hooded strangers! This royal wine order bears the High Censor’s private wax—my apprentice fled down the tunnel with the blank folio!',
        textZh:
          '兜帽旅人们！这份御酒采买单盖的是大宪章执笔官私印——我的学徒正带着无字手稿从密道撤离！',
      },
    ],
  },
  ch_1b_river_rapids: {
    rescueDialogue: [
      {
        speaker: 'Innkeeper Mira',
        speakerZh: '米拉老板娘',
        portraitId: 'innkeeper_mira',
        text: 'Hot hearth stew on the rocks! Ever since the Keep flooded the gorge, those valley dam-builders had nowhere left to go.',
        textZh: '栈桥热炖肉来啦！自从上游泄洪淹了河谷，那群老筑坝工匠就再没了去处……',
      },
    ],
    cycle2Dialogue: [
      {
        speaker: 'Innkeeper Mira',
        speakerZh: '米拉老板娘',
        portraitId: 'innkeeper_mira',
        text: 'Ring the brass gong, masked travelers! Warn the valley artisans before poisoned moat water hits the lower huts!',
        textZh: '蒙面旅人们快敲响铜锣！在毒化护城河水冲进低洼河谷前，先让工匠家属撤进北崖暗道！',
      },
    ],
  },
  ch2_emerald_canopy: {
    rescueDialogue: [
      {
        speaker: 'Mystic Lyra',
        speakerZh: '莱拉灵语者',
        portraitId: 'mystic_lyra',
        text: 'Spirit companions began as stray sparks from the first Crown… yet this violet sap smells like scorched spirit-fire.',
        textZh:
          '星灯灵宠原是三百年前初铸圣冠溅落的星火……可今日巨树流出的紫汁，闻起来像烧焦的灵火。',
      },
    ],
    cycle2Dialogue: [
      {
        speaker: 'Mystic Lyra',
        speakerZh: '莱拉灵语者',
        portraitId: 'mystic_lyra',
        text: 'Someone reversed the Mercy Hinge valve inside the Heart-Beacon! Cut the siphon pipes and guide the sprites to shelter!',
        textZh:
          '有人把仁慈枢轴的回流阀装反了！蒙面客们，快切断抽灵铜管，画箭头护送遗忘精灵躲进根洞！',
      },
    ],
  },
  ch3_sky_citadel: {
    rescueDialogue: [
      {
        speaker: 'Warden Kael',
        speakerZh: '凯尔巡防官',
        portraitId: 'warden_kael',
        text: 'Strange… every charred courier tube from Obsidian direction bears a Crown wax seal yet orders every realm to war.',
        textZh:
          '怪事……每封从黑曜石方向飞来的焦黑信筒都盖着王冠印，里面写的却全是要各领主互相宣战的疯话。',
      },
    ],
    cycle2Dialogue: [
      {
        speaker: 'Warden Kael',
        speakerZh: '凯尔巡防官',
        portraitId: 'warden_kael',
        text: 'Masked runners! Chancellery couriers forced those war writs past checkpoint—intercept them before Aeris severs all six bridges!',
        textZh: '蒙面疾行客！大宪章快信员强行闯过了关哨——在艾瑞丝被迫斩断六座云桥前拦下伪造战书！',
      },
    ],
  },
  ch_2b_goblin_siege: {
    rescueDialogue: [
      {
        speaker: 'Master Gorim',
        speakerZh: '戈林铁匠宗师',
        portraitId: 'smith_gorim',
        text: 'Grab hot roast and look at these battering-ram rivets—this is valley dam-crew craft. Good smiths turned into siege fodder.',
        textZh: '吃口余烬烤肉，瞧瞧攻城锤上的铆钉——这是老河谷筑坝队的手艺。好好的工匠怎成了炮灰？',
      },
    ],
    cycle2Dialogue: [
      {
        speaker: 'Master Gorim',
        speakerZh: '戈林铁匠宗师',
        portraitId: 'smith_gorim',
        text: 'What knightly order marches siege spears against unarmed dam families?! Hold the pass gate while they reach Frosthearth!',
        textZh:
          '哪有骑士团持攻城令屠杀手无寸铁的水利家属？！无名客们，帮筑坝工守住山口直到妇孺撤进霜炉镇！',
      },
    ],
  },
  ch4_frostpeak_glacier: {
    rescueDialogue: [
      {
        speaker: 'Innkeeper Mira',
        speakerZh: '米拉老板娘',
        portraitId: 'innkeeper_mira',
        text: 'Warm up by the bronze stove! That black star-stone on East Spire hums colder than snow—listen closely when you touch it.',
        textZh:
          '快在青铜暖炉边烤烤手！东峰那块黑星石冷得奇特——触碰神谕碑时务必听清它的每一句预言。',
      },
    ],
    cycle2Dialogue: [
      {
        speaker: 'Innkeeper Mira',
        speakerZh: '米拉老板娘',
        portraitId: 'innkeeper_mira',
        text: 'Saboteurs climbed the skylight carrying blast charges toward the Oracle Monolith! Stop them before Cryovex seals the peak!',
        textZh: '爆破暗桩正沿玻璃天窗扑向星象神谕碑！快赶在克里奥维克斯封冻冰壳前拦截他们！',
      },
    ],
  },
  ch_2c_sunspire_caravan: {
    rescueDialogue: [
      {
        speaker: 'Peddler Pip',
        speakerZh: '皮普奇珍商',
        portraitId: 'peddler_pip',
        text: 'Fresh fortune dumplings! Qasim used to haul crates beside us—ever since he got that golden scale, his taxes bite ten times harder!',
        textZh:
          '刚出笼的金箔汤包！卡西姆以前也帮商队扛包——自从拿到那杆金秤，收债比老商王还狠十倍！',
      },
    ],
    cycle2Dialogue: [
      {
        speaker: 'Peddler Pip',
        speakerZh: '皮普奇珍商',
        portraitId: 'peddler_pip',
        text: 'Hooded friends, someone slipped glowing red-ink writs to both the slave-lords and Qasim! Save my family’s saffron wagons!',
        textZh:
          '兜帽好汉，有人一边给旧商王批镇压令、一边把红光金秤塞给卡西姆！快护住我家的香料商队！',
      },
    ],
  },
  ch_2d_mirage_citadel: {
    rescueDialogue: [
      {
        speaker: 'Mystic Lyra',
        speakerZh: '莱拉灵语者',
        portraitId: 'mystic_lyra',
        text: 'These jade mists are not venom—they are the sweetest dreams of dying desert travelers. Tearing them violently will hurt.',
        textZh: '这些翡翠雾不是毒瘴，而是沙海垂危旅人最不愿醒来的美梦……若蛮力撕碎，他们会痛的。',
      },
    ],
    cycle2Dialogue: [
      {
        speaker: 'Mystic Lyra',
        speakerZh: '莱拉灵语者',
        portraitId: 'mystic_lyra',
        text: 'Tax troops chased wounded refugees into the bamboo pavilion! Re-tune the twelve jade lanterns so the mist heals instead of numbs!',
        textZh: '武装税卒把伤患逼进了竹山医驿！重调十二盏翡翠古灯，让迷雾化作真疗愈而非麻醉幻梦！',
      },
    ],
  },
} as const satisfies Record<string, CampDialoguePair>;
