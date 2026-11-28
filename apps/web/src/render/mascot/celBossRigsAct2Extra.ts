import { CEL_INK, drawCelSpecularDot } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  drawCachedRigPart,
  isRigPartEnabled,
  quantizeRigRadius,
  type BossRigDrawParams,
} from './bossRigCache.js';

/** 6. Titan Cryovex (`glacier_monolith_titan`) — Geometric iceberg monolith with floating fists. */
export function drawCryovexRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const swing = computeWeaponWindupAngle(p) * 0.45;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (isRigPartEnabled(partMask, 0)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:cryo_mono:${qr}:p${phase}:c${isCycle2 ? 2 : 1}`,
      qr * 2.8,
      qr * 2.8,
      qr * 1.4,
      qr * 1.4,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.5;
        c.fillStyle = phase >= 2 ? '#0284C7' : '#F0F9FF';
        c.beginPath();
        c.moveTo(-r * 0.98, -r * 0.22);
        c.lineTo(-r * 0.72, -r * 1.38);
        c.lineTo(-r * 0.18, -r * 0.52);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = phase >= 2 ? '#0369A1' : '#7DD3FC';
        c.beginPath();
        c.moveTo(-r * 1.02, -r * 0.48);
        c.lineTo(r * 0.96, -r * 0.56);
        c.lineTo(r * 0.62, r * 0.82);
        c.lineTo(-r * 0.76, r * 0.88);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = isCycle2 ? '#FACC15' : '#334155';
        c.fillRect(-r * 0.24, -r * 0.22, r * 0.48, r * 0.62);
        c.strokeRect(-r * 0.24, -r * 0.22, r * 0.48, r * 0.62);
        c.fillStyle = '#E0F2FE';
        c.beginPath();
        c.moveTo(-r * 0.36, -r * 0.54);
        c.lineTo(-r * 0.14, -r * 1.24);
        c.lineTo(r * 0.32, -r * 1.06);
        c.lineTo(r * 0.44, -r * 0.54);
        c.closePath();
        c.fill();
        c.stroke();
      },
      maxSpriteScale,
    );
    ctx.fillStyle = deadEyes ? '#EF4444' : '#38BDF8';
    ctx.fillRect(-r * 0.1, -r * 0.84, r * 0.46, r * 0.12);
  }

  if (isRigPartEnabled(partMask, 4)) {
    const hover = Math.sin(time * 4.5) * r * 0.12;
    ctx.save();
    ctx.translate(r * 1.02, r * 0.1 + hover);
    ctx.rotate(swing);
    ctx.fillStyle = phase >= 2 ? '#38BDF8' : '#BAE6FD';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, -r * 0.38);
    ctx.lineTo(r * 0.42, -r * 0.28);
    ctx.lineTo(r * 0.32, r * 0.42);
    ctx.lineTo(-r * 0.34, r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (isRigPartEnabled(partMask, 5)) {
    const count = phase >= 2 ? 8 : 4;
    ctx.fillStyle = '#E0F2FE';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    for (let i = 0; i < count; i++) {
      const a = time * 1.8 + (i * Math.PI * 2) / count;
      const sx = Math.cos(a) * r * 1.26;
      const sy = Math.sin(a) * r * 0.84;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 0.16);
      ctx.lineTo(sx + r * 0.1, sy);
      ctx.lineTo(sx, sy + r * 0.16);
      ctx.lineTo(sx - r * 0.1, sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

/** 7. Vizier Qasim (`golden_scale_vizier`) — Iconic T-shaped golden shoulder balance-yoke. */
export function drawDuneSultanRig(params: BossRigDrawParams): void {
  const { ctx, r, time, phase, partMask, isCycle2, deadEyes } = params;
  const hover = Math.sin(time * 4.2) * r * 0.1;
  const tilt = Math.sin(time * 2.8) * 0.16;
  ctx.save();
  ctx.translate(0, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.4;

  if (isRigPartEnabled(partMask, 4)) {
    ctx.fillStyle = '#5C1D0C';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.86, r * 1.15, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-r * 0.9, r * 0.82, r * 1.8, r * 0.08);
  }

  if (isRigPartEnabled(partMask, 0)) {
    ctx.save();
    ctx.translate(0, -r * 0.56);
    ctx.rotate(phase >= 2 ? tilt * 2.2 : tilt);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-r * 1.28, -r * 0.1, r * 2.56, r * 0.2);
    ctx.strokeRect(-r * 1.28, -r * 0.1, r * 2.56, r * 0.2);
    for (const side of [-1, 1] as const) {
      const px = side * r * 1.18;
      ctx.beginPath();
      ctx.moveTo(px, r * 0.1);
      ctx.lineTo(px, r * 0.58);
      ctx.stroke();
      ctx.fillStyle = side < 0 ? '#F97316' : '#FEF08A';
      ctx.beginPath();
      ctx.arc(px, r * 0.62, r * 0.28, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  if (isRigPartEnabled(partMask, 1)) {
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.moveTo(-r * 0.66, -r * 0.42);
    ctx.lineTo(r * 0.66, -r * 0.42);
    ctx.lineTo(r * 0.84, r * 0.78);
    ctx.lineTo(-r * 0.84, r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (isCycle2) {
      ctx.fillStyle = '#3F3F46';
      ctx.fillRect(-r * 0.74, r * 0.14, r * 0.24, r * 0.16);
      ctx.strokeRect(-r * 0.74, r * 0.14, r * 0.24, r * 0.16);
    }
  }
  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.94, r * 0.48, r * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = deadEyes ? '#EF4444' : '#14B8A6';
    ctx.beginPath();
    ctx.arc(r * 0.12, -r * 0.98, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawCelSpecularDot(ctx, r * 0.16, -r * 1.02, 2.2);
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
