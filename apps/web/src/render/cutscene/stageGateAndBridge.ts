import { clamp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';

function drawWeld(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  t: number,
): void {
  if (progress <= 0) return;
  const stopY = y + 13 * progress;
  const hot = Math.sin(progress * Math.PI);
  ctx.fillStyle = '#855943';
  ctx.beginPath();
  ctx.moveTo(x - 1.7, y);
  ctx.quadraticCurveTo(x - 3.1, y + progress * 5, x - 1.3, stopY);
  ctx.lineTo(x + 2.3, stopY - progress * 0.8);
  ctx.quadraticCurveTo(x + 1.1, y + progress * 6, x + 2.4, y);
  ctx.closePath();
  ctx.fill();
  if (hot <= 0.05) return;
  ctx.save();
  ctx.globalAlpha *= hot;
  ctx.fillStyle = '#EEA25D';
  ctx.beginPath();
  ctx.moveTo(x - 1.1, Math.max(y, stopY - 6));
  ctx.quadraticCurveTo(x + 0.5, stopY - 4, x + 2.8, stopY - 1.5);
  ctx.quadraticCurveTo(x + 2.6, stopY + 2.2, x - 1.6, stopY + 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFF0BB';
  ctx.beginPath();
  ctx.moveTo(x - 0.7, stopY - 1.5);
  ctx.quadraticCurveTo(x + 4, stopY - 1.2, x + 0.2, stopY + 1.2);
  ctx.closePath();
  ctx.fill();

  // The cinder's short tail follows the tangent of its flight away from the joint.
  for (let i = 0; i < 3; i++) {
    const age = (progress * 2 + i * 0.39) % 1;
    if (age > 0.8) continue;
    const vx = i === 1 ? -15 : 13 + i * 3;
    const vy = -17 - i * 3 + Math.sin(t * 2 + i) * 2;
    const sx = x + age * vx;
    const sy = stopY + age * (vy + 24 * age);
    const tail = (1 - age) * 0.15;
    ctx.strokeStyle = i === 0 ? '#F5C780' : '#C88255';
    ctx.lineWidth = 1.9 - age;
    ctx.beginPath();
    ctx.moveTo(sx - vx * tail, sy - (vy + 48 * age) * tail);
    ctx.lineTo(sx, sy);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawKeepGateWeld(
  ctx: CanvasRenderingContext2D,
  p: number,
  ox: number,
  h: number,
  t: number,
): void {
  const gx = clamp(ox, 90, 1200);
  // The three descending bolts seat across the same cold lap joint in the door.
  ctx.save();
  ctx.globalAlpha *= 0.62;
  ctx.fillStyle = '#443F39';
  ctx.beginPath();
  ctx.moveTo(gx - 2.8, h * 0.19);
  ctx.lineTo(gx + 1.1, h * 0.23);
  ctx.lineTo(gx + 2.1, h * 0.47);
  ctx.lineTo(gx + 1, h * 0.7);
  ctx.lineTo(gx - 2.1, h * 0.66);
  ctx.lineTo(gx - 3.1, h * 0.43);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  for (let i = 0; i < 3; i++) {
    const drop = clamp((p - i * 0.14) / 0.35, 0, 1);
    const by = h * (0.24 + i * 0.2) - (1 - drop) * 48;
    ctx.fillStyle = '#566067';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(gx - 38, by, 76, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#364147';
    ctx.beginPath();
    ctx.moveTo(gx - 36, by + 13);
    ctx.lineTo(gx + 8, by + 13);
    ctx.lineTo(gx + 35, by + 8);
    ctx.lineTo(gx + 34, by + 16);
    ctx.lineTo(gx - 34, by + 16);
    ctx.closePath();
    ctx.fill();
    for (let side = -1; side <= 1; side += 2) {
      const rx = gx + side * 28;
      ctx.fillStyle = '#323739';
      ctx.beginPath();
      ctx.arc(rx, by + 8, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#AAA48C';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rx, by + 8, 1.7, Math.PI, Math.PI * 1.57);
      ctx.stroke();
    }
    drawWeld(ctx, gx + (i === 1 ? -2 : 1), by + 2.6, clamp((p - 0.35 - i * 0.16) / 0.26, 0, 1), t);
  }
}

export function drawCitadelBridgeSever(
  ctx: CanvasRenderingContext2D,
  p: number,
  ox: number,
  w: number,
  h: number,
  contactY?: number,
): void {
  const cx = contactY === undefined ? clamp(ox, w * 0.2, w * 0.8) : ox;
  const cy = contactY ?? h * 0.35;
  const reach = Math.min(58, h * 0.093);
  const cut = clamp(p / 0.22, 0, 1);
  ctx.save();
  ctx.globalAlpha *= (1 - p) * cut;
  ctx.fillStyle = '#4C4841';
  ctx.beginPath();
  ctx.moveTo(cx + reach * 0.48, cy - reach);
  ctx.lineTo(cx + 1.4, cy - 4);
  ctx.lineTo(cx + 5, cy - 3);
  ctx.lineTo(cx - reach * 0.55 * cut, cy + reach * cut);
  ctx.lineTo(cx - 2.8, cy + 3);
  ctx.lineTo(cx - 5.2, cy + 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#D7B571';
  ctx.beginPath();
  ctx.moveTo(cx + reach * 0.4, cy - reach * 0.85);
  ctx.lineTo(cx + 0.4, cy - 0.8);
  ctx.lineTo(cx + 3, cy - 3.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Pieces break off at neighboring notches in the cut and turn as gravity takes them.
  for (let i = 0; i < 5; i++) {
    const age = p - (0.07 + i * 0.049);
    if (age <= 0) continue;
    const face = i % 2 === 0 ? 1 : -1;
    const notch = (i - 2) * 5.7;
    const vx = face * (37 + i * 10);
    const fx = cx - notch * 0.43 + age * vx;
    const fy = cy + notch + age * (age * h * 0.86 - 42 + i * 4);
    const length = 10 + ((i * 5) % 9);
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(face * (0.26 + age * (1.6 + i * 0.48)));
    ctx.globalAlpha *= Math.min(age * 17, 1) * (1 - p * 0.62);
    ctx.fillStyle = face > 0 ? '#B59964' : '#91A4A0';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-length, 1);
    ctx.quadraticCurveTo(-length * 0.3, -4.7, length * 0.3, -3.1);
    ctx.lineTo(length * 0.2, -1.4);
    ctx.lineTo(length * 0.68, -2.1);
    ctx.quadraticCurveTo(length * 0.24, 4.4, -length * 0.38, 4.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = face > 0 ? '#FFE4A0' : '#D9E8D9';
    ctx.beginPath();
    ctx.moveTo(-length * 0.86, 1.1);
    ctx.quadraticCurveTo(-length * 0.2, -1.6, length * 0.44, -1);
    ctx.lineTo(-length * 0.12, 1.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
