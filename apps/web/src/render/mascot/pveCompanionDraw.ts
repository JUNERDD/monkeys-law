import { COMPANION_BY_ID } from '@monkeys-law/shared';
import type { CompanionId, PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, drawCelSpecularDot } from './celArtStyle.js';
import { strokeCelContour } from './celDetailPrimitives.js';

function drawBlob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  strokeW = 0,
  rot = 0,
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
  if (strokeW > 0) strokeCelContour(ctx, strokeW);
}

function drawShadedOvalBody(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  base: string,
  shade: string,
  outline = false,
): void {
  drawBlob(ctx, 0, 0, rx, ry, base);
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.ellipse(0, ry * 0.12, rx * 0.94, ry * 0.78, 0, 0.25, Math.PI - 0.15);
  ctx.closePath();
  ctx.fill();
  if (outline) {
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    strokeCelContour(ctx, 2.4);
  }
}

function drawEyes(
  ctx: CanvasRenderingContext2D,
  xs: readonly number[],
  y: number,
  rad: number,
  iris: string,
  pupil = CEL_INK,
): void {
  for (const ex of xs) {
    drawBlob(ctx, ex, y, rad, rad, iris, 1.3);
    drawBlob(ctx, ex + rad * 0.22, y, rad * 0.56, rad * 0.56, pupil);
    drawCelSpecularDot(ctx, ex - rad * 0.22, y - rad * 0.28, Math.max(0.85, rad * 0.32));
  }
}

function drawEars(
  ctx: CanvasRenderingContext2D,
  r: number,
  fill: string,
  inner: string,
  xs: readonly [number, number],
): void {
  for (const sx of xs) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(r * (sx - 0.24), -r * 0.5);
    ctx.lineTo(r * sx, -r * 1.28);
    ctx.lineTo(r * (sx + 0.26), -r * 0.54);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.2);
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.moveTo(r * (sx - 0.1), -r * 0.62);
    ctx.lineTo(r * sx, -r * 1.04);
    ctx.lineTo(r * (sx + 0.12), -r * 0.62);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTufts(ctx: CanvasRenderingContext2D, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-r * 0.84, r * 0.08);
  ctx.lineTo(-r * 1.18, r * 0.14);
  ctx.lineTo(-r * 0.9, r * 0.34);
  ctx.lineTo(-r * 1.1, r * 0.44);
  ctx.lineTo(-r * 0.72, r * 0.52);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.0);
}

function drawPippinJay(ctx: CanvasRenderingContext2D, r: number, flap: number): void {
  ctx.fillStyle = '#0369A1';
  ctx.beginPath();
  ctx.moveTo(-r * 0.68, r * 0.18);
  ctx.lineTo(-r * 1.32, r * 0.04);
  ctx.lineTo(-r * 1.2, r * 0.44);
  ctx.lineTo(-r * 0.6, r * 0.46);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.2);
  const traceBody = (): void => {
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.72);
    ctx.lineTo(-r * 0.56, -r * 1.36);
    ctx.lineTo(-r * 0.08, -r * 0.94);
    ctx.lineTo(r * 0.16, -r * 1.22);
    ctx.lineTo(r * 0.36, -r * 0.78);
    ctx.arc(0, 0, r * 0.92, -Math.PI * 0.34, Math.PI * 1.34);
    ctx.closePath();
  };
  ctx.fillStyle = '#0284C7';
  traceBody();
  ctx.fill();
  ctx.fillStyle = '#0369A1';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.12, r * 0.86, r * 0.72, 0, 0.25, Math.PI - 0.15);
  ctx.fill();
  drawBlob(ctx, r * 0.36, r * 0.24, r * 0.44, r * 0.36, '#FDE047', 0, -0.2);
  traceBody();
  strokeCelContour(ctx, 2.4);
  ctx.save();
  ctx.translate(-r * 0.28, r * 0.06);
  ctx.rotate(flap * 0.85);
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.2);
  ctx.quadraticCurveTo(-r * 0.82, -r * 0.28, -r * 0.9, r * 0.1);
  ctx.lineTo(-r * 0.62, r * 0.14);
  ctx.lineTo(-r * 0.74, r * 0.32);
  ctx.quadraticCurveTo(-r * 0.28, r * 0.36, 0, r * 0.14);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.1);
  ctx.restore();
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(r * 0.62, -r * 0.16);
  ctx.lineTo(r * 1.24, r * 0.02);
  ctx.lineTo(r * 0.6, r * 0.22);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.1);
  drawEyes(ctx, [r * 0.4], -r * 0.14, Math.max(2.6, r * 0.24), '#FFFFFF');
}

function drawIronBadger(ctx: CanvasRenderingContext2D, r: number): void {
  drawBlob(ctx, -r * 0.52, -r * 0.68, r * 0.28, r * 0.28, '#334155', 2.2);
  drawBlob(ctx, r * 0.42, -r * 0.68, r * 0.28, r * 0.28, '#334155', 2.2);
  drawTufts(ctx, r, '#475569');
  drawShadedOvalBody(ctx, r * 1.06, r * 0.9, '#475569', '#334155', true);
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.roundRect(-r * 0.88, r * 0.22, r * 1.44, r * 0.28, 2);
  ctx.fill();
  strokeCelContour(ctx, 2.0);
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(r * 0.16, -r * 0.84);
  ctx.lineTo(r * 0.58, -r * 0.8);
  ctx.lineTo(r * 0.68, r * 0.18);
  ctx.lineTo(r * 0.2, r * 0.18);
  ctx.closePath();
  ctx.fill();
  drawEyes(ctx, [r * 0.14, r * 0.62], -r * 0.14, Math.max(2.4, r * 0.21), '#FEF08A');
  drawBlob(ctx, r * 0.44, r * 0.1, r * 0.18, r * 0.12, CEL_INK);
}

function drawFangMoth(ctx: CanvasRenderingContext2D, r: number, flap: number): void {
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.rotate(side * (0.25 - flap));
    ctx.fillStyle = '#6D28D9';
    ctx.beginPath();
    ctx.moveTo(side * r * 0.42, -r * 0.24);
    ctx.quadraticCurveTo(side * r * 1.6, -r * 0.76, side * r * 1.5, r * 0.12);
    ctx.lineTo(side * r * 1.14, r * 0.6);
    ctx.lineTo(side * r * 0.86, r * 0.26);
    ctx.lineTo(side * r * 0.44, r * 0.34);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.2);
    ctx.fillStyle = '#E879F9';
    ctx.beginPath();
    ctx.moveTo(side * r * 1.05, -r * 0.34);
    ctx.lineTo(side * r * 1.24, -r * 0.1);
    ctx.lineTo(side * r * 1.05, r * 0.14);
    ctx.lineTo(side * r * 0.86, -r * 0.1);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 1.4);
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
  drawShadedOvalBody(ctx, r * 0.76, r * 0.84, '#4C1D95', '#3B0764', true);
  drawEyes(ctx, [r * 0.04, r * 0.48], -r * 0.14, Math.max(2.6, r * 0.24), '#F0ABFC', '#581C87');
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(r * 0.08, r * 0.16);
  ctx.lineTo(r * 0.18, r * 0.42);
  ctx.lineTo(r * 0.24, r * 0.16);
  ctx.moveTo(r * 0.34, r * 0.16);
  ctx.lineTo(r * 0.44, r * 0.42);
  ctx.lineTo(r * 0.5, r * 0.16);
  ctx.closePath();
  ctx.fill();
}

function drawGlintFox(ctx: CanvasRenderingContext2D, r: number, flap: number): void {
  ctx.save();
  ctx.translate(-r * 0.62, r * 0.14);
  ctx.rotate(flap * 0.45);
  drawBlob(ctx, -r * 0.44, -r * 0.12, r * 0.68, r * 0.36, '#D97706', 2.2, -0.45);
  drawBlob(ctx, -r * 0.84, -r * 0.34, r * 0.24, r * 0.24, '#FEF08A');
  ctx.restore();
  drawEars(ctx, r, '#D97706', '#FEF3C7', [-0.46, 0.36]);
  drawTufts(ctx, r, '#EA580C');
  drawShadedOvalBody(ctx, r * 0.96, r * 0.86, '#EA580C', '#C2410C');
  drawBlob(ctx, r * 0.28, r * 0.24, r * 0.58, r * 0.38, '#FEF3C7');
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.96, r * 0.86, 0, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.4);
  drawEyes(ctx, [r * 0.12, r * 0.54], -r * 0.14, Math.max(2.6, r * 0.24), '#FACC15');
  drawBlob(ctx, r * 0.68, r * 0.14, 2.2, 2.0, CEL_INK);
}

function drawSparkOwl(ctx: CanvasRenderingContext2D, r: number, flap: number): void {
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.rotate(side * (0.3 - flap * 0.8));
    drawBlob(ctx, side * r * 0.95, 0, r * 0.52, r * 0.28, '#312E81', 2.2);
    ctx.restore();
  }
  drawEars(ctx, r * 0.88, '#4F46E5', '#C7D2FE', [-0.52, 0.52]);
  drawShadedOvalBody(ctx, r * 0.96, r * 0.96, '#4F46E5', '#3730A3');
  drawBlob(ctx, r * 0.14, r * 0.36, r * 0.54, r * 0.42, '#C7D2FE');
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.96, r * 0.96, 0, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.4);
  drawEyes(ctx, [r * 0.04, r * 0.52], -r * 0.12, Math.max(3.0, r * 0.28), '#38BDF8');
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(r * 0.18, r * 0.04);
  ctx.lineTo(r * 0.42, r * 0.04);
  ctx.lineTo(r * 0.3, r * 0.28);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 1.5);
}

function drawLynxPupOrCub(
  ctx: CanvasRenderingContext2D,
  id: 'frost_lynx' | 'truffle_pup' | 'golden_paw',
  r: number,
): void {
  const def = COMPANION_BY_ID[id];
  const shade = id === 'frost_lynx' ? '#0284C7' : id === 'truffle_pup' ? '#78350F' : '#B45309';
  if (id === 'frost_lynx') {
    drawEars(ctx, r, def.primaryColor, '#E0F2FE', [-0.52, 0.34]);
    drawTufts(ctx, r, def.primaryColor);
  } else if (id === 'truffle_pup') {
    drawBlob(ctx, -r * 0.78, -r * 0.06, r * 0.3, r * 0.56, shade, 2.2, 0.24);
    drawBlob(ctx, r * 0.62, -r * 0.1, r * 0.26, r * 0.48, shade, 2.2, -0.2);
  } else {
    drawBlob(ctx, -r * 0.56, -r * 0.68, r * 0.34, r * 0.34, def.primaryColor, 2.2);
    drawBlob(ctx, r * 0.44, -r * 0.68, r * 0.34, r * 0.34, def.primaryColor, 2.2);
  }
  drawShadedOvalBody(ctx, r * 0.96, r * 0.96, def.primaryColor, shade);
  if (id === 'truffle_pup') {
    drawBlob(ctx, r * 0.34, r * 0.18, r * 0.46, r * 0.32, '#FEF3C7');
    drawBlob(ctx, r * 0.54, r * 0.1, r * 0.18, r * 0.12, CEL_INK);
  } else if (id === 'golden_paw') {
    drawBlob(ctx, r * 0.24, r * 0.12, r * 0.56, r * 0.44, '#FEF3C7');
  } else {
    drawBlob(ctx, r * 0.22, r * 0.22, r * 0.56, r * 0.36, '#E0F2FE');
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.96, r * 0.96, 0, 0, Math.PI * 2);
  strokeCelContour(ctx, 2.4);
  drawCelSpecularDot(ctx, -r * 0.28, -r * 0.44, r * 0.2, r * 0.12);
  if (id === 'golden_paw') {
    ctx.fillStyle = '#FFE14D';
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 1.12);
    ctx.lineTo(-r * 0.24, -r * 1.38);
    ctx.lineTo(0, -r * 1.18);
    ctx.lineTo(r * 0.24, -r * 1.38);
    ctx.lineTo(r * 0.42, -r * 1.12);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 1.8);
  }
  drawEyes(
    ctx,
    [r * 0.1, r * 0.54],
    -r * 0.18,
    Math.max(2.4, r * 0.22),
    id === 'frost_lynx' ? '#E0F2FE' : '#FFFFFF',
  );
}

export function drawHeroCompanion(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
): void {
  if (!p.companionId) return;
  const id = (p.companionId in COMPANION_BY_ID ? p.companionId : 'pippin_jay') as CompanionId;
  const ox = p.x - p.facing * (visualR * 1.25);
  const oy = p.y - visualR * 0.88 + Math.sin(time * 5.6 + p.x * 0.02) * 5.5;
  const compR = Math.max(9.5, visualR * 0.42);
  const flap = Math.sin(time * 22) * 0.42;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(p.facing, 1);
  if (id === 'pippin_jay') drawPippinJay(ctx, compR, flap);
  else if (id === 'iron_badger') drawIronBadger(ctx, compR);
  else if (id === 'fang_moth') drawFangMoth(ctx, compR, flap);
  else if (id === 'glint_fox') drawGlintFox(ctx, compR, flap);
  else if (id === 'spark_owl') drawSparkOwl(ctx, compR, flap);
  else drawLynxPupOrCub(ctx, id, compR);
  ctx.restore();
}
