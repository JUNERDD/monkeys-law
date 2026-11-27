import type { PackedPlatform } from '@monkeys-law/shared';
import { CANVAS_CARD_WHITE, CANVAS_VERMILION, CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  drawCelHighlightRim,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { drawOrCacheDynamicPlatformSprite } from './platformSpriteCache.js';

function bakeSpringBasePlate(ctx: CanvasRenderingContext2D, w: number, hh: number): void {
  const hw = w * 0.5;
  ctx.fillStyle = '#4A4E59';
  ctx.beginPath();
  ctx.roundRect(-hw * 0.88, hh - 7, w * 0.88, 8, 3);
  ctx.fill();
  drawCelMetalBevel(ctx, -hw * 0.86, hh - 7, w * 0.84, 8, '#94A3B8', '#1E2028', 1.8);
  ctx.beginPath();
  ctx.roundRect(-hw * 0.88, hh - 7, w * 0.88, 8, 3);
  strokeCelContour(ctx, 2.5);
  drawCelRivetRow(ctx, -hw * 0.68, hh - 3, hw * 0.68, hh - 3, 2, 1.6, '#CBD5E1');
}

export function drawSpringPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  time: number,
  pixelScale?: number,
  maxSpriteScale?: number,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(9, plat.h * 0.5);
  const w = Math.round(plat.w);
  const isActive = plat.state === 'active';
  const bounceLift = isActive ? -7 : Math.sin(time * 4) * 1.2;
  const capY = -hh + bounceLift;
  const coilW = hw * 0.56;
  const coilTop = capY + 8;
  const coilBot = hh - 5;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Multi-coil 3D-feel helical steel spring (dark rear coils + bright front coils)
  const coils = 3;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  for (let i = 0; i < coils; i++) {
    const y0 = coilBot - (i / coils) * (coilBot - coilTop);
    const y1 = coilBot - ((i + 0.5) / coils) * (coilBot - coilTop);
    ctx.moveTo(coilW, y0);
    ctx.lineTo(-coilW, y1);
  }
  ctx.stroke();
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.0;
  ctx.beginPath();
  for (let i = 0; i < coils; i++) {
    const y1 = coilBot - ((i + 0.5) / coils) * (coilBot - coilTop);
    const y2 = coilBot - ((i + 1) / coils) * (coilBot - coilTop);
    ctx.moveTo(-coilW, y1);
    ctx.lineTo(coilW, y2);
  }
  ctx.stroke();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Pre-baked bolted iron base plate
  const pad = 10;
  const baseKey = `dyn:springbase:${w}x${Math.round(hh * 2)}`;
  const cachedBase = drawOrCacheDynamicPlatformSprite(
    ctx,
    baseKey,
    w + pad * 2,
    hh * 2 + pad * 2,
    w * 0.5 + pad,
    hh + pad,
    (targetCtx) => bakeSpringBasePlate(targetCtx, w, hh),
    pixelScale,
    maxSpriteScale,
  );
  if (!cachedBase) bakeSpringBasePlate(ctx, plat.w, hh);

  // Beveled launch cap with upward chevron
  ctx.fillStyle = isActive ? '#E8B838' : theme.springCap;
  ctx.beginPath();
  ctx.roundRect(-hw, capY, plat.w, 10.5, 4.5);
  ctx.fill();
  drawCelHighlightRim(ctx, -hw + 4, capY + 1.5, plat.w - 8, 2.5, 1.2, 'rgba(255,253,245,0.55)');
  ctx.beginPath();
  ctx.roundRect(-hw, capY, plat.w, 10.5, 4.5);
  strokeCelContour(ctx, 2.6);

  ctx.strokeStyle = '#FFFDF5';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-8, capY + 7.2);
  ctx.lineTo(0, capY + 2.8);
  ctx.lineTo(8, capY + 7.2);
  ctx.stroke();
  ctx.restore();
}

function bakeBumperChassis(
  ctx: CanvasRenderingContext2D,
  r: number,
  theme: MapVisualTheme,
  isActive: boolean,
): void {
  ctx.fillStyle = isActive ? '#F0C442' : theme.bumperRing;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(24, 20, 18, 0.2)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, 0.25, Math.PI - 0.1);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.8);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const rx = Math.cos(a) * (r * 0.84);
    const ry = Math.sin(a) * (r * 0.84);
    drawCelRivetRow(ctx, rx, ry, rx, ry, 1, 1.8, '#E2E8F0');
  }

  ctx.fillStyle = CANVAS_CARD_WHITE;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 2.0);

  ctx.fillStyle = isActive ? '#55B9D6' : CANVAS_VERMILION;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.9);

  ctx.fillStyle = '#FFE14D';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const sr = i % 2 === 0 ? r * 0.36 : r * 0.16;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * sr, Math.sin(a) * sr);
    else ctx.lineTo(Math.cos(a) * sr, Math.sin(a) * sr);
  }
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 1.3);
}

export function drawBumperPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  time: number,
  pixelScale?: number,
  maxSpriteScale?: number,
): void {
  const r = Math.max(14, Math.min(plat.w, plat.h) * 0.5);
  const qr = Math.round(r);
  const isActive = plat.state === 'active';
  const pulse = isActive ? 1.14 : 1 + Math.sin(time * 6) * 0.03;
  const size = qr * 2 + 16;
  const half = size * 0.5;
  const key = `dyn:bumper:${theme.id}:${isActive ? 'act' : 'idle'}:r${qr}`;

  ctx.save();
  ctx.scale(pulse, pulse);
  const cached = drawOrCacheDynamicPlatformSprite(
    ctx,
    key,
    size,
    size,
    half,
    half,
    (targetCtx) => bakeBumperChassis(targetCtx, qr, theme, isActive),
    pixelScale,
    maxSpriteScale,
  );
  if (!cached) bakeBumperChassis(ctx, r, theme, isActive);
  ctx.restore();
}
