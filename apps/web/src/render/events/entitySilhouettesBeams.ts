import { WEAPON_BY_ID, clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import { drawStageItemIcon } from '../weapons/weaponVectorDraw.js';
import { EMPTY_LINE_DASH } from './eventCommon.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';
import { isPickupKind } from './eventVisualInference.js';

const THROWN_SPIN_DASH: number[] = [10, 6];
const MAX_BEAM_GRADIENT_CACHE = 24;
const MAX_TOP_TAPER_GRADIENT_CACHE = 64;
const solarBeamGradCacheByCtx = new WeakMap<
  CanvasRenderingContext2D,
  Map<number, CanvasGradient>
>();
const frostLanceGradCacheByCtx = new WeakMap<
  CanvasRenderingContext2D,
  Map<number, CanvasGradient>
>();
const topEdgeTaperGradCacheByCtx = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();

function evictOldestIfFull<K>(map: Map<K, CanvasGradient>, maxSize: number): void {
  if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

function getCachedSolarBeamGradient(ctx: CanvasRenderingContext2D, hh: number): CanvasGradient {
  const key = Math.max(4, Math.round(hh));
  let map = solarBeamGradCacheByCtx.get(ctx);
  if (!map) {
    map = new Map();
    solarBeamGradCacheByCtx.set(ctx, map);
  }
  const existing = map.get(key);
  if (existing) return existing;
  evictOldestIfFull(map, MAX_BEAM_GRADIENT_CACHE);
  const grad = ctx.createLinearGradient(0, -key, 0, key);
  grad.addColorStop(0, '#F4C430');
  grad.addColorStop(0.5, '#FFFFFF');
  grad.addColorStop(1, '#F4C430');
  map.set(key, grad);
  return grad;
}

function getCachedFrostLanceGradient(ctx: CanvasRenderingContext2D, r: number): CanvasGradient {
  const key = Math.max(4, Math.round(r));
  let map = frostLanceGradCacheByCtx.get(ctx);
  if (!map) {
    map = new Map();
    frostLanceGradCacheByCtx.set(ctx, map);
  }
  const existing = map.get(key);
  if (existing) return existing;
  evictOldestIfFull(map, MAX_BEAM_GRADIENT_CACHE);
  const grad = ctx.createLinearGradient(-key * 1.4, 0, key * 1.6, 0);
  grad.addColorStop(0, '#0284C7');
  grad.addColorStop(0.55, '#38BDF8');
  grad.addColorStop(1, '#F0F9FF');
  map.set(key, grad);
  return grad;
}

export const drawRailBeamSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time, baseAlpha) => {
  const w = ent.w ?? Math.max(240, r * 12);
  const h = ent.h ?? Math.max(28, r * 1.5);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pulse = 0.85 + Math.sin(time * 48) * 0.15;

  ctx.save();
  ctx.globalAlpha = baseAlpha * 0.52 * pulse;
  ctx.fillStyle = '#6366F1';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, w, h, hh);
  ctx.fill();

  ctx.globalAlpha = baseAlpha * 0.95;
  ctx.fillStyle = '#22D3EE';
  ctx.fillRect(-hw + 4, -hh * 0.72, w - 8, h * 0.24);
  ctx.fillRect(-hw + 4, hh * 0.48, w - 8, h * 0.24);

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh * 0.34, w, h * 0.68, hh * 0.34);
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, w, h, hh);
  ctx.stroke();

  // Sharp forward-sweeping plasma chevrons along rail lance (replaces plain ellipses)
  ctx.strokeStyle = '#A5F3FC';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  const dir = (ent.dirX ?? 1) >= 0 ? 1 : -1;
  const ringStep = Math.max(56, w / 8);
  for (let x = -hw + ((time * 420) % ringStep); x < hw - 12; x += ringStep) {
    ctx.beginPath();
    ctx.moveTo(x - dir * 8, -hh * 0.92);
    ctx.lineTo(x + dir * 7, 0);
    ctx.lineTo(x - dir * 8, hh * 0.92);
    ctx.stroke();
  }
  ctx.restore();
};

export const drawSolarBeamSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time, baseAlpha) => {
  const w = ent.w ?? Math.max(320, r * 14);
  const h = ent.h ?? Math.max(56, r * 2.4);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pulse = 0.88 + Math.sin(time * 36) * 0.12;

  ctx.save();
  ctx.globalAlpha = baseAlpha * 0.48 * pulse;
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, w, h, hh * 0.6);
  ctx.fill();

  ctx.globalAlpha = baseAlpha * 0.96;
  ctx.fillStyle = getCachedSolarBeamGradient(ctx, hh);
  ctx.beginPath();
  ctx.roundRect(-hw + 4, -hh * 0.68, w - 8, h * 1.36 * 0.5, hh * 0.5);
  ctx.fill();

  // Ornate hexagonal vault aperture crest at origin edge
  const emitterX = (ent.dirX ?? 1) >= 0 ? -hw + 22 : hw - 22;
  ctx.save();
  ctx.translate(emitterX, 0);
  ctx.fillStyle = '#1F2430';
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 3;
  traceRegularPolygon(ctx, 6, hh * 0.54, 0);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#FEF08A';
  const step = Math.max(72, w / 9);
  for (let x = -hw + 24 + ((time * 340) % step); x < hw - 24; x += step) {
    ctx.save();
    ctx.translate(x, Math.sin(x * 0.05 + time * 12) * hh * 0.35);
    traceRegularPolygon(ctx, 4, 8, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
};

export const drawBoomerangSilhouette: EntitySilhouetteDrawer = (ctx, _ent, r, time) => {
  const spin = time * 18;
  ctx.save();
  ctx.rotate(spin);

  // Swept tapered golden wind smear behind boomerang blade (no plain circle stroke)
  ctx.fillStyle = 'rgba(254, 240, 138, 0.58)';
  ctx.beginPath();
  ctx.moveTo(r * 1.06, -r * 0.48);
  ctx.quadraticCurveTo(r * 1.32, r * 0.45, -r * 0.12, r * 1.16);
  ctx.quadraticCurveTo(r * 0.72, r * 0.52, r * 0.78, -r * 0.24);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#F59E0B';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 1.02, -r * 0.52);
  ctx.quadraticCurveTo(0, -r * 0.82, r * 1.02, -r * 0.52);
  ctx.quadraticCurveTo(r * 0.25, 0, 0, r * 0.98);
  ctx.quadraticCurveTo(-r * 0.25, 0, -r * 1.02, -r * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, -r * 0.44);
  ctx.quadraticCurveTo(0, -r * 0.62, r * 0.72, -r * 0.44);
  ctx.stroke();
  ctx.restore();
};

export const drawFrostLanceSilhouette: EntitySilhouetteDrawer = (ctx, ent, r) => {
  const ang =
    Math.hypot(ent.vx, ent.vy) > 5
      ? Math.atan2(ent.vy, ent.vx)
      : Math.atan2(ent.dirY ?? 0, ent.dirX ?? 1);
  ctx.save();
  ctx.rotate(ang);

  ctx.fillStyle = getCachedFrostLanceGradient(ctx, r);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(r * 1.65, 0);
  ctx.lineTo(r * 0.25, -r * 0.56);
  ctx.lineTo(-r * 0.35, -r * 0.28);
  ctx.lineTo(-r * 1.25, -r * 0.68);
  ctx.lineTo(-r * 0.85, 0);
  ctx.lineTo(-r * 1.25, r * 0.68);
  ctx.lineTo(-r * 0.35, r * 0.28);
  ctx.lineTo(r * 0.25, r * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.65, 0);
  ctx.lineTo(r * 1.35, 0);
  ctx.stroke();
  ctx.restore();
};

export const BEAM_TOP_FADE_SPAN = 84;
export const BEAM_VIEWPORT_PAD = 140;

/**
 * Returns a vertical linear gradient that gently fades a top-edge sky strike/column from
 * transparent at `fadeStartY` to full `solidColor` at `fadeEndY` so beams emerge organically
 * beneath the top HUD rail rather than slamming as a flat hard-edged bar.
 */
export function createTopEdgeTaperStyle(
  ctx: CanvasRenderingContext2D,
  fadeStartY: number,
  fadeEndY: number,
  solidColor: string,
): string | CanvasGradient {
  if (fadeEndY <= fadeStartY + 1 || typeof ctx.createLinearGradient !== 'function') {
    return solidColor;
  }
  const qStartY = Math.round(fadeStartY / 4) * 4;
  const qEndY = Math.max(qStartY + 4, Math.round(fadeEndY / 4) * 4);
  const key = `${qStartY}:${qEndY}:${solidColor}`;
  let map = topEdgeTaperGradCacheByCtx.get(ctx);
  if (!map) {
    map = new Map();
    topEdgeTaperGradCacheByCtx.set(ctx, map);
  }
  const existing = map.get(key);
  if (existing) return existing;
  evictOldestIfFull(map, MAX_TOP_TAPER_GRADIENT_CACHE);
  const grad = ctx.createLinearGradient(0, qStartY, 0, qEndY);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.24, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, solidColor);
  map.set(key, grad);
  return grad;
}

export const drawThrownWeaponSilhouette: EntitySilhouetteDrawer = (
  ctx,
  ent,
  r,
  time,
  baseAlpha,
  maxSpriteScale,
) => {
  const spin = time * (ent.vx >= 0 ? 16 : -16);
  const weaponKind = isPickupKind(ent.tag) ? ent.tag : null;
  const weaponDef = weaponKind ? WEAPON_BY_ID[weaponKind] : null;
  const accent = weaponDef?.color ?? ent.color ?? CANVAS_GOLD;

  // Swept spinning speed-crescent wake (hoisted dash, no plain closed ring)
  ctx.save();
  ctx.rotate(spin);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = baseAlpha * 0.65;
  ctx.lineWidth = 2.8;
  ctx.setLineDash(THROWN_SPIN_DASH);
  ctx.beginPath();
  ctx.moveTo(r * 1.1, -r * 0.35);
  ctx.quadraticCurveTo(r * 1.35, r * 0.48, -r * 0.45, r * 1.15);
  ctx.stroke();
  ctx.setLineDash(EMPTY_LINE_DASH);
  ctx.globalAlpha = baseAlpha;

  if (weaponKind) {
    drawStageItemIcon(ctx, weaponKind, r * 0.92, time, maxSpriteScale);
  } else {
    ctx.fillStyle = accent;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.1);
    ctx.lineTo(r * 0.55, -r * 0.1);
    ctx.lineTo(r * 0.25, r * 0.95);
    ctx.lineTo(-r * 0.25, r * 0.95);
    ctx.lineTo(-r * 0.55, -r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (ent.emoji) {
      ctx.font = `${Math.round(clamp(r * 0.95, 12, 32))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ent.emoji, 0, 1);
    }
  }
  ctx.restore();
};
