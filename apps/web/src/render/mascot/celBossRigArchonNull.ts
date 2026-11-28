import { CEL_INK, drawCelSpecularDot } from './celArtStyle.js';
import {
  drawCachedRigPart,
  isRigPartEnabled,
  quantizeRigRadius,
  type BossRigDrawParams,
} from './bossRigCache.js';

/** 13. Archon Null (`astral_halo_archon`) — Astrolabe cosmic sovereign with chest void cavity. */
export function drawArchonNullRig(params: BossRigDrawParams): void {
  const { ctx, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const hover = Math.sin(time * 3.2) * r * 0.14;
  ctx.save();
  ctx.translate(0, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (isRigPartEnabled(partMask, 1)) {
    ctx.save();
    ctx.strokeStyle = isCycle2 ? '#FEF08A' : '#F59E0B';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.12, r * 1.32, r * 0.42, time * 0.65, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.12, r * 0.44, r * 1.32, -time * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (phase >= 3 && isRigPartEnabled(partMask, 6)) {
    ctx.fillStyle = isCycle2 ? '#FEF08A' : '#09090B';
    ctx.strokeStyle = isCycle2 ? '#F59E0B' : '#A855F7';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(0, -r * 1.24, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (isRigPartEnabled(partMask, 2)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:null_torso:${qr}:p${phase}:c${isCycle2 ? 2 : 1}`,
      qr * 2.6,
      qr * 2.6,
      qr * 1.3,
      qr * 1.3,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.6;
        c.fillStyle = isCycle2 ? '#FEF3C7' : '#1E1B4B';
        c.beginPath();
        c.moveTo(-r * 0.72, -r * 0.56);
        c.lineTo(r * 0.72, -r * 0.56);
        c.lineTo(r * 0.58, r * 0.92);
        c.lineTo(0, r * 1.14);
        c.lineTo(-r * 0.58, r * 0.92);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = isCycle2 ? '#FACC15' : '#09090B';
        c.strokeStyle = isCycle2 ? '#F59E0B' : '#6366F1';
        c.lineWidth = 3.0;
        c.beginPath();
        c.moveTo(0, -r * 0.34);
        c.lineTo(r * 0.28, r * 0.04);
        c.lineTo(0, r * 0.42);
        c.lineTo(-r * 0.28, r * 0.04);
        c.closePath();
        c.fill();
        c.stroke();
      },
      maxSpriteScale,
    );
  }

  if (isRigPartEnabled(partMask, 3)) {
    ctx.fillStyle = isCycle2 ? '#F59E0B' : '#09090B';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.66);
    ctx.lineTo(-r * 0.46, -r * 1.24);
    ctx.lineTo(0, -r * 1.54);
    ctx.lineTo(r * 0.46, -r * 1.24);
    ctx.lineTo(r * 0.36, -r * 0.66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = deadEyes ? '#EF4444' : '#FEF3C7';
    drawCelSpecularDot(ctx, 0, -r * 1.02, r * 0.14, r * 0.14);
  }

  if (isRigPartEnabled(partMask, 4) || isRigPartEnabled(partMask, 5)) {
    ctx.fillStyle = isCycle2 ? '#FEF08A' : '#F59E0B';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    for (const side of [-1, 1] as const) {
      const gx = side * r * 1.18;
      const gy = r * 0.04 + Math.sin(time * 4 + side) * r * 0.14;
      ctx.beginPath();
      ctx.roundRect(gx - r * 0.24, gy - r * 0.32, r * 0.48, r * 0.64, 8);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}
