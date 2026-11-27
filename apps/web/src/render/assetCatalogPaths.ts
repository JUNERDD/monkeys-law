import {
  ARENA_EVENT_CATALOG,
  ENEMY_ARCHETYPE_CATALOG,
  FIGHTER_CATALOG,
  MAP_CATALOG,
  WEAPON_CATALOG,
} from '@monkeys-law/shared';
import type {
  ArenaEventKind,
  EnemyArchetypeId,
  FighterId,
  MapId,
  MapPickupKind,
  MapThemeStyle,
  PlatformMaterial,
} from '@monkeys-law/shared';

export type RoadTileBiome = 'ramparts' | 'wilds' | 'foundry' | 'citadel';
export type LedgeTileMaterial = 'stone' | 'wood' | 'metal' | 'ice' | 'crystal' | 'cloud';

export const STAGE_PATH_BY_ID = new Map<MapId, string>(MAP_CATALOG.map((m) => [m.id, m.artPath]));

export const STAGE_PARALLAX_BY_ID: Readonly<Record<MapId, string>> = {
  crownhold_keep: '/art/stages/parallax-ramparts.png',
  emerald_canopy: '/art/stages/parallax-wilds.png',
  frostpeak_glacier: '/art/stages/parallax-wilds.png',
  magma_foundry: '/art/stages/parallax-foundry.png',
  neon_arcade: '/art/stages/parallax-foundry.png',
  sky_citadel: '/art/stages/parallax-citadel.png',
  sunken_abyss: '/art/stages/parallax-citadel.png',
  astral_colosseum: '/art/stages/parallax-citadel.png',
};

export const STAGE_ROAD_TILE_BY_ID: Readonly<Record<MapId, string>> = {
  crownhold_keep: '/art/stages/tiles/road-ramparts.png',
  emerald_canopy: '/art/stages/tiles/road-wilds.png',
  frostpeak_glacier: '/art/stages/tiles/road-wilds.png',
  magma_foundry: '/art/stages/tiles/road-foundry.png',
  neon_arcade: '/art/stages/tiles/road-foundry.png',
  sky_citadel: '/art/stages/tiles/road-citadel.png',
  sunken_abyss: '/art/stages/tiles/road-citadel.png',
  astral_colosseum: '/art/stages/tiles/road-citadel.png',
};

export const LEDGE_TILE_PATH_BY_MATERIAL: Readonly<Record<LedgeTileMaterial, string>> = {
  stone: '/art/stages/tiles/ledge-stone.png',
  wood: '/art/stages/tiles/ledge-wood.png',
  metal: '/art/stages/tiles/ledge-metal.png',
  ice: '/art/stages/tiles/ledge-ice.png',
  crystal: '/art/stages/tiles/ledge-crystal.png',
  cloud: '/art/stages/tiles/ledge-cloud.png',
};

export function resolveLedgeTileMaterial(
  material: PlatformMaterial,
  themeStyle: MapThemeStyle,
): LedgeTileMaterial {
  switch (material) {
    case 'wood':
      return 'wood';
    case 'steel':
      return 'metal';
    case 'glass':
    case 'crystal':
      return themeStyle === 'glacier' ? 'ice' : 'crystal';
    case 'earth':
      return themeStyle === 'citadel' ? 'cloud' : 'stone';
    case 'stone':
    default:
      if (themeStyle === 'citadel') return 'cloud';
      if (themeStyle === 'glacier') return 'ice';
      return 'stone';
  }
}

export const FIGHTER_PATH_BY_ID = new Map<FighterId, string>(
  FIGHTER_CATALOG.map((f) => [f.id, f.portraitPath]),
);

export const FIGHTER_SPRITE_PATH_BY_ID = new Map<FighterId, string>(
  FIGHTER_CATALOG.map((f) => [f.id, `/art/fighters/sprite-${f.id}.png`]),
);

export const FIGHTER_STRIP_PATH_BY_ID = new Map<FighterId, string>(
  FIGHTER_CATALOG.map((f) => [f.id, `/art/fighters/strip-${f.id}.png`]),
);

export const WEAPON_PATH_BY_ID = new Map<MapPickupKind, string>(
  WEAPON_CATALOG.map((w) => [w.id, w.iconPath]),
);

export const EVENT_PATH_BY_ID = new Map<ArenaEventKind, string>(
  ARENA_EVENT_CATALOG.map((e) => [e.id, e.artPath]),
);

export const BOSS_PATH_BY_ID = new Map<EnemyArchetypeId, string>(
  ENEMY_ARCHETYPE_CATALOG.map((e) => [e.id, e.portraitPath]),
);

export const ENEMY_SPRITE_PATH_BY_ID = new Map<EnemyArchetypeId, string>(
  ENEMY_ARCHETYPE_CATALOG.map((e) => [e.id, `/art/bosses/sprite-${e.id.replaceAll('_', '-')}.png`]),
);

const ENEMY_STRIP_ARCHETYPES: readonly EnemyArchetypeId[] = [
  'ironpaw_raider',
  'vine_stalker',
  'frost_sentinel',
  'abyss_shade',
  'bastion_knight',
  'bomb_goblin',
  'necromancer_adept',
  'siege_brute',
];

export const ENEMY_STRIP_PATH_BY_ID = new Map<EnemyArchetypeId, string>(
  ENEMY_STRIP_ARCHETYPES.map((id) => [id, `/art/bosses/strip-${id.replaceAll('_', '-')}.png`]),
);
