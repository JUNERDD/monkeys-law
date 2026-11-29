import { CANVAS_INK, CEL_INK } from '../arenaTheme.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';

const BALL_TRAIL_MULTS = [-0.48, 0, 0.48] as const;
const BALL_HOLE_SPECS: readonly (readonly [number, number, number])[] = [
  [0.16, -0.22, 0.14],
  [0.42, -0.04, 0.14],
  [0.1, 0.16, 0.16],
];
/** The spring's enamel cap overhangs the rubber striking edge of the bumper. */
export const drawPinballBumperSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  ctx.save();
  ctx.scale(r / 24, r / 24);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.fillStyle = '#4C5353';
  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.quadraticCurveTo(-10, 12, -13, 16);
  ctx.lineTo(-18, 19);
  ctx.quadraticCurveTo(-15, 24, 4, 23);
  ctx.quadraticCurveTo(18, 23, 17, 18);
  ctx.lineTo(11, 14);
  ctx.lineTo(12, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#CEA567';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-9, 14);
  ctx.bezierCurveTo(-4, 17, 12, 12, 10, 10);
  ctx.bezierCurveTo(9, 8, -11, 13, -11, 10);
  ctx.quadraticCurveTo(-10, 7, 8, 5);
  ctx.stroke();

  ctx.translate(0, Math.sin(time * 5 + ent.x * 0.09) * 1.1);
  ctx.strokeStyle = CEL_INK;
  ctx.fillStyle = '#463B36';
  ctx.beginPath();
  ctx.moveTo(-23, -5);
  ctx.quadraticCurveTo(-24, -17, -6, -19);
  ctx.bezierCurveTo(12, -23, 23, -16, 24, -7);
  ctx.lineTo(22, 0);
  ctx.bezierCurveTo(15, 11, -20, 12, -23, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ent.color || '#C9504A';
  ctx.beginPath();
  ctx.moveTo(-23, -5);
  ctx.bezierCurveTo(-23, -24, 13, -28, 22, -13);
  ctx.bezierCurveTo(31, 0, -6, 11, -21, 2);
  ctx.quadraticCurveTo(-24, 0, -23, -5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FBE0A1';
  ctx.beginPath();
  ctx.moveTo(-18, -7);
  ctx.bezierCurveTo(-17, -13, -12, -17, -4, -17);
  ctx.quadraticCurveTo(-12, -13, -14, -7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
};

export const drawKarmaDuckSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const facing = ent.vx < -5 ? -1 : 1;
  const flap = Math.sin(time * 22) * 0.45;
  ctx.save();
  ctx.scale(facing, 1);

  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(-r * 0.1, r * 0.18, r * 0.86, r * 0.62, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(r * 0.32, -r * 0.38, r * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.moveTo(r * 0.68, -r * 0.42);
  ctx.lineTo(r * 1.24, -r * 0.28);
  ctx.lineTo(r * 0.72, -r * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(-r * 0.15, r * 0.08);
  ctx.rotate(-0.4 + flap);
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.ellipse(-r * 0.24, 0, r * 0.48, r * 0.24, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(r * 0.46, -r * 0.46, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CANVAS_INK;
  ctx.beginPath();
  ctx.arc(r * 0.51, -r * 0.45, r * 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(r * 0.22, -r * 0.68);
  ctx.lineTo(r * 0.64, -r * 0.52);
  ctx.stroke();
  ctx.restore();
};

export const drawBananaPeelSilhouette: EntitySilhouetteDrawer = (ctx, _ent, r) => {
  ctx.fillStyle = '#FDE047';
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.68);
  ctx.quadraticCurveTo(-r * 0.85, -r * 0.15, -r * 1.1, r * 0.68);
  ctx.quadraticCurveTo(-r * 0.45, r * 0.74, -r * 0.18, r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -r * 0.68);
  ctx.quadraticCurveTo(r * 0.85, -r * 0.15, r * 1.1, r * 0.68);
  ctx.quadraticCurveTo(r * 0.45, r * 0.74, r * 0.18, r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, -r * 0.52);
  ctx.quadraticCurveTo(0, r * 0.5, r * 0.12, r * 0.85);
  ctx.quadraticCurveTo(r * 0.42, r * 0.42, r * 0.22, -r * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#78350F';
  ctx.beginPath();
  ctx.roundRect(-r * 0.18, -r * 0.92, r * 0.36, r * 0.3, 3);
  ctx.fill();
  ctx.stroke();
};

export const drawBowlingBallSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const spin = time * (ent.vx >= 0 ? 10 : -10);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 2.4;
  const trailDir = ent.vx >= 0 ? -1 : 1;
  for (let i = 0; i < BALL_TRAIL_MULTS.length; i++) {
    const oy = r * BALL_TRAIL_MULTS[i]!;
    ctx.beginPath();
    ctx.moveTo(trailDir * (r * 0.85), oy);
    ctx.lineTo(trailDir * (r * 1.75), oy);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.rotate(spin);
  ctx.fillStyle = '#45445D';
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#272938';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.94, -0.2, Math.PI * 0.95);
  ctx.quadraticCurveTo(r * 0.3, r * 0.88, r * 0.92, -r * 0.18);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.36, r * 0.28, r * 0.14, -0.65, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#020617';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < BALL_HOLE_SPECS.length; i++) {
    const h = BALL_HOLE_SPECS[i]!;
    ctx.beginPath();
    ctx.arc(r * h[0], r * h[1], r * h[2], 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
};

export const drawSupplyCrateSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const sway = Math.sin(time * 4.5 + ent.x * 0.02) * 0.12;
  const boxW = ent.w ?? r * 1.9;
  const boxH = ent.h ?? r * 1.7;
  const hw = boxW * 0.5;
  const hh = boxH * 0.5;

  ctx.save();
  ctx.rotate(sway);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.72, -hh);
  ctx.lineTo(-hw * 1.15, -hh - r * 1.4);
  ctx.moveTo(0, -hh);
  ctx.lineTo(0, -hh - r * 1.55);
  ctx.moveTo(hw * 0.72, -hh);
  ctx.lineTo(hw * 1.15, -hh - r * 1.4);
  ctx.stroke();

  const chuteY = -hh - r * 1.38;
  const chuteR = Math.max(24, hw * 1.25);
  const billow = Math.sin(time * 4 + ent.x * 0.04) * chuteR * 0.08;
  ctx.fillStyle = '#587F6D';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-chuteR, chuteY + 1);
  ctx.bezierCurveTo(
    -chuteR * 0.89,
    chuteY - chuteR,
    chuteR * 0.57 + billow,
    chuteY - chuteR * 1.25,
    chuteR,
    chuteY,
  );
  ctx.quadraticCurveTo(chuteR * 0.66, chuteY - 6, chuteR * 0.35, chuteY + 3);
  ctx.quadraticCurveTo(0, chuteY - 4, -chuteR * 0.33, chuteY + 4);
  ctx.quadraticCurveTo(-chuteR * 0.7, chuteY - 4, -chuteR, chuteY + 1);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#DEB574';
  ctx.beginPath();
  ctx.moveTo(-chuteR * 0.33, chuteY + 4);
  ctx.quadraticCurveTo(-chuteR * 0.32, chuteY - chuteR * 0.83, billow, chuteY - chuteR * 0.94);
  ctx.quadraticCurveTo(chuteR * 0.4, chuteY - chuteR * 0.64, chuteR * 0.35, chuteY + 3);
  ctx.quadraticCurveTo(0, chuteY - 4, -chuteR * 0.33, chuteY + 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#916344';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, boxW, boxH, 3);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#593F31';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-hw + 2, -hh * 0.36);
  ctx.lineTo(hw - 2, -hh * 0.39);
  ctx.moveTo(-hw + 2, hh * 0.38);
  ctx.lineTo(hw - 2, hh * 0.33);
  ctx.stroke();
  ctx.lineWidth = Math.max(2, hw * 0.17);
  ctx.strokeStyle = '#D3AC71';
  ctx.beginPath();
  ctx.moveTo(-hw * 0.76, hh - 2);
  ctx.lineTo(hw * 0.77, -hh + 2);
  ctx.moveTo(-hw * 0.79, -hh + 2);
  ctx.lineTo(-hw * 0.72, hh - 1);
  ctx.moveTo(hw * 0.8, -hh + 2);
  ctx.lineTo(hw * 0.77, hh - 1);
  ctx.stroke();
  ctx.restore();
};
