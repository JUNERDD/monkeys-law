import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

const hull = contour(
  'M-49 -3 L-44 -9 L-30 -12 L-15 -9 Q-1 -14 16 -10 L28 -7 L48 -8 L55 -15 Q52 4 42 17 L27 23 L-30 25 Q-46 23 -50 14 Z',
);
const plate = contour(
  'M-43 2 L-31 -3 L-18 0 L-18 15 L-36 17 L-43 12 Z M22 0 L42 -2 L40 7 L31 16 L19 16 Z',
);
const prow = contour('M28 3 L48 -1 L59 -6 L50 6 L60 6 L44 17 L30 18 Z');
const furnace = contour('M-14 12 Q-18 -3 -7 -9 Q6 -16 15 -7 Q21 3 14 13 L6 18 L-7 17 Z');
const vents = contour(
  'M-10 10 L-8 2 L-5 -1 L-5 10 Z M-2 11 L0 -3 L3 -4 L3 10 Z M6 9 L8 -3 L11 -1 L10 8 Z',
);
const stack = contour('M-6 8 L-8 -10 L-5 -14 L-5 -29 L0 -35 L12 -37 L14 -32 L6 -28 L4 -11 L7 5 Z');
const seam = contour('M-4 -26 L4 -26 M-5 -12 L4 -12 M-4 0 L5 -2');
const smoke = contour('M-3 3 Q-7 -5 -1 -12 Q5 -16 4 -22 Q13 -20 7 -10 L13 -13 Q13 -7 5 -3 L3 3 Z');
const captain = contour(
  'M-31 -7 L-33 -19 Q-31 -28 -23 -29 L-12 -34 L9 -32 Q24 -31 29 -17 L25 -9 L17 -4 L8 1 L-4 -1 L-6 5 L-19 -1 Z',
);
const leather = contour(
  'M-28 -22 Q-20 -29 -11 -25 L-9 -18 L-18 -12 L-28 -14 Z M11 -21 Q19 -28 25 -18 L27 -11 L18 -8 L12 -12 Z',
);
const jaw = contour(
  'M-16 -43 L-23 -49 L-23 -53 L-13 -50 Q-6 -58 7 -57 L13 -51 L24 -53 L21 -45 L16 -41 L16 -34 L11 -28 L0 -26 L-8 -29 L-10 -37 Z',
);
const helm = contour(
  'M-17 -46 Q-17 -61 -5 -65 Q9 -69 17 -56 L19 -50 L13 -47 L3 -49 L-6 -46 L-14 -41 Z',
);
const visor = contour('M-11 -46 L0 -50 L13 -50 L18 -47 L15 -42 L8 -40 L2 -42 L-5 -38 L-10 -40 Z');
const eyes = contour('M-7 -43 L-1 -45 M6 -46 L13 -46');
const mouth = contour('M-7 -36 Q2 -32 11 -38 M-4 -34 L-3 -37 M7 -35 L8 -39');
const boom = contour('M-39 0 L-43 -9 L-30 -28 L-5 -50 L1 -47 L-20 -21 L-30 -3 Z');
const hook = contour('M-1 -4 L1 9 Q3 13 6 9 L6 6 Q12 12 6 16 Q-3 20 -4 10 L-4 -4 Z');
const claw = contour(
  'M-15 -9 Q-10 -16 -1 -14 L8 -8 L19 -10 L29 -17 L24 -6 L16 0 L8 1 L9 5 L18 5 L27 0 Q23 10 14 14 L3 12 L-2 8 L-12 10 L-17 4 Z',
);
const bolt = contour('M-9 -5 L-3 -8 L3 -5 L3 2 L-3 5 L-9 2 Z');
const smokeSway = contour('M-5 1 Q-3 -5 2 -8');

export function drawBrigandWeldRig({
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
    spin = time * (p.actionState === 'run' ? 6 : 1.1);
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 0)) {
    for (let i = 0; i < 2; i++) {
      c.save();
      c.translate(i ? 18 : -25, i ? -15 : -27);
      c.rotate(i ? 0.12 : -0.1);
      ink(c, stack, '#655b51', 2.45);
      ink(c, seam, null, 2, '#b78c55');
      c.translate(10, -35);
      c.rotate(Math.sin(time * 3 + i) * 0.17);
      c.scale(0.6, 0.6);
      ink(c, smoke, '#73756b');
      ink(c, smokeSway, null, 1.8, '#a2a493');
      c.restore();
    }
  }
  if (isRigPartEnabled(mask, 3)) {
    ink(c, boom, '#796759', 2.45);
    c.save();
    c.translate(-2, -48);
    c.rotate(Math.sin(time * 3 + swing) * 0.09 + swing * 0.18);
    ink(c, hook, '#a69476', 1.85);
    c.restore();
  }
  if (isRigPartEnabled(mask, 1)) {
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(-30 + i * 30, 23);
      rivet(c, 0, 0, 10.5, '#4d4943');
      c.rotate(spin + i * 0.6);
      rivet(c, 0, 0, 6, '#8c7557');
      rivet(c, 2.6, 0, 1.4, '#c09d69');
      c.restore();
    }
  }
  c.restore();
  const rigid = mask & 6;
  if (rigid)
    drawScaledRigPart(
      c,
      'boss',
      `boss:weld_barge:${rigid}:${phase}:${+isCycle2}`,
      r,
      3.1,
      2.7,
      1.55,
      1.55,
      (s, q) => {
        enterRelief(s, q);
        if (isRigPartEnabled(mask, 2)) {
          ink(s, captain, '#69624b', 2.8);
          ink(s, leather, '#8c7656', 1.8);
          ink(s, jaw, '#789064', 2.5);
          ink(s, helm, '#776d57', 2.6);
          ink(s, visor, '#484b41', 1.7);
          ink(s, mouth, null, 1.6, '#454836');
        }
        if (isRigPartEnabled(mask, 1)) {
          ink(s, hull, '#716454', 2.9);
          ink(s, plate, '#967955', 1.7);
          ink(s, prow, isCycle2 ? '#c89a58' : '#a88a60', 1.9);
          ink(s, furnace, '#473d34', 2.2);
          rivet(s, -32, 7, 1.8, '#c8a373');
          rivet(s, 28, 6, 1.9, '#c8a373');
        }
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 2))
    ink(c, eyes, null, deadEyes ? 1.1 : 2.2, deadEyes ? '#695d49' : '#eeb76b');
  if (isRigPartEnabled(mask, 1)) {
    c.save();
    c.scale(1, 0.95 + Math.sin(time * 6) * 0.05);
    ink(c, vents, phase >= 2 && isRigPartEnabled(mask, 5) ? '#ffd275' : '#ce804a');
    c.restore();
  }
  if (isRigPartEnabled(mask, 4)) {
    c.translate(33, -12);
    c.rotate(-0.25 + swing * 0.66);
    ink(c, claw, '#8d7a5f', 2.6);
    ink(c, bolt, '#a9a087', 1.3);
  }
  c.restore();
}
