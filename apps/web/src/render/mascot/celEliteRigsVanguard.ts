import type { PackedPlayer } from '@monkeys-law/shared';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  drawWeaponChargeRim,
} from './bossRigCache.js';
import { contour, enterRelief, ink, paintSurfaces, rivet, surface } from './celRigRelief.js';

const clone = [
  surface(
    'M-21 -26 L-28 -31 L-22 -33 L-24 -42 L-14 -36 L-10 -48 L-4 -39 L3 -56 L10 -51 L17 -54 L13 -44 L22 -45 L17 -33 L22 -26 L15 -18 L5 -19 L-3 -15 L-11 -19 L-19 -16 Z',
    '#57465e',
  ),
  surface(
    'M-24 -19 L-30 -25 L-31 -15 L-38 -20 L-34 -6 L-37 -2 L-29 -2 L-33 10 L-20 3 L-24 17 L-12 12 L-4 18 L4 12 L16 16 L12 8 L26 11 L20 2 L27 -3 L19 -8 L23 -17 L12 -25 L3 -24 L-2 -18 L-10 -23 Z',
    '#675469',
  ),
  surface(
    'M-20 -15 L-10 -19 L-6 -13 L-13 -7 L-21 -8 Z M2 -17 L11 -21 L17 -15 L13 -10 L5 -6 Z M-9 -4 L4 -9 L11 -6 L-3 3 L-10 3 Z',
    '#897180',
    1.6,
  ),
  surface(
    'M-14 -36 L-7 -40 L6 -38 L14 -42 L17 -36 L12 -30 L6 -26 L0 -28 L-8 -25 L-15 -29 Z',
    '#352e3c',
    1.6,
  ),
  surface(
    'M-22 9 L-8 8 L-3 14 L-8 24 L-19 34 L-28 32 L-20 23 L-16 15 Z M7 10 L16 8 L22 14 L21 20 L32 29 L30 33 L19 30 L13 24 L10 21 Z',
    '#544753',
    2,
  ),
  surface(
    'M-19 -28 L-24 -26 M-12 -13 L-6 -17 M2 1 L11 -3 M-14 -33 L-8 -36 M7 -48 L11 -50',
    null,
    1.7,
    '#a9869f',
  ),
];
const cloneEyes = contour('M-11 -32 L-3 -32 M5 -32 L12 -35');
const blade = contour(
  'M-8 6 L-6 0 L1 -3 L-1 -8 L3 -10 L8 -6 L17 -11 L20 -10 L35 -20 L33 -14 L45 -18 L39 -8 L30 -6 L28 -2 L10 2 L6 7 L-1 5 Z',
);
const split = contour('M9 -3 L21 -9 L19 -5 L32 -11 M-10 12 L-5 8');
const echo = contour('M-19 -33 L-27 -30 L-22 -37 M-26 -8 L-34 -3 L-31 -9 M-16 21 L-23 28');
const boiler = [
  surface(
    'M-35 0 L-43 -5 L-43 -28 L-40 -40 L-42 -45 L-38 -50 L-24 -51 L-19 -46 L-20 -40 L-15 -18 L-18 -3 Z M-18 -20 L-20 -41 L-19 -52 L-14 -55 L-3 -54 L0 -48 L1 -27 Z',
    '#9a794f',
  ),
  surface(
    'M-40 -39 L-23 -41 L-22 -35 L-40 -32 Z M-41 -15 L-19 -19 L-18 -14 L-40 -10 Z M-17 -47 L-3 -49 L-2 -44 L-16 -42 Z',
    '#534b42',
    1.5,
  ),
  surface(
    'M-20 -19 Q-21 -29 -8 -33 L4 -32 L17 -30 L28 -24 L32 -13 L26 -7 L16 -5 L12 5 L18 18 L10 23 L1 20 L-6 24 L-18 20 L-20 9 L-25 0 Z',
    '#524e46',
  ),
  surface(
    'M-25 -17 Q-19 -27 -10 -24 L-5 -19 L-10 -10 L-19 -7 L-25 -11 Z M9 -24 Q20 -30 27 -21 L29 -15 L22 -11 L13 -12 Z M-13 0 L13 -6 L15 -1 L7 4 L-13 7 Z',
    '#82765e',
    1.7,
  ),
  surface(
    'M-9 -36 L-11 -46 Q-6 -57 5 -58 L14 -53 L19 -42 L16 -35 L12 -28 L6 -26 L0 -29 L-5 -29 Z',
    '#716957',
  ),
  surface('M-8 -43 L-2 -47 L13 -47 L17 -43 L14 -38 L8 -36 L0 -37 L-5 -36 Z', '#383c35', 1.55),
  surface(
    'M-15 16 L-5 17 L-4 25 L-9 33 L-19 32 L-21 28 Z M6 17 L16 13 L18 24 L24 28 L23 32 L12 31 L7 26 Z',
    '#625c50',
    1.9,
  ),
  surface(
    'M-38 -44 L-27 -46 M-36 -22 L-35 -29 M-13 -15 L-8 -19 M17 -22 L23 -19',
    null,
    1.7,
    '#baa076',
  ),
];
const eyeSlits = contour('M-4 -41 L1 -42 M7 -42 L13 -43');
const hose = contour('M-31 -5 Q-44 12 -32 20 Q-15 30 3 7');
const gun = contour(
  'M-11 -4 L-5 -10 L5 -10 L8 -6 L28 -6 L32 -10 L43 -9 L47 -5 L46 2 L41 5 L29 4 L27 1 L8 4 L2 8 L-6 6 Z',
);
const nozzle = contour('M42 -7 L47 -6 L48 0 L44 2 L41 0 Z');
const jet = contour('M0 -2 Q6 -5 10 -4 L7 -2 L16 -3 Q9 3 3 2 L0 1 Z');
const steam = contour('M-2 3 Q-8 -3 -2 -9 Q5 -14 2 -19 Q11 -16 6 -9 L10 -11 Q10 -5 3 -3 Z');
export function drawDarkClone(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const wave = Math.sin(time * 4.4),
    swing = computeWeaponWindupAngle(p);
  c.save();
  c.translate(0, wave * r * 0.038);
  drawScaledRigPart(
    c,
    'minion',
    'e:clone_splinter',
    r,
    2.75,
    2.6,
    1.4,
    1.47,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, clone);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, cloneEyes, null, dead ? 1 : 2, dead ? '#675969' : '#ce9ddb');
  c.save();
  c.translate(-wave * 2, 0);
  ink(c, echo, null, 1.45, '#a777a4');
  c.restore();
  c.translate(12, -3);
  c.rotate(swing * 0.71);
  ink(c, blade, '#866783', 2.25);
  ink(c, split, null, 1.55, '#c49bc7');
  drawWeaponChargeRim(c, p, 48, '#dfb9e6', 0.24, -0.11, 0.59, -0.25, 0.88, -0.34);
  c.restore();
  c.restore();
}
export function drawCinderBoilerGuard(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const wave = Math.sin(time * 4),
    swing = computeWeaponWindupAngle(p);
  drawScaledRigPart(
    c,
    'minion',
    'e:boiler_shell',
    r,
    2.9,
    2.8,
    1.52,
    1.53,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, boiler);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, hose, null, 4.8, '#423b32');
  ink(c, hose, null, 2.2, '#b77d45');
  ink(c, eyeSlits, null, dead ? 1 : 2, dead ? '#6b5e4b' : '#e8a962');
  c.save();
  c.translate(-33, -49);
  c.scale(0.67, 0.67 + wave * 0.12);
  ink(c, steam, '#939487');
  c.restore();
  c.translate(15, 0);
  c.rotate(0.05 + swing * 0.42);
  ink(c, gun, '#8e7655', 2.4);
  ink(c, nozzle, '#bc8b53', 1.55);
  rivet(c, 0, -2, 2.4, '#b6a17e');
  c.save();
  c.translate(47, -2);
  c.scale(0.5 + (1 + wave) * 0.1, 0.7);
  ink(c, jet, '#df995c');
  c.restore();
  drawWeaponChargeRim(c, p, 48, '#ffc182', 0.47, -0.09, 0.77, -0.12, 0.94, -0.14);
  c.restore();
}
