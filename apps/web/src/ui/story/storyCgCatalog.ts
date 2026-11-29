import {
  ENEMY_ARCHETYPES,
  FIGHTER_BY_ID,
  LOCAL_TOWN_RESIDENT_BY_ID,
  PVE_NPC_BY_ID,
  PVE_TOWN_BY_ID,
  PVE_WORLD_MAP_NODES,
} from '@monkeys-law/shared';
import type {
  EnemyArchetypeId,
  FighterId,
  LocalTownResidentId,
  PveNpcId,
  PveTownId,
} from '@monkeys-law/shared';

export interface ResolvedStoryPortrait {
  readonly src: string;
  readonly accentColor: string;
  readonly kind: 'boss' | 'fighter' | 'oracle' | 'referee';
}

export const STORY_CG_FALLBACK_PATH = '/art/story/start-crownhold.webp';

export const TOWN_BACKDROP_MAP: Readonly<Record<PveTownId, string>> = {
  town_oakhaven: '/art/story/town-oakhaven.webp',
  town_frosthearth: '/art/story/town-frosthearth.webp',
  town_sunspire_oasis: '/art/story/town-sunspire-oasis.webp',
  town_cinder_undercity: '/art/story/town-cinder-undercity.webp',
  town_brass_anchorage: '/art/story/town-brass-anchorage.webp',
  town_starlight_cloister: '/art/story/town-starlight-cloister.webp',
};

const MISSION_CG_MAP: Readonly<Record<string, string>> = {
  ch1_crownhold_keep: '/art/story/cg-crownhold-gallery.webp',
  ch_1b_river_rapids: '/art/story/cg-crownlands.webp',
  ch2_emerald_canopy: '/art/story/cg-crownlands.webp',
  sq_sprite_sanctuary: '/art/story/cg-crownlands.webp',
  ch3_sky_citadel: '/art/story/cg-high-peaks.webp',
  ch_2b_goblin_siege: '/art/story/cg-high-peaks.webp',
  ch4_frostpeak_glacier: '/art/story/cg-high-peaks.webp',
  ch_2c_sunspire_caravan: '/art/story/cg-sunspire.webp',
  sq_caravan_escort: '/art/story/cg-sunspire.webp',
  ch_2d_mirage_citadel: '/art/story/cg-sunspire.webp',
  ch5_magma_foundry: '/art/story/cg-iron-crypt.webp',
  sq_forge_trials: '/art/story/cg-iron-crypt.webp',
  ch6_neon_arcade: '/art/story/cg-iron-crypt.webp',
  sq_monkey_archive: '/art/story/cg-iron-crypt.webp',
  ch_3c_clockwork_docks: '/art/story/cg-brass-harbor.webp',
  sq_harbor_automaton: '/art/story/cg-brass-harbor.webp',
  ch_3b_necromancer_crypt: '/art/story/cg-brass-harbor.webp',
  ch7_sunken_abyss: '/art/story/cg-astral-realm.webp',
  sq_shadow_mirror: '/art/story/cg-astral-realm.webp',
  ch_4a_astral_gauntlet: '/art/story/cg-astral-realm.webp',
  ch_4b_obsidian_tribunal: '/art/stages/stage-obsidian-throne.webp',
  ch8_astral_colosseum: '/art/story/cg-astral-realm.webp',
  ch17_shattered_chancellery: '/art/story/cg-act5-convergence.webp',
  ch18_six_realm_bridge: '/art/story/cg-act5-convergence.webp',
  ch19_twenty_tick_sanctuary: '/art/story/cg-act5-convergence.webp',
  ch20_unwritten_dawn: '/art/story/cg-act5-convergence.webp',
  sq2_ink_apprentice: '/art/story/town-starlight-cloister.webp',
  sq2_sky_relay: '/art/story/cg-high-peaks.webp',
  sq2_tick_sanctuary: '/art/story/cg-iron-crypt.webp',
  sq2_twin_crucible: '/art/story/town-cinder-undercity.webp',
};

const KINGDOM_CG_MAP: Readonly<Record<string, string>> = {
  crownlands: '/art/story/cg-crownlands.webp',
  highpeaks: '/art/story/cg-high-peaks.webp',
  sunspire: '/art/story/cg-sunspire.webp',
  ironcrypt: '/art/story/cg-iron-crypt.webp',
  brassharbor: '/art/story/cg-brass-harbor.webp',
  astralrealm: '/art/story/cg-astral-realm.webp',
};

export function resolveTownBackdrop(townId?: PveTownId | null): string {
  if (townId && Object.prototype.hasOwnProperty.call(TOWN_BACKDROP_MAP, townId)) {
    return TOWN_BACKDROP_MAP[townId];
  }
  if (townId && Object.prototype.hasOwnProperty.call(PVE_TOWN_BY_ID, townId)) {
    return PVE_TOWN_BY_ID[townId].artPath;
  }
  return TOWN_BACKDROP_MAP.town_oakhaven;
}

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
  if (Object.prototype.hasOwnProperty.call(LOCAL_TOWN_RESIDENT_BY_ID, portraitId)) {
    const resident = LOCAL_TOWN_RESIDENT_BY_ID[portraitId as LocalTownResidentId];
    return {
      src: resident.portraitPath,
      accentColor: resident.accentHex,
      kind: 'referee',
    };
  }
  if (portraitId === 'oracle') {
    return {
      src: '/art/story/npc-oracle-monolith.webp',
      accentColor: '#38BDF8',
      kind: 'oracle',
    };
  }
  const lower = (portraitId ?? 'referee').toLowerCase();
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
