import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

const carpet = contour(
  'M-48 27 Q-38 34 -28 29 Q-11 23 5 29 Q29 37 46 21 L56 17 Q50 31 35 36 Q13 45 -8 37 Q-20 33 -29 36 Q-42 42 -51 31 Z',
);
const hem = contour('M-42 31 Q-37 35 -27 32 M-12 31 Q2 29 15 35 Q32 39 47 27');
const fabric = contour(
  'M-27 -26 Q-16 -34 -6 -31 L4 -28 Q19 -36 28 -23 L31 -16 L22 -5 L13 -1 L13 8 Q28 17 47 8 Q41 21 23 22 Q31 25 39 23 Q28 35 13 30 L5 35 L-2 29 L-15 32 L-27 26 L-35 27 Q-23 15 -24 1 L-32 -11 Z',
);
const shadow = contour(
  'M-26 -22 L-17 -27 L-11 -23 L-18 -7 L-16 6 L-26 19 L-24 2 L-29 -9 Z M1 11 Q16 12 22 18 Q32 20 39 14 Q27 28 9 21 L2 27 L-5 23 Z',
);
const sash = contour(
  'M-23 -23 L-15 -27 Q-5 -15 17 -6 L11 0 Q-12 -9 -23 -23 Z M-16 0 L10 -6 L16 -3 L11 4 L-15 9 Z',
);
const shoulder = contour('M-10 -3 Q-9 -12 0 -14 Q9 -13 13 -5 L13 0 L6 4 L-6 5 Z');
const face = contour(
  'M-13 -47 Q-12 -58 1 -59 L12 -56 L16 -50 L16 -45 L20 -41 L15 -39 L13 -33 L8 -29 L0 -31 L-5 -35 L-10 -37 Z',
);
const beard = contour(
  'M-10 -42 L-5 -40 L-1 -37 L4 -39 L9 -39 L14 -42 L15 -36 L11 -29 L10 -25 L6 -27 L3 -23 L-1 -28 L-5 -26 L-8 -32 L-11 -34 Z',
);
const crown = contour(
  'M-17 -47 Q-24 -54 -17 -64 Q-14 -73 -5 -75 L-4 -84 L2 -77 L12 -79 L10 -72 Q21 -67 19 -58 L14 -52 L7 -51 L1 -47 L-5 -49 L-11 -44 Z',
);
const weave = contour(
  'M-17 -57 Q-7 -54 12 -70 M-14 -64 Q-6 -62 4 -70 M-9 -51 Q2 -52 13 -60 M-6 -31 L-2 -29 M7 -31 L10 -34',
);
const eyes = contour('M-7 -46 L-1 -44 M7 -45 L13 -48');
const scales = contour(
  'M-27 0 Q-13 -5 -3 -2 L0 -8 L4 -4 Q16 -9 25 -8 L27 -5 L23 -3 Q12 -4 4 0 L0 3 Q-12 -1 -25 4 Z',
);
const pan = contour('M-9 0 Q0 3 9 -1 Q8 5 4 7 L-3 7 L-8 4 Z');
const cord = contour('M0 0 L-8 14 M0 0 L7 14');
const arm = contour('M-6 -4 Q-2 -7 3 -5 L6 -2 L11 -4 L15 -2 L13 3 L8 5 L1 5 L-4 2 Z');
const staff = contour('M-2 26 L-3 -31 L-6 -34 L-5 -40 L0 -44 L5 -40 L5 -34 L2 -31 L3 25 Z');
const dust = contour('M-32 24 Q-27 19 -19 19 M3 27 Q14 30 22 26 M40 17 Q46 14 48 10');

export function drawDuneSultanRig({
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
  const wave = Math.sin(time * 3.1),
    swing = computeWeaponWindupAngle(p);
  c.save();
  c.translate(0, wave * r * 0.055);
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 4)) {
    ink(c, carpet, '#9b5340', 2.5);
    ink(c, hem, null, 1.5, '#cca567');
  }
  c.restore();
  if (isRigPartEnabled(mask, 1))
    drawScaledRigPart(
      c,
      'boss',
      `boss:qasim_silk:${+isCycle2}`,
      r,
      2.8,
      2.3,
      1.32,
      1.15,
      (s, q) => {
        enterRelief(s, q);
        ink(s, fabric, '#be874c', 2.8);
        ink(s, shadow, '#91613e', 1.5);
        ink(s, sash, '#a54f3c', 1.65);
        s.save();
        s.translate(-21, -21);
        ink(s, shoulder, '#c6985c', 2);
        s.translate(41, -2);
        ink(s, shoulder, '#caa163', 2);
        s.restore();
        rivet(s, 2, 0, 3, isCycle2 ? '#dec274' : '#79938a');
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 2)) {
    ink(c, face, '#a97650', 2.3);
    ink(c, beard, '#5d4c3c', 1.55);
    ink(c, crown, '#b68651', 2.5);
    ink(c, weave, null, 1.55, '#e2be76');
    ink(c, eyes, null, deadEyes ? 1.0 : 1.7, '#3d3530');
    rivet(c, 6, -59, 2.7, '#65a89c');
  }
  if (isRigPartEnabled(mask, 0)) {
    c.save();
    c.translate(30, -39);
    c.rotate(wave * 0.12 + swing * 0.1);
    ink(c, scales, '#cba76b', 1.9);
    for (let i = 0; i < 2; i++) {
      c.save();
      c.translate(i ? 24 : -25, i ? -4 : 2);
      ink(c, cord, null, 1.25, '#605348');
      c.translate(0, 14);
      ink(c, pan, '#c49e5e', 1.6);
      c.restore();
    }
    c.restore();
  }
  if (isRigPartEnabled(mask, 3)) {
    c.save();
    c.translate(-26, -9);
    c.rotate(-0.14 + swing * 0.45);
    ink(c, staff, '#a77d52', 1.8);
    ink(c, arm, '#b78862', 1.45);
    c.restore();
  }
  if (phase >= 2 && isRigPartEnabled(mask, 5)) {
    c.translate(wave * 3, 1 + wave);
    ink(c, dust, null, 1.7, '#f0cb87');
  }
  c.restore();
  c.restore();
}
