import { COMPANION_BY_ID } from '@monkeys-law/shared';
import type { CompanionId, PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, CEL_INNER_LINE, drawCelSpecularDot } from './celArtStyle.js';

function drawEllipseBlob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  stroke = false,
  rot = 0,
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
  if (stroke) ctx.stroke();
}

function drawEyePair(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  rad: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x1, y, rad, 0, Math.PI * 2);
  ctx.arc(x2, y, rad, 0, Math.PI * 2);
  ctx.fill();
}

function drawPointedEars(
  ctx: CanvasRenderingContext2D,
  r: number,
  fill: string,
  xs: readonly [number, number],
): void {
  ctx.fillStyle = fill;
  for (const sx of xs) {
    ctx.beginPath();
    ctx.moveTo(r * (sx - 0.22), -r * 0.52);
    ctx.lineTo(r * sx, -r * 1.26);
    ctx.lineTo(r * (sx + 0.26), -r * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawPippinJay(ctx: CanvasRenderingContext2D, r: number, flap: number): void {
  // Crested sky-blue & gold songbird jay
  ctx.fillStyle = '#0284C7';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.4, -r * 0.72);
  ctx.lineTo(-r * 0.52, -r * 1.32);
  ctx.lineTo(-r * 0.06, -r * 0.94);
  ctx.lineTo(r * 0.14, -r * 1.18);
  ctx.lineTo(r * 0.34, -r * 0.8);
  ctx.arc(0, 0, r * 0.92, -Math.PI * 0.34, Math.PI * 1.34);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#0369A1';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, Math.PI * 0.55, Math.PI * 1.35);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  ctx.stroke();

  drawEllipseBlob(ctx, r * 0.34, r * 0.24, r * 0.44, r * 0.36, '#FDE047', false, -0.2);

  ctx.save();
  ctx.translate(-r * 0.34, r * 0.06);
  ctx.rotate(flap * 0.85);
  drawEllipseBlob(ctx, -r * 0.32, 0, r * 0.48, r * 0.26, '#38BDF8', true, -0.25);
  ctx.restore();

  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(r * 0.62, -r * 0.14);
  ctx.lineTo(r * 1.2, r * 0.02);
  ctx.lineTo(r * 0.6, r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.arc(r * 0.4, -r * 0.14, 2.1, 0, Math.PI * 2);
  ctx.fill();
  drawCelSpecularDot(ctx, r * 0.36, -r * 0.2, 1.0, 0.8);
}

function drawIronBadger(ctx: CanvasRenderingContext2D, r: number): void {
  // Chunky slate-and-amber brawler badger with white brow stripe
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;

  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(-r * 0.52, -r * 0.68, r * 0.28, 0, Math.PI * 2);
  ctx.arc(r * 0.42, -r * 0.68, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawEllipseBlob(ctx, 0, 0, r * 1.06, r * 0.9, '#475569');
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.14, r * 0.98, r * 0.72, 0, 0.2, Math.PI - 0.2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.06, r * 0.9, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#F97316';
  ctx.fillRect(-r * 0.86, r * 0.22, r * 1.4, r * 0.26);
  ctx.strokeRect(-r * 0.86, r * 0.22, r * 1.4, r * 0.26);

  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(r * 0.16, -r * 0.84);
  ctx.lineTo(r * 0.56, -r * 0.8);
  ctx.lineTo(r * 0.66, r * 0.18);
  ctx.lineTo(r * 0.22, r * 0.18);
  ctx.closePath();
  ctx.fill();

  drawEyePair(ctx, r * 0.14, r * 0.62, -r * 0.14, 2.0, CEL_INK);
  ctx.lineWidth = CEL_INNER_LINE;
  drawEllipseBlob(ctx, r * 0.44, r * 0.1, r * 0.18, r * 0.12, CEL_INK);
}

function drawFangMoth(ctx: CanvasRenderingContext2D, r: number, flap: number): void {
  // Violet luna-moth with scalloped wings, feathery antennae & playful fangs
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.rotate(side * (0.25 - flap));
    ctx.fillStyle = '#6D28D9';
    ctx.beginPath();
    ctx.moveTo(side * r * 0.42, -r * 0.22);
    ctx.quadraticCurveTo(side * r * 1.56, -r * 0.72, side * r * 1.48, r * 0.12);
    ctx.lineTo(side * r * 1.12, r * 0.58);
    ctx.lineTo(side * r * 0.86, r * 0.26);
    ctx.lineTo(side * r * 0.44, r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawEllipseBlob(ctx, side * r * 1.05, -r * 0.1, r * 0.22, r * 0.22, '#E879F9');
    ctx.restore();
  }

  ctx.strokeStyle = '#E879F9';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-r * 0.24, -r * 0.68);
  ctx.quadraticCurveTo(-r * 0.54, -r * 1.24, -r * 0.78, -r * 1.14);
  ctx.moveTo(r * 0.24, -r * 0.68);
  ctx.quadraticCurveTo(r * 0.54, -r * 1.24, r * 0.78, -r * 1.14);
  ctx.stroke();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  drawEllipseBlob(ctx, 0, 0, r * 0.76, r * 0.84, '#4C1D95', true);

  drawEyePair(ctx, r * 0.04, r * 0.48, -r * 0.14, 2.3, '#F0ABFC');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(r * 0.1, r * 0.18, 2.2, 3.4);
  ctx.fillRect(r * 0.38, r * 0.18, 2.2, 3.4);
}

function drawGlintFox(ctx: CanvasRenderingContext2D, r: number, flap: number): void {
  // Golden-tailed treasure scout fox
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.3;

  ctx.save();
  ctx.translate(-r * 0.62, r * 0.14);
  ctx.rotate(flap * 0.45);
  drawEllipseBlob(ctx, -r * 0.42, -r * 0.12, r * 0.64, r * 0.34, '#D97706', true, -0.45);
  drawEllipseBlob(ctx, -r * 0.84, -r * 0.32, r * 0.22, r * 0.22, '#FEF08A');
  ctx.restore();

  drawPointedEars(ctx, r, '#D97706', [-0.46, 0.36]);
  drawEllipseBlob(ctx, 0, 0, r * 0.96, r * 0.86, '#EA580C', true);
  drawEllipseBlob(ctx, r * 0.28, r * 0.24, r * 0.58, r * 0.38, '#FEF3C7');
  drawEyePair(ctx, r * 0.12, r * 0.54, -r * 0.14, 2.4, '#FACC15');
  drawEllipseBlob(ctx, r * 0.68, r * 0.14, 2.1, 2.1, CEL_INK);
}

function drawSparkOwl(ctx: CanvasRenderingContext2D, r: number, flap: number): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.rotate(side * (0.3 - flap * 0.8));
    drawEllipseBlob(ctx, side * r * 0.95, 0, r * 0.5, r * 0.28, '#312E81', true);
    ctx.restore();
  }

  ctx.lineWidth = 2.4;
  drawEllipseBlob(ctx, 0, 0, r * 0.96, r * 0.96, '#4F46E5', true);
  drawEllipseBlob(ctx, r * 0.14, r * 0.36, r * 0.54, r * 0.42, '#C7D2FE');

  for (const ex of [r * 0.04, r * 0.52]) {
    ctx.lineWidth = 1.6;
    drawEllipseBlob(ctx, ex, -r * 0.12, r * 0.28, r * 0.28, '#38BDF8', true);
    drawEllipseBlob(ctx, ex + 1, -r * 0.12, r * 0.11, r * 0.11, CEL_INK);
  }
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(r * 0.18, r * 0.04);
  ctx.lineTo(r * 0.42, r * 0.04);
  ctx.lineTo(r * 0.3, r * 0.26);
  ctx.closePath();
  ctx.fill();
}

function drawLynxPupOrCub(
  ctx: CanvasRenderingContext2D,
  companionId: 'frost_lynx' | 'truffle_pup' | 'golden_paw',
  r: number,
): void {
  const def = COMPANION_BY_ID[companionId];
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;

  if (companionId === 'frost_lynx') {
    drawPointedEars(ctx, r, def.primaryColor, [-0.52, 0.34]);
  } else if (companionId === 'truffle_pup') {
    drawEllipseBlob(ctx, -r * 0.78, -r * 0.08, r * 0.3, r * 0.54, def.primaryColor, true, 0.24);
    drawEllipseBlob(ctx, r * 0.62, -r * 0.12, r * 0.26, r * 0.46, def.primaryColor, true, -0.2);
  } else {
    ctx.fillStyle = def.primaryColor;
    ctx.beginPath();
    ctx.arc(-r * 0.56, -r * 0.68, r * 0.34, 0, Math.PI * 2);
    ctx.arc(r * 0.44, -r * 0.68, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  drawEllipseBlob(ctx, 0, 0, r * 0.96, r * 0.96, def.primaryColor, true);
  drawCelSpecularDot(ctx, -r * 0.26, -r * 0.42, r * 0.2, r * 0.12);

  if (companionId === 'truffle_pup') {
    drawEllipseBlob(ctx, r * 0.34, r * 0.18, r * 0.46, r * 0.32, '#FEF3C7');
    drawEllipseBlob(ctx, r * 0.54, r * 0.1, r * 0.18, r * 0.12, CEL_INK);
  } else if (companionId === 'golden_paw') {
    drawEllipseBlob(ctx, r * 0.24, r * 0.12, r * 0.56, r * 0.44, '#FEF3C7');
    ctx.strokeStyle = '#FFE14D';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, -r * 1.18, r * 0.55, r * 0.18, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawEllipseBlob(ctx, r * 0.22, r * 0.22, r * 0.56, r * 0.36, '#E0F2FE');
  }

  drawEyePair(ctx, r * 0.1, r * 0.54, -r * 0.18, 1.9, CEL_INK);
}

/**
 * Draws all 8 floating Spirit Companions in crisp `2.4px #181412`-inked cel vectors.
 */
export function drawHeroCompanion(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
): void {
  if (!p.companionId) return;
  const companionId = (
    p.companionId in COMPANION_BY_ID ? p.companionId : 'pippin_jay'
  ) as CompanionId;
  const ox = p.x - p.facing * (visualR * 1.25);
  const oy = p.y - visualR * 0.88 + Math.sin(time * 5.6 + p.x * 0.02) * 5.5;
  const compR = Math.max(9.5, visualR * 0.42);
  const flap = Math.sin(time * 22) * 0.42;

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(p.facing, 1);

  switch (companionId) {
    case 'pippin_jay':
      drawPippinJay(ctx, compR, flap);
      break;
    case 'iron_badger':
      drawIronBadger(ctx, compR);
      break;
    case 'fang_moth':
      drawFangMoth(ctx, compR, flap);
      break;
    case 'glint_fox':
      drawGlintFox(ctx, compR, flap);
      break;
    case 'spark_owl':
      drawSparkOwl(ctx, compR, flap);
      break;
    case 'frost_lynx':
    case 'truffle_pup':
    case 'golden_paw':
      drawLynxPupOrCub(ctx, companionId, compR);
      break;
  }

  ctx.restore();
}
