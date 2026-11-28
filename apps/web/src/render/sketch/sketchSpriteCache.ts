import { buildCanonicalSketchStrokes, clamp } from '@monkeys-law/shared';
import type { PackedPlatform, SketchVectorDef } from '@monkeys-law/shared';
import { CEL_INK } from '../mascot/celArtStyle.js';
import type { FighterHandRig } from '../mascot/mascotTypes.js';
import { drawMeleeSwingSmear } from '../weapons/meleeWeapons.js';
import {
  getSketchDefById,
  getSketchDefForPlatformId,
  getSketchDisplayMode,
} from './sketchStore.js';
import { paintSketchToContext } from './sketchVectorPaint.js';

const MAX_SPRITE_CACHE_ENTRIES = 64;

interface CachedSketchSprite {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly logicalW: number;
  readonly logicalH: number;
}

const spriteCache = new Map<string, CachedSketchSprite>();

function createScratchSurface(
  pixelW: number,
  pixelH: number,
): { canvas: HTMLCanvasElement | OffscreenCanvas; ctx: CanvasRenderingContext2D } | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    const off = new OffscreenCanvas(pixelW, pixelH);
    const ctx = off.getContext('2d') as unknown as CanvasRenderingContext2D | null;
    if (ctx) return { canvas: off, ctx };
  }
  if (typeof document !== 'undefined') {
    const el = document.createElement('canvas');
    el.width = pixelW;
    el.height = pixelH;
    const ctx = el.getContext('2d');
    if (ctx) return { canvas: el, ctx };
  }
  return null;
}

function getOrBakeSketchSprite(
  def: SketchVectorDef,
  logicalW: number,
  logicalH: number,
  maxSpriteScale = 2,
): CachedSketchSprite | null {
  const displayMode = getSketchDisplayMode();
  const qw = Math.max(24, Math.round(logicalW / 4) * 4);
  const qh = Math.max(24, Math.round(logicalH / 4) * 4);
  const scale = clamp(maxSpriteScale, 1, 2);
  const key = `${def.id}:${displayMode}:${qw}x${qh}@${scale}`;
  const hit = spriteCache.get(key);
  if (hit) return hit;

  const surface = createScratchSurface(Math.ceil(qw * scale), Math.ceil(qh * scale));
  if (!surface) return null;

  surface.ctx.save();
  surface.ctx.scale(scale, scale);
  surface.ctx.translate(qw * 0.5, qh * 0.5);
  paintSketchToContext(surface.ctx, def, qw, qh, displayMode);
  surface.ctx.restore();

  const entry: CachedSketchSprite = { canvas: surface.canvas, logicalW: qw, logicalH: qh };
  spriteCache.set(key, entry);
  while (spriteCache.size > MAX_SPRITE_CACHE_ENTRIES) {
    const oldest = spriteCache.keys().next().value;
    if (!oldest) break;
    spriteCache.delete(oldest);
  }
  return entry;
}

export function drawHeldSketchWeapon(
  ctx: CanvasRenderingContext2D,
  sketchId: string,
  visualR: number,
  handRig: FighterHandRig,
  time: number,
  maxSpriteScale = 2,
): boolean {
  const def = getSketchDefById(sketchId);
  if (!def) return false;

  const sizeBoost = 0.82 + def.sizeRatio * 0.62;
  const logicalW = clamp(visualR * 2.3 * sizeBoost, 44, 108);
  const logicalH = clamp(
    def.kind === 'explosive' ? logicalW * 0.92 : logicalW / clamp(def.aspectRatio, 0.65, 2.6),
    34,
    84,
  );

  ctx.save();
  ctx.translate(handRig.weaponAnchorX, handRig.weaponAnchorY);

  if (handRig.weaponSwingActive && def.kind === 'melee') {
    drawMeleeSwingSmear(ctx, visualR, handRig.weaponSwingFade, def.color, 1.85 * sizeBoost);
  }

  ctx.rotate(handRig.weaponAngle);

  if (def.attachment === 'scope' && def.kind === 'ranged') {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.58)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(logicalW * 0.45, -2);
    ctx.lineTo(logicalW * 0.45 + 150, -2);
    ctx.stroke();
    ctx.restore();
  }

  const sprite = getOrBakeSketchSprite(def, logicalW, logicalH, maxSpriteScale);
  const drawOffsetX = def.kind === 'explosive' ? logicalW * 0.14 : logicalW * 0.24;
  if (sprite) {
    ctx.drawImage(
      sprite.canvas as CanvasImageSource,
      drawOffsetX - sprite.logicalW * 0.5,
      -sprite.logicalH * 0.5,
      sprite.logicalW,
      sprite.logicalH,
    );
  } else {
    ctx.translate(drawOffsetX, 0);
    paintSketchToContext(ctx, def, logicalW, logicalH, getSketchDisplayMode());
  }

  if (def.kind === 'explosive') {
    const sparkPulse = 2.6 + Math.sin(time * 26) * 1.1;
    ctx.fillStyle = Math.sin(time * 22) > 0 ? '#FEF08A' : '#FF595E';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(drawOffsetX + logicalW * 0.22, -logicalH * 0.34, sparkPulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
  return true;
}

export function drawInkSketchPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  time: number,
  maxSpriteScale = 2,
): void {
  const def = getSketchDefForPlatformId(plat.id);
  const fallbackKind =
    plat.styleTag === 'ink_wall' ? 'wall' : plat.styleTag === 'ink_spring' ? 'spring' : 'platform';
  const effectiveDef: SketchVectorDef = def ?? {
    id: plat.id,
    ownerId: 'arena',
    kind: fallbackKind,
    attachment: 'none',
    weaponKind: null,
    color: fallbackKind === 'spring' ? '#86EFAC' : fallbackKind === 'wall' ? '#67E8F9' : '#FDE047',
    accentColor:
      fallbackKind === 'spring' ? '#10B981' : fallbackKind === 'wall' ? '#0EA5E9' : '#F97316',
    sizeRatio: 0.5,
    aspectRatio: plat.w / Math.max(1, plat.h),
    peeledFromWall: false,
    strokes: buildCanonicalSketchStrokes(fallbackKind, 'none'),
  };

  ctx.save();
  if (plat.styleTag === 'ink_spring') {
    const squash = 1 + Math.sin(time * 7 + plat.x * 0.05) * 0.04;
    ctx.scale(1 / squash, squash);
  }

  const padW = plat.w + 18;
  const padH = Math.max(plat.h + 18, 28);
  const sprite = getOrBakeSketchSprite(effectiveDef, padW, padH, maxSpriteScale);
  if (sprite) {
    ctx.drawImage(
      sprite.canvas as CanvasImageSource,
      -sprite.logicalW * 0.5,
      -sprite.logicalH * 0.5,
      sprite.logicalW,
      sprite.logicalH,
    );
  } else {
    paintSketchToContext(ctx, effectiveDef, padW, padH, getSketchDisplayMode());
  }

  if (plat.styleTag === 'ink_wall') {
    const sweep = ((time * 1.1 + plat.x * 0.01) % 1) * plat.h - plat.h * 0.5;
    ctx.strokeStyle = 'rgba(255, 253, 245, 0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-plat.w * 0.25, sweep - 12);
    ctx.lineTo(plat.w * 0.25, sweep + 12);
    ctx.stroke();
  }

  ctx.restore();
}

export function clearSketchSpriteCache(): void {
  spriteCache.clear();
}
