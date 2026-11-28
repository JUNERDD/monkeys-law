import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, drawCartoonXEyes, drawCelSpecularDot, isActorMoving } from './celArtStyle.js';
import { drawCelFourPointStar, strokeCelContour } from './celDetailPrimitives.js';
import { drawCelArmoredTorso, drawCelBladeSheen } from './celRigPrimitives.js';
import { computeWeaponWindupBoost, drawScaledRigPart } from './bossRigCache.js';

function drawCourierBoots(ctx: CanvasRenderingContext2D, r: number, stride: number): void {
  ctx.save();
  ctx.fillStyle = '#9F1239';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  for (const fx of [-r * 0.25 - stride, r * 0.27 + stride]) {
    ctx.beginPath();
    ctx.ellipse(fx, r * 0.78, r * 0.24, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawCelSpecularDot(ctx, fx + r * 0.06, r * 0.74, r * 0.07, r * 0.04);
  }
  ctx.restore();
}

export function drawPixelDrone(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const bob = Math.sin(time * 7) * r * 0.1;
  const wave = Math.sin(time * 9) * r * 0.14;
  ctx.save();
  ctx.translate(0, bob);
  if (deadEyes) ctx.rotate(0.4);

  for (const [oy, col] of [
    [-r * 0.16, '#6366F1'],
    [r * 0.2, '#22D3EE'],
  ] as const) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, oy);
    ctx.quadraticCurveTo(-r * 0.84, oy + wave, -r * 1.16, oy - wave * 0.7);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  drawScaledRigPart(
    ctx,
    'minion',
    'm:pixeldrone',
    r,
    2.4,
    2.6,
    1.2,
    1.3,
    (c, qr) => {
      c.lineJoin = 'round';
      c.fillStyle = '#3B3466';
      c.beginPath();
      c.moveTo(0, -qr * 0.76);
      c.lineTo(qr * 0.6, -qr * 0.22);
      c.lineTo(qr * 0.56, qr * 0.28);
      c.lineTo(0, qr * 0.76);
      c.lineTo(-qr * 0.62, qr * 0.24);
      c.lineTo(-qr * 0.58, -qr * 0.26);
      c.closePath();
      c.fill();
      c.fillStyle = '#1E1B3A';
      c.beginPath();
      c.moveTo(0, -qr * 0.76);
      c.lineTo(-qr * 0.58, -qr * 0.26);
      c.lineTo(-qr * 0.62, qr * 0.24);
      c.lineTo(0, qr * 0.76);
      c.lineTo(-qr * 0.12, 0);
      c.closePath();
      c.fill();
      c.fillStyle = '#6366F1';
      c.beginPath();
      c.moveTo(0, -qr * 0.72);
      c.lineTo(qr * 0.56, -qr * 0.22);
      c.lineTo(qr * 0.08, -qr * 0.18);
      c.closePath();
      c.fill();
      c.fillStyle = '#F59E0B';
      c.fillRect(-qr * 0.14, -qr * 0.78, qr * 0.28, qr * 0.14);
      c.fillRect(-qr * 0.14, qr * 0.62, qr * 0.28, qr * 0.14);
      c.beginPath();
      c.moveTo(0, -qr * 0.76);
      c.lineTo(qr * 0.6, -qr * 0.22);
      c.lineTo(qr * 0.56, qr * 0.28);
      c.lineTo(0, qr * 0.76);
      c.lineTo(-qr * 0.62, qr * 0.24);
      c.lineTo(-qr * 0.58, -qr * 0.26);
      c.closePath();
      strokeCelContour(c, 2.8);
    },
    maxScale,
  );

  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.arc(r * 0.1, 0, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
  drawCelFourPointStar(ctx, r * 0.1, 0, r * 0.22, deadEyes ? '#F43F5E' : '#22D3EE', 1.4, r * 0.18);
  if (!deadEyes) drawCelSpecularDot(ctx, r * 0.15, -r * 0.06, r * 0.065);

  const thrust = computeWeaponWindupBoost(p) > 1.05 ? r * 0.34 : 0;
  ctx.save();
  ctx.translate(r * 0.66 + thrust, 0);
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.24);
  ctx.lineTo(r * 0.92, 0);
  ctx.lineTo(0, r * 0.24);
  ctx.lineTo(r * 0.18, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0284C7';
  ctx.beginPath();
  ctx.moveTo(r * 0.18, 0);
  ctx.lineTo(r * 0.92, 0);
  ctx.lineTo(0, r * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.24);
  ctx.lineTo(r * 0.92, 0);
  ctx.lineTo(0, r * 0.24);
  ctx.lineTo(r * 0.18, 0);
  ctx.closePath();
  strokeCelContour(ctx, 2.5);
  drawCelBladeSheen(ctx, r * 0.12, -r * 0.12, r * 0.84, -r * 0.01, 2.0);
  ctx.restore();
  ctx.restore();
}

export function drawPeachCourier(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 24) * r * 0.24 : 0;
  drawCourierBoots(ctx, r, stride);

  drawScaledRigPart(
    ctx,
    'minion',
    'm:courier',
    r,
    2.6,
    2.4,
    1.3,
    1.2,
    (c, qr) => {
      c.fillStyle = '#FEF3C7';
      c.fillRect(-qr * 0.78, -qr * 0.22, qr * 0.32, qr * 0.24);
      c.strokeStyle = CEL_INK;
      c.lineWidth = 2.0;
      c.strokeRect(-qr * 0.78, -qr * 0.22, qr * 0.32, qr * 0.24);
      drawCelArmoredTorso(
        c,
        -qr * 0.86,
        -qr * 0.04,
        qr * 0.58,
        qr * 0.62,
        5,
        { base: '#D97706', shadow: '#92400E', belt: '#78350F', buckle: '#FDE047' },
        2.5,
      );
      drawCelArmoredTorso(
        c,
        -qr * 0.44,
        -qr * 0.04,
        qr * 0.9,
        qr * 0.74,
        qr * 0.28,
        { base: '#FB7185', shadow: '#E11D48', belt: '#FFF1F2', buckle: '#FDE047' },
        2.6,
      );
    },
    maxScale,
  );

  ctx.fillStyle = '#FDA4AF';
  ctx.beginPath();
  ctx.arc(0, -r * 0.24, r * 0.54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.arc(0, -r * 0.24, r * 0.51, Math.PI * 0.56, Math.PI * 1.52);
  ctx.fill();
  drawCelSpecularDot(ctx, r * 0.22, -r * 0.42, r * 0.12, r * 0.07);
  ctx.beginPath();
  ctx.arc(0, -r * 0.24, r * 0.54, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.7);

  ctx.fillStyle = '#2563EB';
  ctx.beginPath();
  ctx.arc(0, -r * 0.48, r * 0.48, Math.PI, 0);
  ctx.lineTo(r * 0.72, -r * 0.42);
  ctx.lineTo(-r * 0.5, -r * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1D4ED8';
  ctx.beginPath();
  ctx.arc(0, -r * 0.48, r * 0.46, Math.PI, Math.PI * 1.5);
  ctx.lineTo(-r * 0.06, -r * 0.44);
  ctx.lineTo(-r * 0.48, -r * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -r * 0.48, r * 0.48, Math.PI, 0);
  ctx.lineTo(r * 0.72, -r * 0.42);
  ctx.lineTo(-r * 0.5, -r * 0.42);
  ctx.closePath();
  strokeCelContour(ctx, 2.6);
  drawCelFourPointStar(ctx, r * 0.14, -r * 0.62, r * 0.12, '#FDE047', 1.2);

  if (deadEyes) {
    drawCartoonXEyes(ctx, r * 0.06, r * 0.34, -r * 0.2, r * 0.14);
  } else {
    for (const ex of [r * 0.08, r * 0.34]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex, -r * 0.2, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 1.8);
      ctx.fillStyle = CEL_INK;
      ctx.beginPath();
      ctx.arc(ex + r * 0.03, -r * 0.2, r * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
