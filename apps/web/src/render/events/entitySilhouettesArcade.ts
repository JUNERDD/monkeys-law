import { CANVAS_GOLD, CANVAS_INK } from '../arenaTheme.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';

const MAX_ARCADE_GRAD_CACHE = 24;
const BALL_TRAIL_MULTS = [-0.48, 0, 0.48] as const;
const BALL_HOLE_SPECS: readonly (readonly [number, number, number])[] = [
  [0.16, -0.22, 0.14],
  [0.42, -0.04, 0.14],
  [0.1, 0.16, 0.16],
];
const arcadeGradCacheByCtx = new WeakMap<CanvasRenderingContext2D, Map<number, CanvasGradient>>();

function getCachedBowlingBallGrad(ctx: CanvasRenderingContext2D, r: number): CanvasGradient {
  let cache = arcadeGradCacheByCtx.get(ctx);
  if (!cache) {
    cache = new Map();
    arcadeGradCacheByCtx.set(ctx, cache);
  }
  const key = Math.max(4, Math.round(r * 2));
  const existing = cache.get(key);
  if (existing) return existing;
  if (cache.size >= MAX_ARCADE_GRAD_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  const ballGrad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.12, 0, 0, r);
  ballGrad.addColorStop(0, '#6366F1');
  ballGrad.addColorStop(0.45, '#1E1B4B');
  ballGrad.addColorStop(1, '#09090B');
  cache.set(key, ballGrad);
  return ballGrad;
}

export const drawPinballBumperSilhouette: EntitySilhouetteDrawer = (
  ctx,
  ent,
  r,
  time,
  baseAlpha,
) => {
  const pulse = 0.6 + Math.sin(time * 16) * 0.4;
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 3.2;
  traceRegularPolygon(ctx, 8, r * 1.08, Math.PI / 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = ent.color || '#EF4444';
  traceRegularPolygon(ctx, 8, r * 0.8, Math.PI / 8);
  ctx.fill();
  ctx.stroke();

  for (let i = 0; i < 6; i++) {
    const a = time * 4 + (i * Math.PI * 2) / 6;
    ctx.fillStyle = i % 2 === 0 ? '#FEF08A' : '#38BDF8';
    ctx.globalAlpha = baseAlpha * (0.65 + pulse * 0.35);
    const sx = Math.cos(a) * r * 0.54;
    const sy = Math.sin(a) * r * 0.54;
    const d = Math.max(2.6, r * 0.13);
    ctx.beginPath();
    ctx.moveTo(sx, sy - d);
    ctx.lineTo(sx + d, sy);
    ctx.lineTo(sx, sy + d);
    ctx.lineTo(sx - d, sy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = baseAlpha;

  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 2;
  traceRegularPolygon(ctx, 5, r * 0.34, -Math.PI * 0.5);
  ctx.fill();
  ctx.stroke();
};

export const drawKarmaDuckSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const facing = ent.vx < -5 ? -1 : 1;
  const flap = Math.sin(time * 22) * 0.45;
  ctx.save();
  ctx.scale(facing, 1);

  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(-r * 0.1, r * 0.18, r * 0.86, r * 0.62, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(r * 0.32, -r * 0.38, r * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.moveTo(r * 0.68, -r * 0.42);
  ctx.lineTo(r * 1.24, -r * 0.28);
  ctx.lineTo(r * 0.72, -r * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(-r * 0.15, r * 0.08);
  ctx.rotate(-0.4 + flap);
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.ellipse(-r * 0.24, 0, r * 0.48, r * 0.24, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(r * 0.46, -r * 0.46, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CANVAS_INK;
  ctx.beginPath();
  ctx.arc(r * 0.51, -r * 0.45, r * 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(r * 0.22, -r * 0.68);
  ctx.lineTo(r * 0.64, -r * 0.52);
  ctx.stroke();
  ctx.restore();
};

export const drawBananaPeelSilhouette: EntitySilhouetteDrawer = (ctx, _ent, r) => {
  ctx.fillStyle = '#FDE047';
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.68);
  ctx.quadraticCurveTo(-r * 0.85, -r * 0.15, -r * 1.1, r * 0.68);
  ctx.quadraticCurveTo(-r * 0.45, r * 0.74, -r * 0.18, r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -r * 0.68);
  ctx.quadraticCurveTo(r * 0.85, -r * 0.15, r * 1.1, r * 0.68);
  ctx.quadraticCurveTo(r * 0.45, r * 0.74, r * 0.18, r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, -r * 0.52);
  ctx.quadraticCurveTo(0, r * 0.5, r * 0.12, r * 0.85);
  ctx.quadraticCurveTo(r * 0.42, r * 0.42, r * 0.22, -r * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#78350F';
  ctx.beginPath();
  ctx.roundRect(-r * 0.18, -r * 0.92, r * 0.36, r * 0.3, 3);
  ctx.fill();
  ctx.stroke();
};

export const drawBowlingBallSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const spin = time * (ent.vx >= 0 ? 10 : -10);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 2.4;
  const trailDir = ent.vx >= 0 ? -1 : 1;
  for (let i = 0; i < BALL_TRAIL_MULTS.length; i++) {
    const oy = r * BALL_TRAIL_MULTS[i]!;
    ctx.beginPath();
    ctx.moveTo(trailDir * (r * 0.85), oy);
    ctx.lineTo(trailDir * (r * 1.75), oy);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.rotate(spin);
  ctx.fillStyle = getCachedBowlingBallGrad(ctx, r);
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.36, r * 0.28, r * 0.14, -0.65, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#020617';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < BALL_HOLE_SPECS.length; i++) {
    const h = BALL_HOLE_SPECS[i]!;
    ctx.beginPath();
    ctx.arc(r * h[0], r * h[1], r * h[2], 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
};

export const drawSupplyCrateSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const sway = Math.sin(time * 4.5 + ent.x * 0.02) * 0.12;
  const boxW = ent.w ?? r * 1.9;
  const boxH = ent.h ?? r * 1.7;
  const hw = boxW * 0.5;
  const hh = boxH * 0.5;

  ctx.save();
  ctx.rotate(sway);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.72, -hh);
  ctx.lineTo(-hw * 1.15, -hh - r * 1.4);
  ctx.moveTo(0, -hh);
  ctx.lineTo(0, -hh - r * 1.55);
  ctx.moveTo(hw * 0.72, -hh);
  ctx.lineTo(hw * 1.15, -hh - r * 1.4);
  ctx.stroke();

  const chuteY = -hh - r * 1.38;
  const chuteR = Math.max(24, hw * 1.25);
  ctx.fillStyle = '#10B981';
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, chuteY, chuteR, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = CANVAS_GOLD;
  ctx.beginPath();
  ctx.moveTo(-chuteR * 0.36, chuteY);
  ctx.quadraticCurveTo(0, chuteY - chuteR * 1.28, chuteR * 0.36, chuteY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#065F46';
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, boxW, boxH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = CANVAS_GOLD;
  ctx.fillRect(-hw + 3, -4, boxW - 6, 8);
  ctx.fillRect(-4, -hh + 3, 8, boxH - 6);
  ctx.fillStyle = '#FEF08A';
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 1.8;
  traceRegularPolygon(ctx, 4, Math.min(hw, hh) * 0.45, 0);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};
