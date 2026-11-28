import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, drawCelSpecularDot } from './celArtStyle.js';
import {
  drawCelGemFacets,
  drawCelHighlightRim,
  drawCelMetalBevel,
  strokeCelContour,
} from './celDetailPrimitives.js';
import {
  drawCelArmoredTorso,
  drawCelBladeSheen,
  drawCelCloakShape,
  drawCelGlowingVisor,
  drawCelPauldron,
} from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  computeWeaponWindupBoost,
  drawEliteTelegraphArc,
  drawScaledRigPart,
  sampleSecondaryLag,
} from './bossRigCache.js';

export { drawTreasureMimic } from './celEliteRigMimic.js';

export function drawFrostSentinel(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const hover = Math.sin(time * 4) * r * 0.08;
  drawEliteTelegraphArc(ctx, r, '#BAE6FD', computeWeaponWindupBoost(p) > 1.1);
  ctx.save();
  ctx.translate(0, hover);

  drawScaledRigPart(
    ctx,
    'minion',
    'e:frost',
    r,
    2.8,
    3.0,
    1.4,
    1.6,
    (c, qr) => {
      c.lineJoin = 'round';
      c.fillStyle = '#0284C7';
      c.beginPath();
      c.moveTo(-qr * 0.44, -qr * 0.54);
      c.lineTo(qr * 0.44, -qr * 0.54);
      c.lineTo(qr * 0.6, qr * 0.9);
      c.lineTo(0, qr * 0.72);
      c.lineTo(-qr * 0.62, qr * 0.9);
      c.closePath();
      c.fill();
      c.fillStyle = '#075985';
      c.beginPath();
      c.moveTo(-qr * 0.44, -qr * 0.54);
      c.lineTo(-qr * 0.04, -qr * 0.54);
      c.lineTo(-qr * 0.16, qr * 0.76);
      c.lineTo(-qr * 0.62, qr * 0.9);
      c.closePath();
      c.fill();
      drawCelHighlightRim(
        c,
        qr * 0.08,
        -qr * 0.46,
        qr * 0.28,
        qr * 1.12,
        3,
        'rgba(224,242,254,0.34)',
      );
      c.beginPath();
      c.moveTo(-qr * 0.44, -qr * 0.54);
      c.lineTo(qr * 0.44, -qr * 0.54);
      c.lineTo(qr * 0.6, qr * 0.9);
      c.lineTo(0, qr * 0.72);
      c.lineTo(-qr * 0.62, qr * 0.9);
      c.closePath();
      strokeCelContour(c, 3.0);

      c.fillStyle = '#BAE6FD';
      c.beginPath();
      c.moveTo(-qr * 0.34, -qr * 0.18);
      c.lineTo(-qr * 0.96, -qr * 0.58);
      c.lineTo(-qr * 0.68, -qr * 1.22);
      c.lineTo(-qr * 0.16, -qr * 0.66);
      c.closePath();
      c.fill();
      c.fillStyle = '#38BDF8';
      c.beginPath();
      c.moveTo(-qr * 0.34, -qr * 0.18);
      c.lineTo(-qr * 0.96, -qr * 0.58);
      c.lineTo(-qr * 0.46, -qr * 0.62);
      c.closePath();
      c.fill();
      c.beginPath();
      c.moveTo(-qr * 0.34, -qr * 0.18);
      c.lineTo(-qr * 0.96, -qr * 0.58);
      c.lineTo(-qr * 0.68, -qr * 1.22);
      c.lineTo(-qr * 0.16, -qr * 0.66);
      c.closePath();
      strokeCelContour(c, 2.8);

      drawCelArmoredTorso(
        c,
        -qr * 0.36,
        -qr * 1.0,
        qr * 0.72,
        qr * 0.58,
        qr * 0.18,
        { base: '#38BDF8', shadow: '#0369A1', rim: 'rgba(240, 249, 255, 0.7)' },
        2.9,
      );
      drawCelGemFacets(
        c,
        0,
        -qr * 1.08,
        qr * 0.18,
        qr * 0.24,
        '#E0F2FE',
        '#38BDF8',
        '#FFFFFF',
        2.1,
      );
    },
    maxScale,
  );

  drawCelGlowingVisor(ctx, -r * 0.04, -r * 0.78, r * 0.38, r * 0.14, '#E0F2FE', deadEyes);

  ctx.fillStyle = '#7DD3FC';
  ctx.fillRect(r * 0.58, -r * 1.04, r * 0.15, r * 1.88);
  drawCelMetalBevel(ctx, r * 0.58, -r * 1.04, r * 0.15, r * 1.88);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.7;
  ctx.strokeRect(r * 0.58, -r * 1.04, r * 0.15, r * 1.88);
  const spin = Math.sin(time * 4) * r * 0.1;
  drawCelGemFacets(
    ctx,
    r * 0.65,
    -r * 1.28 + spin,
    r * 0.28,
    r * 0.34,
    '#7DD3FC',
    '#0284C7',
    '#FFFFFF',
    2.5,
  );
  ctx.restore();
}

export function drawAbyssShade(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const lag = sampleSecondaryLag(p.id, -p.vx * 0.0025, 22, 0.74);
  drawEliteTelegraphArc(ctx, r, '#22D3EE', computeWeaponWindupBoost(p) > 1.1);

  drawCelCloakShape(
    ctx,
    [
      [r * 0.4, -r * 0.46],
      [-r * 0.32, -r * 0.48],
      [-r * 1.24, r * 0.18 + lag * r * 0.35],
      [-r * 0.62, r * 0.34],
      [-r * 1.08, r * 0.74 + lag * r * 0.3],
      [-r * 0.28, r * 0.56],
      [-r * 0.58, r * 0.94],
      [r * 0.48, r * 0.44],
    ],
    [
      [-r * 0.04, -r * 0.38],
      [-r * 0.32, -r * 0.48],
      [-r * 1.24, r * 0.18 + lag * r * 0.35],
      [-r * 0.5, r * 0.46],
      [-r * 0.58, r * 0.94],
      [r * 0.06, r * 0.44],
    ],
    '#4338CA',
    '#1E1B4B',
    '#67E8F9',
    r,
  );
  drawCelPauldron(
    ctx,
    -r * 0.24,
    -r * 0.24,
    r * 0.26,
    r * 0.2,
    '#6366F1',
    '#312E81',
    '#22D3EE',
    2.5,
  );

  ctx.fillStyle = '#312E81';
  ctx.beginPath();
  ctx.moveTo(-r * 0.48, -r * 0.18);
  ctx.lineTo(-r * 0.26, -r * 0.92);
  ctx.lineTo(r * 0.66, -r * 0.38);
  ctx.lineTo(r * 0.22, -r * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#18142E';
  ctx.beginPath();
  ctx.ellipse(r * 0.2, -r * 0.4, r * 0.26, r * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  drawCelBladeSheen(ctx, -r * 0.22, -r * 0.84, r * 0.56, -r * 0.4, 2.0, '#A5F3FC');
  ctx.beginPath();
  ctx.moveTo(-r * 0.48, -r * 0.18);
  ctx.lineTo(-r * 0.26, -r * 0.92);
  ctx.lineTo(r * 0.66, -r * 0.38);
  ctx.lineTo(r * 0.22, -r * 0.1);
  ctx.closePath();
  strokeCelContour(ctx, 2.9);

  ctx.fillStyle = deadEyes ? '#EF4444' : '#22D3EE';
  ctx.beginPath();
  ctx.ellipse(r * 0.26, -r * 0.42, r * 0.11, r * 0.08, -0.2, 0, Math.PI * 2);
  ctx.fill();
  if (!deadEyes) drawCelSpecularDot(ctx, r * 0.29, -r * 0.44, 1.5);

  const swing = computeWeaponWindupAngle(p);
  ctx.save();
  ctx.translate(r * 0.36, r * 0.04);
  ctx.rotate(swing);
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.arc(r * 0.42, 0, r * 0.72, -Math.PI * 0.54, Math.PI * 0.54);
  ctx.quadraticCurveTo(r * 0.72, 0, r * 0.42, -r * 0.72);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.9);
  ctx.strokeStyle = '#FFFDF5';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(r * 0.42, 0, r * 0.65, -Math.PI * 0.44, Math.PI * 0.44);
  ctx.stroke();
  ctx.restore();
}
