import { CEL_INK } from './celArtStyle.js';
import {
  drawCelGemFacets,
  drawCelHighlightRim,
  drawCelMetalBevel,
  strokeCelContour,
} from './celDetailPrimitives.js';
import { drawCelBladeSheen, drawCelGlowingVisor } from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';

export { drawDuneSultanRig } from './celBossRigDuneSultan.js';

/** 6. Titan Cryovex (`glacier_monolith_titan`) — Faceted iceberg monolith with floating fists. */
export function drawCryovexRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const swing = computeWeaponWindupAngle(p) * 0.45;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (isRigPartEnabled(partMask, 0)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:cryo_mono:p${phase}:c${isCycle2 ? 2 : 1}`,
      r,
      3.0,
      3.0,
      1.5,
      1.5,
      (c, qr) => {
        c.lineJoin = 'round';
        c.fillStyle = phase >= 2 ? '#0284C7' : '#F0F9FF';
        c.beginPath();
        c.moveTo(-qr * 0.98, -qr * 0.22);
        c.lineTo(-qr * 0.72, -qr * 1.4);
        c.lineTo(-qr * 0.16, -qr * 0.5);
        c.closePath();
        c.fill();
        c.fillStyle = phase >= 2 ? '#0369A1' : '#7DD3FC';
        c.beginPath();
        c.moveTo(-qr * 0.98, -qr * 0.22);
        c.lineTo(-qr * 0.72, -qr * 1.4);
        c.lineTo(-qr * 0.56, -qr * 0.48);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(-qr * 0.98, -qr * 0.22);
        c.lineTo(-qr * 0.72, -qr * 1.4);
        c.lineTo(-qr * 0.16, -qr * 0.5);
        c.closePath();
        strokeCelContour(c, 3.4);

        c.fillStyle = phase >= 2 ? '#0369A1' : '#7DD3FC';
        c.beginPath();
        c.moveTo(-qr * 1.02, -qr * 0.48);
        c.lineTo(qr * 0.96, -qr * 0.56);
        c.lineTo(qr * 0.64, qr * 0.84);
        c.lineTo(-qr * 0.76, qr * 0.88);
        c.closePath();
        c.fill();
        c.fillStyle = phase >= 2 ? '#0C4A6E' : '#0284C7';
        c.beginPath();
        c.moveTo(-qr * 1.02, -qr * 0.48);
        c.lineTo(-qr * 0.18, -qr * 0.52);
        c.lineTo(-qr * 0.34, qr * 0.86);
        c.lineTo(-qr * 0.76, qr * 0.88);
        c.closePath();
        c.fill();
        drawCelHighlightRim(c, qr * 0.12, -qr * 0.5, qr * 0.72, qr * 0.18, 4, '#FFFFFF');
        c.beginPath();
        c.moveTo(-qr * 1.02, -qr * 0.48);
        c.lineTo(qr * 0.96, -qr * 0.56);
        c.lineTo(qr * 0.64, qr * 0.84);
        c.lineTo(-qr * 0.76, qr * 0.88);
        c.closePath();
        strokeCelContour(c, 3.5);

        c.fillStyle = isCycle2 ? '#FACC15' : '#334155';
        c.fillRect(-qr * 0.26, -qr * 0.24, qr * 0.52, qr * 0.66);
        drawCelMetalBevel(c, -qr * 0.26, -qr * 0.24, qr * 0.52, qr * 0.66);
        c.strokeStyle = CEL_INK;
        c.lineWidth = 2.8;
        c.strokeRect(-qr * 0.26, -qr * 0.24, qr * 0.52, qr * 0.66);

        c.fillStyle = '#E0F2FE';
        c.beginPath();
        c.moveTo(-qr * 0.38, -qr * 0.54);
        c.lineTo(-qr * 0.14, -qr * 1.26);
        c.lineTo(qr * 0.34, -qr * 1.08);
        c.lineTo(qr * 0.46, -qr * 0.54);
        c.closePath();
        c.fill();
        strokeCelContour(c, 3.3);
      },
      maxSpriteScale,
    );
    drawCelGlowingVisor(ctx, -r * 0.1, -r * 0.86, r * 0.46, r * 0.13, '#38BDF8', deadEyes);
  }

  if (isRigPartEnabled(partMask, 4)) {
    const hover = Math.sin(time * 4.5) * r * 0.12;
    ctx.save();
    ctx.translate(r * 1.02, r * 0.1 + hover);
    ctx.rotate(swing);
    ctx.fillStyle = phase >= 2 ? '#38BDF8' : '#BAE6FD';
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, -r * 0.4);
    ctx.lineTo(r * 0.44, -r * 0.28);
    ctx.lineTo(r * 0.34, r * 0.44);
    ctx.lineTo(-r * 0.36, r * 0.34);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 3.4);
    drawCelBladeSheen(ctx, r * 0.36, -r * 0.22, r * 0.28, r * 0.34, 2.4);
    ctx.restore();
  }

  if (isRigPartEnabled(partMask, 5)) {
    const count = phase >= 2 ? 8 : 4;
    for (let i = 0; i < count; i++) {
      const a = time * 1.8 + (i * Math.PI * 2) / count;
      const sx = Math.cos(a) * r * 1.26;
      const sy = Math.sin(a) * r * 0.84;
      drawCelGemFacets(ctx, sx, sy, r * 0.12, r * 0.18, '#E0F2FE', '#38BDF8', '#FFFFFF', 2.0);
    }
  }
}
