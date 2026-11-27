import { ENEMY_ARCHETYPES, FIGHTER_BY_ID, PVE_WORLD_MAP_NODES } from '@monkeys-law/shared';
import type { EnemyArchetypeId, FighterId } from '@monkeys-law/shared';

export interface ResolvedStoryPortrait {
  readonly src: string;
  readonly accentColor: string;
  readonly kind: 'boss' | 'fighter' | 'oracle' | 'referee';
}

export const STORY_CG_FALLBACK_PATH = '/art/story/start-hero-keyart.jpg';

const MISSION_CG_MAP: Readonly<Record<string, string>> = {
  ch1_crownhold_keep: '/art/story/cg-crownlands.jpg',
  ch_1b_river_rapids: '/art/story/cg-crownlands.jpg',
  ch2_emerald_canopy: '/art/story/cg-high-peaks.jpg',
  sq_sprite_sanctuary: '/art/story/cg-high-peaks.jpg',
  ch_2b_goblin_siege: '/art/story/cg-high-peaks.jpg',
  ch4_frostpeak_glacier: '/art/story/cg-high-peaks.jpg',
  ch5_magma_foundry: '/art/story/cg-iron-crypt.jpg',
  sq_forge_trials: '/art/story/cg-iron-crypt.jpg',
  ch6_neon_arcade: '/art/story/cg-iron-crypt.jpg',
  sq_monkey_archive: '/art/story/cg-iron-crypt.jpg',
  ch_3b_necromancer_crypt: '/art/story/cg-iron-crypt.jpg',
  ch3_sky_citadel: '/art/story/cg-astral-realm.jpg',
  ch7_sunken_abyss: '/art/story/cg-astral-realm.jpg',
  sq_shadow_mirror: '/art/story/cg-astral-realm.jpg',
  ch_4a_astral_gauntlet: '/art/story/cg-astral-realm.jpg',
  ch8_astral_colosseum: '/art/story/cg-astral-realm.jpg',
};

const KINGDOM_CG_MAP: Readonly<Record<string, string>> = {
  crownlands: '/art/story/cg-crownlands.jpg',
  highpeaks: '/art/story/cg-high-peaks.jpg',
  ironcrypt: '/art/story/cg-iron-crypt.jpg',
  astralrealm: '/art/story/cg-astral-realm.jpg',
};

export function resolveStoryCgBackdrop(missionId?: string): string {
  if (missionId && Object.prototype.hasOwnProperty.call(MISSION_CG_MAP, missionId)) {
    return MISSION_CG_MAP[missionId]!;
  }
  if (missionId) {
    const mapNode = PVE_WORLD_MAP_NODES.find((node) => node.missionId === missionId);
    if (mapNode && Object.prototype.hasOwnProperty.call(KINGDOM_CG_MAP, mapNode.kingdom)) {
      return KINGDOM_CG_MAP[mapNode.kingdom]!;
    }
  }
  return '/art/story/cg-crownlands.jpg';
}

export function resolveStoryPortrait(portraitId: string, lineIndex = 0): ResolvedStoryPortrait {
  if (Object.prototype.hasOwnProperty.call(ENEMY_ARCHETYPES, portraitId)) {
    const enemy = ENEMY_ARCHETYPES[portraitId as EnemyArchetypeId];
    return {
      src: enemy.portraitPath,
      accentColor: enemy.accentColor,
      kind: 'boss',
    };
  }
  if (Object.prototype.hasOwnProperty.call(FIGHTER_BY_ID, portraitId)) {
    const fighter = FIGHTER_BY_ID[portraitId as FighterId];
    return {
      src: fighter.portraitPath,
      accentColor: fighter.color,
      kind: 'fighter',
    };
  }
  if (portraitId === 'oracle') {
    return {
      src: '/art/story/chronicler-shocked.png',
      accentColor: '#38BDF8',
      kind: 'oracle',
    };
  }
  const lower = portraitId.toLowerCase();
  if (lower === 'chronicler_shocked') {
    return {
      src: '/art/story/chronicler-shocked.png',
      accentColor: '#A855F7',
      kind: 'referee',
    };
  }
  if (lower === 'chronicler_cackle') {
    return {
      src: '/art/story/chronicler-cackle.png',
      accentColor: '#F4C430',
      kind: 'referee',
    };
  }
  const chroniclerVariants = [
    '/art/story/chronicler-smug.png',
    '/art/story/chronicler-shocked.png',
    '/art/story/chronicler-cackle.png',
  ] as const;
  return {
    src: chroniclerVariants[Math.abs(lineIndex) % chroniclerVariants.length]!,
    accentColor: '#F4C430',
    kind: 'referee',
  };
}
