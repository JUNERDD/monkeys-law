import type { PackedPlayer } from '@monkeys-law/shared';
import { computeWeaponWindupAngle, drawScaledRigPart } from './bossRigCache.js';
import { contour, enterRelief, ink, paintSurfaces, rivet, surface } from './celRigRelief.js';

const drone = [
  surface(
    'M-18 -17 L-5 -28 L2 -42 L10 -34 L15 -26 L27 -15 L23 -5 L29 4 L20 12 L10 15 L3 26 L-6 20 L-12 11 L-26 8 L-30 -2 L-24 -7 Z',
    '#565773',
  ),
  surface(
    'M-17 -12 L-4 -24 L1 -30 L13 -19 L20 -12 L16 -6 L20 0 L12 9 L3 14 L-8 7 L-17 3 L-21 -3 Z',
    '#334a5b',
    1.8,
  ),
  surface('M-14 -2 Q-7 -13 2 -16 Q11 -16 18 -7 L11 2 L2 6 L-8 3 Z', '#487a8d', 1.7),
  surface(
    'M-17 -15 L-7 -23 L-5 -19 L-13 -10 Z M7 -28 L12 -22 L17 -19 L10 -20 Z M-15 7 L-6 11 L-4 18 L-12 13 Z',
    '#9299a1',
    1.25,
  ),
];
const pupil = contour('M-5 -5 Q0 -11 5 -11 L8 -8 L5 -2 L0 1 L-3 -1 Z');
const horn = contour('M0 4 L-5 0 L-8 -14 L-6 -26 L0 -20 L4 -8 Z');
const satchel = [
  surface('M-24 -6 Q-31 -10 -40 -3 L-43 11 L-38 21 L-23 22 L-16 16 L-17 2 Z', '#ae8459'),
  surface('M-40 1 L-25 -4 L-18 2 L-21 6 L-40 9 Z M-33 9 L-27 7 L-26 14 L-32 16 Z', '#d2a16a', 1.5),
  surface(
    'M-21 -17 Q-14 -25 -6 -21 L6 -22 L17 -16 L22 -7 L16 0 L9 1 L7 6 L14 12 L11 19 L2 22 L-10 19 L-20 21 L-22 14 L-17 4 L-26 -1 Z',
    '#c28d63',
  ),
  surface(
    'M-18 -15 L-10 -20 L2 -12 L14 -9 L11 -5 L-3 -8 Z M-15 5 L11 2 L12 6 L-13 10 Z',
    '#ddaf76',
    1.4,
  ),
  surface(
    'M-18 -36 Q-24 -47 -13 -53 Q-5 -58 1 -55 Q11 -59 20 -49 Q25 -40 20 -31 L15 -25 L5 -20 L-4 -22 L-11 -26 L-16 -27 Z',
    '#e4ae88',
    2,
  ),
  surface(
    'M-20 -43 Q-24 -54 -15 -61 Q-6 -66 4 -65 L12 -61 L16 -53 Q22 -55 29 -51 L26 -48 L16 -45 L8 -47 L-1 -44 L-10 -40 Z',
    '#86715d',
    2.1,
  ),
  surface('M-15 -57 Q-27 -64 -35 -55 L-29 -55 L-32 -49 Q-17 -48 -10 -59 Z', '#91a267', 1.55),
  surface('M-11 -26 Q-5 -20 4 -22 L14 -27 L16 -23 L9 -18 L-1 -15 L-10 -18 Z', '#b85f51', 1.45),
];
const courierLeg = contour(
  'M-7 -3 L5 -5 L9 2 L5 8 L10 12 L16 13 L16 17 L10 19 L-4 16 L-6 11 L-9 7 Z',
);
const eyes = contour(
  'M-6 -40 Q-3 -44 -1 -40 L-1 -36 L-4 -35 Z M9 -42 Q13 -45 14 -41 L13 -38 L10 -37 Z',
);
const smile = contour('M3 -31 Q7 -28 10 -32');
export function drawPixelDrone(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const wave = Math.sin(time * 4.6),
    tilt = computeWeaponWindupAngle(p) * 0.17;
  c.save();
  c.translate(0, wave * r * 0.07);
  c.rotate(tilt);
  enterRelief(c, r);
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1;
    c.save();
    c.translate(side * (24 + wave * 1.6), -1 + side * wave * 2);
    c.scale(side, 1);
    c.rotate(0.55);
    ink(c, horn, '#637a89', 1.9);
    c.restore();
    c.beginPath();
    c.moveTo(side * 8, 12);
    c.bezierCurveTo(side * 32, 7, side * (28 + wave * 3), 33, side * 12, 27);
    c.quadraticCurveTo(side * 7, 22, side * 12, 18);
    c.strokeStyle = '#4f4a65';
    c.lineWidth = 4.3;
    c.stroke();
  }
  c.restore();
  drawScaledRigPart(
    c,
    'minion',
    'm:drone_prism',
    r,
    2.45,
    2.4,
    1.22,
    1.3,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, drone);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, pupil, dead ? '#8a6e91' : '#22D3EE');
  rivet(c, 2, -7, 1.5, '#38BDF8');
  c.restore();
  c.restore();
}
export function drawPeachCourier(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const step = p.actionState === 'run' ? Math.sin(time * 14) * 5 : Math.sin(time * 3) * 0.8;
  enterRelief(c, r);
  c.save();
  c.translate(-10, 18 + step);
  c.rotate(step * 0.045);
  ink(c, courierLeg, '#997957', 2);
  c.restore();
  c.translate(11, 17 - step);
  c.rotate(-step * 0.06);
  ink(c, courierLeg, '#af8861', 2);
  c.restore();
  drawScaledRigPart(
    c,
    'minion',
    'm:courier_satchel',
    r,
    2.65,
    2.8,
    1.36,
    1.55,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, satchel);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, eyes, dead ? '#ad7763' : '#503d36');
  ink(c, smile, null, 1.5, '#946452');
  c.restore();
}
