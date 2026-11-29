import { CEL_INK } from '../mascot/celArtStyle.js';
import type { Particle } from './types.js';

/** Paint a falling drop, whipping ribbon or rising mote in the particle's local space. */
export function drawEnergyMote(ctx: CanvasRenderingContext2D, p: Particle, t: number): void {
  const r = p.size * (1 - t * 0.39);
  const tip = r * (0.9 + t * 0.65);
  const bend = r * (p.variant % 2 === 0 ? 0.24 : -0.36);
  ctx.fillStyle = p.color;
  ctx.beginPath();
  if (p.preset === 'splash') {
    ctx.moveTo(bend, -tip);
    ctx.quadraticCurveTo(r * 0.74, r * 0.27, r * 0.22, r * 0.52);
    ctx.quadraticCurveTo(-r * 0.72, r * 0.74, bend, -tip);
  } else if (p.preset === 'ultimate_aura') {
    ctx.moveTo(bend, -tip * 1.36);
    ctx.quadraticCurveTo(-r * 0.85, r * 0.13, -r * 0.24, r * 0.79);
    ctx.quadraticCurveTo(-r * 0.15, r * 0.08, r * 0.63, -r * 0.48);
    ctx.quadraticCurveTo(r * 0.1, -r * 0.12, bend, -tip * 1.36);
  } else if (p.preset === 'level_up_pillar') {
    ctx.moveTo(bend * 0.7, -tip);
    ctx.quadraticCurveTo(bend - r * 0.55, -tip * 0.37, -r * 0.21, r * 0.28);
    ctx.quadraticCurveTo(r * 0.04, r * 0.62, bend * 1.4, r * 0.92);
    ctx.quadraticCurveTo(-r * 0.94, r * 0.16, -r * 0.38, -tip * 0.53);
    ctx.quadraticCurveTo(-r * 0.12, -tip * 0.74, bend * 0.7, -tip);
  } else {
    ctx.moveTo(bend, -tip);
    ctx.quadraticCurveTo(r * 0.86, -r * 0.03, r * 0.25, r * 0.26);
    ctx.quadraticCurveTo(-r * 0.08, r * 0.36, bend * 0.9, r);
    ctx.quadraticCurveTo(-r * 0.7, r * 0.21, -r * 0.21, -r * 0.05);
    ctx.quadraticCurveTo(r * 0.16, -r * 0.31, bend, -tip);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#FFF3C8';
  ctx.lineWidth = Math.max(0.8, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(bend * 0.6, -tip * 0.67);
  ctx.lineTo(-r * 0.16, -r * 0.08);
  ctx.stroke();
}

export function drawLootParticle(ctx: CanvasRenderingContext2D, p: Particle): void {
  const r = p.size * 0.53;
  ctx.lineWidth = 1.55;
  ctx.strokeStyle = CEL_INK;
  if (p.variant === 0) {
    ctx.strokeStyle = '#FAE6B8';
    ctx.lineWidth = r * 0.45;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 0.76, r * 0.7);
    ctx.stroke();
    ctx.fillStyle = '#C67943';
    ctx.beginPath();
    ctx.ellipse(-r * 0.23, -r * 0.21, r * 0.82, r * 0.55, 0.71, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.variant === 1) {
    ctx.fillStyle = '#D76059';
    ctx.beginPath();
    ctx.moveTo(-r * 0.31, -r * 0.6);
    ctx.lineTo(r * 0.31, -r * 0.6);
    ctx.quadraticCurveTo(r * 1.34, r * 0.84, 0, r * 0.8);
    ctx.quadraticCurveTo(-r * 1.34, r * 0.84, -r * 0.31, -r * 0.6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#DBB789';
    ctx.fillRect(-r * 0.31, -r, r * 0.62, r * 0.39);
  } else {
    const halfW = r * (0.32 + 0.61 * Math.abs(Math.cos(p.age * 12)));
    ctx.fillStyle = '#E5B858';
    ctx.beginPath();
    ctx.ellipse(0, 0, halfW, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE9A4';
    ctx.fillRect(-halfW * 0.41, -r * 0.57, halfW * 0.25, r * 0.89);
  }
}
