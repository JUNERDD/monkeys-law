import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, drawCartoonXEyes, drawCelSpecularDot } from './celArtStyle.js';
import { drawCelRivetRow, drawCelWoodGrain, strokeCelContour } from './celDetailPrimitives.js';
import { drawCelArmoredTorso } from './celRigPrimitives.js';
import { drawScaledRigPart } from './bossRigCache.js';

export function drawTreasureMimic(
  ctx: CanvasRenderingContext2D,
  _p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const chomp = Math.abs(Math.sin(time * 9)) * r * 0.3;
  ctx.lineJoin = 'round';
  for (let i = 0; i < 4; i++) {
    const lx = -r * 0.68 + i * r * 0.45;
    const lift = Math.sin(time * 28 + i * 1.6) * r * 0.14;
    ctx.fillStyle = i % 2 === 0 ? '#EAB308' : '#CA8A04';
    ctx.beginPath();
    ctx.moveTo(lx, r * 0.48);
    ctx.lineTo(lx + (i < 2 ? -r * 0.2 : r * 0.2), r * 0.92 + lift);
    ctx.lineTo(lx + r * 0.12, r * 0.48);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.8);
  }

  drawScaledRigPart(
    ctx,
    'minion',
    'e:mimic',
    r,
    2.6,
    2.2,
    1.3,
    1.0,
    (c, qr) => {
      drawCelArmoredTorso(
        c,
        -qr * 0.96,
        -qr * 0.24,
        qr * 1.92,
        qr * 0.88,
        6,
        { base: '#A16207', shadow: '#713F12', trim: '#EAB308' },
        3.0,
      );
      drawCelWoodGrain(c, -qr * 0.88, -qr * 0.06, qr * 1.76, qr * 0.62, 3);
      c.fillStyle = '#EAB308';
      c.fillRect(-qr * 0.94, -qr * 0.24, qr * 0.22, qr * 0.88);
      c.fillRect(qr * 0.72, -qr * 0.24, qr * 0.22, qr * 0.88);
      c.strokeStyle = CEL_INK;
      c.lineWidth = 2.4;
      c.strokeRect(-qr * 0.94, -qr * 0.24, qr * 0.22, qr * 0.88);
      c.strokeRect(qr * 0.72, -qr * 0.24, qr * 0.22, qr * 0.88);
      drawCelRivetRow(c, -qr * 0.83, -qr * 0.1, -qr * 0.83, qr * 0.48, 3, 1.6, '#FEF08A');
      drawCelRivetRow(c, qr * 0.83, -qr * 0.1, qr * 0.83, qr * 0.48, 3, 1.6, '#FEF08A');
      c.fillStyle = '#FACC15';
      c.beginPath();
      c.roundRect(-qr * 0.18, -qr * 0.14, qr * 0.36, qr * 0.42, 4);
      c.fill();
      strokeCelContour(c, 2.4);
      c.fillStyle = CEL_INK;
      c.beginPath();
      c.arc(0, qr * 0.02, qr * 0.08, 0, Math.PI * 2);
      c.fill();
    },
    maxScale,
  );

  drawCelArmoredTorso(
    ctx,
    -r * 0.98,
    -r * 0.78 - chomp,
    r * 1.96,
    r * 0.52,
    8,
    { base: '#CA8A04', shadow: '#854D0E', trim: '#FACC15' },
    3.0,
    true,
  );
  ctx.fillStyle = '#FFFDF5';
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, -r * 0.24);
  ctx.lineTo(-r * 0.42, r * 0.04);
  ctx.lineTo(-r * 0.12, -r * 0.24);
  ctx.lineTo(r * 0.18, r * 0.04);
  ctx.lineTo(r * 0.48, -r * 0.24);
  ctx.lineTo(r * 0.74, r * 0.02);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.6);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 7.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(r * 0.1, -r * 0.16);
  ctx.quadraticCurveTo(r * 0.76, -r * 0.42, r * 1.2, r * 0.16 + Math.sin(time * 16) * r * 0.2);
  ctx.stroke();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 3.8;
  ctx.stroke();

  if (deadEyes) drawCartoonXEyes(ctx, -r * 0.14, r * 0.38, -r * 0.52 - chomp, r * 0.15);
  else {
    for (const ex of [0, r * 0.42]) {
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(ex, -r * 0.52 - chomp, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 2.2);
      drawCelSpecularDot(ctx, ex + r * 0.05, -r * 0.56 - chomp, r * 0.05);
    }
  }
}
