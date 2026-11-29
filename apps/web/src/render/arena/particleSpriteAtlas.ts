import type { AtlasCtx2d } from './particleAtlasBakers.js';
import { bakeParticleAtlasCells } from './particleAtlasBakersExtra.js';

export const PARTICLE_ATLAS_SIZE = 1024;
export const PARTICLE_ATLAS_CELL_SIZE = 128;

export type ParticleAtlasSurface = OffscreenCanvas | HTMLCanvasElement;

export interface ParticleAtlasRegion {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
  readonly refRadius: number;
}

function makeRegion(col: number, row: number, refRadius: number): ParticleAtlasRegion {
  const x = col * PARTICLE_ATLAS_CELL_SIZE;
  const y = row * PARTICLE_ATLAS_CELL_SIZE;
  const s = PARTICLE_ATLAS_CELL_SIZE;
  const inv = 1 / PARTICLE_ATLAS_SIZE;
  return Object.freeze({
    x,
    y,
    w: s,
    h: s,
    u0: x * inv,
    v0: y * inv,
    u1: (x + s) * inv,
    v1: (y + s) * inv,
    refRadius,
  });
}

/** 64 non-overlapping 128x128 hand-inked 2D cel-vector VFX cells baked once into 1024x1024. */
export const PARTICLE_ATLAS_REGIONS = Object.freeze({
  // Row 0: cel dust clouds, wind chevrons, ground-slam waves, speedline needle
  dust_tan: makeRegion(0, 0, 36),
  dust_slate: makeRegion(1, 0, 36),
  dust_warm: makeRegion(2, 0, 36),
  wind_chevron_white: makeRegion(3, 0, 40),
  wind_chevron_cyan: makeRegion(4, 0, 40),
  dust_wave_left: makeRegion(5, 0, 42),
  dust_wave_right: makeRegion(6, 0, 42),
  speed_needle_white: makeRegion(7, 0, 40),

  // Row 1: asymmetric impact sparks & directional hit needles
  spark_crimson: makeRegion(0, 1, 34),
  spark_gold: makeRegion(1, 1, 34),
  spark_cyan: makeRegion(2, 1, 34),
  impact_spike_4_gold: makeRegion(3, 1, 36),
  impact_spike_4_crimson: makeRegion(4, 1, 36),
  impact_spike_8_white: makeRegion(5, 1, 36),
  speed_needle_gold: makeRegion(6, 1, 40),
  speed_needle_cyan: makeRegion(7, 1, 40),

  // Row 2: curled cel flames, frost shards/spikes/flakes, poison globs
  flame_tongue: makeRegion(0, 2, 38),
  flame_curl_b: makeRegion(1, 2, 38),
  flame_ember: makeRegion(2, 2, 40),
  frost_shard: makeRegion(3, 2, 42),
  frost_spike: makeRegion(4, 2, 40),
  frost_flake: makeRegion(5, 2, 42),
  poison_glob_a: makeRegion(6, 2, 42),
  poison_glob_b: makeRegion(7, 2, 40),

  // Row 3: stone, wood, metal, armor, and glass debris shards
  rock_debris_a: makeRegion(0, 3, 42),
  rock_debris_b: makeRegion(1, 3, 42),
  rock_debris_c: makeRegion(2, 3, 42),
  wood_splinter: makeRegion(3, 3, 42),
  wood_splinter_b: makeRegion(4, 3, 42),
  metal_shard: makeRegion(5, 3, 44),
  armor_plate_gold: makeRegion(6, 3, 44),
  glass_shard_cyan: makeRegion(7, 3, 42),

  // Row 4: glass violet, comic blast clouds, tapered shock arcs, restrained specular glint
  glass_shard_violet: makeRegion(0, 4, 42),
  comic_blast_tan: makeRegion(1, 4, 40),
  comic_blast_fire: makeRegion(2, 4, 40),
  comic_blast_gold: makeRegion(3, 4, 40),
  shock_arc_white: makeRegion(4, 4, 42),
  shock_arc_gold: makeRegion(5, 4, 42),
  shock_arc_cyan: makeRegion(6, 4, 42),
  glow_orb: makeRegion(7, 4, 52),

  // Row 5: rising soul wisp parts, cel hearts, healing cross, buff chevrons
  soul_body: makeRegion(0, 5, 38),
  soul_wing_left: makeRegion(1, 5, 42),
  soul_wing_right: makeRegion(2, 5, 42),
  heart_crimson: makeRegion(3, 5, 38),
  heart_gold: makeRegion(4, 5, 38),
  heal_cross_mint: makeRegion(5, 5, 42),
  buff_chevron_cyan: makeRegion(6, 5, 42),
  buff_chevron_gold: makeRegion(7, 5, 42),

  // Row 6: blossom petals, cel star-diamonds, confetti ribbons
  petal_pink: makeRegion(0, 6, 42),
  petal_gold: makeRegion(1, 6, 42),
  diamond_gold: makeRegion(2, 6, 36),
  diamond_cyan: makeRegion(3, 6, 36),
  diamond_violet: makeRegion(4, 6, 36),
  confetti_crimson: makeRegion(5, 6, 42),
  confetti_cyan: makeRegion(6, 6, 42),
  confetti_gold: makeRegion(7, 6, 42),

  // Row 7: confetti emerald, mini-loot stamps, electric zigzags, cross-slash flash
  confetti_emerald: makeRegion(0, 7, 42),
  loot_coin: makeRegion(1, 7, 42),
  loot_drumstick: makeRegion(2, 7, 42),
  loot_potion: makeRegion(3, 7, 42),
  bolt_zig_cyan: makeRegion(4, 7, 42),
  bolt_zig_gold: makeRegion(5, 7, 42),
  slash_spark_white: makeRegion(6, 7, 36),
  cross_slash_flash: makeRegion(7, 7, 38),
});

export type ParticleAtlasSpriteId = keyof typeof PARTICLE_ATLAS_REGIONS;

const BAKE_METHODS =
  'save,restore,translate,scale,beginPath,closePath,moveTo,lineTo,arc,ellipse,roundRect,fillRect,strokeRect,quadraticCurveTo,bezierCurveTo,fill,stroke,createRadialGradient'.split(
    ',',
  );

function isCapableBakingCtx(ctx: unknown): ctx is AtlasCtx2d {
  if (!ctx || typeof ctx !== 'object') return false;
  const c = ctx as Record<string, unknown>;
  return BAKE_METHODS.every((m) => typeof c[m] === 'function');
}

let cachedAtlas: ParticleAtlasSurface | null = null;
let cachedEnvToken: unknown = undefined;

export function getParticleSpriteAtlas(): ParticleAtlasSurface | null {
  const hasOffscreen = typeof OffscreenCanvas !== 'undefined';
  const hasDoc = typeof document !== 'undefined' && typeof document.createElement === 'function';
  const envToken = hasOffscreen ? OffscreenCanvas : hasDoc ? document : null;
  if (envToken === null) {
    if (cachedAtlas) clearParticleSpriteAtlas();
    return null;
  }
  if (cachedEnvToken === envToken) return cachedAtlas;
  if (cachedAtlas) clearParticleSpriteAtlas();
  cachedEnvToken = envToken;

  let surface: ParticleAtlasSurface | null = null;
  try {
    surface = hasOffscreen
      ? new OffscreenCanvas(PARTICLE_ATLAS_SIZE, PARTICLE_ATLAS_SIZE)
      : Object.assign(document.createElement('canvas'), {
          width: PARTICLE_ATLAS_SIZE,
          height: PARTICLE_ATLAS_SIZE,
        });
    // Rasterize this immutable sheet up front so the first combat blit only uploads pixels.
    const ctx = surface.getContext('2d', { willReadFrequently: true });
    if (!isCapableBakingCtx(ctx)) {
      surface.width = 0;
      surface.height = 0;
      return (cachedAtlas = null);
    }
    bakeParticleAtlasCells(ctx, PARTICLE_ATLAS_REGIONS);
    return (cachedAtlas = surface);
  } catch {
    if (surface) {
      surface.width = 0;
      surface.height = 0;
    }
    return (cachedAtlas = null);
  }
}

export function clearParticleSpriteAtlas(): void {
  if (cachedAtlas) {
    cachedAtlas.width = 0;
    cachedAtlas.height = 0;
    cachedAtlas = null;
  }
  cachedEnvToken = undefined;
}

export function blitParticleAtlasSprite(
  ctx: CanvasRenderingContext2D,
  atlas: ParticleAtlasSurface,
  spriteId: ParticleAtlasSpriteId,
  x: number,
  y: number,
  worldRadius: number,
): void {
  const reg = PARTICLE_ATLAS_REGIONS[spriteId];
  const drawSize = (reg.w * worldRadius) / reg.refRadius;
  const half = drawSize * 0.5;
  ctx.drawImage(atlas, reg.x, reg.y, reg.w, reg.h, x - half, y - half, drawSize, drawSize);
}
