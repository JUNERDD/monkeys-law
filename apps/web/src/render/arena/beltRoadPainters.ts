import { CEL_INK } from '../arenaTheme.js';
import { drawInkCrossHatch, hashUnit, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { drawCourtyardPaving } from './beltCourtyardPaving.js';
import { drawBeltForegroundApron } from './beltForegroundApron.js';
import {
  drawSixBridgesRoadSurface,
  drawRoadShoulders,
  drawWornRoadPatches,
  drawWeatheredRoadCracks,
} from './beltRoadDetails.js';

function drawHorizonCurbBorder(
  ctx: CanvasRenderingContext2D,
  w: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  ctx.fillStyle = b.curb[1];
  ctx.fillRect(0, 0, w, 16);
  ctx.fillStyle = b.curb[0];
  ctx.fillRect(0, 0, w, 10);
  ctx.fillStyle = 'rgba(255, 250, 238, 0.14)';
  ctx.fillRect(0, 1, w, 2);

  ctx.strokeStyle = 'rgba(24,20,18,0.72)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-4, 15);
  ctx.lineTo(w + 4, 15);
  ctx.stroke();

  const segW = b.id === 'river' ? 48 : 64;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 0; x < w; x += segW) {
    const jx = x + ((x / segW + variant) % 2) * 6;
    ctx.moveTo(jx + 3, 1);
    ctx.lineTo(jx, 5);
    ctx.lineTo(jx + 1, 15);
  }
  ctx.stroke();

  if (b.id === 'arcade' || b.id === 'citadel' || b.id === 'sunspire' || b.id === 'obsidian') {
    ctx.fillStyle = b.accent[0];
    ctx.globalAlpha = b.id === 'arcade' ? 0.48 : 0.52;
    ctx.fillRect(0, b.id === 'arcade' ? 11 : 9, w, 2.5);
    ctx.globalAlpha = 1;
  } else if (b.id === 'foundry' || b.id === 'harbor') {
    ctx.fillStyle = b.id === 'harbor' ? '#2E3842' : '#2B2D36';
    for (let rx = 20; rx < w; rx += 64) {
      ctx.beginPath();
      ctx.arc(rx, 7, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = 'rgba(30,32,30,0.16)';
  ctx.fillRect(0, 16, w, 5);
}

function drawLowerWalkableCurb(
  ctx: CanvasRenderingContext2D,
  w: number,
  curbY: number,
  totalH: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  if (curbY >= totalH - 12) return;
  drawBeltForegroundApron(ctx, w, curbY + 15, totalH, b, variant);

  ctx.fillStyle = b.curb[0];
  ctx.fillRect(0, curbY, w, 14);
  ctx.fillStyle = b.curb[1];
  ctx.fillRect(0, curbY + 9, w, 7);
  ctx.fillStyle = 'rgba(255, 250, 238, 0.14)';
  ctx.fillRect(0, curbY + 1, w, 2.5);
  drawInkCrossHatch(ctx, 0, curbY + 11, w, 4, 16, 0.19);

  ctx.strokeStyle = 'rgba(24,20,18,0.78)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-4, curbY);
  ctx.lineTo(w + 4, curbY);
  ctx.moveTo(-4, curbY + 15);
  ctx.lineTo(w + 4, curbY + 15);
  ctx.stroke();

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 0; x < w; x += 64) {
    const jx = x + (variant === 1 ? 18 : 8);
    ctx.moveTo(jx + 3, curbY + 1);
    ctx.lineTo(jx - 1, curbY + 7);
    ctx.lineTo(jx, curbY + 15);
  }
  ctx.stroke();

  if (b.id === 'arcade' || b.id === 'citadel' || b.id === 'sunspire' || b.id === 'obsidian') {
    ctx.fillStyle = b.id === 'arcade' ? b.accent[1] : b.accent[0];
    ctx.globalAlpha = 0.45;
    ctx.fillRect(0, curbY + 3, w, 2.5);
    ctx.globalAlpha = 1;
  }

  const timber = b.id === 'river' || b.id === 'canopy' || b.id === 'bamboo' || b.id === 'harbor';
  for (let i = 0; i < 4; i++) {
    const x = (w * (i + (variant === 0 ? 0.36 : 0.65))) / 4;
    ctx.fillStyle = timber ? b.wood[1] : b.curb[1];
    ctx.beginPath();
    ctx.moveTo(x - 10, curbY + 1);
    ctx.lineTo(x + 12, curbY + 1);
    ctx.lineTo(x + 7, curbY + 8);
    ctx.lineTo(x - 12, curbY + 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(248,235,210,0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - 10, curbY + 9);
    ctx.lineTo(x + 7, curbY + 9);
    ctx.lineTo(x + 12, curbY + 3);
    ctx.stroke();
    if (timber) {
      ctx.fillStyle = 'rgba(34,36,32,0.66)';
      ctx.fillRect(x - 4, curbY + 3, 2.5, 2.5);
      ctx.fillRect(x + 4, curbY + 3, 2.5, 2.5);
    }
  }
}

function drawBiomeRoadSurfaceDetails(
  ctx: CanvasRenderingContext2D,
  w: number,
  playableBottom: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  if (b.variant === 'ramparts') {
    drawCourtyardPaving(ctx, w, playableBottom, b, variant);
    return;
  }

  const seedOff = variant * 137.3;
  const span = Math.max(48, playableBottom - 44);

  drawWeatheredRoadCracks(ctx, w, span, seedOff);

  if (b.variant === 'six_bridges') {
    drawSixBridgesRoadSurface(ctx, w, playableBottom, span, b, variant);
  } else if (b.id === 'foundry' || b.id === 'glacier' || b.id === 'obsidian') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 9; i++) {
      const baseX = hashUnit(i * 19.1 + 7 + seedOff) * w;
      const cy = 32 + hashUnit(i * 31.7 + 3 + seedOff) * Math.max(36, span - 20);
      const len = 34 + hashUnit(i * 11.3 + seedOff) * 44;
      for (const off of [-w, 0, w]) {
        const cx = baseX + off;
        if (cx + len < -8 || cx > w + 8) continue;
        ctx.strokeStyle = b.id === 'obsidian' ? b.accent[1] : b.accent[0];
        ctx.globalAlpha = b.id === 'foundry' ? 0.48 : 0.42;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + len * 0.38, cy + 5);
        ctx.lineTo(cx + len * 0.72, cy - 3);
        ctx.lineTo(cx + len, cy + 4);
        ctx.stroke();
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (b.id === 'arcade') {
    ctx.strokeStyle = CEL_INK;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 64; x < w; x += 128) {
      ctx.moveTo(x, 22);
      ctx.lineTo(x, playableBottom - 6);
    }
    ctx.moveTo(0, 22 + span * 0.5);
    ctx.lineTo(w, 22 + span * 0.5);
    ctx.stroke();
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = b.accent[0];
    for (let x = 32; x < w; x += 128) ctx.fillRect(x, 22 + span * 0.5 - 2, 40, 4);
    ctx.globalAlpha = 1;
  } else if (b.id === 'river' || b.id === 'harbor') {
    ctx.strokeStyle = CEL_INK;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const plankStep = b.id === 'harbor' ? 64 : 48;
    for (let x = 32; x < w; x += plankStep) {
      ctx.moveTo(x, 20);
      ctx.lineTo(x, playableBottom - 4);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    drawWornRoadPatches(ctx, w, playableBottom, b, variant);
  }
  drawRoadShoulders(ctx, w, playableBottom, b, variant);
}

export function paintMatteGroundFieldTile(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  laneSpan: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const lowerCurbY = Math.min(h - 24, Math.max(112, laneSpan + 24));
  ctx.fillStyle = b.ground[0];
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = b.ground[1];
  ctx.globalAlpha = 0.46;
  ctx.beginPath();
  ctx.moveTo(0, lowerCurbY * 0.83);
  const shoulder = lowerCurbY * (variant === 0 ? 0.76 : 0.9);
  ctx.bezierCurveTo(w * 0.16, lowerCurbY * 0.83, w * 0.25, shoulder, w * 0.48, shoulder);
  ctx.bezierCurveTo(w * 0.74, shoulder, w * 0.85, lowerCurbY * 0.83, w, lowerCurbY * 0.83);
  ctx.lineTo(w, lowerCurbY);
  ctx.lineTo(0, lowerCurbY);
  ctx.fill();
  ctx.globalAlpha = 1;

  drawHorizonCurbBorder(ctx, w, b, variant);
  drawBiomeRoadSurfaceDetails(ctx, w, lowerCurbY, b, variant);
  drawLowerWalkableCurb(ctx, w, lowerCurbY, h, b, variant);
}
