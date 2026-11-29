import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

const punt = contour(
  'M-62 8 Q-54 17 -27 20 Q12 28 41 15 Q50 12 58 1 L54 14 Q28 40 -18 33 Q-50 28 -62 15 Z',
);
const gunwale = contour('M-55 16 Q-32 27 -7 28 Q29 31 49 16');
const robe = contour(
  'M-15 -25 Q-11 -32 -2 -31 L10 -28 L19 -20 L17 -10 L6 -4 L6 4 Q15 13 31 17 L39 21 L28 26 Q8 28 -5 17 Q-17 24 -35 20 Q-29 11 -22 9 L-18 -3 L-21 -15 Z',
);
const fold = contour(
  'M-16 -18 L-10 -25 L-5 -23 Q-12 -9 -8 -2 L-16 12 L-24 14 L-18 -1 Z M3 4 Q13 12 27 17 L33 21 Q15 23 1 13 Z',
);
const sash = contour(
  'M-13 -5 L3 -11 L9 -12 L10 -7 L3 -5 L-10 0 Z M0 -4 Q19 -5 29 -13 Q20 -1 6 2 Z',
);
const face = contour(
  'M-13 -44 Q-13 -55 -3 -56 L7 -55 Q17 -52 15 -44 L19 -41 L15 -39 L13 -36 Q9 -29 4 -29 L-2 -33 L-7 -34 L-12 -39 Z',
);
const fringe = contour(
  'M-17 -42 Q-22 -53 -12 -59 Q-15 -67 -7 -72 Q5 -78 12 -68 Q16 -62 12 -58 Q20 -53 16 -44 L11 -49 L9 -44 L5 -48 L-1 -42 L-3 -48 L-8 -40 L-7 -34 L-12 -36 L-14 -29 Z',
);
const pin = contour('M-19 -59 L17 -66 M-13 -56 L7 -63 M-5 -67 Q0 -73 5 -67');
const eye = contour('M2 -44 Q5 -45 7 -43 M10 -44 L14 -45');
const veil = contour('M-5 -37 Q6 -34 15 -40 L14 -31 L5 -24 L-3 -29 Z');
const sleeve = contour(
  'M-5 -4 Q6 -11 15 -3 Q23 5 31 -1 Q38 -7 40 -17 Q44 -2 37 6 L39 7 Q32 17 21 14 L17 18 Q8 15 3 7 L-5 6 Z',
);
const cuff = contour('M25 6 Q35 5 39 -5 M7 3 Q13 4 18 10');
const lamp = contour('M-4 -8 L5 -8 Q10 -6 10 1 Q10 8 3 10 L-4 9 Q-10 7 -10 0 Q-9 -7 -4 -8 Z');
const ribs = contour('M-4 -7 Q-7 0 -4 7 M3 -7 Q7 -2 5 7 M-5 -9 L5 -9 M-3 10 L4 10 M1 11 L2 16');
const flute = contour('M-14 0 L37 -5 L39 -2 L-14 4 Z');
function lantern(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  angle: number,
  bright: boolean,
): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  ink(c, cord, null, 1.3, '#575440');
  c.scale(s, s);
  ink(c, lamp, bright ? '#e28d64' : '#ca7453', 2);
  ink(c, ribs, null, 1.2, '#784d3c');
  rivet(c, 2, 0, 1.25, '#ffd491');
  c.restore();
}
const cord = contour('M0 -8 L-1 -16');

export function drawMirageSirenRig({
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
  const wave = Math.sin(time * 4.2),
    swing = computeWeaponWindupAngle(p);
  c.save();
  c.translate(0, Math.sin(time * 3) * r * 0.055);
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 0)) {
    lantern(c, -38 + wave * 3, -35, 0.8, wave * 0.09, isCycle2);
    lantern(c, 35 - wave * 2, -45, 0.91, -wave * 0.07, isCycle2);
    if (phase >= 2) lantern(c, -51, -12 + wave * 4, 0.56, 0.18, isCycle2);
  }
  const echoWings = phase >= 2 && isRigPartEnabled(mask, 5);
  if (isRigPartEnabled(mask, 3) || echoWings) {
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      c.save();
      c.translate(side * 13, -18);
      c.scale(side, 1);
      c.rotate((phase >= 2 ? -0.42 : 0.14) + wave * 0.12 + swing * 0.16);
      if (isRigPartEnabled(mask, 3)) {
        ink(c, sleeve, '#509e93', 2.4);
        ink(c, cuff, null, 1.55, '#b0c4a3');
      }
      if (echoWings) {
        c.translate(2, -5);
        c.scale(0.86, 0.57);
        ink(c, sleeve, '#8bc0ae', 1.8);
      }
      c.restore();
    }
  }
  c.restore();
  if (isRigPartEnabled(mask, 1))
    drawScaledRigPart(
      c,
      'boss',
      `boss:sheng_boat:${+isCycle2}`,
      r,
      2.8,
      2.1,
      1.4,
      1.03,
      (s, q) => {
        enterRelief(s, q);
        ink(s, punt, '#4c7963', 2.8);
        ink(s, gunwale, null, 1.8, '#b4a36a');
        ink(s, robe, '#34776d', 2.6);
        ink(s, fold, '#275952', 1.3);
        ink(s, sash, isCycle2 ? '#e4bb6b' : '#c6a46a', 1.2);
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 2)) {
    ink(c, face, '#d9ac85', 2.2);
    ink(c, fringe, '#343f40', 2.2);
    ink(c, pin, null, 1.8, '#b59a64');
    rivet(c, 0, -65, 2.5, '#70aa9c');
    ink(c, veil, '#70a99b', 1.35);
    ink(c, eye, null, deadEyes ? 1.1 : 1.65, '#574a44');
  }
  if (isRigPartEnabled(mask, 4)) {
    c.translate(4, -32);
    c.rotate(-0.36 + swing * 0.28);
    ink(c, flute, '#8eaf7b', 1.65);
    for (let i = 0; i < 4; i++) rivet(c, 8 + i * 5, -0.8 - i * 0.34, 0.68, '#405645');
    rivet(c, -2, 2, 2.8, '#c69c79');
    rivet(c, 17, 0, 2.7, '#d2ac84');
  }
  c.restore();
  c.restore();
}
