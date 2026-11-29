import type { MapThemeStyle } from '@monkeys-law/shared';
import {
  BIOME_ASTRAL,
  BIOME_CITADEL,
  BIOME_GAUNTLET,
  resolveExpansionBeltBiome,
} from './beltBiomePalettesExpansion.js';
import {
  createOffscreen2d,
  drawInkCrossHatch,
  fillStrokeClosed,
  hashUnit,
  quantizeBeltBakeScale,
  releaseOffscreenSurface,
  type Offscreen2dSurface,
} from './beltCanvasUtils.js';

export {
  createOffscreen2d,
  drawInkCrossHatch,
  fillStrokeClosed,
  hashUnit,
  quantizeBeltBakeScale,
  releaseOffscreenSurface,
  type Offscreen2dSurface,
};

export type BeltBiomeId =
  | 'ramparts'
  | 'river'
  | 'canopy'
  | 'glacier'
  | 'foundry'
  | 'arcade'
  | 'abyss'
  | 'citadel'
  | 'sunspire'
  | 'bamboo'
  | 'harbor'
  | 'obsidian';

export type BeltLandmarkKind =
  | 'brazier'
  | 'lantern_post'
  | 'spore_shroom'
  | 'frost_obelisk'
  | 'forge_cauldron'
  | 'holo_pylon'
  | 'abyss_lantern'
  | 'astral_brazier'
  | 'bazaar_brazier'
  | 'shrine_lantern'
  | 'harbor_beacon'
  | 'decree_obelisk';

export interface BeltBiomeSpec {
  readonly id: BeltBiomeId;
  readonly variant: string;
  readonly landmarkKind: BeltLandmarkKind;
  readonly isSnowy: boolean;
  readonly isNight: boolean;
  readonly sky: readonly [string, string, string];
  readonly cloud: readonly [string, string];
  readonly celestial: readonly [string, string];
  readonly farInk: string;
  readonly farHill: readonly [string, string];
  readonly wall: readonly [string, string, string];
  readonly accent: readonly [string, string];
  readonly wood: readonly [string, string];
  readonly ground: readonly [string, string];
  readonly curb: readonly [string, string];
  readonly patch: readonly [string, string];
  readonly tuft: readonly [string, string];
  readonly pebble: readonly [string, string];
  readonly fg: readonly [string, string];
  readonly flame: readonly [string, string];
}

const BIOME_RAMPARTS: BeltBiomeSpec = {
  id: 'ramparts',
  variant: 'ramparts',
  landmarkKind: 'brazier',
  isSnowy: false,
  isNight: false,
  sky: ['#7799AD', '#B6C8C8', '#E4D4B3'],
  cloud: ['#F1E5C9', '#CED2C4'],
  celestial: ['#F7E8BC', '#E7CE96'],
  farInk: 'rgba(66, 80, 84, 0.34)',
  farHill: ['#819795', '#ADB9AD'],
  wall: ['#BBA98E', '#798380', '#DBCAA8'],
  accent: ['#8F4842', '#D3AE68'],
  wood: ['#76644F', '#534A40'],
  ground: ['#A49A84', '#918C7D'],
  curb: ['#B1A995', '#757A73'],
  patch: ['#BBA98C', '#7E8580'],
  tuft: ['#7C8C72', '#566E61'],
  pebble: ['#A69F8C', '#777C72'],
  fg: ['#393E40', '#666D69'],
  flame: ['#F27422', '#FFD65A'],
};

const BIOME_SIEGE: BeltBiomeSpec = {
  ...BIOME_RAMPARTS,
  variant: 'siege',
  farInk: 'rgba(34, 32, 26, 0.44)',
  wood: ['#63513E', '#48392B'],
  patch: ['#5F6E56', '#485642'],
  tuft: ['#5E7550', '#3C4E37'],
  pebble: ['#72776B', '#52584E'],
  fg: ['#2A3326', '#3B4835'],
  sky: ['#5C4B48', '#7D6052', '#A67E5E'],
  cloud: ['#B59680', '#8F7062'],
  celestial: ['#F5C484', '#CC7A44'],
  farHill: ['#4C3F3B', '#614F47'],
  wall: ['#6F685E', '#544E46', '#8C8478'],
  accent: ['#993A2F', '#C28A40'],
  ground: ['#545747', '#474A3C'],
  curb: ['#6D695E', '#4E4A42'],
};

const BIOME_RIVER: BeltBiomeSpec = {
  id: 'river',
  variant: 'river',
  landmarkKind: 'lantern_post',
  isSnowy: false,
  isNight: false,
  sky: ['#63869C', '#89AAB8', '#BDCEC8'],
  cloud: ['#E2ECEB', '#B9CDD0'],
  celestial: ['#FAF3D7', '#DFCFA0'],
  farInk: 'rgba(30, 44, 52, 0.42)',
  farHill: ['#4D6A6E', '#628282'],
  wall: ['#7B8178', '#5E645E', '#7AA8B8'],
  accent: ['#A5D0DB', '#D4E6EA'],
  wood: ['#69523B', '#4C3A28'],
  ground: ['#5A6656', '#4D584A'],
  curb: ['#787E74', '#585E56'],
  patch: ['#677360', '#4D5A52'],
  tuft: ['#597A58', '#3B543D'],
  pebble: ['#7A847D', '#58615C'],
  fg: ['#27362E', '#3A4E43'],
  flame: ['#F2A538', '#FFF0A6'],
};

const BIOME_CANOPY: BeltBiomeSpec = {
  id: 'canopy',
  variant: 'canopy',
  landmarkKind: 'spore_shroom',
  isSnowy: false,
  isNight: false,
  sky: ['#435B4E', '#5E7866', '#879B84'],
  cloud: ['#B8C9B0', '#92A88D'],
  celestial: ['#EEF0BE', '#B8CC87'],
  farInk: 'rgba(22, 34, 24, 0.44)',
  farHill: ['#374D3E', '#49634F'],
  wall: ['#4B6148', '#374A37', '#6C875F'],
  accent: ['#7FA362', '#B5C97B'],
  wood: ['#5A4737', '#3E3024'],
  ground: ['#495C46', '#3F503D'],
  curb: ['#5F6C58', '#445040'],
  patch: ['#566950', '#40523F'],
  tuft: ['#5E7C52', '#3A5236'],
  pebble: ['#687464', '#4B5549'],
  fg: ['#222E22', '#344634'],
  flame: ['#7AD98A', '#D9FFBA'],
};

const BIOME_GLACIER: BeltBiomeSpec = {
  id: 'glacier',
  variant: 'glacier',
  landmarkKind: 'frost_obelisk',
  isSnowy: true,
  isNight: false,
  sky: ['#4D657A', '#6E889B', '#A3B8C4'],
  cloud: ['#DCE8EE', '#B5C9D4'],
  celestial: ['#F0F8FC', '#A6D1E6'],
  farInk: 'rgba(28, 42, 56, 0.44)',
  farHill: ['#455A6B', '#5D7485'],
  wall: ['#6C8191', '#506373', '#A6C2D1'],
  accent: ['#BBD7E6', '#DCECF5'],
  wood: ['#524844', '#393230'],
  ground: ['#596B78', '#4D5E6B'],
  curb: ['#849AA8', '#5E7280'],
  patch: ['#697C8A', '#4D5E6C'],
  tuft: ['#88A3B3', '#5A7180'],
  pebble: ['#8497A3', '#566875'],
  fg: ['#212C36', '#334352'],
  flame: ['#62C6E8', '#D9F7FF'],
};

const BIOME_FOUNDRY: BeltBiomeSpec = {
  id: 'foundry',
  variant: 'foundry',
  landmarkKind: 'forge_cauldron',
  isSnowy: false,
  isNight: true,
  sky: ['#3E2319', '#5A3220', '#754126'],
  cloud: ['#694235', '#4E3129'],
  celestial: ['#E08438', '#9E461F'],
  farInk: 'rgba(24, 14, 12, 0.5)',
  farHill: ['#311E1A', '#472B23'],
  wall: ['#423F4A', '#2F2C36', '#595563'],
  accent: ['#D96426', '#F5B53B'],
  wood: ['#594336', '#3D2E25'],
  ground: ['#434652', '#393C47'],
  curb: ['#585A66', '#3B3D47'],
  patch: ['#4D505E', '#5E4235'],
  tuft: ['#594E52', '#3B3740'],
  pebble: ['#5E616E', '#3A3D47'],
  fg: ['#22252C', '#343844'],
  flame: ['#FF6A1A', '#FFC83D'],
};

const BIOME_ARCADE: BeltBiomeSpec = {
  id: 'arcade',
  variant: 'arcade',
  landmarkKind: 'holo_pylon',
  isSnowy: false,
  isNight: true,
  sky: ['#232036', '#322C4A', '#463C61'],
  cloud: ['#494066', '#383052'],
  celestial: ['#D8CEE8', '#7C6FA8'],
  farInk: 'rgba(18, 15, 28, 0.5)',
  farHill: ['#28243D', '#383254'],
  wall: ['#3F3A59', '#2E2A42', '#575078'],
  accent: ['#5BB8CC', '#C76EA8'],
  wood: ['#4A405C', '#342C42'],
  ground: ['#3A374F', '#312E45'],
  curb: ['#524E6E', '#39354F'],
  patch: ['#45415E', '#34314A'],
  tuft: ['#4D7F8C', '#365863'],
  pebble: ['#595575', '#3B3852'],
  fg: ['#1D1B2B', '#2E2B42'],
  flame: ['#59D6E8', '#F2A2D6'],
};

const BIOME_ABYSS: BeltBiomeSpec = {
  id: 'abyss',
  variant: 'abyss',
  landmarkKind: 'abyss_lantern',
  isSnowy: false,
  isNight: true,
  sky: ['#1F3440', '#2E4A59', '#416573'],
  cloud: ['#4A7180', '#355563'],
  celestial: ['#8AD4CF', '#4F9499'],
  farInk: 'rgba(14, 24, 30, 0.48)',
  farHill: ['#213742', '#2E4B57'],
  wall: ['#4B6269', '#354950', '#69858A'],
  accent: ['#5BB5A8', '#B86E78'],
  wood: ['#4A4B44', '#343632'],
  ground: ['#3D5057', '#34454C'],
  curb: ['#596E73', '#3D4F54'],
  patch: ['#485D63', '#364950'],
  tuft: ['#4D8078', '#335954'],
  pebble: ['#62757A', '#415257'],
  fg: ['#1A262B', '#2A3B42'],
  flame: ['#5CE0CE', '#CFFAF4'],
};

const BIOME_CRYPT: BeltBiomeSpec = {
  ...BIOME_ABYSS,
  variant: 'crypt',
  sky: ['#262336', '#36324A', '#49445E'],
  cloud: ['#56506E', '#3E3952'],
  celestial: ['#DFDCED', '#8D86B0'],
  farHill: ['#2A273B', '#3A364F'],
  wall: ['#4F4B5E', '#393647', '#6E6980'],
  accent: ['#78B09E', '#9C82C4'],
  ground: ['#42404F', '#373542'],
  curb: ['#5C596B', '#413E4D'],
  patch: ['#4C4959', '#393747'],
  tuft: ['#597069', '#3C4D48'],
  flame: ['#7AE0B8', '#D9FFE8'],
};

const CORE_BIOME_BY_KEY: Readonly<Record<string, BeltBiomeSpec>> = {
  siege: BIOME_SIEGE,
  river: BIOME_RIVER,
  canopy: BIOME_CANOPY,
  wilds: BIOME_CANOPY,
  glacier: BIOME_GLACIER,
  highpeaks: BIOME_GLACIER,
  foundry: BIOME_FOUNDRY,
  arcade: BIOME_ARCADE,
  crypt: BIOME_CRYPT,
  abyss: BIOME_ABYSS,
  gauntlet: BIOME_GAUNTLET,
  astral: BIOME_ASTRAL,
  citadel: BIOME_CITADEL,
  keep: BIOME_RAMPARTS,
  ramparts: BIOME_RAMPARTS,
};

const CORE_BIOME_BY_STYLE: Readonly<Record<MapThemeStyle, BeltBiomeSpec>> = {
  keep: BIOME_RAMPARTS,
  citadel: BIOME_CITADEL,
  foundry: BIOME_FOUNDRY,
  arcade: BIOME_ARCADE,
  canopy: BIOME_CANOPY,
  glacier: BIOME_GLACIER,
  abyss: BIOME_ABYSS,
  astral: BIOME_ASTRAL,
};

export function resolveBeltBiome(themeStyle: MapThemeStyle, biomeTheme?: string): BeltBiomeSpec {
  const key = (biomeTheme ?? '').toLowerCase();
  const expansion = resolveExpansionBeltBiome(key);
  if (expansion) return expansion;
  return CORE_BIOME_BY_KEY[key] ?? CORE_BIOME_BY_STYLE[themeStyle] ?? BIOME_RAMPARTS;
}
