import { ENEMY_ARCHETYPE_CATALOG, FIGHTER_CATALOG, MAP_CATALOG } from '@monkeys-law/shared';
import type { EnemyArchetypeId, FighterId, MapId } from '@monkeys-law/shared';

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
  sunspire_bazaar: '/art/stages/parallax-ramparts.png',
  clockwork_harbor: '/art/stages/parallax-foundry.png',
  whispering_bamboo: '/art/stages/parallax-wilds.png',
  obsidian_throne: '/art/stages/parallax-citadel.png',
};

export const FIGHTER_PATH_BY_ID = new Map<FighterId, string>(
  FIGHTER_CATALOG.map((f) => [f.id, f.portraitPath]),
);

export const BOSS_PATH_BY_ID = new Map<EnemyArchetypeId, string>(
  ENEMY_ARCHETYPE_CATALOG.map((e) => [e.id, e.portraitPath]),
);
