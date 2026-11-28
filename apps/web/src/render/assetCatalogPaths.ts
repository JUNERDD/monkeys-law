import { ENEMY_ARCHETYPE_CATALOG, FIGHTER_CATALOG, MAP_CATALOG } from '@monkeys-law/shared';
import type { EnemyArchetypeId, FighterId, MapId } from '@monkeys-law/shared';

export const STAGE_PATH_BY_ID = new Map<MapId, string>(MAP_CATALOG.map((m) => [m.id, m.artPath]));

export const STAGE_PARALLAX_BY_ID: Readonly<Record<MapId, string>> = {
  crownhold_keep: '/art/stages/parallax-ramparts.webp',
  emerald_canopy: '/art/stages/parallax-wilds.webp',
  frostpeak_glacier: '/art/stages/parallax-wilds.webp',
  magma_foundry: '/art/stages/parallax-foundry.webp',
  neon_arcade: '/art/stages/parallax-foundry.webp',
  sky_citadel: '/art/stages/parallax-citadel.webp',
  sunken_abyss: '/art/stages/parallax-citadel.webp',
  astral_colosseum: '/art/stages/parallax-citadel.webp',
  sunspire_bazaar: '/art/stages/parallax-ramparts.webp',
  clockwork_harbor: '/art/stages/parallax-foundry.webp',
  whispering_bamboo: '/art/stages/parallax-wilds.webp',
  obsidian_throne: '/art/stages/parallax-citadel.webp',
};

export const FIGHTER_PATH_BY_ID = new Map<FighterId, string>(
  FIGHTER_CATALOG.map((f) => [f.id, f.portraitPath]),
);

export const BOSS_PATH_BY_ID = new Map<EnemyArchetypeId, string>(
  ENEMY_ARCHETYPE_CATALOG.map((e) => [e.id, e.portraitPath]),
);
