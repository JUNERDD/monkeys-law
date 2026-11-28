import type { PveNpcDef, PveNpcId, PveTownId } from './townTypes.js';
import type { LocalTownResidentId } from './walkableTownTypes.js';

// ---------------------------------------------------------------------------
// 6 Recurring Lantern-Road Guild NPCs + 6 Local Sanctuary Town Residents
// ---------------------------------------------------------------------------

export const PVE_NPC_CATALOG: readonly PveNpcDef[] = [
  {
    id: 'elder_rowan',
    role: 'chronicler',
    name: 'Elder Rowan',
    nameZh: '罗文长老',
    title: 'Keeper of the Crown Ledger',
    titleZh: '碎冠编年史书记官',
    portraitPath: '/art/story/npc-elder-rowan.webp',
    accentHex: '#84CC16',
    serviceKind: 'chronicle',
    firstTalkGift: {
      kind: 'gold',
      amount: 45,
      label: '+45G Chronicler Stipend',
      labelZh: '+45 金币编年津贴',
    },
    dialogue: {
      greeting:
        'Steady your boots, travelers. Every broken gate and rescued caravan writes a new margin note in the Shattered Crown ledger.',
      greetingZh: '歇歇脚吧，旅人们。你们踏破的每道城门与护送的商队，都会载入碎冠编年史册。',
      rumor:
        'Scouts report sealed wayfarer camps tucked mid-road in every realm—clear the ambushers there and our couriers will patch your squad right on the trail.',
      rumorZh:
        '斥候回报，各王国战道中段藏着被围困的旅人营地——清退伏兵后，信使会当场为小队疗伤并送上补给。',
      lore: 'Long before Archon Null hoarded the decree shards, the six realms traded freely from Oakhaven piers to the brass cranes of Clockwork Harbor.',
      loreZh:
        '在虚无执政官窃取律法碎片之前，六大王国从橡港驿站到机枢锚港的青铜吊机，曾共享繁盛的商路。',
    },
  },
  {
    id: 'warden_kael',
    role: 'warden',
    name: 'Warden Kael',
    nameZh: '凯尔巡防官',
    title: 'Frontier Bounty Marshal',
    titleZh: '边境赏金总巡官',
    portraitPath: '/art/story/npc-warden-kael.webp',
    accentHex: '#D97706',
    serviceKind: 'bounty_board',
    firstTalkGift: {
      kind: 'xp',
      amount: 60,
      label: '+60 XP Tactical Briefing',
      labelZh: '+60 经验战术简报',
    },
    dialogue: {
      greeting:
        'Good timing. The wax-sealed bounty board is overflowing—pick up to four contracts before marching out.',
      greetingZh: '来得正好。火漆悬赏榜已经贴满了——出发前最多可同时接取四份悬赏契约。',
      rumor:
        'Enemy captains now rally reinforcement waves during outpost holdouts. Watch the flanks and claim elevated walkways for breathing room.',
      rumorZh: '敌军头目现在会在据点防守战中召唤多轮援军。盯紧侧翼，抢占高处栈道能赢得喘息空间。',
      lore: 'Our guild wardens swore to protect the frontier towns while your fellowship chases the Crown shards across the continent.',
      loreZh: '我们巡防公会立誓守住边境小镇，好让你们小队毫无后顾之忧地横跨大陆追回皇冠碎片。',
    },
  },
  {
    id: 'innkeeper_mira',
    role: 'innkeeper',
    name: 'Innkeeper Mira',
    nameZh: '米拉老板娘',
    title: 'Hearth & Kettle Tavern Keeper',
    titleZh: '炉火酒馆老板娘',
    portraitPath: '/art/story/npc-innkeeper-mira.webp',
    accentHex: '#FB7185',
    serviceKind: 'inn',
    firstTalkGift: {
      kind: 'potion',
      amount: 1,
      label: '+1 Healing Potion',
      labelZh: '+1 回复药水',
    },
    dialogue: {
      greeting:
        'Pull up a stool by the kettle! One hot town meal lasts the whole next expedition—never brawl on an empty stomach.',
      greetingZh: '快到火炉边坐下！吃一顿热乎的镇上大餐能撑完整场远征——可别饿着肚子上战场。',
      rumor:
        'Bazaar spice traders smuggled fresh saffron into Sunspire Oasis; try the Fortune Dumplings if you plan to shake chests dry.',
      rumorZh: '沙海香料商刚给日尖绿洲运来鲜藏红花；若想把沿途宝箱摇个精光，一定要尝尝招财汤包。',
      lore: 'Every sanctuary inn hangs a brass lantern tuned to the old road beacons—when a town hearth burns bright, raiders keep their distance.',
      loreZh: '每座庇护所酒馆都悬着与古驿道灯塔共鸣的黄铜灯——只要炉火长明，劫匪就不敢逼近。',
    },
  },
  {
    id: 'smith_gorim',
    role: 'blacksmith',
    name: 'Master Gorim',
    nameZh: '戈林铁匠宗师',
    title: 'Guild Forge Master',
    titleZh: '公会锻炉宗师',
    portraitPath: '/art/story/npc-smith-gorim.webp',
    accentHex: '#F97316',
    serviceKind: 'armory',
    firstTalkGift: {
      kind: 'tonic',
      amount: 1,
      label: '+1 Titan Tonic',
      labelZh: '+1 巨神狂暴饮',
    },
    dialogue: {
      greeting:
        'Clang! Hand over that chipped steel—my anvil stocks every armory blade, siege maul, and pocket tonic you need.',
      greetingZh: '铛！把那把卷刃的旧剑递过来——我的铁砧备齐了各式神兵、攻城重锤与随身药剂。',
      rumor:
        'Clockwork Harbor salvagers dredged up heavy bronze pistons that pair wonderfully with high-STR cleavers and siege hammers.',
      rumorZh: '机枢锚港的打捞队捞起了一批重型青铜活塞，拿来配高力量巨剑与攻城锤再合适不过。',
      lore: 'Before Cinder Ignis lost his temper to a Crown shard, we apprenticed side by side at the Great Crucible. Knock some sense back into him.',
      loreZh: '在伊格尼斯被碎冠蛊惑之前，我俩曾在熔岩大锻炉同门学艺。替我敲醒那家伙的倔脑袋。',
    },
  },
  {
    id: 'mystic_lyra',
    role: 'mystic',
    name: 'Mystic Lyra',
    nameZh: '莱拉灵语者',
    title: 'Spirit Lantern Whisperer',
    titleZh: '星灯灵宠引路人',
    portraitPath: '/art/story/npc-mystic-lyra.webp',
    accentHex: '#A855F7',
    serviceKind: 'spirit_shrine',
    firstTalkGift: {
      kind: 'xp',
      amount: 80,
      label: '+80 XP Spirit Attunement',
      labelZh: '+80 经验灵灯共鸣',
    },
    dialogue: {
      greeting:
        'Listen softly—your Spirit Companions hum brighter inside sanctuary walls. Tend their bond and your elemental magic will bloom.',
      greetingZh: '静心聆听——你的灵宠伙伴在庇护镇内格外雀跃。悉心培养羁绊，元素魔法自会绽放。',
      rumor:
        'Beyond Sunspire Dunes lies a jade bamboo mirage where old spirit bells still echo; bring a swift weapon and steady leaps.',
      rumorZh: '日尖沙海彼端隐匿着翠竹幻境，古灵铃至今仍在回响——带上轻快武器与稳健轻功前往吧。',
      lore: 'Spirit companions were never mere pets; they are stray sparks shed when the first harmonious Crown was forged centuries ago.',
      loreZh: '灵宠伙伴从不只是宠物，而是数百年初铸和谐王冠时散落人间的星辉余烬。',
    },
  },
  {
    id: 'peddler_pip',
    role: 'peddler',
    name: 'Peddler Pip',
    nameZh: '皮普奇珍商',
    title: 'Traveling Curio Broker',
    titleZh: '行商奇珍百货主',
    portraitPath: '/art/story/npc-peddler-pip.webp',
    accentHex: '#06B6D4',
    serviceKind: 'curios',
    firstTalkGift: {
      kind: 'gold',
      amount: 55,
      label: '+55G Finder Fee',
      labelZh: '+55 金币见面礼',
    },
    dialogue: {
      greeting:
        'Psst! Genuine training tomes, mystery relics, and discount ration packs—fell right off a goblin caravan, honest!',
      greetingZh:
        '嘘！货真价实的修行秘典、神秘遗物与特惠补给包——全是从哥布林货车上捡来的，童叟无欺！',
      rumor:
        'Word on the docks is that the Obsidian Tribunal ahead runs on gilded decree chains—stock up on relics before crossing that bridge.',
      rumorZh: '码头都在传前方的黑曜律法庭布满鎏金锁链——过桥之前赶紧囤够遗物和补给吧。',
      lore: 'If a deal smells slightly cursed, that was the Chronicler at a Crossroads campfire—my wares only carry a modest merchant markup!',
      loreZh: '如果某笔交易闻着带诅咒味，那肯定是十字路口编年史官干的——我的货顶多加点良心差价！',
    },
  },
] as const;

export const PVE_NPC_BY_ID: Readonly<Record<PveNpcId, PveNpcDef>> = Object.fromEntries(
  PVE_NPC_CATALOG.map((npc) => [npc.id, npc]),
) as Record<PveNpcId, PveNpcDef>;

export function getPveNpcDef(id: PveNpcId): PveNpcDef {
  return PVE_NPC_BY_ID[id];
}

export interface LocalTownResidentDef {
  readonly id: LocalTownResidentId;
  readonly townId: PveTownId;
  readonly name: string;
  readonly nameZh: string;
  readonly role: string;
  readonly roleZh: string;
  readonly portraitPath: string;
  readonly accentHex: string;
  readonly barkCycle1: string;
  readonly barkCycle1Zh: string;
  readonly barkCycle2: string;
  readonly barkCycle2Zh: string;
}

export const LOCAL_TOWN_RESIDENT_DEFS: readonly LocalTownResidentDef[] = [
  {
    id: 'npc_oakhaven_maren',
    townId: 'town_oakhaven',
    name: 'Sluice-Keeper Maren',
    nameZh: '闸门老匠·马伦',
    role: 'River Sluice Engineer',
    roleZh: '东河水闸老工匠',
    portraitPath: '/art/story/npc-oakhaven-maren.webp',
    accentHex: '#64748B',
    barkCycle1: 'Funny how the dam burst right when the party started, eh?',
    barkCycle1Zh: '真巧，城堡刚开宴会，下游大坝就蓄满水了，哈？',
    barkCycle2: 'Kraggor begged the Keep to open the sluice. The castle answered with spears.',
    barkCycle2Zh: '克拉戈跪求堡垒开闸救村。高墙回给他的只有长矛。',
  },
  {
    id: 'npc_frosthearth_tova',
    townId: 'town_frosthearth',
    name: 'Relay-Scout Tova',
    nameZh: '雪风信鸽手·托娃',
    role: 'Retired Sky-Relay Trainer',
    roleZh: '退役苍穹信使教官',
    portraitPath: '/art/story/npc-frosthearth-tova.webp',
    accentHex: '#0284C7',
    barkCycle1: 'Fastest courier in the clouds, grounded by one bad memo.',
    barkCycle1Zh: '云端最快的信使，竟栽在一封破公文上。',
    barkCycle2:
      'Masked spark-kid, stop trembling—Aeris cut the bridge to block a poisoned dispatch!',
    barkCycle2Zh: '蒙面电光小子，别发抖了——艾瑞丝断桥是为了拦下害死信使的假急报！',
  },
  {
    id: 'npc_sunspire_nadir',
    townId: 'town_sunspire_oasis',
    name: 'Glassblower Nadir',
    nameZh: '沙晶吹匠·纳迪尔',
    role: 'Sand-Prism Artisan',
    roleZh: '绿洲沙晶棱镜匠',
    portraitPath: '/art/story/npc-sunspire-nadir.webp',
    accentHex: '#D97706',
    barkCycle1: 'Desert heat makes everyone see extra gold on the scale!',
    barkCycle1Zh: '大漠热浪太重，连秤上的金子都看着重影啦！',
    barkCycle2: 'Qasim broke our chains, then forged heavier ones. Take this lens into the bamboo.',
    barkCycle2Zh: '卡西姆砸断了奴隶枷锁，却铸了更重的秤。拿这块棱镜去竹林吧。',
  },
  {
    id: 'npc_undercity_bit',
    townId: 'town_cinder_undercity',
    name: 'Debugger Bit-04',
    nameZh: '残帧检修童·比特四号',
    role: '20-Tick Dry-Run Watcher',
    roleZh: '廿帧残影观测员',
    portraitPath: '/art/story/npc-undercity-bit.webp',
    accentHex: '#22D3EE',
    barkCycle1: "Don't blink! If I freeze for twenty frames, I'll forget my name!",
    barkCycle1Zh: '别眨眼！如果我卡住二十帧，就会忘掉自己的名字啦！',
    barkCycle2: "Nine kept the lantern burning for us. Please—tell the Crown we aren't bugs!",
    barkCycle2Zh: '九号一直替我们守着这盏灯。求你们——告诉圣冠，我们不是漏洞！',
  },
  {
    id: 'npc_harbor_brine',
    townId: 'town_brass_anchorage',
    name: 'Quartermaster Brine',
    nameZh: '锈锚舵手·布莱恩',
    role: 'Drydock Hull Warden',
    roleZh: '干船坞老舵手',
    portraitPath: '/art/story/npc-harbor-brine.webp',
    accentHex: '#0F766E',
    barkCycle1: 'Two ship names on one hull? Must be a typo from the paint boys!',
    barkCycle1Zh: '一条船身刻着俩船名？肯定是油漆工喝醉写串行啦！',
    barkCycle2:
      "This bow belongs to a drowning sea that ain't ours. Ignis wasn't stealing—he was evacuating!",
    barkCycle2Zh: '这船头来自另一片正在沉没的海。伊格尼斯不是走私——他在大撤离！',
  },
  {
    id: 'npc_cloister_vesper',
    townId: 'town_starlight_cloister',
    name: 'Apprentice Vespera',
    nameZh: '星灯墨徒·薇丝帕',
    role: 'Lantern-Road Ink Apprentice',
    roleZh: '星灯同盟灵墨学徒',
    portraitPath: '/art/story/npc-cloister-vesper.webp',
    accentHex: '#818CF8',
    barkCycle1: 'Rowan taught me to sketch stairs from wall-ink. Care to test your brush?',
    barkCycle1Zh: '罗文老师教我从墙面剥取灵墨画阶梯。要来试一笔吗？',
    barkCycle2: "The red ink on Vellum's edicts isn't Crown ink—let's cross it out together!",
    barkCycle2Zh: '维勒姆法令上的红墨根本不是圣冠灵墨——咱们一起亲手划掉它！',
  },
] as const;

export const LOCAL_TOWN_RESIDENT_BY_ID: Readonly<
  Record<LocalTownResidentId, LocalTownResidentDef>
> = Object.fromEntries(LOCAL_TOWN_RESIDENT_DEFS.map((npc) => [npc.id, npc])) as Record<
  LocalTownResidentId,
  LocalTownResidentDef
>;

export function getLocalTownResidentDef(id: LocalTownResidentId): LocalTownResidentDef {
  return LOCAL_TOWN_RESIDENT_BY_ID[id];
}
