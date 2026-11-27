import {
  CEL_DUST_INK,
  CEL_DUST_LIGHT,
  CEL_DUST_SLATE,
  CEL_DUST_TAN,
  CEL_INK,
} from '../mascot/celArtStyle.js';

export const PARTICLE_ATLAS_SIZE = 512;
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

export const PARTICLE_ATLAS_REGIONS = Object.freeze({
  dust_tan: makeRegion(0, 0, 36),
  dust_slate: makeRegion(1, 0, 36),
  spark_gold: makeRegion(2, 0, 34),
  spark_cyan: makeRegion(3, 0, 34),
  spark_crimson: makeRegion(0, 1, 34),
  flame_tongue: makeRegion(1, 1, 38),
  frost_shard: makeRegion(2, 1, 42),
  rock_debris_a: makeRegion(3, 1, 42),
  rock_debris_b: makeRegion(0, 2, 42),
  wood_splinter: makeRegion(1, 2, 42),
  metal_shard: makeRegion(2, 2, 44),
  petal_pink: makeRegion(3, 2, 42),
  petal_gold: makeRegion(0, 3, 42),
  diamond_gold: makeRegion(1, 3, 34),
  diamond_cyan: makeRegion(2, 3, 34),
  glow_orb: makeRegion(3, 3, 56),
});

export type ParticleAtlasSpriteId = keyof typeof PARTICLE_ATLAS_REGIONS;

type AtlasCtx2d = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const BAKE_METHODS =
  'save,restore,translate,beginPath,closePath,moveTo,lineTo,arc,ellipse,quadraticCurveTo,fill,stroke,createRadialGradient'.split(
    ',',
  );

function isCapableBakingCtx(ctx: unknown): ctx is AtlasCtx2d {
  if (!ctx || typeof ctx !== 'object') return false;
  const c = ctx as Record<string, unknown>;
  return BAKE_METHODS.every((m) => typeof c[m] === 'function');
}

function drawPoly(ctx: AtlasCtx2d, s: number, fill: string, lw: number, xy: readonly number[]) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < xy.length; i += 2) {
    if (i === 0) ctx.moveTo(xy[i]! * s, xy[i + 1]! * s);
    else ctx.lineTo(xy[i]! * s, xy[i + 1]! * s);
  }
  ctx.closePath();
  ctx.fill();
  if (lw > 0) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function withCell(ctx: AtlasCtx2d, id: ParticleAtlasSpriteId, draw: (r: number) => void): void {
  const reg = PARTICLE_ATLAS_REGIONS[id];
  ctx.save();
  ctx.translate(reg.x + reg.w * 0.5, reg.y + reg.h * 0.5);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  draw(reg.refRadius);
  ctx.restore();
}

function bakeDustPuff(ctx: AtlasCtx2d, r: number, baseFill: string, hiFill: string): void {
  const ox = r * 0.56;
  const oy = r * 0.22;
  const lobes = [-ox, oy, r * 0.72, ox, oy * 0.8, r * 0.68, 0, -oy * 0.7, r * 0.88];
  ctx.strokeStyle = CEL_DUST_INK;
  ctx.lineWidth = 7.5;
  for (let i = 0; i < lobes.length; i += 3) {
    ctx.beginPath();
    ctx.arc(lobes[i]!, lobes[i + 1]!, lobes[i + 2]!, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = baseFill;
  ctx.beginPath();
  for (let i = 0; i < lobes.length; i += 3) {
    ctx.arc(lobes[i]!, lobes[i + 1]!, lobes[i + 2]!, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = hiFill;
  ctx.beginPath();
  ctx.arc(-r * 0.14, -oy * 1.15, r * 0.44, 0, Math.PI * 2);
  ctx.fill();
}

function bakeSixPointSpark(ctx: AtlasCtx2d, r: number, coreColor: string): void {
  const xy: number[] = [];
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    const rad = k % 2 === 0 ? 1.35 : 0.36;
    xy.push(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  drawPoly(ctx, r, '#FFFFFF', 5.4, xy);
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

function bakeFlameTongue(ctx: AtlasCtx2d, r: number): void {
  const passes: ReadonlyArray<readonly [string, boolean, number, number, number, number, number]> =
    [
      ['#F97316', true, -1.18, 0.96, -0.35, 0.88, 0.25],
      ['#FFE14D', false, -0.56, 0.5, -0.08, 0.46, 0.32],
    ];
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.2;
  for (const [fill, stroke, tipY, ctrlX, ctrlY, rad, baseY] of passes) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, r * tipY);
    ctx.quadraticCurveTo(r * ctrlX, r * ctrlY, r * rad, r * baseY);
    ctx.arc(0, r * baseY, r * rad, 0, Math.PI);
    ctx.quadraticCurveTo(-r * ctrlX, r * ctrlY, 0, r * tipY);
    ctx.closePath();
    ctx.fill();
    if (stroke) ctx.stroke();
  }
}

function bakeRock(ctx: AtlasCtx2d, r: number, fill: string, hi: string, tall: boolean): void {
  const topY = tall ? -1.08 : -0.9;
  const hiY = tall ? -0.74 : -0.62;
  drawPoly(ctx, r, fill, 6.5, [-1, -0.35, -0.2, topY, 0.88, -0.45, 0.72, 0.78, -0.68, 0.65]);
  drawPoly(ctx, r, hi, 0, [-0.62, -0.22, -0.16, hiY, 0.48, -0.32, -0.08, -0.04]);
}

function bakePetal(ctx: AtlasCtx2d, r: number, fill: string, shade: string): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.96, r * 0.54, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.ellipse(r * 0.12, r * 0.14, r * 0.56, r * 0.22, 0.12, 0, Math.PI * 2);
  ctx.fill();
}

function bakeDiamond(ctx: AtlasCtx2d, r: number, outer: string, inner: string): void {
  drawPoly(ctx, r, outer, 5.8, [0, -1.42, 0.58, 0, 0, 1.42, -0.58, 0]);
  drawPoly(ctx, r, inner, 0, [0, -0.78, 0.28, 0, 0, 0.78, -0.28, 0]);
}

function bakeAllSprites(ctx: AtlasCtx2d): void {
  withCell(ctx, 'dust_tan', (r) => bakeDustPuff(ctx, r, CEL_DUST_TAN, CEL_DUST_LIGHT));
  withCell(ctx, 'dust_slate', (r) => bakeDustPuff(ctx, r, CEL_DUST_SLATE, '#92887E'));
  withCell(ctx, 'spark_gold', (r) => bakeSixPointSpark(ctx, r, '#FFE14D'));
  withCell(ctx, 'spark_cyan', (r) => bakeSixPointSpark(ctx, r, '#38BDF8'));
  withCell(ctx, 'spark_crimson', (r) => bakeSixPointSpark(ctx, r, '#FF595E'));
  withCell(ctx, 'flame_tongue', (r) => bakeFlameTongue(ctx, r));
  withCell(ctx, 'frost_shard', (r) => {
    for (const stroke of [CEL_INK, '#38BDF8'] as const) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = stroke === CEL_INK ? 10.5 : 6.2;
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  });
  withCell(ctx, 'rock_debris_a', (r) => bakeRock(ctx, r, '#94A3B8', '#CBD5E1', false));
  withCell(ctx, 'rock_debris_b', (r) => bakeRock(ctx, r, '#64748B', '#94A3B8', true));
  withCell(ctx, 'wood_splinter', (r) => {
    drawPoly(ctx, r, '#D97706', 6, [-1.12, -0.28, 0.78, -0.31, 1.24, 0, 0.63, 0.31, -1.12, 0.26]);
  });
  withCell(ctx, 'metal_shard', (r) => {
    drawPoly(ctx, r, '#94A3B8', 6.5, [-1, -0.6, 0.9, -0.35, 0.65, 0.75, -0.75, 0.5]);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.3);
    ctx.lineTo(r * 0.6, -r * 0.15);
    ctx.stroke();
  });
  withCell(ctx, 'petal_pink', (r) => bakePetal(ctx, r, '#FFB5C2', '#FB7185'));
  withCell(ctx, 'petal_gold', (r) => bakePetal(ctx, r, '#FDE047', '#F59E0B'));
  withCell(ctx, 'diamond_gold', (r) => bakeDiamond(ctx, r, '#F4C430', '#FEF08A'));
  withCell(ctx, 'diamond_cyan', (r) => bakeDiamond(ctx, r, '#38BDF8', '#E0F2FE'));
  withCell(ctx, 'glow_orb', (r) => {
    const grad = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.4, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  });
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
    const ctx = surface.getContext('2d');
    if (!isCapableBakingCtx(ctx)) return (cachedAtlas = null);
    bakeAllSprites(ctx);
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
