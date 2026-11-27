import { CEL_INK } from '../arenaTheme.js';
import { drawInkCrossHatch, fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { BELT_WALL_H, BELT_WALL_STRIP_W } from './beltMidWallsOutdoor.js';

export function paintCanopyMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const step = 128;
  const segs = BELT_WALL_STRIP_W / step;
  const ridgeY = (i: number): number => y - 62 - (((i % segs) + segs) % 2) * 20;
  ctx.beginPath();
  ctx.moveTo(-step, y + 6);
  ctx.lineTo(-step, ridgeY(-1));
  for (let i = 0; i <= segs; i++) ctx.lineTo(i * step, ridgeY(i));
  ctx.lineTo(BELT_WALL_STRIP_W + step, ridgeY(1));
  ctx.lineTo(BELT_WALL_STRIP_W + step, y + 6);
  fillStrokeClosed(ctx, b.wall[1], CEL_INK, 2.6);

  const trunks = variant === 0 ? [96, 368, 616, 904] : [132, 412, 688, 932];
  for (let i = 0; i < trunks.length; i++) {
    const tx = trunks[i]!;
    const th = 148 + (i % 2) * 24;
    ctx.beginPath();
    ctx.moveTo(tx - 44, y + 2);
    ctx.quadraticCurveTo(tx - 24, y - 34, tx - 22, y - th);
    ctx.lineTo(tx + 24, y - th);
    ctx.quadraticCurveTo(tx + 24, y - 36, tx + 48, y + 2);
    fillStrokeClosed(ctx, b.wood[0], CEL_INK, 2.8);

    ctx.fillStyle = b.wood[1];
    ctx.beginPath();
    ctx.moveTo(tx + 4, y - th + 2);
    ctx.lineTo(tx + 22, y - th + 2);
    ctx.quadraticCurveTo(tx + 22, y - 36, tx + 44, y);
    ctx.lineTo(tx + 10, y);
    ctx.closePath();
    ctx.fill();
    drawInkCrossHatch(ctx, tx + 4, y - th + 20, 16, th - 36, 9, 0.28);

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tx - 8, y - 22);
    ctx.quadraticCurveTo(tx - 12, y - 64, tx - 6, y - th + 28);
    ctx.moveTo(tx + 8, y - 14);
    ctx.lineTo(tx + 6, y - 54);
    ctx.stroke();

    ctx.fillStyle = b.wall[2];
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(tx - 34, y - th + 10, 32, 0, Math.PI * 2);
    ctx.arc(tx + 2, y - th - 6, 38, 0, Math.PI * 2);
    ctx.arc(tx + 38, y - th + 12, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.wall[0];
    ctx.beginPath();
    ctx.arc(tx + 4, y - th + 16, 34, 0, Math.PI);
    ctx.fill();

    ctx.strokeStyle = b.tuft[1];
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(tx + 28, y - th + 34);
    ctx.quadraticCurveTo(tx + 34, y - th + 68, tx + 26, y - th + 94);
    ctx.stroke();
  }

  const sx = variant === 0 ? 500 : 268;
  ctx.beginPath();
  ctx.moveTo(sx - 34, y);
  ctx.lineTo(sx - 28, y - 84);
  ctx.lineTo(sx + 28, y - 84);
  ctx.lineTo(sx + 34, y);
  fillStrokeClosed(ctx, '#667063', CEL_INK, 2.6);
  ctx.beginPath();
  ctx.arc(sx, y - 34, 18, Math.PI, 0);
  ctx.lineTo(sx + 18, y);
  ctx.lineTo(sx - 18, y);
  fillStrokeClosed(ctx, '#2E3B30', CEL_INK, 2.4);

  for (let i = 0; i < 4; i++) {
    const bx = 224 + i * 244 + variant * 28;
    if (bx > BELT_WALL_STRIP_W - 36) continue;
    const r = 24 + (i % 2) * 7;
    ctx.beginPath();
    ctx.arc(bx, y + 2, r, Math.PI, 0);
    fillStrokeClosed(ctx, '#656E63', CEL_INK, 2.4);
    ctx.fillStyle = b.accent[0];
    ctx.beginPath();
    ctx.arc(bx, y - r * 0.42, r * 0.72, Math.PI * 1.1, Math.PI * 1.9);
    ctx.fill();
  }
}

export function paintGlacierMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const segs = 8;
  const step = BELT_WALL_STRIP_W / segs;
  const peakY = (i: number): number => {
    const k = ((i % segs) + segs) % segs;
    return y - 76 - (k % 2 === 0 ? 48 : 16) - (k === 2 || k === 6 ? 18 : 0);
  };
  ctx.beginPath();
  ctx.moveTo(-step, y + 6);
  ctx.lineTo(-step, peakY(-1));
  for (let i = 0; i <= segs; i++) ctx.lineTo(i * step, peakY(i));
  ctx.lineTo(BELT_WALL_STRIP_W + step, peakY(1));
  ctx.lineTo(BELT_WALL_STRIP_W + step, y + 6);
  fillStrokeClosed(ctx, b.wall[1], CEL_INK, 2.6);

  for (let i = 0; i < segs; i += 2) {
    const px = i * step;
    const py = peakY(i);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + step * 0.48, py + 44);
    ctx.lineTo(px, y - 16);
    ctx.lineTo(px - step * 0.34, py + 40);
    fillStrokeClosed(ctx, b.wall[2], CEL_INK, 1.8);
  }

  for (let s = 0; s < 3; s++) {
    const ax = s * 340 + (variant === 0 ? 154 : 196);
    if (ax > BELT_WALL_STRIP_W - 64) continue;
    ctx.beginPath();
    ctx.moveTo(ax - 48, y);
    ctx.lineTo(ax - 40, y - 122);
    ctx.lineTo(ax, y - 144);
    ctx.lineTo(ax + 40, y - 122);
    ctx.lineTo(ax + 48, y);
    fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);
    drawInkCrossHatch(ctx, ax + 16, y - 116, 22, 108, 8, 0.24);

    ctx.beginPath();
    ctx.moveTo(ax - 44, y - 118);
    ctx.lineTo(ax, y - 146);
    ctx.lineTo(ax + 44, y - 118);
    ctx.lineTo(ax + 32, y - 108);
    ctx.lineTo(ax, y - 126);
    ctx.lineTo(ax - 32, y - 108);
    fillStrokeClosed(ctx, b.accent[1], CEL_INK, 2.2);

    ctx.beginPath();
    ctx.moveTo(ax - 24, y);
    ctx.lineTo(ax - 24, y - 64);
    ctx.lineTo(ax, y - 84);
    ctx.lineTo(ax + 24, y - 64);
    ctx.lineTo(ax + 24, y);
    fillStrokeClosed(ctx, '#2C3D4A', CEL_INK, 2.4);

    for (const ix of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.moveTo(ax + ix - 5, y - 68);
      ctx.lineTo(ax + ix, y - 48 + Math.abs(ix) * 0.4);
      ctx.lineTo(ax + ix + 5, y - 68);
      fillStrokeClosed(ctx, b.accent[0], CEL_INK, 1.6);
    }

    const tx = ax + 92;
    if (tx < BELT_WALL_STRIP_W - 28) {
      ctx.fillStyle = b.wood[0];
      ctx.fillRect(tx - 6, y - 28, 12, 28);
      ctx.strokeRect(tx - 6, y - 28, 12, 28);
      for (let tier = 0; tier < 3; tier++) {
        const ty = y - 24 - tier * 26;
        const tw = 34 - tier * 7;
        ctx.beginPath();
        ctx.moveTo(tx - tw, ty);
        ctx.lineTo(tx, ty - 34);
        ctx.lineTo(tx + tw, ty);
        fillStrokeClosed(ctx, '#38525E', CEL_INK, 2.2);
        ctx.beginPath();
        ctx.moveTo(tx - tw * 0.55, ty - 14);
        ctx.lineTo(tx, ty - 34);
        ctx.lineTo(tx + tw * 0.55, ty - 14);
        fillStrokeClosed(ctx, b.accent[1], CEL_INK, 1.6);
      }
    }
  }
}
