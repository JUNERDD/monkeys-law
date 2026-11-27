import type { MapThemeStyle } from '@monkeys-law/shared';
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
  | 'citadel';

export type BeltLandmarkKind =
  | 'brazier'
  | 'lantern_post'
  | 'spore_shroom'
  | 'frost_obelisk'
  | 'forge_cauldron'
  | 'holo_pylon'
  | 'abyss_lantern'
  | 'astral_brazier';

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
  sky: ['#73857A', '#97A38C', '#C4BE9E'],
  cloud: ['#DCE0CE', '#B8BFA8'],
  celestial: ['#F7ECCB', '#D9C589'],
  farInk: 'rgba(34, 32, 26, 0.44)',
  farHill: ['#576152', '#6C7561'],
  wall: ['#7A806E', '#5E6454', '#989C8B'],
  accent: ['#8F463B', '#B89B5E'],
  wood: ['#63513E', '#48392B'],
  ground: ['#52614B', '#465440'],
  curb: ['#767A6B', '#54594D'],
  patch: ['#5F6E56', '#485642'],
  tuft: ['#5E7550', '#3C4E37'],
  pebble: ['#72776B', '#52584E'],
  fg: ['#2A3326', '#3B4835'],
  flame: ['#F27422', '#FFD65A'],
};

const BIOME_SIEGE: BeltBiomeSpec = {
  ...BIOME_RAMPARTS,
  variant: 'siege',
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

const BIOME_CITADEL: BeltBiomeSpec = {
  id: 'citadel',
  variant: 'citadel',
  landmarkKind: 'astral_brazier',
  isSnowy: false,
  isNight: false,
  sky: ['#5D7F9C', '#83A3BA', '#B8CAD4'],
  cloud: ['#E6EEF2', '#C2D2DB'],
  celestial: ['#FBF2D4', '#D9BE77'],
  farInk: 'rgba(28, 36, 48, 0.42)',
  farHill: ['#52697D', '#6A8396'],
  wall: ['#9C988E', '#78746B', '#BDB9AE'],
  accent: ['#C9A457', '#7EB5C7'],
  wood: ['#6E5E4E', '#504338'],
  ground: ['#686E6B', '#5A605E'],
  curb: ['#8F8B82', '#69665E'],
  patch: ['#757B77', '#5C6360'],
  tuft: ['#60826D', '#435E4E'],
  pebble: ['#878A85', '#616661'],
  fg: ['#2B3338', '#3F4A52'],
  flame: ['#F0B848', '#FFF3BD'],
};

const BIOME_ASTRAL: BeltBiomeSpec = {
  ...BIOME_CITADEL,
  variant: 'astral',
  isNight: true,
  sky: ['#282138', '#3A3052', '#50426E'],
  cloud: ['#5C4D7A', '#42365C'],
  celestial: ['#F5DF98', '#AD8EE0'],
  farInk: 'rgba(18, 14, 28, 0.48)',
  farHill: ['#2C2440', '#3F3459'],
  wall: ['#554E6B', '#3E3952', '#7A7094'],
  accent: ['#CCA552', '#9D80D9'],
  ground: ['#423D54', '#373347'],
  curb: ['#635C7A', '#464159'],
  patch: ['#4D4861', '#3A354A'],
  tuft: ['#625A80', '#413B57'],
  pebble: ['#6B6482', '#49445C'],
  fg: ['#201C2E', '#322C47'],
  flame: ['#A97AE8', '#F2E3FF'],
};

const BIOME_GAUNTLET: BeltBiomeSpec = {
  ...BIOME_ASTRAL,
  variant: 'gauntlet',
  sky: ['#332436', '#4A3248', '#664358'],
  celestial: ['#F5C982', '#C76D8A'],
  farHill: ['#382638', '#4F364C'],
  wall: ['#5C4E5E', '#433847', '#826F85'],
  accent: ['#D9994A', '#B86A9C'],
  flame: ['#E88A48', '#FFE49E'],
};

export function resolveBeltBiome(themeStyle: MapThemeStyle, biomeTheme?: string): BeltBiomeSpec {
  const key = (biomeTheme ?? '').toLowerCase();
  if (key === 'siege') return BIOME_SIEGE;
  if (key === 'river') return BIOME_RIVER;
  if (key === 'canopy' || key === 'wilds') return BIOME_CANOPY;
  if (key === 'glacier' || key === 'highpeaks') return BIOME_GLACIER;
  if (key === 'foundry') return BIOME_FOUNDRY;
  if (key === 'arcade') return BIOME_ARCADE;
  if (key === 'crypt') return BIOME_CRYPT;
  if (key === 'abyss') return BIOME_ABYSS;
  if (key === 'gauntlet') return BIOME_GAUNTLET;
  if (key === 'astral') return BIOME_ASTRAL;
  if (key === 'citadel') return BIOME_CITADEL;
  if (key === 'keep' || key === 'ramparts') return BIOME_RAMPARTS;

  switch (themeStyle) {
    case 'foundry':
      return BIOME_FOUNDRY;
    case 'arcade':
      return BIOME_ARCADE;
    case 'glacier':
      return BIOME_GLACIER;
    case 'canopy':
      return BIOME_CANOPY;
    case 'abyss':
      return BIOME_ABYSS;
    case 'astral':
      return BIOME_ASTRAL;
    case 'citadel':
      return BIOME_CITADEL;
    default:
      return BIOME_RAMPARTS;
  }
}
