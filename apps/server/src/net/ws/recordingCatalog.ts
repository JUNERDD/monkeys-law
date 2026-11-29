type Bilingual = readonly [english: string, chinese: string];

export type Recording = {
  slug: string;
  cell: number;
  spill: string;
  duration: number;
  audio?: true;
  kind: 'journey' | 'arena' | 'campaign';
  title: Bilingual;
  caption: Bilingual;
  place: Bilingual;
  mode: Bilingual;
  /** A separately photographed still in the original archive. Other entries use their capture poster. */
  archiveStill?: string;
};

// Exhibition order is independent of the stable cell coordinates in both motion atlases.
export const recordings: readonly Recording[] = [
  {
    slug: 'skybridge',
    cell: 0,
    spill: '#342c1e',
    duration: 8.25,
    title: ['Six Lantern Bridges', '六界星灯桥'],
    caption: [
      'Solenne speaks beneath a citadel suspended in the clouds at the opening of the Six Lantern Bridges chapter.',
      '六界星灯桥章节开场，索蕾恩在云海中的悬空城堡前讲述即将到来的战斗。',
    ],
    place: ['Six Lantern Bridges', '六界星灯桥'],
    mode: ['Chapter 18 dialogue', '第十八章剧情'],
    kind: 'journey',
    archiveStill: 'skybridge-council',
  },
  {
    slug: 'clockwork-harbor',
    cell: 10,
    spill: '#34271f',
    duration: 10.17,
    title: ['Clockwork Harbor', '机枢锚港'],
    caption: [
      'Four fighters leap between the dockside platforms beneath the harbor cranes.',
      '港口吊机下，四名斗士在码头平台之间跃起交锋。',
    ],
    place: ['Clockwork Harbor', '机枢锚港'],
    mode: ['Four-fighter free-for-all', '四人混战'],
    kind: 'arena',
  },
  {
    slug: 'astral-coronation',
    cell: 13,
    spill: '#342d1e',
    duration: 8.58,
    title: ['Astral coronation', '星穹圣殿的加冕'],
    caption: [
      'The party gathers in the violet light of the Astral Colosseum for the coronation.',
      '加冕前夕，队伍在紫光笼罩的星穹圣殿展开对话。',
    ],
    place: ['Astral Colosseum', '星穹圣殿'],
    mode: ['Chapter 16 dialogue', '第十六章剧情'],
    kind: 'journey',
  },
  {
    slug: 'kingdom-map',
    cell: 4,
    spill: '#1c3430',
    duration: 7.96,
    title: ['The kingdom map', '碎冠王国全图'],
    caption: [
      'Select Oakhaven on the expedition map, zoom in and trace the routes into the surrounding kingdom.',
      '选中王国全图上的橡港，放大并拖动地图，看清通往各地的行军路线。',
    ],
    place: ['Shattered Kingdom', '碎冠王国'],
    mode: ['Overworld navigation', '王国地图探索'],
    kind: 'journey',
    archiveStill: 'kingdom-foothills',
  },
  {
    slug: 'sunken-maelstrom',
    audio: true,
    cell: 15,
    spill: '#1e2e34',
    duration: 11.43,
    title: ['Leviathan Maelstrom', '深海漩涡'],
    caption: [
      'Peachy takes on Leviathan Maelstrom in the flooded vaults.',
      '蜜桃舞姬在沉渊遗殿迎战深海漩涡·梅尔斯特罗姆。',
    ],
    place: ['Sunken Abyss', '沉渊遗殿'],
    mode: ['Solo boss fight', '单人首领战'],
    kind: 'campaign',
  },
  {
    slug: 'river-boarding',
    cell: 8,
    spill: '#1f2f34',
    duration: 10.17,
    title: ['Thieves River Rapids', '盗贼急流漂筏'],
    caption: [
      'The fighter jumps across the raft as goblins close in from both sides.',
      '斗士纵身跃过木筏，哥布林从两侧逼近。',
    ],
    place: ['Thieves River Rapids', '盗贼急流'],
    mode: ['Raft skirmish', '漂筏遭遇战'],
    kind: 'campaign',
  },
  {
    slug: 'paw-verdict',
    cell: 11,
    spill: '#34201a',
    duration: 9.42,
    title: ['The Paw’s ruling', '猴爪裁决'],
    caption: [
      'A fighter asks for moon gravity. The Paw turns its rule cards over before the next round.',
      '斗士许下月球重力的愿望。下一回合开始前，猴爪翻开裁决牌。',
    ],
    place: ['Obsidian Throne', '黑曜律法王座'],
    mode: ['Between-round wish', '回合间许愿'],
    kind: 'arena',
  },
  {
    slug: 'bamboo-break',
    cell: 2,
    spill: '#203426',
    duration: 7.29,
    title: ['Whispering Bamboo', '听风翠竹圣境'],
    caption: [
      'Fighters trade places across the bridge and leap between stone ledges deep in the bamboo grove.',
      '斗士在竹林深处争夺桥面，穿过断口，在石台之间腾跃。',
    ],
    place: ['Whispering Bamboo', '听风翠竹圣境'],
    mode: ['Four-fighter free-for-all', '四人混战'],
    kind: 'arena',
    archiveStill: 'bamboo-break',
  },
  {
    slug: 'sunspire-caravan',
    audio: true,
    cell: 14,
    spill: '#34271d',
    duration: 9.77,
    title: ['Sunspire Caravan Raid', '日尖商队突围'],
    caption: [
      'Zestlock meets a tower-shield knight between the market stalls.',
      '日尖集市的摊位之间，斗士迎战手持塔盾的骑士。',
    ],
    place: ['Sunspire Caravan Bazaar', '日尖沙海集市'],
    mode: ['Chapter 7 skirmish', '第七章遭遇战'],
    kind: 'campaign',
  },
  {
    slug: 'foundry-party',
    audio: true,
    cell: 3,
    spill: '#34261b',
    duration: 11.75,
    title: ['The Forgemaster', '围攻余烬锻炉主'],
    caption: [
      'Three players surround Forgemaster Cinder Ignis in Chapter 9. Lightning and close-range strikes converge on the boss.',
      '第九章中，三名玩家在熔炉合围余烬锻炉主·伊格尼斯。电光与近身连击一齐落向首领。',
    ],
    place: ['Magma Foundry', '熔岩锻炉'],
    mode: ['Three-player online co-op', '三人联机合作'],
    kind: 'campaign',
    archiveStill: 'foundry-uppercut',
  },
  {
    slug: 'spirit-armory',
    cell: 12,
    spill: '#1e3427',
    duration: 8.04,
    title: ['Spirit armory', '灵伴军械库'],
    caption: [
      'Open the expedition armory and browse weapons, spirit companions and supplies.',
      '进入远征军械库，依次翻看兵器、同行灵伴和补给。',
    ],
    place: ['Kingdom armory', '王国军械库'],
    mode: ['Expedition loadout', '旅途整备'],
    kind: 'journey',
  },
  {
    slug: 'frostpeak-titan',
    cell: 1,
    spill: '#1f2c34',
    duration: 7.88,
    title: ['Titan Cryovex', '极寒巨像'],
    caption: [
      'Titan Cryovex closes in on a lone fighter across the frozen floor of Frostpeak Glacier.',
      '霜峰冰川上，极寒巨像克里奥维克斯踏过冰面，逼近独自迎战的斗士。',
    ],
    place: ['Frostpeak Glacier', '霜峰冰川'],
    mode: ['Solo boss fight', '单人首领战'],
    kind: 'campaign',
    archiveStill: 'frostpeak-titan',
  },
  {
    slug: 'oakhaven-smithy',
    cell: 6,
    spill: '#342d20',
    duration: 8.75,
    title: ['Gorim’s smithy', '戈林的锻坊'],
    caption: [
      'Bramble walks east through Oakhaven past the townsfolk toward Gorim’s open-air anvil.',
      '莓刃骑士沿橡港边境镇的街道向东，穿过街坊，走向戈林的露天锻砧。',
    ],
    place: ['Oakhaven', '橡港边境镇'],
    mode: ['Town exploration', '城镇探索'],
    kind: 'journey',
    archiveStill: 'oakhaven-anvil',
  },
  {
    slug: 'sky-citadel',
    cell: 9,
    spill: '#1f2b34',
    duration: 10.17,
    title: ['Tempest over Sky Citadel', '天空圣殿的狂岚'],
    caption: [
      'Raiders close in among the open arches of the floating citadel.',
      '浮空圣殿的连排石拱下，突袭者逐步合围。',
    ],
    place: ['Sky Citadel', '天空圣殿'],
    mode: ['Chapter 4 skirmish', '第四章遭遇战'],
    kind: 'campaign',
  },
  {
    slug: 'arcade-hammer',
    cell: 5,
    spill: '#1f2234',
    duration: 6.25,
    title: ['Neon Arcade', '霓虹街机顶'],
    caption: [
      'Four rivals brawl on the Neon Arcade rooftops. An aerial spike lands above the main platform and lightning sweeps the arena.',
      '四名斗士在霓虹街机顶交手，空中扣杀落向平台，雷柱随后扫过擂台。',
    ],
    place: ['Neon Arcade', '霓虹街机顶'],
    mode: ['Four-fighter free-for-all', '四人混战'],
    kind: 'arena',
    archiveStill: 'arcade-hammer',
  },
  {
    slug: 'frost-lightning',
    cell: 7,
    spill: '#1f2c34',
    duration: 7.5,
    title: ['Crossfire on the ice', '冰原交锋'],
    caption: [
      'Bolts of lightning cut across the glacier as the fighters clear a wave under a shower of green projectiles.',
      '雷光劈过冰面，斗士在绿色弹雨中迎击守军，清理这一波敌人。',
    ],
    place: ['Frostpeak Glacier', '霜峰冰川'],
    mode: ['Enemy wave', '战役遭遇战'],
    kind: 'campaign',
    archiveStill: 'frost-lightning',
  },
];
