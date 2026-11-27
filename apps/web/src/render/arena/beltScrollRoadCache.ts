import type { MapThemeStyle } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';

export type BeltBiomeId = 'ramparts' | 'wilds' | 'foundry' | 'citadel';

export interface BeltBiomeSpec {
  readonly id: BeltBiomeId;
  readonly variant: string;
  readonly isSnowy: boolean;
  readonly sky: readonly [string, string, string];
  readonly farHill: readonly [string, string];
  readonly wall: readonly [string, string, string];
  readonly wood: readonly [string, string];
  readonly ground: readonly [string, string];
  readonly patch: readonly [string, string];
  readonly tuft: readonly [string, string];
  readonly pebble: readonly [string, string];
  readonly fg: readonly [string, string];
  readonly flame: readonly [string, string];
}

const BIOME_FOUNDRY: BeltBiomeSpec = {
  id: 'foundry',
  variant: 'foundry',
  isSnowy: false,
  sky: ['#4A281B', '#683821', '#7D4527'],
  farHill: ['#331F1B', '#492C23'],
  wall: ['#34323B', '#26242C', '#4A4754'],
  wood: ['#574337', '#3D2E25'],
  ground: ['#404450', '#363A45'],
  patch: ['#4A4E5C', '#5D4134'],
  tuft: ['#52494B', '#36333B'],
  pebble: ['#585B68', '#343742'],
  fg: ['#22252C', '#343844'],
  flame: ['#FF6A1A', '#FFC233'],
};

const BIOME_WILDS: BeltBiomeSpec = {
  id: 'wilds',
  variant: 'wilds',
  isSnowy: false,
  sky: ['#4A5C6B', '#5B6E7D', '#697D8C'],
  farHill: ['#3C4D4B', '#4E635C'],
  wall: ['#4E5B4D', '#3B473C', '#7FA2B5'],
  wood: ['#524234', '#3A2E24'],
  ground: ['#475A48', '#3E4F3F'],
  patch: ['#536652', '#3E4E3E'],
  tuft: ['#566E50', '#374A36'],
  pebble: ['#647063', '#485249'],
  fg: ['#232D23', '#354334'],
  flame: ['#EB7828', '#FCD562'],
};

const BIOME_HIGHPEAKS: BeltBiomeSpec = {
  ...BIOME_WILDS,
  variant: 'highpeaks',
  isSnowy: true,
  farHill: ['#3F4E5C', '#546676'],
  wall: ['#586470', '#424C56', '#A7BCC9'],
  ground: ['#50606B', '#45545E'],
  patch: ['#5C6D78', '#45545F'],
  tuft: ['#6C808C', '#485963'],
  pebble: ['#7B8D99', '#4D5B66'],
  fg: ['#1F262E', '#323E4A'],
};

const BIOME_CITADEL: BeltBiomeSpec = {
  id: 'citadel',
  variant: 'citadel',
  isSnowy: false,
  sky: ['#342B42', '#433854', '#524464'],
  farHill: ['#2A2236', '#3D324D'],
  wall: ['#4B445C', '#373245', '#9F80D9'],
  wood: ['#473D4C', '#332B38'],
  ground: ['#3E394C', '#353042'],
  patch: ['#494459', '#363143'],
  tuft: ['#524B66', '#342F42'],
  pebble: ['#5C566E', '#3B364A'],
  fg: ['#22202C', '#343044'],
  flame: ['#9A6BE0', '#E6D4FF'],
};

const BIOME_RAMPARTS: BeltBiomeSpec = {
  id: 'ramparts',
  variant: 'ramparts',
  isSnowy: false,
  sky: ['#6F7A5E', '#868F72', '#9BA083'],
  farHill: ['#515946', '#666E57'],
  wall: ['#6E775F', '#545C48', '#8E9484'],
  wood: ['#5B4D3B', '#44382A'],
  ground: ['#4F614A', '#465641'],
  patch: ['#5B6C52', '#475742'],
  tuft: ['#5C7050', '#3B4B36'],
  pebble: ['#6D7366', '#4F564C'],
  fg: ['#263022', '#384532'],
  flame: ['#F27422', '#FFD44D'],
};

export function resolveBeltBiome(themeStyle: MapThemeStyle, biomeTheme?: string): BeltBiomeSpec {
  const key = (biomeTheme ?? '').toLowerCase();
  if (
    key === 'foundry' ||
    key === 'arcade' ||
    themeStyle === 'foundry' ||
    themeStyle === 'arcade'
  ) {
    return BIOME_FOUNDRY;
  }
  if (key === 'glacier' || key === 'highpeaks' || themeStyle === 'glacier') return BIOME_HIGHPEAKS;
  if (key === 'canopy' || key === 'river' || key === 'wilds' || themeStyle === 'canopy') {
    return BIOME_WILDS;
  }
  if (
    key === 'citadel' ||
    key === 'crypt' ||
    key === 'abyss' ||
    key === 'astral' ||
    themeStyle === 'citadel' ||
    themeStyle === 'abyss' ||
    themeStyle === 'astral'
  ) {
    return BIOME_CITADEL;
  }
  return BIOME_RAMPARTS;
}

export interface Offscreen2dSurface {
  readonly surface: CanvasImageSource;
  readonly ctx: CanvasRenderingContext2D;
}

export function createOffscreen2d(width: number, height: number): Offscreen2dSurface | null {
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const surface = new OffscreenCanvas(width, height);
      const ctx = surface.getContext('2d') as unknown as CanvasRenderingContext2D | null;
      if (ctx) return { surface: surface as unknown as CanvasImageSource, ctx };
    }
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const surface = document.createElement('canvas');
      surface.width = width;
      surface.height = height;
      const ctx = surface.getContext('2d');
      if (ctx) return { surface, ctx };
    }
  } catch {
    // Graceful headless/Vitest fallback
  }
  return null;
}

export function releaseOffscreenSurface(surface: CanvasImageSource | undefined): void {
  if (!surface) return;
  const s = surface as { width?: number; height?: number } | null;
  try {
    if (s && typeof s.width === 'number') s.width = 0;
    if (s && typeof s.height === 'number') s.height = 0;
  } catch {
    // Ignore read-only surface stubs in tests
  }
}

export function hashUnit(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

interface CachedGroundTile {
  readonly key: string;
  readonly surface: CanvasImageSource;
  readonly width: number;
  readonly height: number;
}

const groundTileCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedGroundTile>();
let panoramaCacheCleaner: ((ctx: CanvasRenderingContext2D) => void) | null = null;

export function registerPanoramaCacheCleaner(fn: (ctx: CanvasRenderingContext2D) => void): void {
  panoramaCacheCleaner = fn;
}

export function clearBeltScrollRoadCache(ctx: CanvasRenderingContext2D): void {
  releaseOffscreenSurface(groundTileCacheByCtx.get(ctx)?.surface);
  groundTileCacheByCtx.delete(ctx);
  panoramaCacheCleaner?.(ctx);
}

function drawThreeBladeGrassTuft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  b: BeltBiomeSpec,
): void {
  ctx.strokeStyle = CEL_INK;
  ctx.fillStyle = b.tuft[0];
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 6 * s, y);
  ctx.quadraticCurveTo(x - 8 * s, y - 6 * s, x - 10 * s, y - 8 * s);
  ctx.quadraticCurveTo(x - 4 * s, y - 5 * s, x - 2 * s, y - s);
  ctx.quadraticCurveTo(x, y - 9 * s, x + s, y - 11 * s);
  ctx.quadraticCurveTo(x + 3 * s, y - 6 * s, x + 3 * s, y - s);
  ctx.quadraticCurveTo(x + 7 * s, y - 6 * s, x + 10 * s, y - 7 * s);
  ctx.quadraticCurveTo(x + 7 * s, y - 3 * s, x + 5 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function paintMatteGroundFieldTile(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  b: BeltBiomeSpec,
): void {
  // Quiet flat matte cel ground fill (NO brick grids!)
  ctx.fillStyle = b.ground[0];
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = b.ground[1];
  ctx.fillRect(0, h * 0.66, w, h * 0.34);
  ctx.fillStyle = 'rgba(20, 16, 14, 0.22)';
  ctx.fillRect(0, 0, w, 14);
  ctx.fillStyle = 'rgba(20, 16, 14, 0.1)';
  ctx.fillRect(0, 14, w, 14);

  // Sparse low-contrast (~10% delta) flat oval dirt patches wrapping seamlessly
  for (let i = 0; i < 11; i++) {
    const px = hashUnit(i * 13.7 + 2.1) * w;
    const py = 32 + hashUnit(i * 29.3 + 4.7) * Math.max(40, h - 68);
    const rx = 38 + hashUnit(i * 17.9) * 56;
    const ry = 10 + hashUnit(i * 23.1) * 14;
    ctx.fillStyle = i % 2 === 0 ? b.patch[0] : b.patch[1];
    ctx.globalAlpha = b.id === 'foundry' && i % 2 === 1 ? 0.55 : 0.72;
    for (const off of [-w, 0, w]) {
      const cx = px + off;
      if (cx + rx < 0 || cx - rx > w) continue;
      ctx.beginPath();
      ctx.ellipse(cx, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  if (b.id === 'foundry') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 9; i++) {
      const baseX = hashUnit(i * 19.1 + 7) * w;
      const cy = 28 + hashUnit(i * 31.7 + 3) * Math.max(40, h - 64);
      const len = 34 + hashUnit(i * 11.3) * 48;
      for (const off of [-w, 0, w]) {
        const cx = baseX + off;
        if (cx + len < -8 || cx > w + 8) continue;
        ctx.strokeStyle = b.patch[1];
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + len * 0.38, cy + 5);
        ctx.lineTo(cx + len * 0.72, cy - 3);
        ctx.lineTo(cx + len, cy + 4);
        ctx.stroke();
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  } else {
    for (let i = 0; i < 14; i++) {
      const tx = ((i + 0.35 + hashUnit(i * 7.1) * 0.35) / 14) * w;
      drawThreeBladeGrassTuft(ctx, tx, 15 + (i % 3) * 2, 0.95 + (i % 2) * 0.15, b);
    }
    for (let i = 0; i < 10; i++) {
      const baseX = hashUnit(i * 41.3 + 5.9) * w;
      const ty = 46 + hashUnit(i * 53.1 + 1.3) * Math.max(36, h - 84);
      const s = 0.72 + hashUnit(i * 9.7) * 0.25;
      for (const off of [-w, 0, w]) {
        const tx = baseX + off;
        if (tx + 14 < 0 || tx - 14 > w) continue;
        drawThreeBladeGrassTuft(ctx, tx, ty, s, b);
      }
    }
  }

  // Small 8px-14px flat hand-inked pebbles scattered sparsely (wrapped seamlessly)
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = CEL_INK;
  for (let i = 0; i < 14; i++) {
    const baseX = hashUnit(i * 61.7 + 11) * w;
    const py = 26 + hashUnit(i * 73.3 + 3) * Math.max(40, h - 54);
    const rx = 4 + hashUnit(i * 17.1) * 3;
    const ry = 2.4 + hashUnit(i * 21.7) * 1.6;
    ctx.fillStyle = i % 3 === 0 ? b.pebble[0] : b.pebble[1];
    for (const off of [-w, 0, w]) {
      const px = baseX + off;
      if (px + rx + 2 < 0 || px - rx - 2 > w) continue;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

export function getOrBakeRoadTileSurface(
  ctx: CanvasRenderingContext2D,
  theme: MapVisualTheme,
  totalH: number,
  biomeTheme?: string,
): CachedGroundTile | null {
  const biome = resolveBeltBiome(theme.themeStyle, biomeTheme);
  const hKey = Math.max(160, Math.min(480, Math.round(totalH / 16) * 16));
  const key = `${biome.variant}:${hKey}`;
  const existing = groundTileCacheByCtx.get(ctx);
  if (existing && existing.key === key) return existing;

  const tileW = 1024;
  const off = createOffscreen2d(tileW, hKey);
  if (!off) return null;

  paintMatteGroundFieldTile(off.ctx, tileW, hKey, biome);
  releaseOffscreenSurface(existing?.surface);
  const baked: CachedGroundTile = { key, surface: off.surface, width: tileW, height: hKey };
  groundTileCacheByCtx.set(ctx, baked);
  return baked;
}
