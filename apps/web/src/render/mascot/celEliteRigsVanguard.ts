import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, CEL_INNER_LINE, drawCelSpecularDot, isActorMoving } from './celArtStyle.js';
import {
  drawCelFourPointStar,
  drawCelGemFacets,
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
  drawCelPauldron,
} from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  computeWeaponWindupBoost,
  drawEliteTelegraphArc,
  drawScaledRigPart,
} from './bossRigCache.js';

export function drawDarkClone(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  drawEliteTelegraphArc(ctx, r, '#E879F9', computeWeaponWindupBoost(p) > 1.1);

  for (let i = 0; i < 6; i++) {
    const a = time * 1.4 + (i * Math.PI) / 3;
    const mx = Math.cos(a) * r * 1.2;
    const my = Math.sin(a) * r * 1.05;
    drawCelGemFacets(ctx, mx, my, r * 0.16, r * 0.22, '#7E22CE', '#312E81', '#F5D0FE', 2.0);
  }

  drawScaledRigPart(
    ctx,
    'minion',
    'e:darkclone',
    r,
    2.6,
    2.8,
    1.3,
    1.4,
    (c, qr) => {
      drawCelArmoredTorso(
        c,
        -qr * 0.56,
        -qr * 0.26,
        qr * 1.12,
        qr * 1.1,
        qr * 0.34,
        {
          base: '#4C1D95',
          shadow: '#1E1B4B',
          rim: 'rgba(245, 208, 254, 0.65)',
          belt: '#2E1065',
          buckle: '#E879F9',
        },
        3.0,
      );
      drawCelPauldron(
        c,
        -qr * 0.54,
        -qr * 0.1,
        qr * 0.28,
        qr * 0.22,
        '#6D28D9',
        '#2E1065',
        '#F0ABFC',
        2.6,
      );
      c.strokeStyle = '#F0ABFC';
      c.lineWidth = 2.0;
      c.beginPath();
      c.moveTo(0, -qr * 0.12);
      c.lineTo(qr * 0.16, qr * 0.12);
      c.lineTo(-qr * 0.08, qr * 0.34);
      c.stroke();

      c.fillStyle = '#4C1D95';
      c.beginPath();
      c.arc(0, -qr * 0.48, qr * 0.46, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#1E1B4B';
      c.beginPath();
      c.arc(0, -qr * 0.48, qr * 0.43, Math.PI * 0.52, Math.PI * 1.52);
      c.fill();
      drawCelHighlightRim(c, qr * 0.04, -qr * 0.84, qr * 0.32, qr * 0.12, 3, '#F5D0FE');
      c.beginPath();
      c.arc(0, -qr * 0.48, qr * 0.46, 0, Math.PI * 2);
      strokeCelContour(c, 3.0);
    },
    maxScale,
  );

  drawCelGlowingVisor(ctx, r * 0.02, -r * 0.56, r * 0.38, r * 0.13, '#F0ABFC', deadEyes);

  const swing = computeWeaponWindupAngle(p) * 0.6;
  ctx.save();
  ctx.translate(r * 0.44, -r * 0.06);
  ctx.rotate(swing);
  ctx.fillStyle = '#A855F7';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.12);
  ctx.lineTo(r * 1.02, -r * 0.28);
  ctx.lineTo(r * 0.62, r * 0.24);
  ctx.lineTo(0, r * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6D28D9';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(r * 1.02, -r * 0.28);
  ctx.lineTo(r * 0.62, r * 0.24);
  ctx.lineTo(0, r * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.12);
  ctx.lineTo(r * 1.02, -r * 0.28);
  ctx.lineTo(r * 0.62, r * 0.24);
  ctx.lineTo(0, r * 0.12);
  ctx.closePath();
  strokeCelContour(ctx, 2.8);
  drawCelBladeSheen(ctx, r * 0.08, -r * 0.12, r * 0.96, -r * 0.26, 2.2);
  ctx.restore();
}

export function drawCinderBoilerGuard(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 14) * r * 0.16 : 0;
  const puff = (time * 1.25) % 1;
  drawEliteTelegraphArc(ctx, r, '#F97316', computeWeaponWindupBoost(p) > 1.1);
  drawCelGreavePair(ctx, r, stride, '#44403C', '#1C1917', '#D97706', 3.0);

  ctx.fillStyle = 'rgba(255, 251, 240, 0.8)';
  ctx.beginPath();
  ctx.arc(-r * 0.46, -r * 1.28 - puff * r * 0.42, r * (0.16 + puff * 0.14), 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.8);

  drawScaledRigPart(
    ctx,
    'minion',
    'e:boiler',
    r,
    3.0,
    3.0,
    1.6,
    1.6,
    (c, qr) => {
      drawCelArmoredTorso(
        c,
        -qr * 1.0,
        -qr * 0.84,
        qr * 0.44,
        qr * 1.14,
        8,
        { base: '#D97706', shadow: '#92400E', trim: '#F59E0B' },
        2.9,
        true,
      );
      drawCelArmoredTorso(
        c,
        -qr * 0.64,
        -qr * 1.12,
        qr * 0.44,
        qr * 1.32,
        8,
        { base: '#F59E0B', shadow: '#B45309', trim: '#FEF08A' },
        2.9,
        true,
      );
      drawCelArmoredTorso(
        c,
        -qr * 0.38,
        -qr * 0.66,
        qr * 0.98,
        qr * 1.28,
        10,
        {
          base: '#57534E',
          shadow: '#292524',
          rim: 'rgba(254, 215, 170, 0.55)',
          trim: '#D97706',
          belt: '#451A03',
          buckle: '#F97316',
        },
        3.1,
        true,
      );
      drawCelPauldron(
        c,
        -qr * 0.34,
        -qr * 0.12,
        qr * 0.32,
        qr * 0.26,
        '#78716C',
        '#292524',
        '#F59E0B',
        2.7,
      );
      c.fillStyle = '#FFFDF5';
      c.beginPath();
      c.arc(-qr * 0.78, -qr * 0.42, qr * 0.13, 0, Math.PI * 2);
      c.fill();
      strokeCelContour(c, 2.0);
    },
    maxScale,
  );

  drawCelGlowingVisor(ctx, r * 0.08, -r * 0.44, r * 0.44, r * 0.18, '#F97316', deadEyes);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.beginPath();
  ctx.moveTo(r * 0.24, -r * 0.44);
  ctx.lineTo(r * 0.24, -r * 0.26);
  ctx.moveTo(r * 0.38, -r * 0.44);
  ctx.lineTo(r * 0.38, -r * 0.26);
  ctx.stroke();

  const swing = computeWeaponWindupAngle(p) * 0.35;
  ctx.save();
  ctx.translate(r * 0.42, r * 0.06);
  ctx.rotate(swing);
  ctx.fillStyle = '#D97706';
  ctx.fillRect(0, -r * 0.12, r * 0.98, r * 0.26);
  drawCelMetalBevel(ctx, 0, -r * 0.12, r * 0.98, r * 0.26);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.strokeRect(0, -r * 0.12, r * 0.98, r * 0.26);
  drawCelRivetRow(ctx, r * 0.14, 0, r * 0.78, 0, 3, 1.6, '#FEF08A');
  drawCelFourPointStar(ctx, r * 1.08, r * 0.01, r * 0.24, '#F97316', 1.8);
  drawCelSpecularDot(ctx, r * 1.08, r * 0.01, r * 0.08, r * 0.08);
  ctx.restore();
}
