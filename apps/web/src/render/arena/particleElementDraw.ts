import { CEL_DUST_LIGHT, CEL_DUST_SLATE, CEL_DUST_TAN, CEL_INK } from '../mascot/celArtStyle.js';
import type { Particle } from './types.js';

export function drawDust(ctx: CanvasRenderingContext2D, p: Particle, t: number): void {
  const r = p.size * (0.64 + t * 1.1);
  const x = p.x;
  const y = p.y;
  const lean = p.vx * 0.014;
  const h = r * (0.64 + 0.12 * p.variant);
  ctx.globalAlpha = (1 - t) * 0.77;
  ctx.fillStyle =
    p.preset === 'chalk_dust' ? p.color : p.variant % 3 === 0 ? CEL_DUST_SLATE : CEL_DUST_TAN;
  ctx.beginPath();
  ctx.moveTo(x - r, y + h * 0.32);
  ctx.quadraticCurveTo(x - r * 1.5, y - h * 0.52, x - r * 0.46, y - h * 0.52);
  ctx.quadraticCurveTo(x + lean, y - h * 1.55, x + r * 0.54, y - h * 0.38);
  ctx.quadraticCurveTo(x + r * 1.55, y - h * 0.45, x + r * 1.04, y + h * 0.38);
  ctx.quadraticCurveTo(x + r * 0.3, y + h * 0.83, x - r, y + h * 0.32);
  ctx.fill();
  ctx.fillStyle = p.variant % 3 === 0 ? '#AFA7A0' : CEL_DUST_LIGHT;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.6, y - h * 0.16);
  ctx.quadraticCurveTo(x - r * 0.12 + lean, y - h * 1.08, x + r * 0.35, y - h * 0.37);
  ctx.quadraticCurveTo(x - r * 0.06, y - h * 0.55, x - r * 0.6, y - h * 0.16);
  ctx.fill();
}

export function drawFlame(ctx: CanvasRenderingContext2D, p: Particle, t: number): void {
  const base = p.size * (0.73 - t * 0.43);
  const h = p.size * (1.28 + t * 0.45);
  const tip = p.x - p.vx * 0.035 + Math.sin(p.age * 15 + p.variant * 2) * base * 0.56;
  ctx.fillStyle = p.variant % 2 === 0 ? '#D95729' : '#ED8335';
  ctx.beginPath();
  ctx.moveTo(tip, p.y - h);
  ctx.quadraticCurveTo(p.x - base * 0.45, p.y - h * 0.13, p.x - base, p.y);
  ctx.quadraticCurveTo(p.x - base * 0.72, p.y + base * 0.95, p.x + base * 0.35, p.y + base * 0.55);
  ctx.quadraticCurveTo(p.x + base * 1.28, p.y + base * 0.11, p.x + base * 0.57, p.y - h * 0.49);
  ctx.quadraticCurveTo(p.x + base * 0.2, p.y - h * 0.12, tip, p.y - h);
  ctx.fill();
  ctx.fillStyle = '#FFDA83';
  ctx.beginPath();
  ctx.moveTo(p.x + (tip - p.x) * 0.5, p.y - h * 0.58);
  ctx.quadraticCurveTo(p.x - base, p.y + base * 0.65, p.x + base * 0.2, p.y + base * 0.32);
  ctx.quadraticCurveTo(p.x + base * 0.5, p.y + base * 0.1, p.x + (tip - p.x) * 0.5, p.y - h * 0.58);
  ctx.fill();
}

export function drawElectricArc(ctx: CanvasRenderingContext2D, p: Particle, t: number): void {
  const dx = p.hasEnd ? p.endX - p.x : 36;
  const dy = p.hasEnd ? p.endY - p.y : 0;
  const len = Math.hypot(dx, dy) || 1;
  const kink = Math.sin(p.age * 31 + p.variant * 1.7) * Math.min(len * 0.16, 9);
  const nx = -dy / len;
  const ny = dx / len;
  const ex = p.x + dx * (0.72 + t * 0.28);
  const ey = p.y + dy * (0.72 + t * 0.28);
  const ax = p.x + dx * 0.42 + nx * kink;
  const ay = p.y + dy * 0.42 + ny * kink;
  const bx = p.x + dx * 0.56 - nx * kink * 0.6;
  const by = p.y + dy * 0.56 - ny * kink * 0.6;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(ex, ey);
  ctx.lineTo(bx + nx * 2.6, by + ny * 2.6);
  ctx.lineTo(ax + nx * 1.5, ay + ny * 1.5);
  ctx.closePath();
  ctx.fillStyle = p.color;
  ctx.fill();
  ctx.strokeStyle = '#FFF5D6';
  ctx.lineWidth = Math.max(0.8, 1.65 * (1 - t));
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(ex, ey);
  ctx.stroke();
}

export function drawFlyingSpark(ctx: CanvasRenderingContext2D, p: Particle, t: number): void {
  const speed = Math.hypot(p.vx, p.vy);
  const nx = speed > 0.1 ? p.vx / speed : Math.cos(p.rotation);
  const ny = speed > 0.1 ? p.vy / speed : Math.sin(p.rotation);
  const w = Math.max(1, p.size * (0.48 - t * 0.28));
  const tail = w * 2 + Math.min(16, speed * 0.03) * (1 - t);
  const nose = w * 0.95;
  const bend = Math.sin(p.variant * 1.7) * tail * 0.12;
  const tailX = p.x - nx * tail - ny * bend;
  const tailY = p.y - ny * tail + nx * bend;
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.quadraticCurveTo(
    p.x - nx * w + ny * w,
    p.y - ny * w - nx * w,
    p.x + nx * nose,
    p.y + ny * nose,
  );
  ctx.quadraticCurveTo(
    p.x + nx * w * 0.6 - ny * w,
    p.y + ny * w * 0.6 + nx * w,
    p.x - nx * w * 0.9 - ny * w * 0.56,
    p.y - ny * w * 0.9 + nx * w * 0.56,
  );
  ctx.quadraticCurveTo(p.x - nx * tail * 0.51, p.y - ny * tail * 0.51, tailX, tailY);
  ctx.fill();
  if (w > 1.9) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }
}
