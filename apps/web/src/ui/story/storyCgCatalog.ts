import {
  ENEMY_ARCHETYPES,
  FIGHTER_BY_ID,
  PVE_NPC_BY_ID,
  PVE_WORLD_MAP_NODES,
} from '@monkeys-law/shared';
import type { EnemyArchetypeId, FighterId, PveNpcId } from '@monkeys-law/shared';

export interface ResolvedStoryPortrait {
  readonly src: string;
  readonly accentColor: string;
  readonly kind: 'boss' | 'fighter' | 'oracle' | 'referee';
}

export const STORY_CG_FALLBACK_PATH = '/art/story/start-hero-keyart.webp';

const MISSION_CG_MAP: Readonly<Record<string, string>> = {
  ch1_crownhold_keep: '/art/story/cg-crownlands.webp',
  ch_1b_river_rapids: '/art/story/cg-crownlands.webp',
  ch2_emerald_canopy: '/art/story/cg-high-peaks.webp',
  sq_sprite_sanctuary: '/art/story/cg-high-peaks.webp',
  ch3_sky_citadel: '/art/story/cg-astral-realm.webp',
  ch_2b_goblin_siege: '/art/story/cg-high-peaks.webp',
  ch4_frostpeak_glacier: '/art/story/cg-high-peaks.webp',
  ch_2c_sunspire_caravan: '/art/stages/stage-sunspire-bazaar.webp',
  sq_caravan_escort: '/art/stages/stage-sunspire-bazaar.webp',
  ch_2d_mirage_citadel: '/art/stages/stage-whispering-bamboo.webp',
  ch5_magma_foundry: '/art/story/cg-iron-crypt.webp',
  sq_forge_trials: '/art/story/cg-iron-crypt.webp',
  ch6_neon_arcade: '/art/story/cg-iron-crypt.webp',
  sq_monkey_archive: '/art/story/cg-iron-crypt.webp',
  ch_3c_clockwork_docks: '/art/stages/stage-clockwork-harbor.webp',
  sq_harbor_automaton: '/art/stages/stage-clockwork-harbor.webp',
  ch_3b_necromancer_crypt: '/art/story/cg-iron-crypt.webp',
  ch7_sunken_abyss: '/art/story/cg-astral-realm.webp',
  sq_shadow_mirror: '/art/story/cg-astral-realm.webp',
  ch_4a_astral_gauntlet: '/art/story/cg-astral-realm.webp',
  ch_4b_obsidian_tribunal: '/art/stages/stage-obsidian-throne.webp',
  ch8_astral_colosseum: '/art/story/cg-astral-realm.webp',
};

const KINGDOM_CG_MAP: Readonly<Record<string, string>> = {
  crownlands: '/art/story/cg-crownlands.webp',
  highpeaks: '/art/story/cg-high-peaks.webp',
  sunspire: '/art/story/town-sunspire-oasis.webp',
  ironcrypt: '/art/story/cg-iron-crypt.webp',
  brassharbor: '/art/story/town-brass-anchorage.webp',
  astralrealm: '/art/story/cg-astral-realm.webp',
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
  return '/art/story/cg-crownlands.webp';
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
  if (Object.prototype.hasOwnProperty.call(PVE_NPC_BY_ID, portraitId)) {
    const npc = PVE_NPC_BY_ID[portraitId as PveNpcId];
    return {
      src: npc.portraitPath,
      accentColor: npc.accentHex,
      kind: 'referee',
    };
  }
  if (portraitId === 'oracle') {
    return {
      src: '/art/story/chronicler-shocked.webp',
      accentColor: '#38BDF8',
      kind: 'oracle',
    };
  }
  const lower = portraitId.toLowerCase();
  if (lower === 'chronicler_shocked') {
    return {
      src: '/art/story/chronicler-shocked.webp',
      accentColor: '#A855F7',
      kind: 'referee',
    };
  }
  if (lower === 'chronicler_cackle') {
    return {
      src: '/art/story/chronicler-cackle.webp',
      accentColor: '#F4C430',
      kind: 'referee',
    };
  }
  const chroniclerVariants = [
    '/art/story/chronicler-smug.webp',
    '/art/story/chronicler-shocked.webp',
    '/art/story/chronicler-cackle.webp',
  ] as const;
  return {
    src: chroniclerVariants[Math.abs(lineIndex) % chroniclerVariants.length]!,
    accentColor: '#F4C430',
    kind: 'referee',
  };
}
