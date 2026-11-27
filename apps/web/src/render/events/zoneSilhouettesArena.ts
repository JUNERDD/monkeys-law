import { CANVAS_GOLD } from '../arenaTheme.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import type { ZoneSilhouetteDrawer } from './eventCommon.js';

const MAX_ZONE_GRAD_CACHE = 24;
const arenaZoneGradCacheByCtx = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();

function getCachedArenaZoneGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  build: () => CanvasGradient,
): CanvasGradient {
  let cache = arenaZoneGradCacheByCtx.get(ctx);
  if (!cache) {
    cache = new Map();
    arenaZoneGradCacheByCtx.set(ctx, cache);
  }
  const existing = cache.get(key);
  if (existing) return existing;
  if (cache.size >= MAX_ZONE_GRAD_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  const grad = build();
  cache.set(key, grad);
  return grad;
}

export const drawOverdriveBeaconZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = getCachedArenaZoneGrad(ctx, `spire:${Math.round(r * 2)}`, () => {
    const spireGrad = ctx.createLinearGradient(0, -r * 1.35, 0, r * 0.8);
    spireGrad.addColorStop(0, 'rgba(244, 196, 48, 0.08)');
    spireGrad.addColorStop(0.55, '#A855F7');
    spireGrad.addColorStop(1, '#F4C430');
    return spireGrad;
  });
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, r * 0.72);
  ctx.lineTo(-r * 0.36, -r * 1.3);
  ctx.lineTo(r * 0.36, -r * 1.3);
  ctx.lineTo(r * 0.78, r * 0.72);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 3;
  traceRegularPolygon(ctx, 6, r * 0.94, time * 0.9);
  ctx.stroke();

  ctx.strokeStyle = '#E9D5FF';
  ctx.lineWidth = 2;
  traceRegularPolygon(ctx, 6, r * 0.58, -time * 1.4);
  ctx.stroke();

  const lift = (time * 54) % (r * 1.1);
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 2.6;
  for (const offset of [0, r * 0.55]) {
    const cy = r * 0.5 - ((lift + offset) % (r * 1.1));
    ctx.beginPath();
    ctx.moveTo(-16, cy + 7);
    ctx.lineTo(0, cy - 7);
    ctx.lineTo(16, cy + 7);
    ctx.stroke();
  }
};

export const drawBlossomVortexZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = getCachedArenaZoneGrad(ctx, `blossom:${Math.round(r * 2)}`, () => {
    const bGrad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    bGrad.addColorStop(0, '#FFB5C2');
    bGrad.addColorStop(0.65, '#FB7185');
    bGrad.addColorStop(1, 'rgba(255, 181, 194, 0.1)');
    return bGrad;
  });
  traceRegularPolygon(ctx, 10, r, time * 1.2);
  ctx.fill();

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 2.8;
  for (let i = 0; i < 3; i++) {
    const a = time * 4 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.45 + i * 0.22), a, a + Math.PI * 0.95);
    ctx.stroke();
  }

  ctx.fillStyle = '#FFE4E6';
  for (let i = 0; i < 5; i++) {
    const a = time * 3.2 + (i * Math.PI * 2) / 5;
    const dist = r * (0.38 + (i % 3) * 0.22);
    ctx.save();
    ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
    ctx.rotate(a + 0.8);
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
};

export const drawMagmaVentZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { isRectShape, w, h, r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  const ventW = isRectShape ? w : r * 1.9;
  const ventH = isRectShape ? h : Math.max(36, r * 0.72);
  const vhw = ventW * 0.5;
  const vhh = ventH * 0.5;

  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = getCachedArenaZoneGrad(ctx, `magma:${Math.round(vhh * 2)}`, () => {
    const vGrad = ctx.createLinearGradient(0, vhh, 0, -vhh);
    vGrad.addColorStop(0, '#DC2626');
    vGrad.addColorStop(0.55, '#F97316');
    vGrad.addColorStop(1, '#FDE047');
    return vGrad;
  });
  ctx.beginPath();
  ctx.moveTo(-vhw, vhh);
  ctx.lineTo(-vhw * 0.72, -vhh * 0.45);
  ctx.lineTo(-vhw * 0.25, vhh * 0.15);
  ctx.lineTo(0, -vhh * 0.7);
  ctx.lineTo(vhw * 0.3, vhh * 0.12);
  ctx.lineTo(vhw * 0.76, -vhh * 0.42);
  ctx.lineTo(vhw, vhh);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  for (let i = -1; i <= 1; i++) {
    const sx = i * vhw * 0.45;
    const shift = (time * 30 + (i + 2) * 9) % 24;
    ctx.beginPath();
    ctx.moveTo(sx, -vhh * 0.3 - shift);
    ctx.quadraticCurveTo(sx + 6, -vhh * 0.7 - shift, sx - 4, -vhh * 1.15 - shift);
    ctx.stroke();
  }
};

export const drawStickyHoneyZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { isRectShape, hw, hh, r, maxFillAlpha, maxStrokeAlpha } = zctx;
  const rx = isRectShape ? hw : r;
  const ry = isRectShape ? hh : r * 0.65;
  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  const lobes = 10;
  for (let i = 0; i <= lobes; i++) {
    const a = (i * Math.PI * 2) / lobes;
    const mod = 0.8 + Math.sin(i * 2.7 + 0.5) * 0.22;
    const px = Math.cos(a) * rx * mod;
    const py = Math.sin(a) * ry * mod;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.ellipse(-rx * 0.28, -ry * 0.18, rx * 0.22, ry * 0.14, -0.2, 0, Math.PI * 2);
  ctx.ellipse(rx * 0.32, ry * 0.12, rx * 0.15, ry * 0.1, 0.3, 0, Math.PI * 2);
  ctx.fill();
};

export const drawGenericZoneSilhouette: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { zone, isRectShape, w, h, hw, hh, r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = zone.color || CANVAS_GOLD;
  if (isRectShape) {
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 12);
    ctx.fill();
  } else {
    traceRegularPolygon(ctx, 8, r, Math.PI / 8);
    ctx.fill();
  }

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = zone.color || CANVAS_GOLD;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 7]);
  ctx.lineDashOffset = -time * 28;
  if (isRectShape) {
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 12);
    ctx.stroke();
  } else {
    traceRegularPolygon(ctx, 8, r, Math.PI / 8);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.4;
  traceRegularPolygon(ctx, 4, Math.min(22, (isRectShape ? Math.min(hw, hh) : r) * 0.42), 0);
  ctx.stroke();
};
