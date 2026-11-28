import { buildCanonicalSketchStrokes, clamp } from '@monkeys-law/shared';
import type { PackedPlatform, SketchDisplayMode, SketchVectorDef } from '@monkeys-law/shared';
import {
  CelSpriteLruCache,
  quantizeEntityRasterScale,
  resolveCelContextScale,
} from '../celSpriteCacheUtils.js';
import type { CachedCelSprite } from '../celSpriteCacheUtils.js';
import { CEL_INK } from '../mascot/celArtStyle.js';
import type { FighterHandRig } from '../mascot/mascotTypes.js';
import { drawMeleeSwingSmear } from '../weapons/meleeWeapons.js';
import {
  getSketchDefById,
  getSketchDefCacheRev,
  getSketchDefForPlatformId,
  getSketchDisplayMode,
  setSketchCacheInvalidator,
} from './sketchStore.js';
import { paintSketchToContext } from './sketchVectorPaint.js';

export const MAX_SPRITE_CACHE_ENTRIES = 64;

const SCOPE_LASER_DASH: readonly number[] = [7, 5];

function createFallbackPlatformDef(
  id: string,
  kind: 'platform' | 'wall' | 'spring',
  color: string,
  accentColor: string,
  aspectRatio: number,
): SketchVectorDef {
  return Object.freeze({
    id,
    ownerId: 'arena',
    kind,
    attachment: 'none',
    weaponKind: null,
    color,
    accentColor,
    sizeRatio: 0.5,
    aspectRatio,
    peeledFromWall: false,
    strokes: Object.freeze(buildCanonicalSketchStrokes(kind, 'none')),
  });
}

const FALLBACK_INK_PLATFORM_DEF = createFallbackPlatformDef(
  '__fallback_ink_platform',
  'platform',
  '#FDE047',
  '#F97316',
  4,
);
const FALLBACK_INK_WALL_DEF = createFallbackPlatformDef(
  '__fallback_ink_wall',
  'wall',
  '#67E8F9',
  '#0EA5E9',
  0.25,
);
const FALLBACK_INK_SPRING_DEF = createFallbackPlatformDef(
  '__fallback_ink_spring',
  'spring',
  '#86EFAC',
  '#10B981',
  2.5,
);

const spriteCache = new CelSpriteLruCache(MAX_SPRITE_CACHE_ENTRIES, 'sketch');

interface CachedKeySlot {
  rev: number;
  displayMode: SketchDisplayMode;
  qw: number;
  qh: number;
  scale: number;
  key: string;
}

const defKeySlotCache = new WeakMap<SketchVectorDef, CachedKeySlot>();

function resolveSketchSpriteKey(
  def: SketchVectorDef,
  rev: number,
  displayMode: SketchDisplayMode,
  qw: number,
  qh: number,
  scale: number,
): string {
  const slot = defKeySlotCache.get(def);
  if (
    slot &&
    slot.rev === rev &&
    slot.displayMode === displayMode &&
    slot.qw === qw &&
    slot.qh === qh &&
    slot.scale === scale
  ) {
    return slot.key;
  }
  const key = `${rev}:${def.id}:${displayMode}:${qw}x${qh}@${scale}`;
  if (slot) {
    slot.rev = rev;
    slot.displayMode = displayMode;
    slot.qw = qw;
    slot.qh = qh;
    slot.scale = scale;
    slot.key = key;
  } else {
    defKeySlotCache.set(def, { rev, displayMode, qw, qh, scale, key });
  }
  return key;
}

const reusableBakeSpec = {
  width: 0,
  height: 0,
  originX: 0,
  originY: 0,
  rasterScale: 1,
  requireFullCanvas2d: true,
};
let pendingBakeDef: SketchVectorDef | null = null;
let pendingBakeW = 0;
let pendingBakeH = 0;
let pendingBakeMode: SketchDisplayMode = 'stylized';

function bakePendingSketch(targetCtx: CanvasRenderingContext2D): void {
  if (!pendingBakeDef) return;
  paintSketchToContext(targetCtx, pendingBakeDef, pendingBakeW, pendingBakeH, pendingBakeMode);
}

function getOrBakeSketchSprite(
  ctx: CanvasRenderingContext2D,
  def: SketchVectorDef,
  logicalW: number,
  logicalH: number,
  maxSpriteScale = 2,
): CachedCelSprite | null {
  const displayMode = getSketchDisplayMode();
  const qw = Math.max(24, Math.round(logicalW / 4) * 4);
  const qh = Math.max(24, Math.round(logicalH / 4) * 4);
  const scale = quantizeEntityRasterScale(
    resolveCelContextScale(ctx),
    qw,
    qh,
    clamp(maxSpriteScale, 1, 2),
  );
  const rev = getSketchDefCacheRev(def);
  const key = resolveSketchSpriteKey(def, rev, displayMode, qw, qh, scale);

  reusableBakeSpec.width = qw;
  reusableBakeSpec.height = qh;
  reusableBakeSpec.originX = qw * 0.5;
  reusableBakeSpec.originY = qh * 0.5;
  reusableBakeSpec.rasterScale = scale;
  pendingBakeDef = def;
  pendingBakeW = qw;
  pendingBakeH = qh;
  pendingBakeMode = displayMode;
  try {
    return spriteCache.getOrBake(ctx, key, reusableBakeSpec, bakePendingSketch);
  } finally {
    pendingBakeDef = null;
  }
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
    ctx.setLineDash(SCOPE_LASER_DASH as number[]);
    ctx.beginPath();
    ctx.moveTo(logicalW * 0.45, -2);
    ctx.lineTo(logicalW * 0.45 + 150, -2);
    ctx.stroke();
    ctx.restore();
  }

  const sprite = getOrBakeSketchSprite(ctx, def, logicalW, logicalH, maxSpriteScale);
  const drawOffsetX = def.kind === 'explosive' ? logicalW * 0.14 : logicalW * 0.24;
  if (sprite) {
    ctx.drawImage(
      sprite.surface,
      drawOffsetX + sprite.offsetX,
      sprite.offsetY,
      sprite.width,
      sprite.height,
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
  const effectiveDef: SketchVectorDef =
    def ??
    (plat.styleTag === 'ink_wall'
      ? FALLBACK_INK_WALL_DEF
      : plat.styleTag === 'ink_spring'
        ? FALLBACK_INK_SPRING_DEF
        : FALLBACK_INK_PLATFORM_DEF);

  ctx.save();
  if (plat.styleTag === 'ink_spring') {
    const squash = 1 + Math.sin(time * 7 + plat.x * 0.05) * 0.04;
    ctx.scale(1 / squash, squash);
  }

  const padW = plat.w + 18;
  const padH = Math.max(plat.h + 18, 28);
  const sprite = getOrBakeSketchSprite(ctx, effectiveDef, padW, padH, maxSpriteScale);
  if (sprite) {
    ctx.drawImage(sprite.surface, sprite.offsetX, sprite.offsetY, sprite.width, sprite.height);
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

export function clearSketchSpriteCache(ctx?: CanvasRenderingContext2D): void {
  spriteCache.clear(ctx);
}

export function getSketchSpriteCacheSize(ctx?: CanvasRenderingContext2D): number {
  return spriteCache.size(ctx);
}

setSketchCacheInvalidator(() => clearSketchSpriteCache());
