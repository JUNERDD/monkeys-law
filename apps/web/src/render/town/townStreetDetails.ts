import { CEL_INK } from '../arenaTheme.js';
import { drawCelSpecularDot } from '../mascot/celArtStyle.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { MUTED_FESTIVE_PENNANTS, type TownPalette } from './townArchitectureDetails.js';

export function drawBracketLantern(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  dir: 1 | -1,
  glowAlpha = 0.24,
): void {
  const lx = anchorX + dir * 13;
  const ly = anchorY + 7;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(anchorX, anchorY - 4);
  ctx.lineTo(anchorX, anchorY + 9);
  ctx.moveTo(anchorX, anchorY);
  ctx.lineTo(lx, anchorY);
  ctx.lineTo(lx, ly - 5);
  ctx.moveTo(anchorX, anchorY + 6);
  ctx.lineTo(anchorX + dir * 7, anchorY);
  ctx.stroke();

  ctx.save();
  ctx.fillStyle = '#F5D68A';
  ctx.globalAlpha = glowAlpha;
  ctx.beginPath();
  ctx.arc(lx, ly + 2, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#F5D68A';
  ctx.beginPath();
  ctx.roundRect(lx - 4.5, ly - 4, 9, 11, 2);
  ctx.fill();
  strokeCelContour(ctx, 1.8);
  drawCelSpecularDot(ctx, lx - 1.5, ly - 1, 1.6, 1.0);
  ctx.fillStyle = '#4A433B';
  ctx.beginPath();
  ctx.moveTo(lx - 6, ly - 4);
  ctx.lineTo(lx, ly - 8);
  ctx.lineTo(lx + 6, ly - 4);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 1.6);
}

export function drawHangingShopSign(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  dir: 1 | -1,
  boardCol: string,
): void {
  const sx = anchorX + dir * 18;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(anchorX, anchorY);
  ctx.lineTo(sx + dir * 10, anchorY);
  ctx.moveTo(sx - 5, anchorY);
  ctx.lineTo(sx - 5, anchorY + 5);
  ctx.moveTo(sx + 5, anchorY);
  ctx.lineTo(sx + 5, anchorY + 5);
  ctx.stroke();

  ctx.fillStyle = boardCol;
  ctx.beginPath();
  ctx.roundRect(sx - 12, anchorY + 5, 24, 15, 3);
  ctx.fill();
  strokeCelContour(ctx, 2.0);
  ctx.fillStyle = '#E6D8B8';
  ctx.beginPath();
  ctx.arc(sx, anchorY + 12.5, 3.6, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.3);
}

export function drawWallMountedPennant(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  w: number,
  h: number,
  fabricCol: string,
): void {
  ctx.fillStyle = '#4A4745';
  ctx.fillRect(anchorX - w * 0.5 - 3, anchorY - 3, w + 6, 4.5);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(anchorX - w * 0.5 - 3, anchorY - 3, w + 6, 4.5);

  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(anchorX - w * 0.5, anchorY + 1);
    ctx.lineTo(anchorX + w * 0.5, anchorY + 1);
    ctx.lineTo(anchorX + w * 0.48, anchorY + h - 9);
    ctx.lineTo(anchorX, anchorY + h);
    ctx.lineTo(anchorX - w * 0.48, anchorY + h - 9);
    ctx.closePath();
  };
  ctx.fillStyle = fabricCol;
  trace();
  ctx.fill();
  ctx.fillStyle = 'rgba(24, 20, 18, 0.2)';
  ctx.beginPath();
  ctx.moveTo(anchorX + 1, anchorY + 1);
  ctx.lineTo(anchorX + w * 0.5, anchorY + 1);
  ctx.lineTo(anchorX + w * 0.48, anchorY + h - 9);
  ctx.lineTo(anchorX, anchorY + h);
  ctx.closePath();
  ctx.fill();
  drawCelHighlightRim(
    ctx,
    anchorX - w * 0.42,
    anchorY + 3,
    w * 0.36,
    2.2,
    1,
    'rgba(255,250,235,0.28)',
  );
  trace();
  strokeCelContour(ctx, 2.0);
}

export function drawFestoonGarland(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  count: number,
  festiveBunting: boolean,
): void {
  const mx = (x0 + x1) * 0.5;
  const my = Math.max(y0, y1) + 18;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(mx, my, x1, y1);
  ctx.stroke();

  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1);
    const inv = 1 - t;
    const px = inv * inv * x0 + 2 * inv * t * mx + t * t * x1;
    const py = inv * inv * y0 + 2 * inv * t * my + t * t * y1;
    if (festiveBunting) {
      ctx.fillStyle = MUTED_FESTIVE_PENNANTS[i % MUTED_FESTIVE_PENNANTS.length]!;
      ctx.beginPath();
      ctx.moveTo(px - 5, py);
      ctx.lineTo(px + 5, py);
      ctx.lineTo(px, py + 10);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 1.4);
    } else {
      ctx.save();
      ctx.fillStyle = '#F5D68A';
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(px, py + 5, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#F5D68A';
      ctx.beginPath();
      ctx.roundRect(px - 3.2, py + 1, 6.4, 8, 2);
      ctx.fill();
      strokeCelContour(ctx, 1.5);
    }
  }
}

export function drawStreetFurniture(
  ctx: CanvasRenderingContext2D,
  x: number,
  gapW: number,
  groundY: number,
  pal: TownPalette,
  seed: number,
): void {
  if (gapW < 34) return;
  ctx.fillStyle = pal.timber;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.fillRect(x + 4, groundY - 22, gapW - 8, 4);
  ctx.strokeRect(x + 4, groundY - 22, gapW - 8, 4);
  ctx.fillRect(x + 4, groundY - 11, gapW - 8, 4);
  ctx.strokeRect(x + 4, groundY - 11, gapW - 8, 4);
  for (let px = x + 8; px < x + gapW - 10; px += 14) {
    ctx.fillStyle = '#75604A';
    ctx.beginPath();
    ctx.moveTo(px, groundY);
    ctx.lineTo(px, groundY - 27);
    ctx.lineTo(px + 3.5, groundY - 31);
    ctx.lineTo(px + 7, groundY - 27);
    ctx.lineTo(px + 7, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  const bx = x + gapW * 0.5 - 15;
  ctx.fillStyle = '#6B523B';
  ctx.fillRect(bx, groundY - 14, 30, 14);
  ctx.strokeRect(bx, groundY - 14, 30, 14);
  drawCelInkHatching(ctx, bx + 16, groundY - 13, 12, 11, 4, 0.8, 'rgba(24, 20, 18, 0.24)');
  ctx.fillStyle = seed % 2 === 0 ? '#5C7358' : pal.accent;
  ctx.beginPath();
  ctx.arc(bx + 8, groundY - 18, 8.5, 0, Math.PI * 2);
  ctx.arc(bx + 16, groundY - 22, 9.5, 0, Math.PI * 2);
  ctx.arc(bx + 23, groundY - 17, 7.5, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 2.0);
}
