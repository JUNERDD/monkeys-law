import { clamp } from '@monkeys-law/shared';
import type { MapId, PackedPlayer } from '@monkeys-law/shared';
import {
  CelSpriteLruCache,
  quantizeEntityRasterScale,
  resolveCelContextScale,
} from '../celSpriteCacheUtils.js';
import { CEL_INK, CEL_INNER_LINE, getContourWidth } from './celArtStyle.js';
import { isHitFlashScratchContext } from './hitFlashScratch.js';

export interface RigRenderContext {
  readonly mapId?: MapId;
  readonly isCycle2?: boolean;
  readonly maxSpriteScale?: number;
}

export interface BossRigDrawParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly p: PackedPlayer;
  readonly r: number;
  readonly time: number;
  readonly phase: 1 | 2 | 3;
  readonly partMask: number;
  readonly isCycle2: boolean;
  readonly deadEyes: boolean;
  readonly mapId?: MapId;
  readonly maxSpriteScale?: number;
}

const MAX_RIG_CACHE_ENTRIES = 64;
const MAX_MINION_CACHE_ENTRIES = 72;
const bossRigLru = new CelSpriteLruCache(MAX_RIG_CACHE_ENTRIES, 'boss-rig-parts');
const minionRigLru = new CelSpriteLruCache(MAX_MINION_CACHE_ENTRIES, 'minion-rig-parts');

export function clearBossRigCache(ctx?: CanvasRenderingContext2D): void {
  bossRigLru.clear(ctx);
}

export function clearMinionRigCache(ctx?: CanvasRenderingContext2D): void {
  minionRigLru.clear(ctx);
}

export function getBossRigCacheSize(ctx?: CanvasRenderingContext2D): number {
  return bossRigLru.size(ctx);
}

export function getMinionRigCacheSize(ctx?: CanvasRenderingContext2D): number {
  return minionRigLru.size(ctx);
}

export function isRigPartEnabled(partMask: number, bit: number): boolean {
  return (partMask & (1 << bit)) !== 0;
}

export function resolveEffectivePartMask(p: PackedPlayer): number {
  return p.rigPartMask !== undefined ? p.rigPartMask : 0xffff;
}

export function resolveBossPhase(p: PackedPlayer): 1 | 2 | 3 {
  const raw = p.bossPhase ?? 1;
  if (raw >= 3) return 3;
  if (raw === 2 || p.bossEnraged === true) return 2;
  return 1;
}

export function quantizeRigRadius(r: number): number {
  return Math.max(16, Math.round(r / 4) * 4);
}

/**
 * Draws a rigid cel-vector rig part from the OffscreenCanvas LRU cache (with VRAM budget
 * accounting and mobile 1024x512 clamping), falling back to direct vector painting in
 * headless/mock contexts without OffscreenCanvas support.
 */
export function drawCachedRigPart(
  ctx: CanvasRenderingContext2D,
  tier: 'boss' | 'minion',
  cacheKey: string,
  worldW: number,
  worldH: number,
  originX: number,
  originY: number,
  bakeFn: (targetCtx: CanvasRenderingContext2D) => void,
  maxSpriteScale = 2,
): void {
  // Never allocate/leak OffscreenCanvas LRU entries keyed to the ephemeral hitFlashScratch ctx;
  // draw vector silhouette directly onto the 160x160 scratch surface instead.
  if (isHitFlashScratchContext(ctx)) {
    bakeFn(ctx);
    return;
  }
  const lru = tier === 'boss' ? bossRigLru : minionRigLru;
  const rawScale = resolveCelContextScale(ctx);
  const rasterScale = quantizeEntityRasterScale(rawScale, worldW, worldH, maxSpriteScale);
  const fullKey = `${cacheKey}@${rasterScale}`;
  const drawn = lru.drawOrBake(
    ctx,
    fullKey,
    { width: worldW, height: worldH, originX, originY, rasterScale },
    bakeFn,
  );
  if (!drawn) {
    bakeFn(ctx);
  }
}

/**
 * Scales `drawCachedRigPart` cleanly from quantized `qr` to exact runtime radius `r` so cached
 * OffscreenCanvas sprites never mismatch bounds while keeping hitFlashScratch bypass exact.
 */
export function drawScaledRigPart(
  ctx: CanvasRenderingContext2D,
  tier: 'boss' | 'minion',
  cacheKey: string,
  r: number,
  worldWMult: number,
  worldHMult: number,
  originXMult: number,
  originYMult: number,
  bakeFn: (targetCtx: CanvasRenderingContext2D, radius: number) => void,
  maxSpriteScale = 2,
): void {
  if (isHitFlashScratchContext(ctx)) {
    bakeFn(ctx, r);
    return;
  }
  const qr = quantizeRigRadius(r);
  const lru = tier === 'boss' ? bossRigLru : minionRigLru;
  const worldW = qr * worldWMult;
  const worldH = qr * worldHMult;
  const rawScale = resolveCelContextScale(ctx);
  const rasterScale = quantizeEntityRasterScale(rawScale, worldW, worldH, maxSpriteScale);
  const sprite = lru.getOrBake(
    ctx,
    `${cacheKey}:${qr}@${rasterScale}`,
    {
      width: worldW,
      height: worldH,
      originX: qr * originXMult,
      originY: qr * originYMult,
      rasterScale,
    },
    (c) => bakeFn(c, qr),
  );
  if (!sprite) {
    bakeFn(ctx, r);
    return;
  }
  const ratio = r / qr;
  ctx.drawImage(
    sprite.surface,
    sprite.offsetX * ratio,
    sprite.offsetY * ratio,
    sprite.width * ratio,
    sprite.height * ratio,
  );
}

export function computeWeaponWindupBoost(p: PackedPlayer): number {
  const st = p.actionState;
  if (
    st === 'jab_1' ||
    st === 'jab_2' ||
    st === 'jab_3' ||
    st === 'forward_tilt' ||
    st === 'up_tilt' ||
    st === 'side_smash' ||
    st === 'up_smash' ||
    st === 'special' ||
    st === 'down_special' ||
    st === 'smash_charge'
  ) {
    return p.actionTick <= 14 ? 1.18 : 1.06;
  }
  return 1.0;
}

export function computeWeaponWindupAngle(p: PackedPlayer): number {
  const st = p.actionState;
  if (st === 'smash_charge') return -1.35 - clamp(p.chargeRatio, 0, 1) * 0.45;
  if (
    st === 'jab_1' ||
    st === 'jab_2' ||
    st === 'jab_3' ||
    st === 'forward_tilt' ||
    st === 'side_smash' ||
    st === 'special'
  ) {
    if (p.actionTick < 10) return -1.25;
    if (p.actionTick < 18) return 0.55;
    return 0.12;
  }
  if (st === 'up_tilt' || st === 'up_smash' || st === 'up_special') {
    return p.actionTick < 10 ? 0.4 : -1.15;
  }
  return 0;
}

export function drawInkPoly(
  ctx: CanvasRenderingContext2D,
  pts: readonly (readonly [number, number])[],
  fill: string,
  inkW: number,
): void {
  if (pts.length < 3) return;
  ctx.fillStyle = fill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i]![0], pts[i]![1]);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

export function drawEliteTelegraphArc(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  active: boolean,
): void {
  if (!active) return;
  ctx.save();
  ctx.globalAlpha = 0.65;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = getContourWidth(r, 0.9);
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(r * 0.28, r * 0.52, r * 1.15, -0.55, 0.55);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = CEL_INNER_LINE + 0.8;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Pre-allocated secondary spring pool for cape/ribbon/banner/chain lag without hot-path GC.
 */
const SECONDARY_POOL_MAX = 32;
const springKeys: string[] = [];
const springVals = new Float32Array(SECONDARY_POOL_MAX);
const springVels = new Float32Array(SECONDARY_POOL_MAX);

export function sampleSecondaryLag(
  actorId: string,
  target: number,
  stiffness = 18,
  damping = 0.78,
): number {
  let idx = springKeys.indexOf(actorId);
  if (idx === -1) {
    if (springKeys.length < SECONDARY_POOL_MAX) {
      idx = springKeys.length;
      springKeys.push(actorId);
    } else {
      idx = 0;
      springKeys[0] = actorId;
    }
    springVals[idx] = target;
    springVels[idx] = 0;
  }
  const cur = springVals[idx]!;
  let vel = springVels[idx]!;
  vel = (vel + (target - cur) * stiffness * 0.016) * damping;
  const next = clamp(cur + vel * 0.016, -2.5, 2.5);
  springVals[idx] = next;
  springVels[idx] = vel;
  return next;
}

export function clearSecondarySpringPool(): void {
  springKeys.length = 0;
  springVals.fill(0);
  springVels.fill(0);
}
