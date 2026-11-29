import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  sampleSecondaryLag,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

const cape = contour(
  'M-17 -29 L-12 -20 Q-19 -3 -26 10 Q-33 17 -31 29 L-38 25 L-41 32 Q-44 18 -37 9 L-43 12 Q-47 1 -37 -6 Q-27 -15 -29 -25 Z',
);
const capeLining = contour('M-28 -17 Q-27 -5 -36 4 L-32 1 Q-39 13 -38 18');
const coat = contour(
  'M-22 -24 Q-15 -32 -2 -30 L8 -31 L23 -22 L28 -9 L21 0 L15 4 L15 15 L25 36 L18 34 L14 43 L5 32 L2 26 L-7 42 L-12 35 L-22 39 L-17 18 L-21 9 L-19 3 L-28 -7 Z',
);
const plate = contour(
  'M-22 -19 Q-13 -28 -6 -23 L0 -17 L4 -14 L10 -22 Q18 -27 23 -17 L18 -9 L8 -4 L1 0 L-7 -6 L-16 -8 Z',
);
const belts = contour(
  'M-16 1 L7 -4 L17 -3 L17 1 L-12 8 Z M-10 14 L-15 29 M6 11 L14 28 M-16 -21 L-7 -16 M12 -16 L20 -20',
);
const boot = contour('M-8 -3 L5 -6 L9 0 L6 11 L12 15 L12 18 L-9 18 L-10 14 L-7 9 Z');
const head = contour(
  'M-16 -46 Q-17 -58 -6 -63 Q8 -68 17 -56 L18 -52 L16 -41 L12 -34 L6 -29 L0 -32 L-7 -34 L-11 -40 L-15 -40 Z',
);
const ridge = contour('M-12 -46 L-6 -54 L3 -56 L7 -54 L4 -47 L3 -38 L-2 -33 L-6 -36 L-6 -43 Z');
const crown = contour(
  'M-16 -51 L-23 -59 L-18 -59 L-21 -68 L-11 -62 L-9 -70 L-5 -67 L0 -79 L4 -70 L10 -77 L10 -66 L19 -72 L15 -64 L23 -66 L18 -55 L10 -57 L5 -53 L-1 -57 L-8 -54 Z',
);
const gilt = contour('M-15 -61 L-9 -59 M0 -67 L1 -72 M7 -60 L13 -64');
const blindfold = contour('M-12 -48 L-1 -47 L13 -51 L17 -49 L15 -44 L6 -41 L0 -42 L-9 -41 Z');
const eyes = contour('M-9 -46 L-2 -44 M6 -45 L13 -48');
const scarf = contour(
  'M-15 -34 Q-29 -45 -39 -37 Q-46 -33 -55 -38 Q-52 -28 -41 -28 Q-44 -23 -47 -22 Q-36 -20 -29 -26 Q-21 -23 -11 -25 L2 -22 L15 -30 L15 -37 L2 -32 Z',
);
const scarfHem = contour('M-45 -31 Q-34 -36 -30 -32 M-11 -29 L-1 -26 L7 -29');
const sword = contour(
  'M-21 4 L-10 1 L-12 -6 L-8 -8 L-3 -3 L4 -6 L42 -15 L61 -21 L56 -13 L43 -4 L5 6 L-2 6 L-2 13 L-7 15 L-9 8 L-18 11 Z',
);
const fuller = contour('M2 1 L32 -8 L50 -14 L42 -7 L7 3 Z');
const gauntlet = contour('M-10 3 L-7 -2 L-2 -4 L1 -1 L5 -2 L8 1 L5 4 L8 6 L3 10 L-3 10 L-9 7 Z');
const blade = contour('M-2 3 L-3 -6 L0 -19 L3 -24 L5 -16 L2 -3 Z');
const chain = contour('M-15 -28 Q-35 -37 -37 -22 Q-40 -6 -27 0 M-33 0 Q-49 3 -45 -12');
const thumb = contour('M-8 -4 L-4 -7 L2 -6 L6 -2 L4 1 L7 3 L3 7 L-4 6 L-9 1 Z');

export function drawJusticiarVowRig({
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
  const stride = Math.sin(time * 4),
    lag = sampleSecondaryLag(p.id, -p.vx * 0.002 + stride * 0.25, 22, 0.74),
    swing = computeWeaponWindupAngle(p);
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 0)) {
    ink(c, chain, null, 3.7, '#433b35');
    ink(c, chain, null, 1.85, '#ba9764');
  }
  if (phase >= 2 && isRigPartEnabled(mask, 5)) {
    for (let i = 0; i < 6; i++) {
      c.save();
      c.translate(-22 - (i % 3) * 8, -30 + Math.floor(i / 3) * 19 + (i % 2) * 4);
      c.rotate(-0.63 - i * 0.1 + stride * 0.065);
      c.scale(0.58 + i * 0.04, 0.65);
      ink(c, blade, '#b69b65', 1.7);
      c.restore();
    }
  }
  if (isRigPartEnabled(mask, 1)) {
    c.save();
    c.rotate(lag * 0.12);
    ink(c, cape, '#bbac90', 2.5);
    ink(c, capeLining, null, 1.5, '#86715e');
    c.restore();
  }
  c.restore();
  if (isRigPartEnabled(mask, 2))
    drawScaledRigPart(
      c,
      'boss',
      `boss:vow_decree:${+isCycle2}`,
      r,
      2.5,
      2.8,
      1.25,
      1.45,
      (s, q) => {
        enterRelief(s, q);
        s.save();
        s.translate(-10, 28);
        ink(s, boot, '#444448', 2.1);
        s.translate(23, 0);
        ink(s, boot, '#5c5755', 2.1);
        s.restore();
        ink(s, coat, '#49464c', 2.8);
        ink(s, plate, '#72665c', 1.9);
        ink(s, belts, null, 2.05, '#bd9c68');
        rivet(s, 3, 1, 2.6, '#93554b');
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  // The engine shatters the blindfold bit in later phases. The helmet is still worn.
  if (isRigPartEnabled(mask, 2) || isRigPartEnabled(mask, 3)) {
    ink(c, head, '#3d3c40', 2.6);
    ink(c, ridge, '#626064', 1.4);
    ink(c, crown, '#b3975d', 2.2);
    ink(c, gilt, null, 1.4, '#F59E0B');
    rivet(c, 4, -60, 2, '#F59E0B');
    if (isRigPartEnabled(mask, 3) && !isCycle2) ink(c, blindfold, '#76644e', 1.6);
    ink(c, eyes, null, deadEyes ? 1 : 1.8, deadEyes ? '#797066' : '#e9bf78');
    c.save();
    c.rotate(lag * 0.1);
    ink(c, scarf, '#a44c43', 2);
    ink(c, scarfHem, null, 1.45, '#DC2626');
    c.restore();
  }
  if (isRigPartEnabled(mask, 2)) {
    c.save();
    c.translate(-22, 1);
    ink(c, thumb, '#82725e', 1.7);
    c.restore();
  }
  if (isRigPartEnabled(mask, 4)) {
    c.translate(17, 2);
    c.rotate(-0.14 + swing * 0.77);
    ink(c, sword, '#ba9c70', 2.4);
    ink(c, fuller, '#575253', 1.1);
    ink(c, gauntlet, '#846f56', 1.9);
  }
  c.restore();
}
