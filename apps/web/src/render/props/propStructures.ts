import type { PackedProp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { drawFractureCracks } from './platformCommon.js';
import { drawTreasureChestGlint } from './propAuras.js';
import { drawOrCachePropSprite, quantizePropDamageBucket } from './propSpriteCache.js';

export { drawCatapultProp } from './propCatapult.js';

function bakeTreasureChestBody(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  isPopped: boolean,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const bodyTop = -hh * 0.14;
  const bodyH = hh * 1.14;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = '#9E6636';
  ctx.beginPath();
  ctx.roundRect(-hw, bodyTop, prop.w, bodyH, 5);
  ctx.fill();
  ctx.fillStyle = '#764823';
  ctx.fillRect(-hw + 2, bodyTop + bodyH * 0.52, prop.w - 4, bodyH * 0.46);
  drawCelWoodGrain(ctx, -hw + 10, bodyTop + 2, prop.w - 20, bodyH * 0.48, 2, false);
  drawCelInkHatching(ctx, 2, bodyTop + bodyH * 0.52, hw - 12, bodyH * 0.44, 5, 0.8);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  for (const px of [-hw * 0.4, hw * 0.4]) {
    ctx.beginPath();
    ctx.moveTo(px, bodyTop + 2);
    ctx.lineTo(px, hh - 2);
    ctx.stroke();
  }

  for (const sx of [-hw + 1, hw - 9.5]) {
    ctx.fillStyle = '#DFB23B';
    ctx.fillRect(sx, bodyTop, 8.5, bodyH);
    ctx.fillStyle = '#B58620';
    ctx.fillRect(sx, bodyTop + bodyH * 0.55, 8.5, bodyH * 0.45);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(sx, bodyTop, 8.5, bodyH);
    drawCelRivetRow(ctx, sx + 4.25, bodyTop + 5, sx + 4.25, hh - 5, 2, 1.5, '#FEF08A');
  }

  ctx.beginPath();
  ctx.roundRect(-hw, bodyTop, prop.w, bodyH, 5);
  strokeCelContour(ctx, 2.8);

  if (isPopped) {
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.moveTo(-hw + 5, bodyTop + 1);
    ctx.quadraticCurveTo(-hw * 0.35, bodyTop - 11, 0, bodyTop - 7);
    ctx.quadraticCurveTo(hw * 0.35, bodyTop - 12, hw - 5, bodyTop + 1);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.0);
  }

  ctx.save();
  if (isPopped) {
    ctx.translate(0, -6);
    ctx.rotate(-0.12);
  }
  const traceLid = (): void => {
    ctx.beginPath();
    ctx.moveTo(-hw - 1, bodyTop + 2);
    ctx.lineTo(-hw + 3, -hh * 0.72);
    ctx.quadraticCurveTo(0, -hh * 1.18, hw - 3, -hh * 0.72);
    ctx.lineTo(hw + 1, bodyTop + 2);
    ctx.closePath();
  };
  ctx.fillStyle = '#B87C44';
  traceLid();
  ctx.fill();

  ctx.strokeStyle = '#E0A86C';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-hw + 8, -hh * 0.68);
  ctx.quadraticCurveTo(0, -hh * 1.02, hw - 8, -hh * 0.68);
  ctx.stroke();

  for (const sx of [-hw + 4, hw - 12.5]) {
    ctx.fillStyle = '#E8BE48';
    ctx.fillRect(sx, -hh * 0.8, 8.5, bodyTop + hh * 0.8 + 1);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(sx, -hh * 0.8, 8.5, bodyTop + hh * 0.8 + 1);
    drawCelRivetRow(ctx, sx + 4.25, -hh * 0.64, sx + 4.25, bodyTop - 3, 2, 1.4, '#FEF08A');
  }

  traceLid();
  strokeCelContour(ctx, 2.8);

  ctx.fillStyle = '#E8BE48';
  ctx.beginPath();
  ctx.roundRect(-7.5, bodyTop - 5.5, 15, 16, 3);
  ctx.fill();
  strokeCelContour(ctx, 2.2);
  drawCelHighlightRim(ctx, -5, bodyTop - 3.8, 10, 2, 1, '#FFFBEB');

  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.arc(0, bodyTop + 0.5, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-1.3, bodyTop + 1.5);
  ctx.lineTo(1.3, bodyTop + 1.5);
  ctx.lineTo(2.1, bodyTop + 7.2);
  ctx.lineTo(-2.1, bodyTop + 7.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawTreasureChestProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  time: number,
  maxScale?: number,
): void {
  const isPopped = damageRatio >= 0.65;
  const damageBucket = isPopped ? 2 : 0;
  const cached = drawOrCachePropSprite(
    ctx,
    prop,
    { themeId: 'chest', variant: isPopped ? 'open' : 'shut', damageBucket, padTop: 26, maxScale },
    (targetCtx) => bakeTreasureChestBody(targetCtx, prop, isPopped),
  );
  if (!cached) {
    ctx.save();
    bakeTreasureChestBody(ctx, prop, isPopped);
    ctx.restore();
  }
  drawTreasureChestGlint(ctx, prop.w, prop.h, isPopped, time);
}

function bakeCastleGateBody(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageBucket: 0 | 1 | 2,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const archR = Math.min(hw * 0.9, prop.h * 0.24);

  const traceGate = (): void => {
    ctx.beginPath();
    ctx.moveTo(-hw, hh);
    ctx.lineTo(-hw, -hh + archR);
    ctx.quadraticCurveTo(-hw, -hh, 0, -hh);
    ctx.quadraticCurveTo(hw, -hh, hw, -hh + archR);
    ctx.lineTo(hw, hh);
    ctx.closePath();
  };

  ctx.fillStyle = '#7D583A';
  traceGate();
  ctx.fill();
  ctx.fillStyle = '#5C3E27';
  ctx.fillRect(0, -hh + archR * 0.5, hw - 1, prop.h - archR * 0.5 - 2);
  drawCelInkHatching(
    ctx,
    2,
    -hh + archR,
    hw - 4,
    prop.h - archR - 4,
    6.5,
    0.85,
    'rgba(24,20,18,0.28)',
  );

  const grateW = prop.w * 0.62;
  const grateH = Math.max(14, archR * 0.92);
  const grateY = -hh + archR * 0.42;
  ctx.fillStyle = '#262220';
  ctx.beginPath();
  ctx.roundRect(-grateW * 0.5, grateY, grateW, grateH, 4);
  ctx.fill();
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (const gx of [-grateW * 0.25, 0, grateW * 0.25]) {
    ctx.moveTo(gx, grateY + 1);
    ctx.lineTo(gx, grateY + grateH - 1);
  }
  ctx.moveTo(-grateW * 0.48, grateY + grateH * 0.5);
  ctx.lineTo(grateW * 0.48, grateY + grateH * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-grateW * 0.5, grateY, grateW, grateH, 4);
  strokeCelContour(ctx, 2.0);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  const plankCount = Math.max(3, Math.round(prop.w / 14));
  for (let i = 1; i < plankCount; i++) {
    const px = -hw + (prop.w * i) / plankCount;
    ctx.beginPath();
    ctx.moveTo(px, grateY + grateH + 2);
    ctx.lineTo(px, hh - 3);
    ctx.stroke();
  }

  for (const by of [0, hh * 0.56]) {
    ctx.fillStyle = '#4E525C';
    ctx.beginPath();
    ctx.moveTo(-hw + 1, by - 5.5);
    ctx.lineTo(hw - 9, by - 5.5);
    ctx.lineTo(hw - 1, by);
    ctx.lineTo(hw - 9, by + 5.5);
    ctx.lineTo(-hw + 1, by + 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#363942';
    ctx.fillRect(-hw + 1, by + 0.5, prop.w - 10, 4.5);
    strokeCelContour(ctx, 2.1);
    drawCelRivetRow(ctx, -hw * 0.62, by, hw * 0.45, by, 3, 1.8, '#CBD5E1');
  }

  traceGate();
  strokeCelContour(ctx, 2.8);
  if (damageBucket > 0) {
    drawFractureCracks(ctx, prop.w * 0.88, prop.h * 0.82, damageBucket === 2 ? 0.78 : 0.42, false);
  }
}

export function drawCastleGateProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  maxScale?: number,
): void {
  const damageBucket = quantizePropDamageBucket(prop, damageRatio);
  const cached = drawOrCachePropSprite(
    ctx,
    prop,
    { themeId: 'gate', damageBucket, maxScale },
    (targetCtx) => bakeCastleGateBody(targetCtx, prop, damageBucket),
  );
  if (!cached) {
    ctx.save();
    bakeCastleGateBody(ctx, prop, damageBucket);
    ctx.restore();
  }
}
