import { CEL_INK } from '../mascot/celArtStyle.js';
import type { GroundDecalKind } from './groundDecalPool.js';
import { clearParticleSpriteAtlas, getParticleSpriteAtlas } from './particleSpriteAtlas.js';

export const DECAL_SHEET_WIDTH = 512;
export const DECAL_SHEET_HEIGHT = 256;
export const DECAL_CELL_SIZE = 128;
export const DECAL_VARIANT_COUNT = 4;

export type DecalSpriteSurface = OffscreenCanvas | HTMLCanvasElement;
type DecalCtx2d = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const DECAL_BAKE_METHODS =
  'save,restore,translate,scale,beginPath,closePath,moveTo,lineTo,quadraticCurveTo,fill,stroke'.split(
    ',',
  );

function isCapableDecalCtx(ctx: unknown): ctx is DecalCtx2d {
  if (!ctx || typeof ctx !== 'object') return false;
  const c = ctx as Record<string, unknown>;
  return DECAL_BAKE_METHODS.every((m) => typeof c[m] === 'function');
}

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function traceJaggedBasin(
  ctx: DecalCtx2d,
  rx: number,
  ry: number,
  seed: number,
  pts: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < pts; i++) {
    const a = (i * Math.PI * 2) / pts + (detRand(seed + i * 3) - 0.5) * 0.18;
    const jag = 0.72 + detRand(seed + i * 7 + 1) * 0.34;
    const px = Math.cos(a) * rx * jag;
    const py = Math.sin(a) * ry * jag;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function bakeFissureCrater(ctx: DecalCtx2d, variant: number): void {
  const seed = 11 + variant * 29;
  const rx = 54;
  const ry = 22;

  // 1) Jagged recessed stone impact basin (flat 2-tone cel, no smooth oval)
  ctx.fillStyle = 'rgba(24, 20, 18, 0.54)';
  traceJaggedBasin(ctx, rx * 0.88, ry * 0.84, seed, 11);
  ctx.fill();

  ctx.fillStyle = 'rgba(12, 10, 9, 0.78)';
  traceJaggedBasin(ctx, rx * 0.44, ry * 0.44, seed + 5, 8);
  ctx.fill();

  // 2) Main branching cel fissures + secondary hairline forks
  const arms = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < arms; i++) {
    const baseA = (i * Math.PI * 2) / arms + (detRand(seed + i * 11) - 0.5) * 0.36;
    const len = 0.78 + detRand(seed + i * 13) * 0.24;
    const midA = baseA + (detRand(seed + i * 17) - 0.5) * 0.26;
    const x1 = Math.cos(midA) * rx * len * 0.54;
    const y1 = Math.sin(midA) * ry * len * 0.54;
    const x2 = Math.cos(baseA) * rx * len;
    const y2 = Math.sin(baseA) * ry * len;

    // Warm sunlit chip rim on upper edge of crack
    ctx.strokeStyle = 'rgba(214, 198, 174, 0.46)';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(0, -1.2);
    ctx.lineTo(x1, y1 - 1.2);
    ctx.lineTo(x2, y2 - 0.8);
    ctx.stroke();

    // Primary jagged warm-ink fissure
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Secondary forked hairline crack
    const forkA = baseA + (i % 2 === 0 ? 0.38 : -0.38);
    const fx = x1 + Math.cos(forkA) * rx * 0.36;
    const fy = y1 + Math.sin(forkA) * ry * 0.36;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(fx, fy);
    ctx.stroke();
  }

  // 3) Angular displaced rubble pebbles flanking the rim
  ctx.fillStyle = '#78716C';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  for (let p = 0; p < 5; p++) {
    const a = (p * Math.PI * 2) / 5 + variant * 0.5;
    const px = Math.cos(a) * rx * (0.58 + detRand(seed + p * 19) * 0.28);
    const py = Math.sin(a) * ry * (0.64 + detRand(seed + p * 23) * 0.26);
    const sz = 2.8 + detRand(seed + p * 29) * 2.4;
    ctx.beginPath();
    ctx.moveTo(px - sz, py);
    ctx.lineTo(px, py - sz * 0.72);
    ctx.lineTo(px + sz, py + sz * 0.18);
    ctx.lineTo(px - sz * 0.2, py + sz * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function bakeScorchCrater(ctx: DecalCtx2d, variant: number): void {
  const seed = 73 + variant * 37;
  const rx = 56;
  const ry = 24;

  // 1) Irregular jagged charred soot outer blast patch
  ctx.fillStyle = 'rgba(24, 18, 16, 0.68)';
  traceJaggedBasin(ctx, rx, ry, seed, 14);
  ctx.fill();

  // 2) Deep blackened inner crater basin
  ctx.fillStyle = 'rgba(14, 11, 10, 0.88)';
  traceJaggedBasin(ctx, rx * 0.62, ry * 0.58, seed + 13, 10);
  ctx.fill();

  // 3) Crisp warm-ink rim notches
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  traceJaggedBasin(ctx, rx * 0.78, ry * 0.74, seed + 7, 12);
  ctx.stroke();

  // 4) Glowing volcanic ember fissures radiating inside the scorch core
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6 + variant * 0.42 + (detRand(seed + i * 5) - 0.5) * 0.32;
    const len = 0.52 + detRand(seed + i * 9) * 0.34;
    const mx = Math.cos(a + 0.16) * rx * len * 0.48;
    const my = Math.sin(a + 0.16) * ry * len * 0.48;
    const ex = Math.cos(a) * rx * len;
    const ey = Math.sin(a) * ry * len;

    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(mx, my);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(mx * 0.72, my * 0.72);
    ctx.stroke();
  }

  // 5) Hot ember center coal chunks
  ctx.fillStyle = '#FB923C';
  traceJaggedBasin(ctx, rx * 0.2, ry * 0.2, seed + 41, 6);
  ctx.fill();
  ctx.fillStyle = '#FEF08A';
  traceJaggedBasin(ctx, rx * 0.1, ry * 0.1, seed + 53, 5);
  ctx.fill();
}

function bakeDecalSheet(ctx: DecalCtx2d): void {
  for (let v = 0; v < DECAL_VARIANT_COUNT; v++) {
    // Row 0: jagged fissure craters
    ctx.save();
    ctx.translate(v * DECAL_CELL_SIZE + DECAL_CELL_SIZE * 0.5, DECAL_CELL_SIZE * 0.5);
    bakeFissureCrater(ctx, v);
    ctx.restore();

    // Row 1: charred scorch ember craters
    ctx.save();
    ctx.translate(
      v * DECAL_CELL_SIZE + DECAL_CELL_SIZE * 0.5,
      DECAL_CELL_SIZE + DECAL_CELL_SIZE * 0.5,
    );
    bakeScorchCrater(ctx, v);
    ctx.restore();
  }
}

let cachedDecalSheet: DecalSpriteSurface | null = null;
let cachedEnvToken: unknown = undefined;

export function getDecalSpriteSheet(): DecalSpriteSurface | null {
  const hasOffscreen = typeof OffscreenCanvas !== 'undefined';
  const hasDoc = typeof document !== 'undefined' && typeof document.createElement === 'function';
  const envToken = hasOffscreen ? OffscreenCanvas : hasDoc ? document : null;
  if (envToken === null) {
    if (cachedDecalSheet) clearDecalSpriteCache();
    return null;
  }
  if (cachedEnvToken === envToken) return cachedDecalSheet;
  if (cachedDecalSheet) clearDecalSpriteCache();
  cachedEnvToken = envToken;

  let surface: DecalSpriteSurface | null = null;
  try {
    surface = hasOffscreen
      ? new OffscreenCanvas(DECAL_SHEET_WIDTH, DECAL_SHEET_HEIGHT)
      : Object.assign(document.createElement('canvas'), {
          width: DECAL_SHEET_WIDTH,
          height: DECAL_SHEET_HEIGHT,
        });
    // Rasterize this immutable sheet up front so the first combat blit only uploads pixels.
    const ctx = surface.getContext('2d', { willReadFrequently: true });
    if (!isCapableDecalCtx(ctx)) {
      surface.width = 0;
      surface.height = 0;
      return (cachedDecalSheet = null);
    }
    bakeDecalSheet(ctx);
    return (cachedDecalSheet = surface);
  } catch {
    if (surface) {
      surface.width = 0;
      surface.height = 0;
    }
    return (cachedDecalSheet = null);
  }
}

export function blitGroundDecal(
  ctx: CanvasRenderingContext2D,
  sheet: DecalSpriteSurface,
  kind: GroundDecalKind,
  variant: number,
  x: number,
  y: number,
  radius: number,
): void {
  const col = ((variant % DECAL_VARIANT_COUNT) + DECAL_VARIANT_COUNT) % DECAL_VARIANT_COUNT;
  const row = kind === 'scorch' ? 1 : 0;
  const sx = col * DECAL_CELL_SIZE;
  const sy = row * DECAL_CELL_SIZE;
  const drawW = radius * 2.28;
  const drawH = drawW;
  ctx.drawImage(
    sheet,
    sx,
    sy,
    DECAL_CELL_SIZE,
    DECAL_CELL_SIZE,
    x - drawW * 0.5,
    y - drawH * 0.5,
    drawW,
    drawH,
  );
}

export function clearDecalSpriteCache(): void {
  if (cachedDecalSheet) {
    cachedDecalSheet.width = 0;
    cachedDecalSheet.height = 0;
    cachedDecalSheet = null;
  }
  cachedEnvToken = undefined;
}

/** Pre-warms VFX offscreen sprite caches on renderer init to prevent mid-match combat bake spikes. */
export function warmVfxSpriteCaches(): void {
  if (typeof OffscreenCanvas === 'undefined') return;
  getParticleSpriteAtlas();
  getDecalSpriteSheet();
}

/** Releases all VFX offscreen sprite caches (decal sheet + particle atlas) cleanly for VRAM hygiene. */
export function clearVfxSpriteCaches(): void {
  clearDecalSpriteCache();
  clearParticleSpriteAtlas();
}
