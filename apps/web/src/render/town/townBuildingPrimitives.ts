import { CEL_INK } from '../arenaTheme.js';
import { drawCelWoodGrain, strokeCelContour } from '../mascot/celDetailPrimitives.js';

export function drawChimneyWithSmoke(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  stoneCol: string,
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(232, 228, 218, 0.34)';
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.18)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x + w * 0.55 + i * 7, y - 9 - i * 11, 5.5 + i * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = stoneCol;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(24, 20, 18, 0.22)';
  ctx.fillRect(x + w * 0.62, y, w * 0.38, h);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = stoneCol;
  ctx.fillRect(x - 3, y - 4, w + 6, 6);
  ctx.strokeRect(x - 3, y - 4, w + 6, 6);
}

export function drawShingledRoof(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  w: number,
  peakH: number,
  roofFill: string,
  roofShade: string,
  mode: 'gable' | 'dome' | 'hip',
  isSnowy: boolean,
): void {
  ctx.fillStyle = 'rgba(24, 20, 18, 0.24)';
  ctx.fillRect(x, topY + 2, w, 10);

  const trace = (): void => {
    ctx.beginPath();
    if (mode === 'dome') {
      ctx.arc(x + w * 0.5, topY + 2, w * 0.44, Math.PI, 0);
      ctx.closePath();
    } else if (mode === 'hip') {
      ctx.moveTo(x - 14, topY + 4);
      ctx.lineTo(x + w * 0.16, topY - peakH);
      ctx.lineTo(x + w * 0.84, topY - peakH);
      ctx.lineTo(x + w + 14, topY + 4);
      ctx.closePath();
    } else {
      ctx.moveTo(x - 14, topY + 4);
      ctx.lineTo(x + w * 0.5, topY - peakH);
      ctx.lineTo(x + w + 14, topY + 4);
      ctx.closePath();
    }
  };

  ctx.fillStyle = roofFill;
  trace();
  ctx.fill();

  ctx.save();
  trace();
  ctx.clip();
  ctx.fillStyle = roofShade;
  ctx.fillRect(x + w * 0.54, topY - peakH - 6, w * 0.62, peakH + 14);
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.28)';
  ctx.lineWidth = 1.35;
  for (let ry = topY - peakH + 10; ry < topY; ry += 9) {
    ctx.beginPath();
    ctx.moveTo(x - 14, ry);
    ctx.lineTo(x + w + 14, ry);
    ctx.stroke();
  }
  if (isSnowy) {
    ctx.fillStyle = '#DFE6EA';
    ctx.fillRect(x - 16, topY - peakH - 2, w + 32, Math.max(9, peakH * 0.34));
  }
  ctx.restore();

  trace();
  strokeCelContour(ctx, 2.4);
}

export function drawShutteredWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  paneGlow: string,
  shutterCol: string,
): void {
  const sw = Math.max(6, Math.round(w * 0.28));
  ctx.fillStyle = shutterCol;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.fillRect(x - sw - 1, y + 1, sw, h - 2);
  ctx.strokeRect(x - sw - 1, y + 1, sw, h - 2);
  ctx.fillRect(x + w + 1, y + 1, sw, h - 2);
  ctx.strokeRect(x + w + 1, y + 1, sw, h - 2);

  ctx.fillStyle = paneGlow;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255, 253, 245, 0.36)';
  ctx.fillRect(x + 2, y + 2, w * 0.45, h * 0.42);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.strokeRect(x, y, w, h);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.5, y);
  ctx.lineTo(x + w * 0.5, y + h);
  ctx.moveTo(x, y + h * 0.52);
  ctx.lineTo(x + w, y + h * 0.52);
  ctx.stroke();

  ctx.fillStyle = '#5B534B';
  ctx.fillRect(x - 3, y + h, w + 6, 4.5);
  ctx.strokeRect(x - 3, y + h, w + 6, 4.5);
}

export function drawRecessedDoorway(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  w: number,
  h: number,
  woodCol: string,
  trimCol: string,
  arched: boolean,
): void {
  const topY = groundY - h;
  const r = arched ? w * 0.45 : 3;
  ctx.fillStyle = trimCol;
  ctx.beginPath();
  ctx.roundRect(x - 4, topY - 4, w + 8, h + 4, [r + 3, r + 3, 0, 0]);
  ctx.fill();
  strokeCelContour(ctx, 2.2);

  ctx.fillStyle = woodCol;
  ctx.beginPath();
  ctx.roundRect(x, topY, w, h, [r, r, 0, 0]);
  ctx.fill();
  ctx.fillStyle = 'rgba(24, 20, 18, 0.26)';
  ctx.fillRect(x + 1, topY + 2, w - 2, 7);
  drawCelWoodGrain(ctx, x + 2, topY + 10, w - 4, h - 14, 2);
  ctx.beginPath();
  ctx.roundRect(x, topY, w, h, [r, r, 0, 0]);
  strokeCelContour(ctx, 2.0);

  ctx.fillStyle = '#C9A75C';
  ctx.beginPath();
  ctx.arc(x + w * 0.72, topY + h * 0.56, 2.6, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.3);
  ctx.fillStyle = '#736E68';
  ctx.fillRect(x - 6, groundY - 5, w + 12, 6);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(x - 6, groundY - 5, w + 12, 6);
}
