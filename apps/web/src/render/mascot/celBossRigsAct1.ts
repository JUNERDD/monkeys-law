import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

export { drawBrigandWeldRig } from './celBossRigBrigand.js';
export { drawThornveilRig } from './celBossRigThornveil.js';

const greave = contour(
  'M-10 -11 L8 -14 L13 1 L9 11 L13 17 L11 21 L-13 21 L-16 17 L-13 8 L-14 -3 Z',
);
const greaveRidge = contour('M-10 -5 L5 -7 L8 -4 M-9 3 L7 0 M-8 13 L7 10');
const torso = contour(
  'M-35 -20 Q-29 -30 -15 -31 L12 -29 Q28 -29 36 -16 L32 0 L24 8 L20 25 L8 32 L-14 30 L-26 22 L-28 7 L-37 -2 Z',
);
const pectoral = contour(
  'M-31 -18 Q-22 -24 -7 -23 L2 -16 L-2 -3 Q-13 2 -26 -5 Z M6 -18 L25 -23 L32 -15 L27 -4 L7 -1 L3 -5 Z',
);
const skirt = contour(
  'M-23 7 L-7 10 L-9 25 L-19 25 L-26 19 Z M-5 10 L12 6 L17 20 L6 28 L-5 26 Z M15 4 L25 -1 L27 12 L20 19 Z',
);
const nicks = contour(
  'M-27 -19 L-18 -21 L-14 -18 M-12 2 L-8 1 M8 -16 L23 -20 M-19 12 L-19 17 M2 14 L8 12',
);
const pauldron = contour(
  'M-19 -5 L-17 -13 L-10 -16 L-8 -26 L-3 -18 L6 -19 L9 -26 L12 -17 Q20 -13 22 -4 L17 2 L-9 7 Z',
);
const pauldronside = contour('M-18 -4 L-8 -1 L17 -7 L19 -2 L15 4 L-9 9 L-19 5 Z');
const head = contour(
  'M-15 -42 L-13 -54 Q-5 -63 7 -60 L16 -54 L19 -43 L16 -34 L14 -25 L5 -20 L-4 -23 L-10 -30 L-17 -34 Z',
);
const helm = contour('M-18 -43 Q-18 -59 -5 -65 L4 -67 L15 -59 L19 -47 L9 -49 L2 -45 L-6 -48 Z');
const face = contour(
  'M-12 -43 L-3 -45 L2 -41 L8 -45 L16 -44 L14 -36 L10 -36 L11 -32 L4 -33 L2 -36 L-4 -34 L-8 -37 L-13 -37 Z',
);
const jaw = contour('M-11 -33 L-4 -31 L1 -33 L8 -31 L13 -34 L10 -26 L4 -23 L-3 -25 Z');
const eyes = contour('M-9 -40 L-3 -39 M7 -40 L13 -42');
const blazing = contour('M-23 -7 L-14 -5 L-17 1 L-5 5 L-8 11 L6 18 M-4 5 L4 4 L11 8');
const helmRim = contour('M-14 -49 Q-9 -60 0 -61 M4 -60 L11 -55 M5 -27 L9 -28');
const hammer = contour('M-56 -24 L-51 -29 L0 -54 L4 -48 L-47 -19 Z');
const stoneHammer = contour('M-9 -53 L-1 -64 L18 -70 L28 -64 L30 -54 L21 -45 L5 -41 L-1 -45 Z');
const hammerBand = contour('M0 -63 L6 -65 L14 -47 L8 -44 Z M16 -68 L21 -67 L27 -56 L24 -51 Z');
const brazier = contour(
  'M-55 -32 L-67 -48 L-62 -48 L-64 -60 L-55 -50 L-52 -65 Q-42 -53 -44 -44 L-39 -48 Q-36 -37 -44 -31 Z',
);
const cage = contour('M-65 -47 L-61 -39 L-42 -40 L-39 -47 L-41 -34 L-49 -28 L-58 -30 Z');
const chain = contour('M-32 -6 Q-39 -4 -44 -10 Q-51 -14 -51 -24');
const fist = contour(
  'M-17 -9 Q-15 -19 -4 -22 L7 -20 L16 -14 L19 -2 L15 10 L8 14 L-1 13 L-7 16 L-15 10 L-18 3 Z',
);
const finger = contour(
  'M-15 -3 L-13 -10 L-6 -11 L-3 -6 L-6 4 L-11 6 Z M-4 -10 L1 -14 L7 -12 L8 -5 L3 3 L-1 4 Z M8 -10 L13 -10 L16 -4 L13 3 L8 5 Z',
);
const lock = contour(
  'M-5 -14 Q-6 -23 1 -26 Q12 -26 12 -14 M-5 7 Q0 3 3 7 L2 10 L4 14 L-1 15 L0 10 Z',
);
function shoulder(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  ink(c, pauldron, '#807566', 2.8);
  ink(c, pauldronside, '#494646', 1.7);
  rivet(c, -11, 1, 1.6, '#d3aa72');
  rivet(c, 11, -3, 1.6, '#d3aa72');
  c.restore();
}

export function drawWardenCragRig({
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
  if (isRigPartEnabled(mask, 0) || isRigPartEnabled(mask, 3)) {
    enterRelief(c, r);
    if (isRigPartEnabled(mask, 0)) {
      c.save();
      c.translate(-1, Math.sin(time * 5) * 1.4);
      ink(c, brazier, phase >= 2 ? '#f0a44d' : '#bb7651', 2.1);
      c.restore();
      ink(c, cage, '#575154', 2.6);
    }
    if (isRigPartEnabled(mask, 3)) {
      c.save();
      c.rotate(strike * 0.24);
      ink(c, hammer, '#866d55', 2.3);
      ink(c, stoneHammer, '#706b63', 2.8);
      ink(c, hammerBand, '#a18a6e', 1.3);
      ink(c, chain, null, 5.3, '#312b28');
      ink(c, chain, null, 2.1, '#b39570');
      c.restore();
    }
    c.restore();
  }
  if (isRigPartEnabled(mask, 1)) {
    const stride = p.actionState === 'run' ? Math.sin(time * 9) * 4 : 0;
    enterRelief(c, r);
    c.save();
    c.translate(-15, 25 + stride);
    ink(c, greave, '#5c5851', 2.7);
    ink(c, greaveRidge, null, 1.6, '#ad9a80');
    c.translate(31, -2 * stride);
    ink(c, greave, '#67615a', 2.7);
    ink(c, greaveRidge, null, 1.6, '#ad9a80');
    c.restore();
    c.restore();
  }
  const rigid = mask & 6;
  if (rigid)
    drawScaledRigPart(
      c,
      'boss',
      `boss:crag_gate:${rigid}:${phase}:${+isCycle2}`,
      r,
      3,
      3,
      1.5,
      1.5,
      (s, q) => {
        enterRelief(s, q);
        if (isRigPartEnabled(mask, 1)) {
          ink(s, torso, '#514b46', 3.1);
          ink(s, pectoral, '#8b8170', 2);
          ink(s, skirt, '#686056', 1.75);
          ink(s, nicks, null, 1.7, '#c6b193');
          shoulder(s, -31, -17, 1);
          shoulder(s, 27, -18, 0.83);
          rivet(s, 5, 2, 2.5, isCycle2 ? '#f1c56a' : '#ad8b60');
        }
        if (isRigPartEnabled(mask, 2)) {
          ink(s, head, '#6c6254', 2.8);
          ink(s, helm, '#786f60', 2.5);
          ink(s, face, '#403b35', 1.5);
          ink(s, jaw, '#95816b', 1.5);
          ink(s, helmRim, null, 1.65, '#baa489');
        }
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 2))
    ink(c, eyes, null, deadEyes ? 1.1 : 2.3, deadEyes ? '#615446' : '#ffc669');
  if (phase >= 2 && isRigPartEnabled(mask, 5)) {
    ink(c, blazing, null, 4, '#672e24');
    ink(c, blazing, null, 1.8, '#ffb45e');
  }
  if (isRigPartEnabled(mask, 4)) {
    c.translate(35 + Math.sin(strike) * 20, 10 + Math.sin(time * 3) * 1.5);
    c.rotate(strike * 0.42);
    ink(c, fist, '#75695d', 3);
    ink(c, finger, '#9c8e79', 1.4);
    ink(c, lock, null, 2.3, '#c99c62');
  }
  c.restore();
}
