import { CEL_INK, drawCelSpecularDot } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  drawCachedRigPart,
  isRigPartEnabled,
  quantizeRigRadius,
  type BossRigDrawParams,
} from './bossRigCache.js';

/** 3. Matriarch Thornveil (`briar_canopy_sovereign`) — Coiling root queen with antler crown. */
export function drawThornveilRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const sway = Math.sin(time * 4.5) * r * 0.12;
  const whip = computeWeaponWindupAngle(p);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Part 0: Hovering locked heart-beacon wooden cage behind her
  if (isRigPartEnabled(partMask, 0)) {
    ctx.save();
    ctx.translate(-r * 0.92, -r * 0.68 + sway * 0.7);
    ctx.fillStyle = '#3F2A1D';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.roundRect(-r * 0.28, -r * 0.34, r * 0.56, r * 0.68, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isCycle2 ? '#34D399' : '#C026D3';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(i * r * 0.12, Math.sin(time * 6 + i) * 3, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Part 1 & 2: Coiling conical ancient-root base (ZERO human legs!) + leaf-plated torso
  if (isRigPartEnabled(partMask, 1)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:thorn_body:${qr}:p${phase}`,
      qr * 2.6,
      qr * 2.6,
      qr * 1.3,
      qr * 1.3,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.3;
        c.fillStyle = '#3F2A1D';
        c.beginPath();
        c.moveTo(-r * 0.45, -r * 0.05);
        c.lineTo(r * 0.45, -r * 0.05);
        c.lineTo(r * (phase >= 2 ? 1.15 : 0.82), r * 0.96);
        c.lineTo(r * 0.28, r * 0.76);
        c.lineTo(0, r * 1.0);
        c.lineTo(-r * 0.28, r * 0.76);
        c.lineTo(-r * (phase >= 2 ? 1.15 : 0.82), r * 0.96);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = '#059669';
        c.beginPath();
        c.moveTo(-r * 0.42, -r * 0.64);
        c.lineTo(r * 0.42, -r * 0.64);
        c.lineTo(r * 0.34, r * 0.04);
        c.lineTo(-r * 0.34, r * 0.04);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = '#F43F5E';
        c.beginPath();
        c.moveTo(-r * 0.74, -r * 0.46);
        c.lineTo(0, -r * 0.72);
        c.lineTo(r * 0.74, -r * 0.46);
        c.lineTo(r * 0.44, -r * 0.16);
        c.lineTo(0, -r * 0.32);
        c.lineTo(-r * 0.44, -r * 0.16);
        c.closePath();
        c.fill();
        c.stroke();
      },
      maxSpriteScale,
    );
  }

  // Part 3: Spreading rose-briar antler crown + serene jade mask head
  if (isRigPartEnabled(partMask, 3)) {
    const crownSpread = phase >= 2 ? 1.38 : 1.0;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 4.6;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(side * r * 0.16, -r * 0.92);
      ctx.quadraticCurveTo(
        side * r * 0.62 * crownSpread,
        -r * 1.32,
        side * r * 0.98 * crownSpread,
        -r * 1.52,
      );
      ctx.stroke();
      if (phase >= 2) {
        ctx.fillStyle = '#F43F5E';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(side * r * 0.92 * crownSpread, -r * 1.48, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#064E3B';
    ctx.lineWidth = 3.3;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.88, r * 0.36, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = deadEyes ? '#EF4444' : isCycle2 ? '#34D399' : '#FDE047';
    ctx.fillRect(r * 0.04, -r * 0.96, r * 0.1, r * 0.16);
    ctx.fillRect(r * 0.2, -r * 0.96, r * 0.1, r * 0.16);
    drawCelSpecularDot(ctx, -r * 0.12, -r * 1.06, 2.5);
  }

  // Part 4: Live Bezier thorny vine whip arms
  if (isRigPartEnabled(partMask, 4)) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 7.2;
    ctx.beginPath();
    ctx.moveTo(r * 0.42, -r * 0.38);
    ctx.quadraticCurveTo(r * 0.98, -r * 0.62 + sway, r * 1.36, r * 0.06 + whip * r * 0.45);
    ctx.stroke();
    ctx.strokeStyle = isCycle2 ? '#10B981' : '#C026D3';
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }
}
