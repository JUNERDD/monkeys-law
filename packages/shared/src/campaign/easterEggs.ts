import type { EasterEggDef, EasterEggId } from './types.js';

// ---------------------------------------------------------------------------
// 6 Interactive Hidden Easter Eggs
// ---------------------------------------------------------------------------

export const EASTER_EGG_CATALOG: readonly EasterEggDef[] = [
  {
    id: 'easter_golden_paw',
    name: 'Shrine of the Golden Paw',
    nameZh: '黄金猴爪神龛',
    hint: 'Climb to the highest spire of Crownhold Keep or the crown boughs of Emerald Canopy to strike a gilded relic.',
    hintZh: '登上王冠堡垒最高塔尖或翡翠树冠顶端枝干，击碎那座闪耀金光的猴爪神龛。',
    lore: 'Before the Crown shattered, the Referee hid a prototype Monkey Paw above the clouds so no reckless wisher could reach it without mastering vertical recovery.',
    loreZh:
      '在碎冠纪元之前，裁判偷偷把初代猴爪原型藏在云端高处——只有精通空中回场的格斗家才配触及它。',
    iconEmoji: '🐾',
    mapIds: ['crownhold_keep', 'emerald_canopy'],
    rewardSummary: 'Triggers Golden Relic Rain (Star Orb, Overdrive Core, Titan Greatsword).',
    rewardSummaryZh: '降下黄金秘宝雨（无敌星珠、终极能量核、泰坦巨剑）。',
  },
  {
    id: 'easter_arcade_ghost',
    name: '8-Bit Dev Ghost of Neon Arcade',
    nameZh: '霓虹街机的像素彩蛋幽灵',
    hint: 'Shatter all three neon resonance crystals scattered across Neon Arcade during a single chapter.',
    hintZh: '在同一章节中击碎散布于霓虹街机顶的三颗霓虹共鸣水晶。',
    lore: 'An unpatched playtest sprite left behind when the arena engine migrated from top-down porcelain courts to mega side-view stages. Still loves dropping Ult Cores.',
    loreZh:
      '当年竞技场从俯视角瓷砖迁移到横版巨型舞台时遗留下来的测试幽灵，至今仍爱往场上丢终极能量核。',
    iconEmoji: '👾',
    mapIds: ['neon_arcade'],
    rewardSummary: 'Summons the friendly Dev Ghost who drops 2 Overdrive Cores.',
    rewardSummaryZh: '召唤友好的像素开发者幽灵并掉落 2 枚终极能量核。',
  },
  {
    id: 'easter_referee_tearoom',
    name: "The Referee's Secret Tea Room",
    nameZh: '裁判的秘密茶室',
    hint: 'Crack open a suspicious outer wall beneath Sky Citadel or deep in the western trench of Sunken Abyss.',
    hintZh: '敲碎天空圣殿外侧或沉渊遗殿西侧深沟中一面泛着微光的隐藏暗墙并踏入其中。',
    lore: 'Every match ends with dramatic slow-motion KOs because the Referee brews oolong tea in this hidden alcove while keeping a private stash of Railguns and Katanas.',
    loreZh:
      '每次慢动作 KO 背后，裁判其实都躲在这个秘密茶室里泡乌龙茶，还私藏了磁轨炮、疾风太刀和回复蜜桃。',
    iconEmoji: '🍵',
    mapIds: ['sky_citadel', 'sunken_abyss'],
    rewardSummary: 'Reveals a secret weapon stash (Railgun, Storm Katana, Healing Peach).',
    rewardSummaryZh: '开启裁判私藏补给箱（磁轨炮、疾风太刀、回复蜜桃）。',
  },
  {
    id: 'easter_mercy_courier',
    name: 'Mercy for the Peach Courier',
    nameZh: '蜜桃信使的仁慈誓约',
    hint: 'When a timid Peach Courier flees across Wave 2, spare it from all hero attacks for 12 seconds.',
    hintZh: '在第二波遭遇仓皇逃窜的流浪蜜桃信使时，全队 12 秒内不要攻击它。',
    lore: 'Most fighters swing first and ask questions later. By showing restraint in the heat of battle, your squad earned a loyal orchard runner for the entire chapter.',
    loreZh:
      '绝大多数战士都会下意识挥拳，但你们在激战中守住了善意，换来了果园信使整章不离不弃的补给援助。',
    iconEmoji: '🍑',
    mapIds: ['crownhold_keep', 'emerald_canopy', 'neon_arcade'],
    rewardSummary: 'Courier joins your squad as an ally and tosses Healing Peaches every 10s.',
    rewardSummaryZh: '蜜桃信使加入英雄阵营，每 10 秒向场地投掷回复蜜桃。',
  },
  {
    id: 'easter_oracle_prophecy',
    name: 'Whisper of the Oracle Monolith',
    nameZh: '星象神谕碑的预言',
    hint: 'Reach the remote summit monolith on Frostpeak Glacier or the western Star Observatory in Astral Colosseum.',
    hintZh: '抵达霜峰冰川东峰之巅或星穹圣殿西侧观星台，触碰沉睡的星象神谕碑。',
    lore: 'Carved before the Shattered Crown split the six parallel realms, the Monolith reads every squad by name and prophesies their fate against Archon Null.',
    loreZh:
      '在碎冠分裂六大平行界域之前便已铭刻的远古石碑，它能直呼小队成员之名并揭示对抗虚无执政官的命运。',
    iconEmoji: '🔮',
    mapIds: ['frostpeak_glacier', 'astral_colosseum'],
    rewardSummary:
      'Unveils a personalized Oracle Prophecy and grants +40% Ultimate Charge to all heroes.',
    rewardSummaryZh: '揭示专属双语神谕预言，并为全队英雄注入 +40% 终极大招能量。',
  },
  {
    id: 'easter_true_ending',
    name: 'Keeper of the Shattered Crown',
    nameZh: '碎冠真相守护者',
    hint: 'Confront Archon Null in Chapter 16 Phase 3 after clearing at least 1 Side Quest or uncovering at least 2 Secrets.',
    hintZh:
      '完成至少 1 个支线试炼或发现至少 2 个隐藏彩蛋后，在第十六章进入虚无执政官第三阶段并击败它。',
    lore: 'Archon Null was never a mindless destroyer—it was the original guardian of balance corrupted by a thousand selfish wishes. Your fellowship reforged the Crown in harmony.',
    loreZh:
      '虚无执政官本是最初的秩序守护者，却被无数自私愿望的残渣侵蚀。你们的羁绊与探索最终令碎冠重归和谐。',
    iconEmoji: '👑',
    mapIds: ['astral_colosseum'],
    rewardSummary:
      'Unlocks Awakened Null Phase 3B, True Ending Epilogue, and the Keeper of Secrets award.',
    rewardSummaryZh: '解锁觉醒努尔 3B 剧情、真结局尾声，并授予「秘密守护者」合作勋章。',
  },
] as const;

export const EASTER_EGG_BY_ID: Readonly<Record<EasterEggId, EasterEggDef>> = Object.fromEntries(
  EASTER_EGG_CATALOG.map((egg) => [egg.id, egg]),
) as Record<EasterEggId, EasterEggDef>;

export function getEasterEggDef(id: EasterEggId): EasterEggDef {
  return EASTER_EGG_BY_ID[id];
}
