import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

const vestment = contour(
  'M-25 -30 Q-15 -37 -2 -31 L8 -35 L24 -30 L31 -17 L23 -9 L17 -7 Q15 2 23 16 L28 25 L14 23 L8 30 L-2 26 L-16 29 L-18 23 L-31 26 Q-22 8 -23 -5 L-35 -12 Z',
);
const stole = contour(
  'M-20 -29 L-11 -31 L-3 -19 L3 -16 L8 -27 L17 -30 L14 -19 L4 -5 L9 15 L5 22 L0 17 L-4 22 L-7 16 L-5 -3 L-16 -17 Z',
);
const pleat = contour('M-23 -20 L-16 -9 L-19 5 M18 -20 L13 -14 M-12 10 L-17 20 M8 0 Q13 4 15 12');
const lectern = contour(
  'M-31 9 L-26 6 L-12 11 L1 10 L13 5 L32 5 L35 12 L27 16 L23 24 L22 36 L15 42 L6 41 L2 46 L-3 42 L-14 43 L-22 38 L-24 25 L-29 19 Z',
);
const ribs = contour(
  'M-23 17 Q-12 17 -5 24 L-4 29 Q-13 24 -20 25 Z M8 22 Q15 15 25 14 L21 22 Q14 22 9 27 Z M-17 28 L-5 32 L-4 36 L-13 34 Z M7 31 L17 26 L16 32 L8 36 Z',
);
const book = contour('M-32 6 Q-19 0 -6 6 L-1 9 Q9 1 24 -2 L32 3 L27 9 Q12 9 0 17 Q-13 10 -28 12 Z');
const text = contour('M-25 6 Q-17 4 -8 8 M5 9 Q12 5 23 3');
const skull = contour(
  'M-17 -47 Q-18 -60 -7 -64 Q4 -68 13 -62 L19 -55 L20 -48 L17 -44 L17 -39 L12 -37 L10 -29 L6 -25 L0 -28 L-5 -28 L-11 -35 L-12 -40 L-17 -41 Z',
);
const hollow = contour(
  'M-13 -48 Q-9 -52 -1 -47 L-3 -42 L-8 -40 L-12 -43 Z M5 -46 Q10 -52 16 -50 L15 -45 L10 -41 L6 -42 Z M0 -42 L3 -39 L4 -36 L-1 -36 Z',
);
const teeth = contour('M-7 -36 Q1 -32 11 -37 M-5 -35 L-4 -32 M0 -34 L1 -31 M5 -34 L6 -31');
const mitre = contour(
  'M-17 -55 L-23 -64 L-17 -62 L-16 -76 L-10 -70 L-4 -80 L0 -87 L7 -76 L13 -71 L17 -80 L18 -65 L24 -70 L19 -55 L11 -59 L1 -57 L-8 -59 Z',
);
const braid = contour('M-15 -65 L-8 -61 L0 -66 L8 -62 L15 -68 M0 -79 L3 -70 M-8 -31 L-5 -30');
const decree = contour(
  'M-6 2 Q-11 -6 -7 -18 L-5 -29 L-8 -34 L-4 -37 L5 -36 L9 -32 L6 -28 Q9 -19 5 -10 Q2 -3 5 1 Z',
);
const script = contour('M-4 -30 L5 -29 M-5 -25 L4 -24 M-4 -20 L2 -18');
const scythe = contour(
  'M-3 32 L-4 -30 L-1 -42 L-10 -45 L-19 -43 Q-26 -42 -33 -31 Q-32 -45 -21 -52 Q-7 -60 6 -51 L15 -54 L13 -48 L4 -43 L2 31 Z',
);
const greenFlame = contour(
  'M-31 -35 Q-27 -49 -17 -51 L-19 -58 Q-14 -56 -12 -51 L-6 -52 L-4 -60 Q0 -58 1 -52 L7 -50 Q-2 -51 -11 -48 Q-23 -47 -31 -35 Z',
);
const hand = contour(
  'M-7 -3 L-2 -7 L1 -5 L-1 -1 L4 -4 L6 -2 L3 2 L8 0 L10 2 L6 6 L0 8 L-4 6 L-8 2 Z',
);
const bell = contour('M-6 3 L-3 -4 L-3 -8 L1 -10 L5 -7 L6 -2 L9 3 L9 5 L-7 6 Z');
export function drawArchAuditorRig({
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
  const swing = computeWeaponWindupAngle(p),
    wave = Math.sin(time * 3.2);
  c.save();
  c.translate(0, wave * r * 0.06);
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 0)) {
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      c.save();
      c.translate(side * (17 + (i % 2) * 3), -19 + (i % 2) * 9);
      c.rotate(side * (0.55 + (i % 2) * 0.47) + Math.sin(time * 3.4 + i) * 0.07);
      ink(c, decree, '#c5af89', 2);
      ink(c, script, null, 1.1, '#806f5e');
      rivet(c, 0, -27, 1.5, '#a85a4c');
      c.restore();
    }
  }
  c.restore();
  if (isRigPartEnabled(mask, 1))
    drawScaledRigPart(
      c,
      'boss',
      `boss:auditor_ossuary:${phase}`,
      r,
      2.6,
      2.6,
      1.3,
      1.35,
      (s, q) => {
        enterRelief(s, q);
        ink(s, vestment, '#5b4a70', 2.9);
        ink(s, stole, '#aa9368', 1.8);
        ink(s, pleat, null, 1.5, '#958097');
        ink(s, lectern, '#9a8973', 2.5);
        ink(s, ribs, '#d1bfa0', 1.4);
        ink(s, book, '#d9c59a', 2.2);
        ink(s, text, null, 1.2, '#84715c');
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 2)) {
    ink(c, skull, '#d7c8a9', 2.6);
    ink(c, hollow, '#3e3c39', 1.25);
    ink(c, teeth, null, 1.3, '#6f6255');
    ink(c, mitre, '#5b506d', 2.45);
    ink(c, braid, null, 1.65, '#c3a770');
    rivet(c, 1, -67, 2.2, isCycle2 ? '#99c9d4' : '#afd578');
    if (!deadEyes) {
      rivet(c, 11, -46, 1.65, isCycle2 ? '#acdbe5' : '#c4ef83');
      rivet(c, -8, -46, 1.25, '#b4bb7c');
    }
  }
  if (isRigPartEnabled(mask, 3)) {
    c.save();
    c.translate(-27, -7);
    c.rotate(wave * 0.13);
    ink(c, bell, '#a58b5d', 1.85);
    c.restore();
  }
  if (isRigPartEnabled(mask, 4)) {
    c.save();
    c.translate(32, -5);
    c.rotate(0.24 + swing * 0.55);
    ink(c, scythe, '#a59c80', 2.5);
    ink(c, greenFlame, isCycle2 ? '#8ec9d2' : '#acce71', 1.4);
    ink(c, hand, '#bdaa90', 1.6);
    c.restore();
  }
  if (phase >= 2 && isRigPartEnabled(mask, 5)) {
    c.save();
    c.translate(-36, -6 + wave * 3);
    c.rotate(-0.55);
    ink(c, hand, '#cec0a1', 1.8);
    c.translate(13, 12);
    c.rotate(0.4);
    ink(c, hand, '#ad9c84', 1.6);
    c.restore();
  }
  c.restore();
  c.restore();
}
