import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

const veil = contour(
  'M-18 -33 L-28 -37 Q-36 -29 -31 -18 Q-37 -9 -44 -12 L-37 -2 L-42 3 Q-29 4 -22 0 Q-24 20 -37 36 L-24 32 L-19 38 L-10 30 L5 36 L11 26 L24 33 L22 25 L34 28 Q23 10 24 -7 L33 -13 L28 -27 L14 -33 Z',
);
const cuirass = contour(
  'M-26 -23 Q-15 -33 -4 -28 L2 -24 L9 -30 L21 -28 L30 -15 L24 -6 L14 -1 L12 11 L4 25 L-7 22 L-17 13 L-20 2 L-28 -5 Z',
);
const lamella = contour(
  'M-22 -19 Q-13 -24 -5 -19 L1 -13 L-7 -7 L-17 -10 Z M7 -17 L21 -23 L25 -18 L19 -11 L9 -7 L5 -10 Z M-12 6 L-2 9 L5 6 L8 9 L0 19 L-7 16 Z',
);
const trims = contour('M-17 -21 L-7 -18 M11 -16 L20 -20 M-12 11 L-5 16 M-23 20 L-28 29');
const face = contour(
  'M-16 -47 Q-15 -60 -3 -62 L9 -60 L18 -54 L19 -48 L16 -39 L11 -33 L5 -29 L-2 -31 L-8 -37 L-14 -39 Z',
);
const shade = contour('M-14 -49 L-9 -56 L0 -54 L3 -48 L-1 -42 L1 -35 L-7 -39 L-12 -41 Z');
const crown = contour(
  'M-17 -51 Q-20 -58 -25 -62 Q-16 -62 -13 -58 Q-19 -70 -13 -77 Q-14 -68 -7 -67 Q-5 -72 -3 -78 L-1 -88 Q7 -82 5 -73 L9 -69 Q16 -73 15 -83 Q23 -75 16 -64 L23 -66 L20 -56 L13 -55 L6 -59 L0 -55 L-6 -58 Z',
);
const gild = contour('M-13 -70 Q-12 -62 -6 -61 M0 -80 Q3 -75 1 -70 M8 -63 Q14 -66 16 -71');
const eyes = contour('M-11 -48 L-2 -45 M6 -46 L15 -50');
const crescent = contour('M-17 -3 Q-13 -19 1 -21 Q15 -22 21 -9 Q11 -17 2 -15 Q-11 -12 -17 -3 Z');
const bracer = contour(
  'M-15 -8 L-10 -15 L-2 -15 L4 -9 L3 -3 L9 -6 L12 -5 L7 1 L13 0 L14 3 L8 6 L13 5 L11 9 L3 12 L-3 10 L-9 13 L-14 7 Z',
);
const cuff = contour('M-14 -8 L-8 -12 L-2 -10 L0 -5 L-9 0 L-14 -2 Z');
const instrument = contour(
  'M-9 4 Q-15 -3 -12 -13 Q-8 -19 0 -18 L0 -15 Q-9 -12 -8 -5 L-5 -2 Z M8 -17 Q15 -14 15 -7 L13 -3 L11 -5 Q13 -11 7 -13 Z',
);
const gem = contour('M-7 -4 L0 -11 L8 -4 L7 3 L1 9 L-6 4 Z');
const gemRay = contour('M-4 -4 L0 -8 L2 -6 M4 1 L1 5');
export function drawArchonNullRig({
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
  const drift = Math.sin(time * 3),
    swing = computeWeaponWindupAngle(p);
  c.save();
  c.translate(0, drift * r * 0.08);
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 0)) {
    ink(c, veil, isCycle2 ? '#c4b99b' : '#443b58', 2.6);
  }
  if (phase >= 3 && isRigPartEnabled(mask, 6)) {
    c.save();
    c.translate(1, -52);
    c.rotate(drift * 0.12 - 0.38);
    ink(c, crescent, isCycle2 ? '#f0d092' : '#9278a7', 2.1);
    c.restore();
  }
  c.restore();
  if (isRigPartEnabled(mask, 2))
    drawScaledRigPart(
      c,
      'boss',
      `boss:null_plate:${phase}:${+isCycle2}`,
      r,
      2.8,
      2.6,
      1.4,
      1.3,
      (s, q) => {
        enterRelief(s, q);
        ink(s, cuirass, isCycle2 ? '#b79e79' : '#554562', 2.9);
        ink(s, lamella, isCycle2 ? '#d3be96' : '#78627e', 1.8);
        ink(s, trims, null, 1.85, '#c6ae74');
        ink(s, gem, '#403848', 2);
        ink(s, gemRay, null, 1.5, '#e5c481');
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 3)) {
    ink(c, face, '#51445b', 2.5);
    ink(c, shade, '#383040', 1.4);
    ink(c, crown, '#aa8856', 2.4);
    ink(c, gild, null, 1.7, '#e4c289');
    ink(c, eyes, null, deadEyes ? 1.15 : 2.4, deadEyes ? '#776976' : '#e1a9dd');
  }
  if (isRigPartEnabled(mask, 1)) {
    c.save();
    c.translate(5, -3);
    c.rotate(drift * 0.2);
    ink(c, instrument, null, 2.4, '#bca06d');
    c.restore();
  }
  for (let i = 0; i < 2; i++) {
    if (!isRigPartEnabled(mask, i + 4)) continue;
    const side = i ? 1 : -1;
    c.save();
    c.translate(side * (28 + i * 4), 1 + side * drift * 4);
    c.scale(side, 1);
    c.rotate(-0.1 + swing * (i ? 0.6 : 0.22));
    ink(c, bracer, isCycle2 ? '#b3a698' : '#675772', 2.4);
    ink(c, cuff, '#ab8c5b', 1.6);
    rivet(c, -8, -7, 2.0, '#bb9abf');
    c.restore();
  }
  c.restore();
  c.restore();
}
