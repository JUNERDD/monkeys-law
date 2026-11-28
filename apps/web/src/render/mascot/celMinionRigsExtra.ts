import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, CEL_INNER_LINE, drawCelSpecularDot, isActorMoving } from './celArtStyle.js';
import {
  drawCelGripWrap,
  drawCelHighlightRim,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';
import {
  drawCelArmoredTorso,
  drawCelBladeSheen,
  drawCelGlowingVisor,
  drawCelGreavePair,
} from './celRigPrimitives.js';
import { computeWeaponWindupAngle, drawScaledRigPart } from './bossRigCache.js';

export { drawPeachCourier, drawPixelDrone } from './celMinionRigsArcane.js';

export function drawMinionShortFeet(
  ctx: CanvasRenderingContext2D,
  r: number,
  stride: number,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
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

export function drawCryptThrall(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const steppedT = Math.floor(time * 8) / 8;
  const stride = isActorMoving(p) ? Math.sin(steppedT * 14) * r * 0.2 : 0;
  drawMinionShortFeet(ctx, r, stride, '#78716C');

  drawScaledRigPart(
    ctx,
    'minion',
    'm:cryptthrall',
    r,
    2.4,
    2.4,
    1.2,
    1.2,
    (c, qr) => {
      c.lineJoin = 'round';
      c.fillStyle = '#5B4B6E';
      c.beginPath();
      c.moveTo(-qr * 0.44, -qr * 0.12);
      c.lineTo(qr * 0.4, -qr * 0.12);
      c.lineTo(qr * 0.3, qr * 0.68);
      c.lineTo(-qr * 0.06, qr * 0.56);
      c.lineTo(-qr * 0.58, qr * 0.74);
      c.closePath();
      c.fill();
      c.fillStyle = '#3B2F4A';
      c.beginPath();
      c.moveTo(-qr * 0.44, -qr * 0.12);
      c.lineTo(-qr * 0.04, -qr * 0.12);
      c.lineTo(-qr * 0.18, qr * 0.62);
      c.lineTo(-qr * 0.58, qr * 0.74);
      c.closePath();
      c.fill();
      strokeCelContour(c, 2.6);

      c.fillStyle = '#E7E2D5';
      c.beginPath();
      c.roundRect(-qr * 0.24, -qr * 0.06, qr * 0.56, qr * 0.56, 5);
      c.fill();
      strokeCelContour(c, 2.3);
      c.strokeStyle = CEL_INK;
      c.lineWidth = CEL_INNER_LINE;
      for (const ry of [qr * 0.08, qr * 0.24, qr * 0.38]) {
        c.beginPath();
        c.moveTo(-qr * 0.2, ry);
        c.lineTo(qr * 0.28, ry);
        c.stroke();
      }
      c.fillStyle = '#DC2626';
      c.beginPath();
      c.arc(qr * 0.12, qr * 0.2, qr * 0.15, 0, Math.PI * 2);
      c.fill();
      strokeCelContour(c, 2.1);
      drawCelSpecularDot(c, qr * 0.16, qr * 0.15, 1.5);
    },
    maxScale,
  );

  ctx.save();
  ctx.translate(r * 0.06, -r * 0.34);
  if (deadEyes) ctx.rotate(0.4);
  ctx.fillStyle = '#E7E2D5';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.39, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#C2B9A7';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.37, Math.PI * 0.52, Math.PI * 1.48);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.39, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.6);
  ctx.fillStyle = '#78716C';
  ctx.beginPath();
  ctx.arc(0, -r * 0.08, r * 0.42, Math.PI * 0.94, Math.PI * 2.06);
  ctx.closePath();
  ctx.fill();
  drawCelHighlightRim(ctx, -r * 0.06, -r * 0.42, r * 0.34, r * 0.11, 2);
  ctx.beginPath();
  ctx.arc(0, -r * 0.08, r * 0.42, Math.PI * 0.94, Math.PI * 2.06);
  ctx.closePath();
  strokeCelContour(ctx, 2.5);
  drawCelRivetRow(ctx, -r * 0.26, -r * 0.16, r * 0.26, -r * 0.16, 3, 1.4, '#D97706');
  drawCelGlowingVisor(ctx, 0, -r * 0.02, r * 0.28, r * 0.11, '#A3E635', deadEyes);
  ctx.restore();

  const swing = computeWeaponWindupAngle(p);
  ctx.save();
  ctx.translate(r * 0.26, r * 0.2);
  ctx.rotate(swing + 0.32);
  drawCelGripWrap(ctx, -r * 0.16, 0, r * 1.38, r * 0.13, 5, '#5C4636', '#78350F');
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(-r * 0.16, -r * 0.065, r * 1.38, r * 0.13);
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(r * 0.94, -r * 0.38);
  ctx.lineTo(r * 1.52, -r * 0.02);
  ctx.lineTo(r * 0.92, r * 0.34);
  ctx.lineTo(r * 1.06, 0);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.5);
  drawCelBladeSheen(ctx, r * 0.98, -r * 0.32, r * 1.44, -r * 0.02, 2.0);
  ctx.restore();
}

export function drawFoundryRiveter(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const moving = isActorMoving(p);
  const stride = moving ? Math.sin(time * 16) * r * 0.16 : 0;
  const bounce = Math.abs(Math.sin(time * 16)) * r * (moving ? 0.11 : 0.04);
  drawCelGreavePair(ctx, r, stride, '#57534E', '#292524', '#D97706', 2.6, 0.86);

  ctx.save();
  ctx.translate(0, -bounce);
  if (deadEyes) ctx.rotate(-0.24);

  const puff = (time * 1.5) % 1;
  ctx.fillStyle = 'rgba(245, 240, 232, 0.8)';
  ctx.beginPath();
  ctx.arc(-r * 0.24, -r * 0.98 - puff * r * 0.34, r * (0.14 + puff * 0.12), 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.8);

  drawScaledRigPart(
    ctx,
    'minion',
    'm:riveter',
    r,
    2.6,
    2.8,
    1.3,
    1.5,
    (c, qr) => {
      c.fillStyle = '#6B6560';
      c.fillRect(-qr * 0.38, -qr * 0.88, qr * 0.28, qr * 0.46);
      drawCelMetalBevel(c, -qr * 0.38, -qr * 0.88, qr * 0.28, qr * 0.46);
      c.strokeStyle = CEL_INK;
      c.lineWidth = 2.6;
      c.strokeRect(-qr * 0.38, -qr * 0.88, qr * 0.28, qr * 0.46);
      c.fillStyle = '#B45309';
      c.fillRect(-qr * 0.44, -qr * 0.94, qr * 0.4, qr * 0.12);
      c.strokeRect(-qr * 0.44, -qr * 0.94, qr * 0.4, qr * 0.12);

      drawCelArmoredTorso(
        c,
        -qr * 0.58,
        -qr * 0.46,
        qr * 1.16,
        qr * 1.04,
        qr * 0.16,
        {
          base: '#57534E',
          shadow: '#2E2A27',
          rim: 'rgba(255, 245, 224, 0.44)',
          trim: '#4E7A6D',
        },
        2.8,
        true,
      );
      drawCelRivetRow(c, -qr * 0.44, qr * 0.44, qr * 0.44, qr * 0.44, 3, 1.7, '#D97706');
    },
    maxScale,
  );

  drawCelGlowingVisor(ctx, -r * 0.04, -r * 0.24, r * 0.48, r * 0.11, '#FDE047', deadEyes);
  ctx.fillStyle = deadEyes ? '#7C2D12' : '#EA580C';
  ctx.beginPath();
  ctx.roundRect(-r * 0.16, -r * 0.02, r * 0.64, r * 0.36, 4);
  ctx.fill();
  if (!deadEyes) {
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(-r * 0.08, r * 0.04, r * 0.48, r * 0.14);
  }
  ctx.beginPath();
  ctx.roundRect(-r * 0.16, -r * 0.02, r * 0.64, r * 0.36, 4);
  strokeCelContour(ctx, 2.4);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE + 0.3;
  for (const gx of [r * 0.04, r * 0.24]) {
    ctx.beginPath();
    ctx.moveTo(gx, -r * 0.02);
    ctx.lineTo(gx, r * 0.34);
    ctx.stroke();
  }

  const swing = computeWeaponWindupAngle(p);
  ctx.translate(r * 0.52, r * 0.14);
  ctx.rotate(swing);
  ctx.fillStyle = '#6B7280';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 2.3);
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.moveTo(r * 0.06, -r * 0.12);
  ctx.lineTo(r * 0.94, -r * 0.32);
  ctx.lineTo(r * 0.72, -r * 0.08);
  ctx.lineTo(r * 0.52, 0);
  ctx.lineTo(r * 0.72, r * 0.08);
  ctx.lineTo(r * 0.94, r * 0.32);
  ctx.lineTo(r * 0.06, r * 0.12);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.6);
  drawCelBladeSheen(ctx, r * 0.42, -r * 0.16, r * 0.88, -r * 0.28, 2.0, '#FFFBEB');
  drawCelBladeSheen(ctx, r * 0.42, r * 0.16, r * 0.88, r * 0.28, 1.8, '#FDE047');
  ctx.restore();
}
