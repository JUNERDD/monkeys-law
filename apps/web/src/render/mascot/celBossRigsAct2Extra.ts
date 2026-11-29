import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink } from './celRigRelief.js';

export { drawDuneSultanRig } from './celBossRigDuneSultan.js';

const shoulder = contour(
  'M-8 0 L-24 -3 L-32 -19 L-28 -17 L-34 -40 L-24 -32 L-24 -51 L-11 -36 L-7 -62 L2 -39 L12 -50 L10 -22 L17 -29 L12 -9 Z',
);
const glints = contour('M-26 -32 L-19 -23 L-15 -10 M-7 -53 L-2 -35 L-5 -17 M8 -44 L5 -25');
const thigh = contour(
  'M-13 -4 L6 -8 L14 -1 L12 10 L6 17 L11 21 L11 24 L-13 25 L-16 20 L-12 11 L-16 5 Z',
);
const body = contour(
  'M-44 -19 L-31 -31 L-13 -28 L-4 -34 L15 -30 L31 -29 L44 -17 L39 -4 L28 4 L22 18 L16 29 L2 34 L-16 28 L-25 14 L-32 6 L-42 1 Z',
);
const chest = contour(
  'M-39 -16 L-26 -24 L-7 -21 L-1 -14 L-6 -5 L-19 -1 L-28 -5 Z M4 -18 L24 -23 L35 -18 L29 -8 L10 -4 L4 -6 Z',
);
const abdomen = contour(
  'M-14 2 L-2 -2 L5 0 L1 7 L-9 11 L-14 9 Z M6 2 L23 -3 L18 7 L6 12 L3 10 Z M-10 14 L1 10 L5 13 L0 22 L-6 23 Z M8 16 L18 11 L13 20 L3 26 Z',
);
const chestFractures = contour(
  'M-36 -14 L-27 -19 L-18 -17 M9 -17 L23 -20 M-24 3 L-18 8 L-18 15 M8 22 L4 28',
);
const face = contour(
  'M-19 -59 L-22 -74 L-12 -65 L-9 -79 L-2 -67 L5 -84 L10 -67 L19 -76 L18 -59 L24 -64 L19 -47 L14 -40 L16 -32 L7 -22 L1 -18 L-2 -27 L-8 -22 L-12 -30 L-17 -28 L-17 -40 L-21 -45 Z',
);
const brow = contour(
  'M-15 -52 L-12 -57 L-2 -53 L2 -49 L6 -54 L16 -56 L14 -49 L8 -46 L5 -41 L-2 -42 L-3 -48 L-9 -46 Z',
);
const beard = contour(
  'M-16 -43 L-7 -44 L-2 -41 L5 -40 L10 -44 L17 -43 L13 -36 L9 -37 L7 -29 L3 -33 L0 -24 L-5 -35 L-9 -31 L-10 -38 L-15 -33 Z',
);
const veil = contour(
  'M-17 -61 L-12 -59 L-7 -65 M0 -61 L4 -72 M8 -60 L14 -65 M-10 -39 L-6 -36 M9 -39 L6 -35',
);
const eyes = contour('M-12 -51 L-5 -49 M7 -49 L14 -52');
const fist = contour(
  'M-17 -11 L-13 -20 L-8 -18 L-7 -28 L0 -21 L6 -25 L10 -17 L17 -15 L20 -7 L16 -1 L18 4 L12 10 L5 14 L-2 15 L-8 12 L-13 13 L-19 7 L-20 -2 Z',
);
const knuckles = contour(
  'M-16 0 L-12 -7 L-8 -5 L-10 5 Z M-8 -6 L-3 -11 L2 -9 L0 2 L-4 6 Z M2 -10 L8 -12 L11 -7 L7 2 L2 3 Z M11 -6 L16 -8 L17 -4 L13 4 L9 6 Z',
);
const floe = contour('M-4 6 L-7 0 L-4 -8 L-1 -14 L2 -4 L5 -7 L4 3 L0 7 Z');
const exposure = contour('M-26 -8 L-17 -9 L-12 -4 L-7 -5 M14 -7 L20 -12 L26 -11');

function crystalFist(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  angle: number,
): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale, scale);
  ink(c, fist, '#4087ae', 2.8);
  ink(c, knuckles, '#99dae8', 1.1);
  c.restore();
}

export function drawCryovexRig({
  ctx: c,
  p,
  r,
  time,
  phase,
  partMask: mask,
  isCycle2,
  deadEyes,
  maxSpriteScale,
}: BossRigDrawParams): void {
  const strike = computeWeaponWindupAngle(p);
  const rigid = mask & 7;
  if (rigid) {
    drawScaledRigPart(
      c,
      'boss',
      `boss:cryo_glacier:${phase}:${rigid}:${+isCycle2}`,
      r,
      3.0,
      3.1,
      1.5,
      1.78,
      (s, q) => {
        enterRelief(s, q);
        if (isRigPartEnabled(mask, 2)) {
          s.save();
          s.translate(-18, -8);
          s.rotate(-0.18);
          ink(s, shoulder, '#5bb1ce', 2.8);
          ink(s, glints, null, 1.7, '#d5f4ee');
          s.restore();
          s.save();
          s.translate(24, -10);
          s.scale(-0.75, 0.77);
          ink(s, shoulder, '#4385a4', 2.8);
          ink(s, glints, null, 1.5, '#bde8ed');
          s.restore();
        }
        if (isRigPartEnabled(mask, 0)) {
          s.save();
          s.translate(-15, 18);
          ink(s, thigh, '#3a7898', 2.5);
          s.translate(33, 0);
          ink(s, thigh, '#5a9fb8', 2.5);
          s.restore();
          ink(s, body, '#4a8ea9', 3);
          ink(s, chest, phase === 2 ? '#62c3de' : '#8bcddc', 1.9);
          ink(s, abdomen, '#a2dfdf', 1.2);
          ink(s, chestFractures, null, 1.8, '#d9f5eb');
          if (phase === 2 || isCycle2)
            ink(s, exposure, null, 2.4, isCycle2 ? '#f5d991' : '#e5fffc');
        }
        if (isRigPartEnabled(mask, 1)) {
          ink(s, face, '#77bacc', 2.6);
          ink(s, beard, '#c1e6df', 1.5);
          ink(s, brow, '#347089', 1.7);
          ink(s, veil, null, 1.6, '#d6f3e7');
        }
        s.restore();
      },
      maxSpriteScale,
    );
  }
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 1))
    ink(c, eyes, null, deadEyes ? 1.2 : 2.5, deadEyes ? '#324b55' : '#ecfff3');
  const lift = Math.sin(time * 4.5) * 4;
  if (isRigPartEnabled(mask, 3)) crystalFist(c, -40, 12 - lift * 0.46, 0.75, 0.32 - strike * 0.23);
  if (isRigPartEnabled(mask, 4))
    crystalFist(c, 43 + Math.sin(strike) * 17, 13 + lift, 1.05, -0.16 + strike * 0.65);
  if (phase >= 2 && isRigPartEnabled(mask, 5)) {
    for (let i = 0; i < 4; i++) {
      const f = (time * 0.67 + i * 0.27) % 1;
      c.save();
      c.translate((i % 2 ? -1 : 1) * (36 + f * 11), 11 - f * 38 + i * 2);
      c.rotate((i % 2 ? -1 : 1) * (0.36 + f));
      c.scale(0.45 + i * 0.06, 0.45 + i * 0.06);
      ink(c, floe, '#a9ebeb', 1.8);
      c.restore();
    }
  }
  c.restore();
}
