import type { PveTownDef, PveTownId } from './townTypes.js';

export {
  PVE_CURIO_BY_ID,
  PVE_CURIO_CATALOG,
  PVE_TOWN_BUFF_BY_ID,
  PVE_TOWN_BUFF_CATALOG,
  getPveCurioOfferDef,
  getPveTownBuffDef,
} from './townServicesCatalog.js';

// ---------------------------------------------------------------------------
// 6 Sanctuary Town Hubs (One Per Parallel Realm)
// ---------------------------------------------------------------------------

export const PVE_TOWN_CATALOG: readonly PveTownDef[] = [
  {
    id: 'town_oakhaven',
    kingdomId: 'crownlands',
    name: 'Oakhaven Frontier',
    nameZh: '橡港边境镇',
    subtitle: 'Crownlands Sanctuary Hub',
    subtitleZh: '王冠领地庇护小镇',
    description:
      'A lantern-lit frontier timber town beneath Crownhold Keep where heroes dine, claim bounties, and reforge starter steel.',
    descriptionZh: '王冠堡垒脚下灯火通明的边境木镇，英雄们在此用餐整备、接取悬赏并重铸兵刃。',
    artPath: '/art/story/town-oakhaven.webp',
    accentHex: '#22C55E',
    npcIds: ['elder_rowan', 'warden_kael', 'innkeeper_mira', 'smith_gorim', 'peddler_pip'],
    availableBuffIds: ['hearth_stew', 'stormbrew_tea', 'fortune_dumplings'],
    availableCurioIds: ['curio_field_rations', 'curio_training_tome', 'curio_spirit_bond'],
    availableBountyIds: ['bounty_ironpaw_sweep', 'bounty_canopy_culling', 'bounty_prop_demolition'],
  },
  {
    id: 'town_frosthearth',
    kingdomId: 'highpeaks',
    name: 'Frosthearth Refuge',
    nameZh: '霜炉避风镇',
    subtitle: 'High Peaks Alpine Sanctuary',
    subtitleZh: '雪峰隘口炉火小镇',
    description:
      'A stone-walled mountain refuge warmed by roaring bronze braziers, sheltering scouts between Sky Citadel and Frostpeak.',
    descriptionZh: '青铜火盆熊熊燃烧的高山石镇，庇护着往返天空圣殿与霜峰冰川之间的远征斥候。',
    artPath: '/art/story/town-frosthearth.webp',
    accentHex: '#38BDF8',
    npcIds: ['warden_kael', 'innkeeper_mira', 'smith_gorim', 'mystic_lyra', 'peddler_pip'],
    availableBuffIds: ['hearth_stew', 'stormbrew_tea', 'ember_roast'],
    availableCurioIds: ['curio_field_rations', 'curio_titan_crate', 'curio_mystery_relic'],
    availableBountyIds: ['bounty_siege_breakers', 'bounty_glacier_elites', 'bounty_wayfarer_bond'],
  },
  {
    id: 'town_sunspire_oasis',
    kingdomId: 'sunspire',
    name: 'Sunspire Oasis',
    nameZh: '日尖绿洲镇',
    subtitle: 'Desert Caravan Sanctuary',
    subtitleZh: '沙海商队绿洲广场',
    description:
      'A turquoise fountain plaza ringed by silk merchant tents and palm lanterns along the Sunspire caravan road.',
    descriptionZh: '日尖商道上的碧泉绿洲广场，彩绸商帐与棕榈铜灯为穿越沙海的冒险者驱散暑气。',
    artPath: '/art/story/town-sunspire-oasis.webp',
    accentHex: '#F59E0B',
    npcIds: [
      'elder_rowan',
      'warden_kael',
      'innkeeper_mira',
      'smith_gorim',
      'mystic_lyra',
      'peddler_pip',
    ],
    availableBuffIds: ['hearth_stew', 'stormbrew_tea', 'ember_roast', 'fortune_dumplings'],
    availableCurioIds: [
      'curio_field_rations',
      'curio_training_tome',
      'curio_spirit_bond',
      'curio_mystery_relic',
    ],
    availableBountyIds: [
      'bounty_sunspire_caravan',
      'bounty_prop_demolition',
      'bounty_wayfarer_bond',
    ],
  },
  {
    id: 'town_cinder_undercity',
    kingdomId: 'ironcrypt',
    name: 'Crucible Undercity',
    nameZh: '熔炉下城·霓虹集',
    subtitle: 'Forge & Neon Vertical Sanctuary',
    subtitleZh: '熔炉运河与霓虹悬集枢纽',
    description:
      'A four-tier steam-and-neon sanctuary linking cooled magma canals below with glowing arcade gantries above.',
    descriptionZh: '下接岩浆冷却运河、上托霓虹悬架的四层立体圣驿，熔炉铁匠与推演技师在此共聚。',
    artPath: '/art/story/town-cinder-undercity.webp',
    accentHex: '#F97316',
    npcIds: [
      'elder_rowan',
      'warden_kael',
      'innkeeper_mira',
      'smith_gorim',
      'mystic_lyra',
      'peddler_pip',
    ],
    availableBuffIds: ['hearth_stew', 'stormbrew_tea', 'ember_roast', 'fortune_dumplings'],
    availableCurioIds: [
      'curio_field_rations',
      'curio_titan_crate',
      'curio_spirit_bond',
      'curio_mystery_relic',
    ],
    availableBountyIds: ['bounty_siege_breakers', 'bounty_prop_demolition', 'bounty_wayfarer_bond'],
  },
  {
    id: 'town_brass_anchorage',
    kingdomId: 'brassharbor',
    name: 'Brass Anchorage',
    nameZh: '黄铜锚港镇',
    subtitle: 'Clockwork Maritime Guildport',
    subtitleZh: '机枢海港公会广场',
    description:
      'A bustling clockwork harbor square beneath a turning brass astrolabe where elite gear and late-campaign contracts await.',
    descriptionZh: '巨大黄铜星盘下车水马龙的机枢海港广场，汇集终局神兵、奇珍秘典与高阶悬赏。',
    artPath: '/art/story/town-brass-anchorage.webp',
    accentHex: '#14B8A6',
    npcIds: [
      'elder_rowan',
      'warden_kael',
      'innkeeper_mira',
      'smith_gorim',
      'mystic_lyra',
      'peddler_pip',
    ],
    availableBuffIds: ['hearth_stew', 'stormbrew_tea', 'ember_roast', 'fortune_dumplings'],
    availableCurioIds: [
      'curio_field_rations',
      'curio_titan_crate',
      'curio_mystery_relic',
      'curio_wayfarer_charm',
    ],
    availableBountyIds: ['bounty_harbor_patrol', 'bounty_crypt_banish', 'bounty_obsidian_vanguard'],
  },
  {
    id: 'town_starlight_cloister',
    kingdomId: 'astralrealm',
    name: 'Starlight Cloister',
    nameZh: '星辉回廊圣驿',
    subtitle: 'Low-Gravity Astral Sanctuary',
    subtitleZh: '微低重力云端终局圣驿',
    description:
      'A floating obsidian-and-glass cloister suspended above Sunken Abyss under gentle 0.88x starlight gravity.',
    descriptionZh: '凌空悬浮于沉渊水雾与星穹石柱之间的黑曜琉璃圣驿，享有 0.88x 轻盈星辉低重力。',
    artPath: '/art/story/town-starlight-cloister.webp',
    accentHex: '#A855F7',
    npcIds: [
      'elder_rowan',
      'warden_kael',
      'innkeeper_mira',
      'smith_gorim',
      'mystic_lyra',
      'peddler_pip',
    ],
    availableBuffIds: ['hearth_stew', 'stormbrew_tea', 'ember_roast', 'fortune_dumplings'],
    availableCurioIds: [
      'curio_field_rations',
      'curio_titan_crate',
      'curio_mystery_relic',
      'curio_wayfarer_charm',
    ],
    availableBountyIds: ['bounty_harbor_patrol', 'bounty_crypt_banish', 'bounty_obsidian_vanguard'],
  },
] as const;

export const PVE_TOWN_BY_ID: Readonly<Record<PveTownId, PveTownDef>> = Object.fromEntries(
  PVE_TOWN_CATALOG.map((t) => [t.id, t]),
) as Record<PveTownId, PveTownDef>;

export function getPveTownDef(id: PveTownId): PveTownDef {
  return PVE_TOWN_BY_ID[id];
}
