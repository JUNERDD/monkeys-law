import { getMapCatalogEntry } from '@monkeys-law/shared';
import type { MapId } from '@monkeys-law/shared';
import type { MapVisualTheme } from './arenaTheme.js';

type ExpansionMapId =
  | 'sunspire_bazaar'
  | 'clockwork_harbor'
  | 'whispering_bamboo'
  | 'obsidian_throne';

function makeExpansionMapTheme(
  id: ExpansionMapId,
  palette: Omit<MapVisualTheme, 'id' | 'themeStyle' | 'artPath'>,
): MapVisualTheme {
  const entry = getMapCatalogEntry(id as MapId);
  return {
    id,
    themeStyle: entry.themeStyle,
    artPath: entry.artPath,
    ...palette,
  };
}

export const EXPANSION_MAP_VISUAL_THEMES: Readonly<Record<ExpansionMapId, MapVisualTheme>> = {
  sunspire_bazaar: makeExpansionMapTheme('sunspire_bazaar', {
    skyStops: ['#7B6C7D', '#C48A64', '#E5BC86'],
    backdropScrim: 'rgba(240, 214, 178, 0.2)',
    vignetteEdge: 'rgba(34, 22, 14, 0.36)',
    moteColors: ['#F6DF9F', '#5CB8B2'],
    solidTopRim: '#C99852',
    solidTopHighlight: '#E3B974',
    solidBodyStops: ['#C49B6B', '#9A7248'],
    solidUnderside: '#6E4F30',
    solidLedgeGlow: '#4BA39E',
    passthroughDeck: '#966544',
    passthroughLip: '#6E462C',
    movingBody: '#D4B892',
    movingGlow: '#4EA8A2',
    conveyorDeck: '#5A4A3E',
    conveyorArrow: '#E3B354',
    crumblingDeck: '#A68763',
    springCap: '#D48A3B',
    bumperRing: '#49A39E',
    isDarkBackdrop: false,
  }),
  clockwork_harbor: makeExpansionMapTheme('clockwork_harbor', {
    skyStops: ['#283645', '#425566', '#697D8A'],
    backdropScrim: 'rgba(26, 36, 48, 0.24)',
    vignetteEdge: 'rgba(14, 20, 28, 0.46)',
    moteColors: ['#E0B263', '#8BB5C4'],
    solidTopRim: '#A87D3E',
    solidTopHighlight: '#CFA35E',
    solidBodyStops: ['#5A6673', '#3E4854'],
    solidUnderside: '#293038',
    solidLedgeGlow: '#D49E48',
    passthroughDeck: '#6E5A46',
    passthroughLip: '#4D3D2E',
    movingBody: '#7D6849',
    movingGlow: '#D9A14A',
    conveyorDeck: '#3B444F',
    conveyorArrow: '#DFAA4E',
    crumblingDeck: '#616B75',
    springCap: '#C97B32',
    bumperRing: '#6FA3B8',
    isDarkBackdrop: true,
  }),
  whispering_bamboo: makeExpansionMapTheme('whispering_bamboo', {
    skyStops: ['#54736A', '#7A998E', '#B6C9BC'],
    backdropScrim: 'rgba(218, 232, 222, 0.2)',
    vignetteEdge: 'rgba(20, 30, 26, 0.36)',
    moteColors: ['#CFE0C5', '#F0C673'],
    solidTopRim: '#588264',
    solidTopHighlight: '#7DA888',
    solidBodyStops: ['#8C968A', '#687368'],
    solidUnderside: '#485248',
    solidLedgeGlow: '#E6B255',
    passthroughDeck: '#7B9462',
    passthroughLip: '#566E43',
    movingBody: '#A8B8A2',
    movingGlow: '#E6B75C',
    conveyorDeck: '#4A5E52',
    conveyorArrow: '#E6BD65',
    crumblingDeck: '#7B8576',
    springCap: '#6FA66E',
    bumperRing: '#E0A84C',
    isDarkBackdrop: false,
  }),
  obsidian_throne: makeExpansionMapTheme('obsidian_throne', {
    skyStops: ['#1C1726', '#2D243D', '#433559'],
    backdropScrim: 'rgba(22, 18, 32, 0.26)',
    vignetteEdge: 'rgba(10, 8, 16, 0.52)',
    moteColors: ['#E6C46A', '#9E7EC9'],
    solidTopRim: '#C49E45',
    solidTopHighlight: '#E6C56E',
    solidBodyStops: ['#3E3A47', '#292630'],
    solidUnderside: '#1A1820',
    solidLedgeGlow: '#D9B152',
    passthroughDeck: '#4A4357',
    passthroughLip: '#312B3B',
    movingBody: '#544B63',
    movingGlow: '#DEC06A',
    conveyorDeck: '#2F2C38',
    conveyorArrow: '#E0BC5E',
    crumblingDeck: '#4B4554',
    springCap: '#CCA042',
    bumperRing: '#9A78C9',
    isDarkBackdrop: true,
  }),
};
