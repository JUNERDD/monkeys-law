import type { EnemyArchetypeId } from '@monkeys-law/shared';

export type BossBanterTrigger = 'intro' | 'enrage' | 'high_combo' | 'hero_down';
export type BossBanterTone = 'taunt' | 'panic' | 'chronicler' | 'paradox' | 'awakening';

export interface BossBanterTemplate {
  readonly id: string;
  readonly bossId: EnemyArchetypeId | 'any';
  readonly trigger: BossBanterTrigger;
  readonly tone: BossBanterTone;
  readonly maxHpPct?: number;
  readonly cycleOnly?: 'cycle1' | 'cycle2_plus';
  readonly text: string;
  readonly textZh: string;
}

// ---------------------------------------------------------------------------
// Offline Bilingual Boss Banter Templates — Part 1 (20 Templates: Early Bosses)
// ---------------------------------------------------------------------------

export const BOSS_BANTER_TEMPLATES_EARLY: readonly BossBanterTemplate[] = [
  // Warden Crag
  {
    id: 'crag_intro',
    bossId: 'warden_crag',
    trigger: 'intro',
    tone: 'taunt',
    text: 'No ticket, no castle entry—prepare to meet my cobblestones!',
    textZh: '没门票还敢闯城？先尝尝我的石板路铁拳！',
  },
  {
    id: 'crag_enrage',
    bossId: 'warden_crag',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'That Titan Tonic kicked in! Nobody scratches my iron gate!',
    textZh: '巨神狂暴饮药效上头了！谁也别想刮花我的铁城门！',
  },
  {
    id: 'crag_combo',
    bossId: 'warden_crag',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Hey! Put me down—I get motion sickness in air juggles!',
    textZh: '喂！放我下来——我浮空连击会晕车啊！',
  },
  {
    id: 'crag_down',
    bossId: 'warden_crag',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Flat as a royal pancake! Somebody call a drumstick medic!',
    textZh: '拍扁成皇家煎饼啦！快喊人送烤鸡腿急救！',
  },

  // Matriarch Thornveil
  {
    id: 'thorn_intro',
    bossId: 'thornveil',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Muddy boots in my greenhouse? Fertilizing time!',
    textZh: '泥靴踩进我的温室？正好拿你们当花肥！',
  },
  {
    id: 'thorn_enrage',
    bossId: 'thornveil',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'You trimmed my prize roses! Feel the canopy wrath!',
    textZh: '竟敢剪坏我的获奖玫瑰！承受树冠之怒吧！',
  },
  {
    id: 'thorn_combo',
    bossId: 'thornveil',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Stop juggling my petals—I am NOT a salad bowl!',
    textZh: '别颠我的花瓣了——我才不是沙拉碗！',
  },
  {
    id: 'thorn_down',
    bossId: 'thornveil',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Nap time in the brambles! Mind the thorny pillows!',
    textZh: '荆棘丛里小睡一会儿吧！小心扎屁股！',
  },

  // Valkyrie Zephyr Aeris
  {
    id: 'aeris_intro',
    bossId: 'zephyr_aeris',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Airspace is VIP-only! Enjoy the express flight downward!',
    textZh: '这片天空仅限贵宾！送你们一趟直降特快！',
  },
  {
    id: 'aeris_enrage',
    bossId: 'zephyr_aeris',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'Gale turbines at 200%! Hold onto your helmets!',
    textZh: '疾风涡轮超频 200%！按紧你们的头盔！',
  },
  {
    id: 'aeris_combo',
    bossId: 'zephyr_aeris',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Wait—ground brawlers are NOT supposed to out-fly me!',
    textZh: '等等——陆地莽夫怎么飞得比我还高？！',
  },
  {
    id: 'aeris_down',
    bossId: 'zephyr_aeris',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Turbulence claimed another hero! Revive before boarding!',
    textZh: '气流颠晕一位英雄！登机前记得先做心肺复苏！',
  },

  // Titan Cryovex
  {
    id: 'cryovex_intro',
    bossId: 'cryovex',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Hope you brought mittens—I serve punches on the rocks!',
    textZh: '希望你们带了连指手套——我出拳全加冰！',
  },
  {
    id: 'cryovex_enrage',
    bossId: 'cryovex',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'Absolute zero tantrum! Skating rink mode activated!',
    textZh: '绝对零度暴走！全场旱冰场模式启动！',
  },
  {
    id: 'cryovex_combo',
    bossId: 'cryovex',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Ow! Quit chipping me into shaved-ice cones!',
    textZh: '哎哟！别把我刨成沙冰甜筒啊！',
  },
  {
    id: 'cryovex_down',
    bossId: 'cryovex',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Fresh hero popsicle! Someone thaw your teammate out!',
    textZh: '新鲜英雄冰棍出炉！快来帮队友解冻！',
  },

  // Forgemaster Cinder Ignis
  {
    id: 'ignis_intro',
    bossId: 'cinder_ignis',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Fresh recruits for the smelter? I prefer my heroes extra crispy!',
    textZh: '新来的熔炉燃料？我就爱外酥里嫩的英雄！',
  },
  {
    id: 'ignis_enrage',
    bossId: 'cinder_ignis',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'Cranking the furnace to ELEVEN! Watch the magma vents!',
    textZh: '炉温拉满十一档！小心脚下熔岩喷口！',
  },
  {
    id: 'ignis_combo',
    bossId: 'cinder_ignis',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Whoa—who gave this squad fireproof combo gloves?!',
    textZh: '哇靠——谁给这支小队发的防火连招手套？！',
  },
  {
    id: 'ignis_down',
    bossId: 'cinder_ignis',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Medium-rare hero down! Toss a potion on that burn!',
    textZh: '五分熟英雄倒地！快倒瓶药水降降温！',
  },
];
