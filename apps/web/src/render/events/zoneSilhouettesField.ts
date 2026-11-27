import { ZONE_MAX_ALPHA, clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import { EMPTY_LINE_DASH } from './eventCommon.js';
import type { ZoneSilhouetteDrawer } from './eventCommon.js';

const MAX_ZONE_GRADIENT_CACHE = 24;
const WIND_TUNNEL_DASH: number[] = [14, 10];
const VORTEX_RING_MULTS = [0.94, 0.66] as const;
const iceGradCacheByCtx = new WeakMap<CanvasRenderingContext2D, Map<number, CanvasGradient>>();
const vortexGradCacheByCtx = new WeakMap<CanvasRenderingContext2D, Map<number, CanvasGradient>>();
const acidGradCacheByCtx = new WeakMap<CanvasRenderingContext2D, Map<number, CanvasGradient>>();

function evictOldestZoneGrad(map: Map<number, CanvasGradient>): void {
  if (map.size >= MAX_ZONE_GRADIENT_CACHE) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

function getCachedIceGradient(
  ctx: CanvasRenderingContext2D,
  bhw: number,
  bhh: number,
): CanvasGradient {
  const qw = Math.max(8, Math.round(bhw / 4) * 4);
  const qh = Math.max(8, Math.round(bhh / 4) * 4);
  const key = qw * 65536 + qh;
  let map = iceGradCacheByCtx.get(ctx);
  if (!map) {
    map = new Map();
    iceGradCacheByCtx.set(ctx, map);
  }
  const existing = map.get(key);
  if (existing) return existing;
  evictOldestZoneGrad(map);
  const grad = ctx.createLinearGradient(-qw, -qh, qw, qh);
  grad.addColorStop(0, '#E0F2FE');
  grad.addColorStop(0.5, '#38BDF8');
  grad.addColorStop(1, '#0284C7');
  map.set(key, grad);
  return grad;
}

function getCachedVortexGradient(ctx: CanvasRenderingContext2D, r: number): CanvasGradient {
  const qr = Math.max(8, Math.round(r / 4) * 4);
  let map = vortexGradCacheByCtx.get(ctx);
  if (!map) {
    map = new Map();
    vortexGradCacheByCtx.set(ctx, map);
  }
  const existing = map.get(qr);
  if (existing) return existing;
  evictOldestZoneGrad(map);
  const grad = ctx.createRadialGradient(0, 0, qr * 0.08, 0, 0, qr);
  grad.addColorStop(0, '#3B0764');
  grad.addColorStop(0.55, '#7E22CE');
  grad.addColorStop(1, 'rgba(168, 85, 247, 0.15)');
  map.set(qr, grad);
  return grad;
}

function getCachedAcidGradient(ctx: CanvasRenderingContext2D, phh: number): CanvasGradient {
  const qh = Math.max(8, Math.round(phh / 4) * 4);
  let map = acidGradCacheByCtx.get(ctx);
  if (!map) {
    map = new Map();
    acidGradCacheByCtx.set(ctx, map);
  }
  const existing = map.get(qh);
  if (existing) return existing;
  evictOldestZoneGrad(map);
  const grad = ctx.createLinearGradient(0, -qh, 0, qh);
  grad.addColorStop(0, '#BEF264');
  grad.addColorStop(0.45, '#84CC16');
  grad.addColorStop(1, '#365314');
  map.set(qh, grad);
  return grad;
}

export const drawIceSheetZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { isRectShape, w, h, r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  const boxW = isRectShape ? w : r * 2;
  const boxH = isRectShape ? h : Math.max(46, r * 1.15);
  const bhw = boxW * 0.5;
  const bhh = boxH * 0.5;

  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = getCachedIceGradient(ctx, bhw, bhh);
  ctx.beginPath();
  ctx.roundRect(-bhw, -bhh, boxW, boxH, 10);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-bhw, -bhh, boxW, boxH, 10);
  ctx.clip();
  ctx.globalAlpha = Math.min(ZONE_MAX_ALPHA, maxFillAlpha * 0.85);
  ctx.fillStyle = '#FFFFFF';
  const step = Math.max(48, boxW / 6);
  for (let x = -bhw - 20; x < bhw + 20; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, -bhh);
    ctx.lineTo(x + 14, -bhh);
    ctx.lineTo(x - 8, bhh);
    ctx.lineTo(x - 22, bhh);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#BAE6FD';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-bhw, -bhh, boxW, boxH, 10);
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.8;
  const flakeCount = clamp(Math.floor(boxW / 120), 1, 5);
  for (let i = 0; i < flakeCount; i++) {
    const fx = flakeCount === 1 ? 0 : -bhw * 0.72 + (i * boxW * 0.72) / (flakeCount - 1);
    const fy = Math.sin(time * 2 + i * 2) * bhh * 0.25;
    const fr = Math.min(12, bhh * 0.42);
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3 + time * 0.35;
      ctx.beginPath();
      ctx.moveTo(fx - Math.cos(a) * fr, fy - Math.sin(a) * fr);
      ctx.lineTo(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr);
      ctx.stroke();
    }
  }
};

export const drawWindTunnelZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { zone, isRectShape, w, h, r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  const boxW = isRectShape ? w : r * 2.4;
  const boxH = isRectShape ? h : r * 1.4;
  const bhw = boxW * 0.5;
  const bhh = boxH * 0.5;
  const dirX = zone.dirX ?? (zone.strength >= 0 ? 1 : -1);
  const dirY = zone.dirY ?? 0;
  const angle = dirX === 0 && dirY === 0 ? 0 : Math.atan2(dirY, dirX);

  ctx.save();
  ctx.rotate(angle);

  ctx.globalAlpha = Math.min(ZONE_MAX_ALPHA, maxFillAlpha * 0.72);
  ctx.fillStyle = zone.color || '#06B6D4';
  ctx.beginPath();
  ctx.roundRect(-bhw, -bhh, boxW, boxH, 14);
  ctx.fill();

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#A5F3FC';
  ctx.lineWidth = 2.4;
  ctx.setLineDash(WIND_TUNNEL_DASH);
  ctx.lineDashOffset = -time * 120;
  ctx.beginPath();
  ctx.roundRect(-bhw, -bhh, boxW, boxH, 14);
  ctx.stroke();
  ctx.setLineDash(EMPTY_LINE_DASH);

  ctx.strokeStyle = '#E0F2FE';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  const lanes = clamp(Math.floor(boxH / 68), 2, 5);
  for (let i = 0; i < lanes; i++) {
    const ly = -bhh * 0.76 + (i * boxH * 0.76) / Math.max(1, lanes - 1);
    const phase = (time * 1.4 + i * 0.23) % 1;
    const sx = -bhw + phase * (boxW - 90);
    const wave = Math.sin(time * 9 + i) * 7;
    ctx.beginPath();
    ctx.moveTo(sx, ly);
    ctx.quadraticCurveTo(sx + 44, ly + wave, sx + 88, ly);
    ctx.stroke();
  }

  const chevStep = Math.max(120, boxW / 6);
  const offset = (time * 180) % chevStep;
  ctx.lineWidth = 3.2;
  for (let x = -bhw + 24 + offset; x < bhw - 24; x += chevStep) {
    ctx.beginPath();
    ctx.moveTo(x - 10, -14);
    ctx.lineTo(x + 6, 0);
    ctx.lineTo(x - 10, 14);
    ctx.stroke();
  }
  ctx.restore();
};

export const drawTrampolinePadZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { isRectShape, w, h, r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  const padW = isRectShape ? w : r * 2;
  const padH = isRectShape ? h : Math.max(38, r * 0.72);
  const phw = padW * 0.5;
  const phh = padH * 0.5;
  const bounce = Math.sin(time * 10) * 3;

  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.roundRect(-phw, -phh + bounce, padW, padH * 0.48, 8);
  ctx.fill();

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 3;
  const springCols = clamp(Math.floor(padW / 72), 2, 5);
  for (let i = 0; i < springCols; i++) {
    const sx = -phw * 0.7 + (i * padW * 0.7) / Math.max(1, springCols - 1);
    ctx.beginPath();
    ctx.moveTo(sx, -phh + padH * 0.48 + bounce);
    ctx.lineTo(sx - 9, 0 + bounce * 0.5);
    ctx.lineTo(sx + 9, phh * 0.55);
    ctx.lineTo(sx, phh);
    ctx.stroke();
  }

  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-phw, -phh + bounce, padW, padH * 0.48, 8);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-12, -phh - 6 + bounce);
  ctx.lineTo(0, -phh - 16 + bounce);
  ctx.lineTo(12, -phh - 6 + bounce);
  ctx.stroke();
};

export const drawGravityVortexZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = getCachedVortexGradient(ctx, r);
  traceRegularPolygon(ctx, 8, r, time * 0.45);
  ctx.fill();

  // Faceted octagonal singularity core (no plain circle)
  ctx.save();
  ctx.globalAlpha = Math.min(ZONE_MAX_ALPHA, maxFillAlpha);
  ctx.fillStyle = '#1C142B';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  traceRegularPolygon(ctx, 8, r * 0.34, -time * 1.1);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Rotating faceted rune octagons & inward-pulling gravity spiral blades
  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#D8B4FE';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < VORTEX_RING_MULTS.length; i++) {
    const mult = VORTEX_RING_MULTS[i]!;
    traceRegularPolygon(ctx, 8, r * mult, time * (i === 0 ? 1.4 : -2.1));
    ctx.stroke();
  }

  ctx.strokeStyle = '#C084FC';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 4; i++) {
    const a0 = -time * 3.2 + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a0) * r * 0.92, Math.sin(a0) * r * 0.92);
    ctx.quadraticCurveTo(
      Math.cos(a0 + 0.7) * r * 0.52,
      Math.sin(a0 + 0.7) * r * 0.52,
      Math.cos(a0 + 1.4) * r * 0.14,
      Math.sin(a0 + 1.4) * r * 0.14,
    );
    ctx.stroke();
  }
};

export const drawAcidPoolZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { isRectShape, w, h, r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  const poolW = isRectShape ? w : r * 2.1;
  const poolH = isRectShape ? h : Math.max(40, r * 0.78);
  const phw = poolW * 0.5;
  const phh = poolH * 0.5;

  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = getCachedAcidGradient(ctx, phh);
  ctx.beginPath();
  ctx.moveTo(-phw, phh);
  ctx.lineTo(-phw, -phh * 0.5);
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const px = -phw + (poolW * i) / steps;
    const wy = -phh * 0.65 + Math.sin(time * 7 + i * 1.1) * 4;
    ctx.lineTo(px, wy);
  }
  ctx.lineTo(phw, phh);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#D9F99D';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Rising asymmetric acid splash droplets
  ctx.fillStyle = '#ECFCCB';
  for (let i = 0; i < 3; i++) {
    const phase = (time * 1.4 + i * 0.33) % 1;
    const bx = -phw * 0.65 + (i * poolW * 0.65) / 2;
    const by = phh * 0.3 - phase * (poolH + 12);
    const sz = 2.8 + Math.sin(phase * Math.PI) * 2.4;
    ctx.beginPath();
    ctx.moveTo(bx, by - sz * 1.35);
    ctx.quadraticCurveTo(bx + sz, by, bx, by + sz);
    ctx.quadraticCurveTo(bx - sz, by, bx, by - sz * 1.35);
    ctx.closePath();
    ctx.fill();
  }
};
