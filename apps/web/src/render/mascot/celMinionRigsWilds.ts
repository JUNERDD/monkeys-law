import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, drawCartoonXEyes, drawCelSpecularDot, isActorMoving } from './celArtStyle.js';
import { drawCelFourPointStar, drawCelWoodGrain, strokeCelContour } from './celDetailPrimitives.js';
import {
  drawCelArmoredTorso,
  drawCelBladeSheen,
  drawCelCloakShape,
  drawCelGlowingVisor,
} from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  computeWeaponWindupBoost,
  drawScaledRigPart,
} from './bossRigCache.js';
import { drawMinionShortFeet } from './celMinionRigsExtra.js';

export function drawVineStalker(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const hop = isActorMoving(p) ? Math.abs(Math.sin(time * 18)) * r * 0.18 : 0;
  const flutter = Math.sin(time * 9 + p.x * 0.02) * r * 0.14;
  ctx.save();
  ctx.translate(0, -hop);
  drawCelCloakShape(
    ctx,
    [
      [r * 0.36, -r * 0.44],
      [-r * 0.46, -r * 0.26],
      [-r * 0.94, r * 0.78 + flutter * 0.4],
      [-r * 0.4, r * 0.62],
      [-r * 0.04, r * 0.84],
      [r * 0.5, r * 0.56],
    ],
    [
      [-r * 0.08, -r * 0.34],
      [-r * 0.46, -r * 0.26],
      [-r * 0.94, r * 0.78 + flutter * 0.4],
      [-r * 0.24, r * 0.62],
    ],
    '#2F6F42',
    '#1B4327',
    '#84CC16',
    r,
  );
  ctx.fillStyle = '#4ADE80';
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.24);
  ctx.quadraticCurveTo(-r * 0.78, -r * 0.78, -r * 0.06, -r * 0.62);
  ctx.quadraticCurveTo(r * 0.38, -r * 0.9, r * 0.56, -r * 0.34);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.5);

  ctx.save();
  ctx.translate(r * 0.2, -r * 0.16);
  if (deadEyes) ctx.rotate(0.35);
  ctx.fillStyle = '#6B4E38';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.38, r * 0.47, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4A3424';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.36, r * 0.45, 0.2, Math.PI * 0.55, Math.PI * 1.5);
  ctx.fill();
  drawCelWoodGrain(ctx, -r * 0.24, -r * 0.28, r * 0.44, r * 0.52, 2);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.38, r * 0.47, 0.2, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.6);
  drawCelGlowingVisor(ctx, 0, -r * 0.12, r * 0.32, r * 0.14, '#BEF264', deadEyes);
  ctx.restore();

  const swing = computeWeaponWindupAngle(p);
  const whipReach = swing < -0.5 ? -r * 0.92 : r * 1.4;
  const tipY = r * 0.04 + swing * r * 0.25;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(r * 0.3, r * 0.2);
  ctx.quadraticCurveTo(r * 0.86, -r * 0.36 + flutter, whipReach, tipY);
  ctx.stroke();
  ctx.strokeStyle = '#65A30D';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  drawCelBladeSheen(ctx, r * 0.72, -r * 0.16 + flutter * 0.6, whipReach, tipY, 1.5, '#D9F99D');
  ctx.restore();
}

export function drawBombGoblin(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const wobble = Math.sin(time * 22) * (isActorMoving(p) ? 0.22 : 0.05);
  drawMinionShortFeet(ctx, r, Math.sin(time * 24) * r * 0.2, '#4A3D31');

  drawScaledRigPart(
    ctx,
    'minion',
    'm:bombgoblin',
    r,
    2.6,
    2.4,
    1.3,
    1.2,
    (c, qr) => {
      drawCelArmoredTorso(
        c,
        -qr * 0.76,
        -qr * 0.04,
        qr * 0.48,
        qr * 0.66,
        5,
        { base: '#6B4423', shadow: '#452A14', belt: '#292524', buckle: '#F59E0B' },
        2.5,
      );
      drawCelArmoredTorso(
        c,
        -qr * 0.44,
        -qr * 0.06,
        qr * 0.9,
        qr * 0.78,
        qr * 0.28,
        { base: '#65A30D', shadow: '#3F6212', belt: '#3D352E', buckle: '#EAB308' },
        2.6,
        true,
      );
    },
    maxScale,
  );

  ctx.save();
  ctx.translate(r * 0.06, -r * 0.18);
  if (deadEyes) ctx.rotate(-0.38);
  ctx.fillStyle = '#84CC16';
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.06);
  ctx.lineTo(-r * 0.82, -r * 0.22);
  ctx.lineTo(-r * 0.34, r * 0.16);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.4);
  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.moveTo(-r * 0.46, r * 0.08);
  ctx.quadraticCurveTo(-r * 0.56, -r * 0.46, -r * 0.02, -r * 0.42);
  ctx.lineTo(r * 0.42, -r * 0.1);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.6);
  if (deadEyes) {
    drawCartoonXEyes(ctx, r * 0.04, r * 0.34, r * 0.04, r * 0.13);
  } else {
    for (const gx of [r * 0.04, r * 0.34]) {
      ctx.fillStyle = '#EAB308';
      ctx.beginPath();
      ctx.arc(gx, r * 0.04, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 2.3);
      drawCelSpecularDot(ctx, gx + r * 0.04, -r * 0.01, r * 0.055);
    }
  }
  ctx.restore();

  // Raised bent goblin arms holding the bomb overhead
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = Math.max(5.8, r * 0.26);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, r * 0.06);
  ctx.quadraticCurveTo(-r * 0.62, -r * 0.32, -r * 0.34, -r * 0.66);
  ctx.moveTo(r * 0.38, r * 0.06);
  ctx.quadraticCurveTo(r * 0.64, -r * 0.32, r * 0.44, -r * 0.66);
  ctx.stroke();
  ctx.strokeStyle = '#84CC16';
  ctx.lineWidth = Math.max(2.8, r * 0.13);
  ctx.stroke();

  const boost = computeWeaponWindupBoost(p);
  ctx.save();
  ctx.translate(r * 0.06, -r * 0.78);
  ctx.rotate(wobble);
  ctx.scale(boost, boost);
  ctx.fillStyle = '#3F3F46';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#27272A';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.49, Math.PI * 0.35, Math.PI * 1.35);
  ctx.fill();
  drawCelSpecularDot(ctx, r * 0.16, -r * 0.2, r * 0.14, r * 0.09);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.7);
  ctx.fillStyle = '#71717A';
  ctx.fillRect(-r * 0.16, -r * 0.62, r * 0.32, r * 0.16);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(-r * 0.16, -r * 0.62, r * 0.32, r * 0.16);
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.62);
  ctx.quadraticCurveTo(r * 0.32, -r * 0.9, r * 0.54, -r * 0.68);
  ctx.stroke();
  drawCelFourPointStar(
    ctx,
    r * 0.54,
    -r * 0.68,
    r * 0.2,
    Math.sin(time * 28) > 0 ? '#FEF08A' : '#F97316',
    1.5,
  );
  ctx.restore();
}
