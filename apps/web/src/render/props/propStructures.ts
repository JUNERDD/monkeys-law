import type { PackedProp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { drawTreasureChestGlint } from './propAuras.js';
import { drawOrCachePropSprite } from './propSpriteCache.js';

export { drawCastleGateProp } from './castleGateSprite.js';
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
