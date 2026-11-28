import { CEL_INK } from './celArtStyle.js';
import {
  drawCachedRigPart,
  isRigPartEnabled,
  quantizeRigRadius,
  type BossRigDrawParams,
} from './bossRigCache.js';

/** 10. Arch-Lich Malledger (`ossuary_ledger_lich`) — Tall gothic bone pulpit + 6 scroll wings. */
export function drawArchAuditorRig(params: BossRigDrawParams): void {
  const { ctx, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const hover = Math.sin(time * 3.4) * r * 0.1;
  ctx.save();
  ctx.translate(0, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.4;

  if (isRigPartEnabled(partMask, 0)) {
    for (let i = 0; i < 6; i++) {
      const spread = -1.1 + (i / 5) * 2.2;
      const wave = Math.sin(time * 5 + i) * 0.12;
      ctx.save();
      ctx.translate(0, -r * 0.36);
      ctx.rotate(spread + wave);
      ctx.fillStyle = '#EAE4D3';
      ctx.fillRect(-r * 0.1, -r * 1.38, r * 0.2, r * 1.18);
      ctx.strokeRect(-r * 0.1, -r * 1.38, r * 0.2, r * 1.18);
      ctx.fillStyle = '#B91C1C';
      ctx.fillRect(-r * 0.08, -r * 1.24, r * 0.16, r * 0.1);
      ctx.restore();
    }
  }

  if (isRigPartEnabled(partMask, 1)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:auditor_pulpit:${qr}:p${phase}`,
      qr * 2.4,
      qr * 2.8,
      qr * 1.2,
      qr * 1.4,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.4;
        c.fillStyle = '#3B0764';
        c.beginPath();
        c.moveTo(-r * 0.44, -r * 0.72);
        c.lineTo(r * 0.44, -r * 0.72);
        c.lineTo(r * 0.62, r * 0.42);
        c.lineTo(-r * 0.62, r * 0.42);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = '#EAE4D3';
        c.beginPath();
        c.moveTo(-r * 0.78, r * 0.24);
        c.lineTo(r * 0.78, r * 0.24);
        c.lineTo(r * 0.48, r * 1.02);
        c.lineTo(-r * 0.48, r * 1.02);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = '#FEF3C7';
        c.fillRect(-r * 0.56, r * 0.08, r * 1.12, r * 0.28);
        c.strokeRect(-r * 0.56, r * 0.08, r * 1.12, r * 0.28);
      },
      maxSpriteScale,
    );
  }

  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#EAE4D3';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.88, r * 0.34, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6B7280';
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 1.08);
    ctx.lineTo(0, -r * 1.72);
    ctx.lineTo(r * 0.34, -r * 1.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = deadEyes ? '#EF4444' : isCycle2 ? '#E0F2FE' : '#A3E635';
    ctx.beginPath();
    ctx.arc(r * 0.14, -r * 0.9, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }

  if (isRigPartEnabled(partMask, 4)) {
    ctx.fillStyle = '#EAE4D3';
    ctx.fillRect(r * 0.58, -r * 1.25, r * 0.14, r * 1.9);
    ctx.strokeRect(r * 0.58, -r * 1.25, r * 0.14, r * 1.9);
    ctx.fillStyle = isCycle2 ? '#E0F2FE' : '#A3E635';
    ctx.beginPath();
    ctx.moveTo(r * 0.66, -r * 1.28);
    ctx.quadraticCurveTo(r * 1.44, -r * 1.14, r * 1.24, -r * 0.52);
    ctx.quadraticCurveTo(r * 1.04, -r * 0.96, r * 0.66, -r * 0.98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
