import { CEL_INK } from '../arenaTheme.js';

/** A rift opens between two torn lips. The exposed edges deform around the same opening. */
export function drawWarpPortalVector(
  ctx: CanvasRenderingContext2D,
  r: number,
  time: number,
  baseAlpha: number,
): void {
  const breath = Math.sin(time * 3.1) * 1.7;
  ctx.save();
  ctx.scale(r / 25, r / 25);
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = CEL_INK;
  ctx.fillStyle = '#332A45';
  ctx.beginPath();
  ctx.moveTo(5, -27);
  ctx.bezierCurveTo(-2, -20, -16 - breath, -20, -17, -8);
  ctx.lineTo(-22, -10);
  ctx.bezierCurveTo(-20, -4, -22, 3, -16, 9);
  ctx.bezierCurveTo(-13, 15, -6, 18, -8, 26);
  ctx.bezierCurveTo(-1, 19, 12 + breath, 15, 14, 7);
  ctx.lineTo(20, 8);
  ctx.bezierCurveTo(15, 0, 22, -9, 13, -14);
  ctx.quadraticCurveTo(6, -18, 5, -27);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#9D83B8';
  ctx.beginPath();
  ctx.moveTo(4, -23);
  ctx.bezierCurveTo(-3, -15, -13 - breath, -19, -15, -6);
  ctx.quadraticCurveTo(-19, -2, -16, 6);
  ctx.quadraticCurveTo(-11, 16, -7, 17);
  ctx.bezierCurveTo(-9, 11, -16, 4, -13, -2);
  ctx.bezierCurveTo(-8, -12, -3, -10, 1, -15);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#D1BDD5';
  ctx.globalAlpha = baseAlpha * (0.78 + Math.sin(time * 4) * 0.16);
  ctx.beginPath();
  ctx.moveTo(-7, 23);
  ctx.bezierCurveTo(-4, 12, 8 + breath, 12, 11, 4);
  ctx.quadraticCurveTo(14, -2, 11, -10);
  ctx.quadraticCurveTo(20, 2, 12, 9);
  ctx.quadraticCurveTo(8, 16, -7, 23);
  ctx.fill();
  ctx.restore();
}

/** Loosely bound dust spirals toward the pinched centre, on orbits of different lengths. */
export function drawBlackHoleVector(
  ctx: CanvasRenderingContext2D,
  r: number,
  time: number,
  baseAlpha: number,
): void {
  ctx.save();
  ctx.scale(r / 24, r / 24);
  ctx.rotate(-time * 1.4);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate(i * 2.18 + 0.17 * Math.sin(time * 2.6 + i));
    const arm = 24 - i * 3;
    ctx.fillStyle = i === 0 ? '#C0A0C8' : '#9A85B4';
    ctx.beginPath();
    ctx.moveTo(arm, -i * 1.5);
    ctx.bezierCurveTo(arm + 3, -12, 3, -22, -10, -12);
    ctx.bezierCurveTo(-1, -18, 14, -12, 12, -6);
    ctx.quadraticCurveTo(18, -11, arm, -i * 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = baseAlpha;
  ctx.fillStyle = '#322E3D';
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.bezierCurveTo(-5, -14, 11, -9, 12, -1);
  ctx.bezierCurveTo(14, 8, -4, 12, -9, 7);
  ctx.quadraticCurveTo(-12, 4, -10, -2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawTornadoVector(ctx: CanvasRenderingContext2D, r: number, time: number): void {
  const lean = Math.sin(time * 5.5) * 3;
  ctx.save();
  ctx.scale(r / 24, r / 24);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#514E50';
  ctx.fillStyle = '#9DADB0';
  ctx.beginPath();
  ctx.moveTo(-21 + lean, -16);
  ctx.bezierCurveTo(-34 + lean, -23, -7, -30, 16 + lean, -23);
  ctx.bezierCurveTo(29 + lean, -18, 21, -11, 12, -7);
  ctx.bezierCurveTo(22, -2, 4, 5, 2, 9);
  ctx.quadraticCurveTo(7, 13, -2, 18);
  ctx.quadraticCurveTo(-7, 21, -5, 24);
  ctx.quadraticCurveTo(-12, 23, -8, 16);
  ctx.bezierCurveTo(-15, 14, -9, 8, -5, 5);
  ctx.bezierCurveTo(-25, 6, -17, -3, -11, -6);
  ctx.quadraticCurveTo(-26, -6, -21 + lean, -16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#D8E1D8';
  ctx.beginPath();
  ctx.moveTo(-24 + lean, -17);
  ctx.bezierCurveTo(-18, -11, 14, -12, 23 + lean, -21);
  ctx.bezierCurveTo(18, -10, -23 + lean, -4, -24 + lean, -17);
  ctx.moveTo(-16, -3);
  ctx.quadraticCurveTo(-2, -1, 13, -9);
  ctx.quadraticCurveTo(10, -2, -11, 2);
  ctx.moveTo(-9, 11);
  ctx.quadraticCurveTo(-2, 11, 5, 6);
  ctx.quadraticCurveTo(2, 12, -9, 14);
  ctx.fill();
  const phase = (time * 0.83) % 1;
  const x = Math.cos(phase * 9) * (12 + 15 * phase);
  const y = 14 - 32 * phase;
  ctx.fillStyle = '#A58B66';
  ctx.beginPath();
  ctx.moveTo(x - 3, y);
  ctx.quadraticCurveTo(x + 1, y - 4, x + 4, y - 2);
  ctx.quadraticCurveTo(x + 1, y + 2, x - 3, y);
  ctx.fill();
  ctx.restore();
}
