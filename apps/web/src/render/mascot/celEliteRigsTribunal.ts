import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, drawCelSpecularDot, isActorMoving } from './celArtStyle.js';
import { drawCelMetalBevel, drawCelRivetRow, strokeCelContour } from './celDetailPrimitives.js';
import {
  drawCelArmoredTorso,
  drawCelBladeSheen,
  drawCelCloakShape,
  drawCelGlowingVisor,
  drawCelGreavePair,
  drawCelPauldron,
} from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  computeWeaponWindupBoost,
  drawEliteTelegraphArc,
  drawScaledRigPart,
  sampleSecondaryLag,
} from './bossRigCache.js';

export function drawSkyRelayInterceptor(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const hover = Math.sin(time * 8) * r * 0.12;
  const wingBeat = Math.sin(time * 12) * 0.14;
  drawEliteTelegraphArc(ctx, r, '#FDE047', computeWeaponWindupBoost(p) > 1.1);
  ctx.save();
  ctx.translate(0, hover);

  // Layered feathered bronze-and-ivory kite-wings (fantasy sky-citadel glider-warden)
  ctx.save();
  ctx.translate(-r * 0.18, -r * 0.22);
  ctx.rotate(-0.14 + wingBeat);
  const wingBlades: readonly [string, string, number, number][] = [
    ['#D97706', '#92400E', 1.46, -0.78],
    ['#E0F2FE', '#93C5FD', 1.24, -0.36],
    ['#FDE047', '#CA8A04', 0.98, 0.04],
  ];
  for (const [fill, shade, len, tipY] of wingBlades) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, tipY * r * 0.25);
    ctx.lineTo(-r * len, r * tipY);
    ctx.lineTo(-r * (len * 0.72), r * (tipY + 0.34));
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(0, tipY * r * 0.25 + r * 0.06);
    ctx.lineTo(-r * len, r * tipY);
    ctx.lineTo(-r * (len * 0.72), r * (tipY + 0.34));
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, tipY * r * 0.25);
    ctx.lineTo(-r * len, r * tipY);
    ctx.lineTo(-r * (len * 0.72), r * (tipY + 0.34));
    ctx.closePath();
    strokeCelContour(ctx, 2.7);
  }
  drawCelRivetRow(ctx, -r * 0.2, -r * 0.24, -r * 0.2, r * 0.08, 2, 1.8, '#FDE047');
  ctx.restore();

  // Cel-inked storm-lightning pennant streamer framed in CEL_INK
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, r * 0.22);
  ctx.lineTo(-r * 0.92, r * 0.48 + Math.sin(time * 20) * r * 0.12);
  ctx.lineTo(-r * 1.34, r * 0.24);
  ctx.stroke();
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  drawScaledRigPart(
    ctx,
    'minion',
    'e:skyrelay',
    r,
    2.6,
    2.6,
    1.3,
    1.3,
    (c, qr) => {
      drawCelArmoredTorso(
        c,
        -qr * 0.44,
        -qr * 0.42,
        qr * 0.94,
        qr * 1.02,
        qr * 0.24,
        {
          base: '#0284C7',
          shadow: '#075985',
          rim: 'rgba(224, 242, 254, 0.56)',
          trim: '#D97706',
          belt: '#78350F',
          buckle: '#FDE047',
        },
        3.0,
      );
      drawCelPauldron(
        c,
        -qr * 0.42,
        -qr * 0.22,
        qr * 0.28,
        qr * 0.22,
        '#D97706',
        '#92400E',
        '#FDE047',
        2.5,
      );
      c.fillStyle = '#D97706';
      c.beginPath();
      c.moveTo(-qr * 0.36, -qr * 0.44);
      c.lineTo(-qr * 0.14, -qr * 0.92);
      c.lineTo(qr * 0.44, -qr * 0.58);
      c.lineTo(qr * 0.48, -qr * 0.36);
      c.closePath();
      c.fill();
      strokeCelContour(c, 2.7);
    },
    maxScale,
  );

  drawCelGlowingVisor(ctx, r * 0.08, -r * 0.34, r * 0.38, r * 0.15, '#FDE047', deadEyes);

  const swing = computeWeaponWindupAngle(p) * 0.45;
  ctx.save();
  ctx.translate(r * 0.36, r * 0.12);
  ctx.rotate(swing - 0.12);
  ctx.fillStyle = '#D97706';
  ctx.fillRect(-r * 0.28, -r * 0.06, r * 0.88, r * 0.12);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(-r * 0.28, -r * 0.06, r * 0.88, r * 0.12);
  ctx.fillStyle = '#7DD3FC';
  ctx.beginPath();
  ctx.moveTo(r * 0.52, -r * 0.2);
  ctx.lineTo(r * 1.24, 0);
  ctx.lineTo(r * 0.52, r * 0.2);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.6);
  drawCelBladeSheen(ctx, r * 0.58, -r * 0.12, r * 1.18, 0, 2.0);
  ctx.restore();
  ctx.restore();
}

export function drawChancelleryBailiff(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 12) * r * 0.14 : 0;
  const lag = sampleSecondaryLag(p.id, -p.vx * 0.002 + Math.sin(time * 4) * 0.2, 20, 0.76);
  drawEliteTelegraphArc(ctx, r, '#F59E0B', computeWeaponWindupBoost(p) > 1.1);
  drawCelGreavePair(ctx, r, stride, '#3B4254', '#181A24', '#F59E0B', 3.0);

  drawCelCloakShape(
    ctx,
    [
      [-r * 0.54, -r * 0.62],
      [-r * 0.92, -r * 0.58],
      [-r * 1.2, r * 0.62 + lag * r * 0.22],
      [-r * 0.94, r * 0.74 + lag * r * 0.22],
      [-r * 0.58, r * 0.18],
    ],
    [
      [-r * 0.72, -r * 0.6],
      [-r * 0.92, -r * 0.58],
      [-r * 1.2, r * 0.62 + lag * r * 0.22],
      [-r * 0.92, r * 0.44],
    ],
    '#FEF3C7',
    '#E5D5A8',
    '#FFFBEB',
    r,
  );

  drawScaledRigPart(
    ctx,
    'minion',
    'e:bailiff',
    r,
    2.6,
    2.8,
    1.3,
    1.4,
    (c, qr) => {
      drawCelArmoredTorso(
        c,
        -qr * 0.5,
        -qr * 0.74,
        qr * 1.0,
        qr * 1.36,
        qr * 0.16,
        {
          base: '#3B4254',
          shadow: '#1B1E2B',
          rim: 'rgba(254, 243, 199, 0.62)',
          trim: '#F59E0B',
          belt: '#991B1B',
          buckle: '#FDE047',
        },
        3.1,
        true,
      );
      c.strokeStyle = '#F59E0B';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-qr * 0.34, -qr * 0.28);
      c.lineTo(0, qr * 0.08);
      c.lineTo(qr * 0.36, -qr * 0.28);
      c.stroke();
      drawCelPauldron(
        c,
        -qr * 0.48,
        -qr * 0.32,
        qr * 0.34,
        qr * 0.3,
        '#DC2626',
        '#991B1B',
        '#F59E0B',
        2.8,
      );
      c.fillStyle = '#F59E0B';
      c.fillRect(qr * 0.16, -qr * 0.72, qr * 0.12, qr * 0.42);
    },
    maxScale,
  );

  drawCelGlowingVisor(ctx, r * 0.02, -r * 0.56, r * 0.4, r * 0.13, '#FDE047', deadEyes);

  const swing = computeWeaponWindupAngle(p) * 0.6;
  ctx.save();
  ctx.translate(r * 0.54, 0);
  ctx.rotate(swing);
  ctx.fillStyle = '#D97706';
  ctx.fillRect(-r * 0.07, -r * 1.46, r * 0.14, r * 2.18);
  drawCelMetalBevel(ctx, -r * 0.07, -r * 1.46, r * 0.14, r * 2.18);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.strokeRect(-r * 0.07, -r * 1.46, r * 0.14, r * 2.18);
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(r * 0.06, -r * 1.38);
  ctx.quadraticCurveTo(r * 0.62, -r * 1.18, r * 0.56, -r * 0.76);
  ctx.lineTo(r * 0.06, -r * 0.88);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.6);
  drawCelBladeSheen(ctx, r * 0.18, -r * 1.32, r * 0.52, -r * 0.82, 2.2);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.48, -r * 1.24);
  ctx.lineTo(r * 0.48, -r * 1.42);
  ctx.stroke();
  ctx.fillStyle = '#DC2626';
  ctx.beginPath();
  ctx.arc(-r * 0.44, -r * 1.04, r * 0.17, 0, Math.PI);
  ctx.arc(r * 0.44, -r * 1.22, r * 0.17, 0, Math.PI);
  ctx.fill();
  strokeCelContour(ctx, 2.4);
  drawCelSpecularDot(ctx, r * 0.44, -r * 1.18, 1.5);
  ctx.restore();
}
