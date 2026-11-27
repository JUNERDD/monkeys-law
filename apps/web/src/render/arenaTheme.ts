import { DEFAULT_MAP_ID, getMapCatalogEntry, normalizeMapId } from '@monkeys-law/shared';
import type { BlastZone, MapId, MapThemeStyle } from '@monkeys-law/shared';

export {
  ArenaAssetCache,
  PROPS_HAZARDS_ATLAS_CELL_SIZE,
  PROPS_HAZARDS_ATLAS_PATH,
  PROPS_HAZARDS_CELLS,
  VFX_ATLAS_CELLS,
  VFX_ATLAS_CELL_SIZE,
  VFX_ATLAS_PATH,
  arenaAssets,
  getImageDimensions,
} from './arenaAssets.js';
export type {
  ArenaAssetCacheOptions,
  FlashSurface,
  LedgeTileMaterial,
  LoadedImageRecord,
  PropsHazardsCellName,
  RenderImageSource,
  VfxAtlasCellName,
} from './arenaAssets.js';

export const CANVAS_INK = '#111C15';
export const CEL_INK = '#181412';
export const CEL_FG_INK = '#120F0E';
export const CEL_SHADOW_COLOR = 'rgba(16, 13, 10, 0.38)';
export const CANVAS_CARD_WHITE = '#F6F7F2';
export const CANVAS_VERMILION = '#D43B18';
export const CANVAS_VERMILION_BRIGHT = '#FF6E4A';
export const CANVAS_EMERALD = '#1F8A5B';
export const CANVAS_JADE = '#1FA38B';
export const CANVAS_MINT = '#5EE08D';
export const CANVAS_CYAN = '#00BBF9';
export const CANVAS_GOLD = '#F4C430';
export const CANVAS_TANGERINE = '#FF853D';

export const CANVAS_FONT_NAMEPLATE =
  '700 13px "Plus Jakarta Sans", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
export const CANVAS_FONT_FLOAT =
  '800 20px "Bricolage Grotesque", "Plus Jakarta Sans", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
export const CANVAS_FONT_BADGE =
  '800 12px "Bricolage Grotesque", "Plus Jakarta Sans", system-ui, sans-serif';

export interface MapVisualTheme {
  readonly id: MapId;
  readonly themeStyle: MapThemeStyle;
  readonly artPath: string;
  readonly skyStops: readonly [string, string, string];
  readonly backdropScrim: string;
  readonly vignetteEdge: string;
  readonly moteColors: readonly [string, string];
  readonly solidTopRim: string;
  readonly solidTopHighlight: string;
  readonly solidBodyStops: readonly [string, string];
  readonly solidUnderside: string;
  readonly solidLedgeGlow: string;
  readonly passthroughDeck: string;
  readonly passthroughLip: string;
  readonly movingBody: string;
  readonly movingGlow: string;
  readonly conveyorDeck: string;
  readonly conveyorArrow: string;
  readonly crumblingDeck: string;
  readonly springCap: string;
  readonly bumperRing: string;
  readonly isDarkBackdrop: boolean;
}

function makeMapTheme(
  id: MapId,
  palette: Omit<MapVisualTheme, 'id' | 'themeStyle' | 'artPath'>,
): MapVisualTheme {
  const entry = getMapCatalogEntry(id);
  return {
    id,
    themeStyle: entry.themeStyle,
    artPath: entry.artPath,
    ...palette,
  };
}

export const MAP_VISUAL_THEMES: Readonly<Record<MapId, MapVisualTheme>> = {
  crownhold_keep: makeMapTheme('crownhold_keep', {
    skyStops: ['#8FA39E', '#B5BEA8', '#D8CEB4'],
    backdropScrim: 'rgba(235, 224, 200, 0.22)',
    vignetteEdge: 'rgba(24, 20, 18, 0.34)',
    moteColors: ['#F4E8C8', '#A5B88E'],
    solidTopRim: '#567347',
    solidTopHighlight: '#73945E',
    solidBodyStops: ['#C9A77D', '#A3825B'],
    solidUnderside: '#7E6142',
    solidLedgeGlow: '#D4B06A',
    passthroughDeck: '#8A6845',
    passthroughLip: '#684B2F',
    movingBody: '#D6CCBC',
    movingGlow: '#7BA8B8',
    conveyorDeck: '#4A4E57',
    conveyorArrow: '#D9AE4E',
    crumblingDeck: '#96826A',
    springCap: '#C84B37',
    bumperRing: '#D99436',
    isDarkBackdrop: false,
  }),
  sky_citadel: makeMapTheme('sky_citadel', {
    skyStops: ['#6B8AA3', '#96B2C4', '#D2DEE3'],
    backdropScrim: 'rgba(226, 234, 238, 0.2)',
    vignetteEdge: 'rgba(26, 32, 42, 0.34)',
    moteColors: ['#E6F0F5', '#A9CDBF'],
    solidTopRim: '#5E8A72',
    solidTopHighlight: '#83B096',
    solidBodyStops: ['#CFC9BE', '#A49D91'],
    solidUnderside: '#797268',
    solidLedgeGlow: '#82B4C9',
    passthroughDeck: '#9E8568',
    passthroughLip: '#786048',
    movingBody: '#DCD7CE',
    movingGlow: '#74B2C9',
    conveyorDeck: '#444E5C',
    conveyorArrow: '#82B9CC',
    crumblingDeck: '#9B948A',
    springCap: '#4E9EB2',
    bumperRing: '#76ACC2',
    isDarkBackdrop: false,
  }),
  magma_foundry: makeMapTheme('magma_foundry', {
    skyStops: ['#38221B', '#5C3422', '#7D4527'],
    backdropScrim: 'rgba(42, 24, 18, 0.24)',
    vignetteEdge: 'rgba(18, 12, 10, 0.48)',
    moteColors: ['#E88A45', '#F0C66B'],
    solidTopRim: '#8C5335',
    solidTopHighlight: '#B8724B',
    solidBodyStops: ['#555059', '#3C3840'],
    solidUnderside: '#28252C',
    solidLedgeGlow: '#D97B38',
    passthroughDeck: '#695344',
    passthroughLip: '#4B3A2E',
    movingBody: '#6E5042',
    movingGlow: '#D98C3E',
    conveyorDeck: '#3A3840',
    conveyorArrow: '#DF883B',
    crumblingDeck: '#5A4D48',
    springCap: '#D45F2D',
    bumperRing: '#DE9F3A',
    isDarkBackdrop: true,
  }),
  neon_arcade: makeMapTheme('neon_arcade', {
    skyStops: ['#282438', '#3B3452', '#524464'],
    backdropScrim: 'rgba(34, 28, 48, 0.24)',
    vignetteEdge: 'rgba(16, 13, 24, 0.48)',
    moteColors: ['#7BBEC9', '#C98BB8'],
    solidTopRim: '#4E8291',
    solidTopHighlight: '#76ADBC',
    solidBodyStops: ['#544E6B', '#3B364F'],
    solidUnderside: '#272336',
    solidLedgeGlow: '#B87EA8',
    passthroughDeck: '#635378',
    passthroughLip: '#473A59',
    movingBody: '#484263',
    movingGlow: '#6EB5C4',
    conveyorDeck: '#383B4A',
    conveyorArrow: '#6FB8C7',
    crumblingDeck: '#5D5578',
    springCap: '#C25B84',
    bumperRing: '#B074B8',
    isDarkBackdrop: true,
  }),
  emerald_canopy: makeMapTheme('emerald_canopy', {
    skyStops: ['#3A4F44', '#566E5E', '#839982'],
    backdropScrim: 'rgba(38, 48, 38, 0.2)',
    vignetteEdge: 'rgba(18, 24, 18, 0.42)',
    moteColors: ['#B6CFA4', '#E6D693'],
    solidTopRim: '#4A6E44',
    solidTopHighlight: '#6C945F',
    solidBodyStops: ['#8F7254', '#69513A'],
    solidUnderside: '#4A3828',
    solidLedgeGlow: '#95B567',
    passthroughDeck: '#856241',
    passthroughLip: '#61452C',
    movingBody: '#526E58',
    movingGlow: '#78A883',
    conveyorDeck: '#3C4E41',
    conveyorArrow: '#9BB86E',
    crumblingDeck: '#7B634B',
    springCap: '#C45147',
    bumperRing: '#5C9166',
    isDarkBackdrop: true,
  }),
  frostpeak_glacier: makeMapTheme('frostpeak_glacier', {
    skyStops: ['#4A5C6B', '#697D8C', '#A9BCC7'],
    backdropScrim: 'rgba(210, 224, 232, 0.18)',
    vignetteEdge: 'rgba(22, 30, 38, 0.38)',
    moteColors: ['#E8F2F7', '#B4CDD9'],
    solidTopRim: '#C7DCE6',
    solidTopHighlight: '#E6F2F7',
    solidBodyStops: ['#8AA8BA', '#617F94'],
    solidUnderside: '#445C6E',
    solidLedgeGlow: '#9BC8DB',
    passthroughDeck: '#856A51',
    passthroughLip: '#614B38',
    movingBody: '#C4D7E0',
    movingGlow: '#76AEC7',
    conveyorDeck: '#435866',
    conveyorArrow: '#B8D8E6',
    crumblingDeck: '#7493A6',
    springCap: '#599BB5',
    bumperRing: '#82B5CA',
    isDarkBackdrop: false,
  }),
  sunken_abyss: makeMapTheme('sunken_abyss', {
    skyStops: ['#243742', '#354E5C', '#4B6975'],
    backdropScrim: 'rgba(24, 38, 46, 0.22)',
    vignetteEdge: 'rgba(14, 22, 28, 0.48)',
    moteColors: ['#7BB3AC', '#A6CFD4'],
    solidTopRim: '#4A827A',
    solidTopHighlight: '#73ABA1',
    solidBodyStops: ['#9C8A71', '#736450'],
    solidUnderside: '#4A433A',
    solidLedgeGlow: '#6FAEB0',
    passthroughDeck: '#6E5B48',
    passthroughLip: '#4F4032',
    movingBody: '#486A73',
    movingGlow: '#6FAEB0',
    conveyorDeck: '#324852',
    conveyorArrow: '#78B8BA',
    crumblingDeck: '#7D6E5C',
    springCap: '#4E949E',
    bumperRing: '#C26C73',
    isDarkBackdrop: true,
  }),
  astral_colosseum: makeMapTheme('astral_colosseum', {
    skyStops: ['#342B42', '#473B59', '#615175'],
    backdropScrim: 'rgba(38, 30, 52, 0.22)',
    vignetteEdge: 'rgba(18, 14, 26, 0.48)',
    moteColors: ['#E6D28C', '#B6A3D4'],
    solidTopRim: '#B89548',
    solidTopHighlight: '#DEC073',
    solidBodyStops: ['#A8A1B2', '#7A728A'],
    solidUnderside: '#504961',
    solidLedgeGlow: '#D9BC6C',
    passthroughDeck: '#6A5B7A',
    passthroughLip: '#4D415C',
    movingBody: '#635A80',
    movingGlow: '#CCA85A',
    conveyorDeck: '#3F3A52',
    conveyorArrow: '#D9B862',
    crumblingDeck: '#756C8C',
    springCap: '#C9963E',
    bumperRing: '#9A78BA',
    isDarkBackdrop: true,
  }),
};

export function resolveMapTheme(mapId?: MapId | string): MapVisualTheme {
  const canonical = normalizeMapId(mapId ?? DEFAULT_MAP_ID);
  return MAP_VISUAL_THEMES[canonical] ?? MAP_VISUAL_THEMES.crownhold_keep;
}

export function distanceToBlastZone(x: number, y: number, bz: BlastZone): number {
  return Math.min(x - bz.left, bz.right - x, y - bz.top, bz.bottom - y);
}

export function isOutsideBlastZone(x: number, y: number, bz: BlastZone): boolean {
  return x < bz.left || x > bz.right || y < bz.top || y > bz.bottom;
}
