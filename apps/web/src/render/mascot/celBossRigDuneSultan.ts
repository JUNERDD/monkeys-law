import { CEL_INK, drawCelSpecularDot } from './celArtStyle.js';
import {
  drawCelGemFacets,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';
import { drawCelGlowingVisor, drawCelPauldron } from './celRigPrimitives.js';
import { drawScaledRigPart, isRigPartEnabled, type BossRigDrawParams } from './bossRigCache.js';

/** 7. Vizier Qasim (`golden_scale_vizier`) — Ornate sash, turban jewel & tilted golden coin scales. */
export function drawDuneSultanRig(params: BossRigDrawParams): void {
  const { ctx, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const hover = Math.sin(time * 4.2) * r * 0.1;
  const tilt = Math.sin(time * 2.8) * 0.16;
  ctx.save();
  ctx.translate(0, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (isRigPartEnabled(partMask, 4)) {
    ctx.fillStyle = '#7C2D12';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.86, r * 1.18, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 3.2);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-r * 0.92, r * 0.82, r * 1.84, r * 0.09);
    for (const tx of [-r * 1.1, r * 1.1]) {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(tx, r * 0.92, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 2.0);
    }
  }

  if (isRigPartEnabled(partMask, 0)) {
    ctx.save();
    ctx.translate(0, -r * 0.56);
    ctx.rotate(phase >= 2 ? tilt * 2.1 : tilt);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.roundRect(-r * 1.32, -r * 0.11, r * 2.64, r * 0.22, 6);
    ctx.fill();
    drawCelMetalBevel(ctx, -r * 1.32, -r * 0.11, r * 2.64, r * 0.22);
    ctx.beginPath();
    ctx.roundRect(-r * 1.32, -r * 0.11, r * 2.64, r * 0.22, 6);
    strokeCelContour(ctx, 3.2);
    drawCelRivetRow(ctx, -r * 0.96, 0, r * 0.96, 0, 5, 1.8, '#FFFBEB');
    for (const side of [-1, 1] as const) {
      const px = side * r * 1.22;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(px - r * 0.08, r * 0.1);
      ctx.lineTo(px - r * 0.22, r * 0.6);
      ctx.moveTo(px + r * 0.08, r * 0.1);
      ctx.lineTo(px + r * 0.22, r * 0.6);
      ctx.stroke();
      if (side > 0) {
        ctx.fillStyle = '#FEF08A';
        for (const [ox, oy] of [
          [-0.1, -0.04],
          [0.08, -0.06],
          [0, -0.14],
        ] as const) {
          ctx.beginPath();
          ctx.ellipse(px + r * ox, r * 0.58 + r * oy, r * 0.12, r * 0.06, 0, 0, Math.PI * 2);
          ctx.fill();
          strokeCelContour(ctx, 1.8);
        }
      } else {
        drawCelGemFacets(
          ctx,
          px,
          r * 0.5,
          r * 0.14,
          r * 0.16,
          '#F97316',
          '#9A3412',
          '#FEF08A',
          1.8,
        );
      }
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(px, r * 0.6, r * 0.3, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 2.9);
    }
    ctx.restore();
  }

  if (isRigPartEnabled(partMask, 1)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:sultan_robe:c${isCycle2 ? 2 : 1}`,
      r,
      2.6,
      2.6,
      1.3,
      1.2,
      (c, qr) => {
        c.lineJoin = 'round';
        c.fillStyle = '#D97706';
        c.beginPath();
        c.moveTo(-qr * 0.68, -qr * 0.44);
        c.lineTo(qr * 0.68, -qr * 0.44);
        c.lineTo(qr * 0.88, qr * 0.8);
        c.lineTo(-qr * 0.88, qr * 0.8);
        c.closePath();
        c.fill();
        c.fillStyle = '#92400E';
        c.beginPath();
        c.moveTo(-qr * 0.68, -qr * 0.44);
        c.lineTo(-qr * 0.08, -qr * 0.44);
        c.lineTo(-qr * 0.24, qr * 0.8);
        c.lineTo(-qr * 0.88, qr * 0.8);
        c.closePath();
        c.fill();
        c.fillStyle = '#B91C1C';
        c.beginPath();
        c.moveTo(-qr * 0.58, -qr * 0.42);
        c.lineTo(-qr * 0.18, -qr * 0.42);
        c.lineTo(qr * 0.66, qr * 0.68);
        c.lineTo(qr * 0.24, qr * 0.68);
        c.closePath();
        c.fill();
        strokeCelContour(c, 2.6);
        c.fillStyle = '#FACC15';
        c.fillRect(-qr * 0.84, qr * 0.62, qr * 1.68, qr * 0.16);
        c.strokeStyle = CEL_INK;
        c.lineWidth = 2.4;
        c.strokeRect(-qr * 0.84, qr * 0.62, qr * 1.68, qr * 0.16);
        c.beginPath();
        c.moveTo(-qr * 0.68, -qr * 0.44);
        c.lineTo(qr * 0.68, -qr * 0.44);
        c.lineTo(qr * 0.88, qr * 0.8);
        c.lineTo(-qr * 0.88, qr * 0.8);
        c.closePath();
        strokeCelContour(c, 3.4);
        drawCelPauldron(
          c,
          -qr * 0.66,
          -qr * 0.34,
          qr * 0.28,
          qr * 0.22,
          '#B91C1C',
          '#7F1D1D',
          '#FACC15',
          2.6,
        );
        drawCelPauldron(
          c,
          qr * 0.66,
          -qr * 0.34,
          qr * 0.28,
          qr * 0.22,
          '#B91C1C',
          '#7F1D1D',
          '#FACC15',
          2.6,
          0.18,
        );
        if (isCycle2) {
          c.fillStyle = '#3F3F46';
          c.fillRect(-qr * 0.74, qr * 0.14, qr * 0.28, qr * 0.18);
          c.strokeRect(-qr * 0.74, qr * 0.14, qr * 0.28, qr * 0.18);
        }
      },
      maxSpriteScale,
    );
  }

  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.96, r * 0.54, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EAB308';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.96, r * 0.51, r * 0.43, 0, Math.PI * 0.52, Math.PI * 1.52);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.96, r * 0.54, r * 0.46, 0, 0, Math.PI * 2);
    strokeCelContour(ctx, 3.3);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 1.12);
    ctx.quadraticCurveTo(0, -r * 0.86, r * 0.42, -r * 1.12);
    ctx.stroke();
    drawCelGemFacets(
      ctx,
      r * 0.08,
      -r * 1.2,
      r * 0.16,
      r * 0.22,
      '#14B8A6',
      '#0F766E',
      '#CCFBF1',
      2.1,
    );
    drawCelGlowingVisor(ctx, -r * 0.02, -r * 0.86, r * 0.36, r * 0.13, '#5EEAD4', deadEyes);
    drawCelSpecularDot(ctx, r * 0.22, -r * 1.06, 2.2);
  }

  if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.2, r * 1.32, r * 0.42, Math.sin(time * 5) * 0.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
