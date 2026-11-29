import { clamp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import {
  COURTYARD_GATE_LOCK_Y,
  COURTYARD_GATE_RAILS,
  COURTYARD_GATE_X_SCALE,
} from '../arena/beltCourtyardGateGeometry.js';

/** Trace the existing gatehouse iron. The middle bead runs along the edge of the lock plate. */
export function drawKeepGateWeld(
  ctx: CanvasRenderingContext2D,
  progress: number,
  gateX: number,
  wallTop: number,
  nowMs: number,
  reducedMotion: boolean,
): void {
  ctx.save();
  ctx.translate(gateX, wallTop);
  ctx.scale(COURTYARD_GATE_X_SCALE, 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < COURTYARD_GATE_RAILS.length; i++) {
    const run = reducedMotion ? 1 : clamp((progress - 0.28 - i * 0.24) / 0.22, 0, 1);
    if (run <= 0) continue;
    const lock = i === 1;
    const fromX = lock ? 4.5 : -4.8;
    const fromY = lock ? COURTYARD_GATE_LOCK_Y - 5.8 : COURTYARD_GATE_RAILS[i]! + 1.2;
    const tipX = fromX + (lock ? 0.6 : 8.4) * run;
    const tipY = fromY + (lock ? 8.2 : 1.4) * run;
    ctx.strokeStyle = '#504638';
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.strokeStyle = '#B09D7C';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    if (run >= 1) continue;
    const heat = Math.sin(run * Math.PI);
    ctx.save();
    ctx.globalAlpha *= heat;
    ctx.fillStyle = '#DC9253';
    ctx.beginPath();
    ctx.ellipse(tipX, tipY, lock ? 1.9 : 3.6, lock ? 3.2 : 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF0BB';
    ctx.beginPath();
    ctx.moveTo(tipX - 1.2, tipY);
    ctx.quadraticCurveTo(tipX, tipY - 2.1, tipX + 1.6, tipY - 0.3);
    ctx.quadraticCurveTo(tipX, tipY + 1.5, tipX - 1.2, tipY);
    ctx.fill();
    for (let j = 0; j < 3; j++) {
      const age = (run * 2 + j * 0.39) % 1;
      if (age > 0.85) continue;
      const vx = j === 1 ? -8 : 6 + j * 2;
      const vy = -11 - j * 2 + Math.sin(nowMs * 0.002 + i) * 1.3;
      const x = tipX + age * vx;
      const y = tipY + age * (vy + 14 * age);
      const tail = (1 - age) * 0.18;
      ctx.strokeStyle = j === 0 ? '#EFC582' : '#C78554';
      ctx.lineWidth = 1.2 - age * 0.6;
      ctx.beginPath();
      ctx.moveTo(x - vx * tail, y - (vy + 28 * age) * tail);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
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
