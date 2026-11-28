import type { ParticleAtlasSpriteId } from './particleSpriteAtlas.js';
import type { ExtendedParticlePreset, Particle } from './types.js';

export type PooledParticle = Particle & {
  atlasSpriteId?: ParticleAtlasSpriteId | null;
  atlasScale?: number;
  atlasNoRotate?: boolean;
  resolvedPreset?: ExtendedParticlePreset;
  resolvedColor?: string;
  resolvedVariant?: number;
};

const GOLD_COLORS = new Set([
  '',
  '#FFE14D',
  '#ffe14d',
  '#FEF08A',
  '#fef08a',
  '#FACC15',
  '#facc15',
  '#F4C430',
  '#f4c430',
  '#FFCA3A',
  '#ffca3a',
  '#FDE047',
  '#fde047',
  '#FFFFFF',
  '#ffffff',
  '#FFFDF5',
  '#fffdf5',
]);
const CYAN_COLORS = new Set([
  '#38BDF8',
  '#38bdf8',
  '#22D3EE',
  '#22d3ee',
  '#67E8F9',
  '#67e8f9',
  '#00BBF9',
  '#00bbf9',
  '#E0F2FE',
  '#e0f2fe',
  '#BAE6FD',
  '#bae6fd',
  '#A5F3FC',
  '#a5f3fc',
  '#7DF9FF',
  '#7df9ff',
]);
const CRIMSON_COLORS = new Set([
  '#FF595E',
  '#ff595e',
  '#EF4444',
  '#ef4444',
  '#FB7185',
  '#fb7185',
  '#F97316',
  '#f97316',
  '#D43B18',
  '#d43b18',
  '#FF6E4A',
  '#ff6e4a',
  '#FB923C',
  '#fb923c',
]);
const GREEN_COLORS = new Set([
  '#4ADE80',
  '#4ade80',
  '#34D399',
  '#34d399',
  '#10B981',
  '#10b981',
  '#84CC16',
  '#84cc16',
  '#8AC926',
  '#8ac926',
  '#BBF7D0',
  '#bbf7d0',
]);
const VIOLET_COLORS = new Set([
  '#A855F7',
  '#a855f7',
  '#9B5DE5',
  '#9b5de5',
  '#C084FC',
  '#c084fc',
  '#E879F9',
  '#e879f9',
]);
const GOLD_PETAL_COLORS = new Set([
  '#FDE047',
  '#fde047',
  '#FFE14D',
  '#ffe14d',
  '#FACC15',
  '#facc15',
]);

/**
 * Resolves and caches a particle's 1024x1024 atlas sprite ID, draw scale, and rotation flag
 * once at spawn time (zero `.trim().toUpperCase()` or RegExp allocations in hot draw loops).
 */
export function resolveParticleAtlasMeta(p: PooledParticle): ParticleAtlasSpriteId | null {
  if (
    p.resolvedPreset === p.preset &&
    p.resolvedColor === p.color &&
    p.resolvedVariant === p.variant
  ) {
    return p.atlasSpriteId ?? null;
  }

  const c = p.color;
  const v = p.variant;
  let id: ParticleAtlasSpriteId | null = null;
  let scale = 1;
  let noRotate = false;

  switch (p.preset) {
    case 'smoke':
      id = v % 3 === 0 ? 'dust_slate' : v % 3 === 1 ? 'dust_tan' : 'dust_warm';
      noRotate = true;
      break;
    case 'flame':
      id = v % 3 === 0 ? 'flame_tongue' : v % 3 === 1 ? 'flame_curl_b' : 'flame_ember';
      noRotate = true;
      break;
    case 'ring':
      id = CYAN_COLORS.has(c)
        ? 'shock_arc_cyan'
        : GREEN_COLORS.has(c)
          ? 'heal_cross_mint'
          : GOLD_COLORS.has(c)
            ? 'shock_arc_gold'
            : 'shock_arc_white';
      noRotate = id === 'heal_cross_mint';
      break;
    case 'shockwave':
      id = CYAN_COLORS.has(c) ? 'shock_arc_cyan' : v === 0 ? 'shock_arc_white' : 'shock_arc_gold';
      break;
    case 'sparks':
      id = CYAN_COLORS.has(c)
        ? 'speed_needle_cyan'
        : GOLD_COLORS.has(c) || CRIMSON_COLORS.has(c)
          ? 'speed_needle_gold'
          : 'speed_needle_white';
      scale = 1.25;
      break;
    case 'stars':
    case 'star_burst':
      if (CYAN_COLORS.has(c)) id = 'spark_cyan';
      else if (CRIMSON_COLORS.has(c)) {
        id = v % 2 === 0 ? 'spark_crimson' : 'impact_spike_4_crimson';
      } else if (GOLD_COLORS.has(c)) id = v % 3 === 0 ? 'impact_spike_4_gold' : 'spark_gold';
      else id = 'impact_spike_8_white';
      break;
    case 'frost':
      id = v % 3 === 0 ? 'frost_shard' : v % 3 === 1 ? 'frost_spike' : 'frost_flake';
      break;
    case 'debris_stone':
      id = v % 3 === 0 ? 'rock_debris_a' : v % 3 === 1 ? 'rock_debris_b' : 'rock_debris_c';
      scale = 0.62;
      break;
    case 'armor_shatter':
      id = v % 3 === 0 ? 'armor_plate_gold' : v % 3 === 1 ? 'metal_shard' : 'rock_debris_a';
      scale = 0.62;
      break;
    case 'debris_wood':
      id = v % 2 === 0 ? 'wood_splinter' : 'wood_splinter_b';
      scale = 0.58;
      break;
    case 'debris_metal':
      id = v % 3 === 0 ? 'armor_plate_gold' : 'metal_shard';
      scale = 0.56;
      break;
    case 'debris_glass':
      id = VIOLET_COLORS.has(c) ? 'glass_shard_violet' : 'glass_shard_cyan';
      scale = 0.64;
      break;
    case 'petals':
      id = GOLD_PETAL_COLORS.has(c) ? 'petal_gold' : 'petal_pink';
      scale = 0.78;
      break;
    case 'hearts':
      id = GOLD_COLORS.has(c) ? 'heart_gold' : 'heart_crimson';
      scale = 0.74;
      noRotate = true;
      break;
    case 'confetti':
      id = CRIMSON_COLORS.has(c)
        ? 'confetti_crimson'
        : CYAN_COLORS.has(c)
          ? 'confetti_cyan'
          : GREEN_COLORS.has(c)
            ? 'confetti_emerald'
            : 'confetti_gold';
      scale = 0.68;
      break;
    case 'loot_fountain':
      id = v === 0 ? 'loot_drumstick' : v === 1 ? 'loot_potion' : 'loot_coin';
      scale = 0.62;
      break;
    case 'enemy_death_burst':
      id = 'comic_blast_tan';
      break;
    case 'boss_explosion_chain':
      id = v % 2 === 0 ? 'comic_blast_fire' : 'comic_blast_gold';
      break;
    case 'magic_cast_burst':
      id = CYAN_COLORS.has(c)
        ? v % 2 === 0
          ? 'diamond_cyan'
          : 'bolt_zig_cyan'
        : VIOLET_COLORS.has(c)
          ? 'diamond_violet'
          : GREEN_COLORS.has(c)
            ? 'poison_glob_a'
            : 'diamond_gold';
      break;
    case 'level_up_pillar':
      id = v % 2 === 0 ? 'buff_chevron_gold' : 'diamond_gold';
      noRotate = id === 'buff_chevron_gold';
      break;
    case 'ultimate_aura':
      id = CYAN_COLORS.has(c)
        ? 'buff_chevron_cyan'
        : v % 3 === 0
          ? 'buff_chevron_gold'
          : v % 3 === 1
            ? 'flame_ember'
            : 'diamond_gold';
      noRotate = id === 'buff_chevron_gold' || id === 'buff_chevron_cyan';
      break;
    case 'splash':
      id = GREEN_COLORS.has(c)
        ? v % 2 === 0
          ? 'poison_glob_a'
          : 'poison_glob_b'
        : 'wind_chevron_cyan';
      break;
    case 'chalk_dust':
      id = CYAN_COLORS.has(c)
        ? 'spark_cyan'
        : GOLD_COLORS.has(c)
          ? 'dust_warm'
          : v % 2 === 0
            ? 'dust_tan'
            : 'dust_slate';
      scale = 0.78;
      noRotate = id === 'dust_warm' || id === 'dust_tan' || id === 'dust_slate';
      break;
    default:
      id = null;
      break;
  }

  p.atlasSpriteId = id;
  p.atlasScale = scale;
  p.atlasNoRotate = noRotate;
  p.resolvedPreset = p.preset;
  p.resolvedColor = c;
  p.resolvedVariant = v;
  return id;
}
