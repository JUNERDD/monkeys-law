import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, drawCartoonXEyes, isActorMoving } from './celArtStyle.js';
import {
  drawCelGemFacets,
  drawCelHighlightRim,
  drawCelMetalBevel,
  drawCelRivetRow,
  drawCelWoodGrain,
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

export { drawTreasureMimic } from './celEliteRigsArcane.js';

export function drawHeavyGreaves(
  ctx: CanvasRenderingContext2D,
  r: number,
  stride: number,
  col: string,
): void {
  drawCelGreavePair(ctx, r, stride, col, '#181412', '#94A3B8', 3.0);
}

export function drawNecromancerAdept(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const hover = Math.sin(time * 5) * r * 0.07;
  drawEliteTelegraphArc(ctx, r, '#A3E635', computeWeaponWindupBoost(p) > 1.1);
  ctx.save();
  ctx.translate(0, hover);

  drawScaledRigPart(
    ctx,
    'minion',
    'e:necro',
    r,
    2.6,
    3.2,
    1.3,
    1.8,
    (c, qr) => {
      c.lineJoin = 'round';
      c.fillStyle = '#5B21B6';
      c.beginPath();
      c.moveTo(-qr * 0.46, -qr * 0.38);
      c.lineTo(qr * 0.46, -qr * 0.38);
      c.lineTo(qr * 0.66, qr * 0.92);
      c.lineTo(qr * 0.16, qr * 0.8);
      c.lineTo(-qr * 0.16, qr * 0.92);
      c.lineTo(-qr * 0.66, qr * 0.88);
      c.closePath();
      c.fill();
      c.fillStyle = '#3B0764';
      c.beginPath();
      c.moveTo(-qr * 0.46, -qr * 0.38);
      c.lineTo(-qr * 0.06, -qr * 0.38);
      c.lineTo(-qr * 0.18, qr * 0.9);
      c.lineTo(-qr * 0.66, qr * 0.88);
      c.closePath();
      c.fill();
      c.fillStyle = '#EAE4D3';
      c.fillRect(-qr * 0.12, -qr * 0.34, qr * 0.24, qr * 1.12);
      c.strokeStyle = CEL_INK;
      c.lineWidth = 2.0;
      c.strokeRect(-qr * 0.12, -qr * 0.34, qr * 0.24, qr * 1.12);
      c.beginPath();
      c.moveTo(-qr * 0.46, -qr * 0.38);
      c.lineTo(qr * 0.46, -qr * 0.38);
      c.lineTo(qr * 0.66, qr * 0.92);
      c.lineTo(qr * 0.16, qr * 0.8);
      c.lineTo(-qr * 0.16, qr * 0.92);
      c.lineTo(-qr * 0.66, qr * 0.88);
      c.closePath();
      strokeCelContour(c, 3.0);

      drawCelPauldron(
        c,
        -qr * 0.46,
        -qr * 0.28,
        qr * 0.24,
        qr * 0.18,
        '#EAE4D3',
        '#B8B09E',
        '#A3E635',
        2.4,
      );
      drawCelPauldron(
        c,
        qr * 0.46,
        -qr * 0.28,
        qr * 0.24,
        qr * 0.18,
        '#EAE4D3',
        '#B8B09E',
        '#A3E635',
        2.4,
        0.18,
      );

      c.fillStyle = '#6D28D9';
      c.beginPath();
      c.moveTo(-qr * 0.48, -qr * 0.34);
      c.quadraticCurveTo(-qr * 0.64, -qr * 1.28, qr * 0.14, -qr * 1.58);
      c.quadraticCurveTo(qr * 0.48, -qr * 1.0, qr * 0.46, -qr * 0.34);
      c.closePath();
      c.fill();
      c.fillStyle = '#3B0764';
      c.beginPath();
      c.moveTo(-qr * 0.48, -qr * 0.34);
      c.quadraticCurveTo(-qr * 0.64, -qr * 1.28, qr * 0.14, -qr * 1.58);
      c.quadraticCurveTo(-qr * 0.16, -qr * 1.02, -qr * 0.08, -qr * 0.34);
      c.closePath();
      c.fill();
      c.beginPath();
      c.moveTo(-qr * 0.48, -qr * 0.34);
      c.quadraticCurveTo(-qr * 0.64, -qr * 1.28, qr * 0.14, -qr * 1.58);
      c.quadraticCurveTo(qr * 0.48, -qr * 1.0, qr * 0.46, -qr * 0.34);
      c.closePath();
      strokeCelContour(c, 3.0);
      c.fillStyle = '#181412';
      c.beginPath();
      c.ellipse(qr * 0.12, -qr * 0.56, qr * 0.28, qr * 0.22, 0, 0, Math.PI * 2);
      c.fill();
    },
    maxScale,
  );

  drawCelGlowingVisor(ctx, -r * 0.04, -r * 0.62, r * 0.38, r * 0.12, '#A3E635', deadEyes);

  for (let i = 0; i < 2; i++) {
    const ang = time * 5 + i * Math.PI;
    const cx = Math.cos(ang) * r * 0.94;
    const cy = -r * 0.18 + Math.sin(ang) * r * 0.32;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.22);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.fillStyle = '#E7E2D5';
    ctx.beginPath();
    ctx.roundRect(cx - r * 0.18, cy - r * 0.22, r * 0.36, r * 0.42, 4);
    ctx.fill();
    strokeCelContour(ctx, 2.4);
    drawCelGemFacets(ctx, cx, cy, r * 0.12, r * 0.15, '#BEF264', '#65A30D', '#FFFFFF', 1.5);
  }
  ctx.restore();
}

export function drawSiegeBrute(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale = 2,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 12) * r * 0.2 : 0;
  drawEliteTelegraphArc(ctx, r, '#FB923C', computeWeaponWindupBoost(p) > 1.1);
  drawCelGreavePair(ctx, r, stride, '#52525B', '#27272A', '#D97706', 3.1, 1.12);

  drawScaledRigPart(
    ctx,
    'minion',
    'e:siege',
    r,
    2.8,
    2.6,
    1.4,
    1.3,
    (c, qr) => {
      c.lineJoin = 'round';
      c.fillStyle = '#9A3412';
      c.beginPath();
      c.ellipse(0, 0, qr * 0.8, qr * 0.76, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#6C220A';
      c.beginPath();
      c.ellipse(0, 0, qr * 0.77, qr * 0.73, 0, Math.PI * 0.5, Math.PI * 1.48);
      c.fill();
      drawCelHighlightRim(
        c,
        qr * 0.04,
        -qr * 0.62,
        qr * 0.54,
        qr * 0.2,
        5,
        'rgba(255,237,213,0.4)',
      );
      c.beginPath();
      c.ellipse(0, 0, qr * 0.8, qr * 0.76, 0, 0, Math.PI * 2);
      strokeCelContour(c, 3.2);
      c.fillStyle = '#44403C';
      c.fillRect(-qr * 0.72, qr * 0.16, qr * 1.44, qr * 0.22);
      c.strokeStyle = CEL_INK;
      c.lineWidth = 2.4;
      c.strokeRect(-qr * 0.72, qr * 0.16, qr * 1.44, qr * 0.22);
      drawCelRivetRow(c, -qr * 0.54, qr * 0.27, qr * 0.54, qr * 0.27, 4, 1.8, '#F59E0B');
      drawCelPauldron(
        c,
        -qr * 0.64,
        -qr * 0.22,
        qr * 0.34,
        qr * 0.28,
        '#57534E',
        '#292524',
        '#F59E0B',
        2.8,
      );
    },
    maxScale,
  );

  const sway = Math.sin(time * 12) * r * 0.12;
  drawCelArmoredTorso(
    ctx,
    -r * 0.74 + sway,
    r * 0.28,
    r * 0.44,
    r * 0.46,
    5,
    { base: '#B45309', shadow: '#78350F', trim: '#D97706' },
    2.8,
    true,
  );

  ctx.fillStyle = '#A89472';
  ctx.beginPath();
  ctx.arc(r * 0.24, -r * 0.36, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7C6B4F';
  ctx.beginPath();
  ctx.arc(r * 0.24, -r * 0.36, r * 0.4, Math.PI * 0.52, Math.PI * 1.5);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(r * 0.24, -r * 0.36, r * 0.42, 0, Math.PI * 2);
  strokeCelContour(ctx, 3.0);
  if (deadEyes) drawCartoonXEyes(ctx, r * 0.14, r * 0.44, -r * 0.38, r * 0.14);
  else drawCelGlowingVisor(ctx, r * 0.14, -r * 0.44, r * 0.38, r * 0.14, '#FB923C', false);

  const swing = computeWeaponWindupAngle(p) * 0.5;
  ctx.save();
  ctx.translate(0, -r * 0.54);
  ctx.rotate(swing);
  ctx.fillStyle = '#92400E';
  ctx.fillRect(-r * 1.12, -r * 0.26, r * 2.22, r * 0.48);
  ctx.fillStyle = '#6B2F0B';
  ctx.fillRect(-r * 1.12, r * 0.04, r * 2.22, r * 0.18);
  drawCelWoodGrain(ctx, -r * 1.06, -r * 0.24, r * 1.72, r * 0.44, 3, true);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.0;
  ctx.strokeRect(-r * 1.12, -r * 0.26, r * 2.22, r * 0.48);
  ctx.fillStyle = '#64748B';
  ctx.fillRect(r * 0.7, -r * 0.32, r * 0.48, r * 0.6);
  drawCelMetalBevel(ctx, r * 0.7, -r * 0.32, r * 0.48, r * 0.6);
  ctx.strokeRect(r * 0.7, -r * 0.32, r * 0.48, r * 0.6);
  drawCelRivetRow(ctx, r * 0.82, -r * 0.2, r * 0.82, r * 0.2, 3, 1.7, '#F59E0B');
  drawCelBladeSheen(ctx, r * 1.12, -r * 0.26, r * 1.12, r * 0.22, 2.4);
  ctx.restore();
}
