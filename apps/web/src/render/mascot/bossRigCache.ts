import { clamp } from '@monkeys-law/shared';
import type { MapId, PackedPlayer } from '@monkeys-law/shared';
import {
  CelSpriteLruCache,
  quantizeEntityRasterScale,
  resolveCelContextScale,
  type CachedCelSprite,
} from '../celSpriteCacheUtils.js';
import { actorAttackDrive } from './mascotTypes.js';
import { CEL_INK } from './celArtStyle.js';
import { getHitFlashSource } from './hitFlashScratch.js';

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

function getRigPart(
  ctx: CanvasRenderingContext2D,
  tier: 'boss' | 'minion',
  cacheKey: string,
  worldW: number,
  worldH: number,
  originX: number,
  originY: number,
  bakeFn: (targetCtx: CanvasRenderingContext2D) => void,
  maxSpriteScale: number,
): CachedCelSprite | null {
  const source = getHitFlashSource(ctx);
  const lru = tier === 'boss' ? bossRigLru : minionRigLru;
  const rawScale = resolveCelContextScale(source ?? ctx);
  const rasterScale = quantizeEntityRasterScale(rawScale, worldW, worldH, maxSpriteScale);
  const fullKey = `${cacheKey}@${rasterScale}`;
  // A hit flash reuses the scene's rigid parts while its animated limbs retain their live pose.
  // A miss paints the silhouette directly instead of allocating an atlas entry for the flash.
  if (source) return lru.getCached(source, fullKey) ?? null;
  return lru.getOrBake(
    ctx,
    fullKey,
    { width: worldW, height: worldH, originX, originY, rasterScale },
    bakeFn,
  );
}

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
  const sprite = getRigPart(
    ctx,
    tier,
    cacheKey,
    worldW,
    worldH,
    originX,
    originY,
    bakeFn,
    maxSpriteScale,
  );
  if (sprite)
    ctx.drawImage(sprite.surface, sprite.offsetX, sprite.offsetY, sprite.width, sprite.height);
  else bakeFn(ctx);
}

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
  const qr = quantizeRigRadius(r);
  const sprite = getRigPart(
    ctx,
    tier,
    `${cacheKey}:${qr}`,
    qr * worldWMult,
    qr * worldHMult,
    qr * originXMult,
    qr * originYMult,
    (c) => bakeFn(c, qr),
    maxSpriteScale,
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
  const drive = actorAttackDrive(p);
  return 1 + (drive < 0 ? -drive * 0.18 : drive * 0.06);
}

export function computeWeaponWindupAngle(p: PackedPlayer): number {
  const drive = actorAttackDrive(p);
  const up =
    p.actionState === 'up_tilt' ||
    p.actionState === 'up_smash' ||
    p.actionState === 'up_special' ||
    p.actionState === 'up_air';
  if (up) return -drive * (drive < 0 ? 0.55 : 1.22);
  return drive * (drive < 0 ? 1.48 : 0.52);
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

/** An elite's charge travels along its wielded edge in the weapon's own coordinate frame. */
export function drawWeaponChargeRim(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  color: string,
  x: number,
  y: number,
  bendX: number,
  bendY: number,
  tipX: number,
  tipY: number,
): void {
  const drive = -actorAttackDrive(p);
  if (drive <= 0.55) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.4 + drive * 1.15;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(x * r, y * r);
  ctx.quadraticCurveTo(bendX * r, bendY * r, tipX * r, tipY * r);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tipX * r, tipY * r);
  ctx.lineTo((tipX * 0.75 + bendX * 0.25) * r, (tipY * 0.75 + bendY * 0.25) * r);
  ctx.strokeStyle = '#fff0cd';
  ctx.lineWidth = 1.1;
  ctx.stroke();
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
