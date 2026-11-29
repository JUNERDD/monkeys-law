import type { PackedPlayer } from '@monkeys-law/shared';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  drawWeaponChargeRim,
} from './bossRigCache.js';
import { contour, enterRelief, ink, paintSurfaces, rivet, surface } from './celRigRelief.js';

const bastion = [
  surface(
    'M-23 -29 Q-30 -37 -43 -27 Q-51 -22 -50 -30 Q-57 -19 -45 -17 Q-48 -9 -52 -7 Q-39 -7 -32 -16 L-14 -17 Z',
    '#994e43',
  ),
  surface(
    'M-25 -24 L-15 -30 L-4 -26 L10 -29 L22 -25 L30 -11 L24 -1 L16 2 L14 10 L19 23 L13 28 L6 24 L1 28 L-7 22 L-20 24 L-23 16 L-20 4 L-32 -5 Z',
    '#62605c',
  ),
  surface(
    'M-30 -19 Q-23 -31 -13 -28 L-6 -21 L-10 -11 L-20 -6 L-29 -9 Z M-12 -10 L0 -17 L15 -19 L20 -13 L14 -6 L2 -1 L-7 -3 Z M-17 4 L14 -1 L16 4 L-15 10 Z',
    '#90816c',
    1.65,
  ),
  surface(
    'M-14 -36 Q-19 -48 -12 -58 L-6 -63 L0 -64 L14 -57 L18 -48 L17 -41 L13 -37 L9 -29 L-1 -29 L-5 -33 Z',
    '#817d70',
  ),
  surface(
    'M-14 -45 L-4 -50 L1 -46 L13 -49 L18 -47 L13 -42 L7 -41 L4 -36 L0 -36 L-2 -42 L-10 -39 Z',
    '#494845',
    1.5,
  ),
  surface(
    'M-13 -55 Q-17 -65 -28 -62 L-24 -66 Q-33 -66 -36 -62 Q-33 -76 -18 -72 Q-8 -70 -5 -62 Z',
    '#a64c44',
    1.85,
  ),
  surface(
    'M-16 21 L-4 18 L1 25 L-6 33 L-4 37 L-21 38 L-22 34 Z M6 21 L16 18 L21 24 L19 30 L26 35 L25 38 L11 37 L7 30 Z',
    '#68655e',
    1.9,
  ),
  surface(
    'M-24 -19 L-17 -24 M-10 -10 L-3 -14 M-7 -54 L0 -59 M7 -52 L13 -54',
    null,
    1.55,
    '#c1a783',
  ),
];
const bastionEyes = contour('M-9 -44 L-1 -45 M6 -45 L13 -46');
const shield = contour(
  'M-14 -24 Q-4 -32 11 -29 L21 -25 L23 -18 L20 5 L13 19 L3 30 L-6 26 L-15 17 L-20 1 L-21 -15 Z',
);
const rib = contour(
  'M-15 -17 Q-4 -25 12 -24 L16 -22 L13 4 L7 17 L3 22 L1 17 L6 2 L7 -20 L1 -18 L-3 6 L-5 15 L-10 10 L-13 -1 Z',
);
const dents = contour('M-9 -17 L-12 -11 M12 7 L8 15 M-8 3 L-10 -3');
export function drawBastionKnight(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const swing = computeWeaponWindupAngle(p);
  c.save();
  c.translate(0, p.actionState === 'run' ? Math.sin(time * 11) * r * 0.055 : 0);
  drawScaledRigPart(
    c,
    'minion',
    'e:bastion_ward',
    r,
    2.8,
    3.0,
    1.45,
    1.64,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, bastion);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, bastionEyes, null, dead ? 1 : 1.7, '#e1c596');
  c.translate(25, -1);
  c.rotate(0.08 + swing * 0.36);
  ink(c, shield, '#685d4d', 2.7);
  ink(c, rib, '#a18a68', 1.45);
  ink(c, dents, null, 1.5, '#c5ae84');
  rivet(c, -13, -14, 1.9, '#bca57c');
  rivet(c, 14, -19, 1.8, '#c7ae80');
  drawWeaponChargeRim(c, p, 48, '#e6c48a', 0.4, -0.4, 0.43, -0.02, 0.26, 0.34);
  c.restore();
  c.restore();
}
const bailiff = [
  surface(
    'M-18 -25 Q-30 -34 -34 -23 Q-35 -12 -42 -7 L-36 -8 L-38 6 L-31 3 L-28 15 L-22 4 L-17 6 L-9 -8 Z',
    '#914b48',
  ),
  surface(
    'M-23 -20 Q-12 -32 1 -27 L13 -30 L23 -22 L29 -11 L21 -4 L12 -2 L13 6 L21 25 L15 22 L12 31 L4 23 L-3 31 L-8 24 L-19 26 L-16 9 L-20 2 L-28 -7 Z',
    '#524e52',
  ),
  surface(
    'M-28 -18 L-20 -26 L-11 -24 L-7 -17 L-17 -10 L-24 -10 Z M-12 -9 L6 -18 L15 -18 L18 -13 L4 -4 L-9 -2 Z M-15 3 L13 -1 L14 4 L-13 9 Z',
    '#9b8563',
    1.65,
  ),
  surface(
    'M-13 -39 L-13 -56 L-4 -64 L11 -63 L17 -58 L19 -47 L16 -37 L11 -30 L4 -28 L-4 -32 L-10 -34 Z',
    '#6a645e',
  ),
  surface(
    'M-9 -48 L-2 -52 L3 -47 L12 -51 L18 -50 L16 -42 L9 -40 L6 -34 L1 -35 L-2 -43 L-9 -40 Z',
    '#3f3d3d',
    1.45,
  ),
  surface(
    'M-16 21 L-6 20 L-4 26 L-9 34 L-20 34 L-21 31 Z M6 23 L14 19 L19 25 L17 30 L24 33 L23 36 L11 35 Z',
    '#57514c',
    1.85,
  ),
  surface('M-8 -55 L-3 -61 M3 -44 L5 -38 M6 -59 L11 -59 M-21 -19 L-15 -21', null, 1.6, '#c3a477'),
];
const bailiffEyes = contour('M-6 -46 L-1 -46 M7 -46 L14 -48');
const halberd = contour(
  'M-2 30 L-3 -40 L-8 -47 L-4 -49 L-1 -61 L4 -68 L7 -54 L6 -47 Q20 -47 24 -35 L20 -28 L18 -34 Q13 -40 4 -38 L2 29 Z',
);
const scales = contour(
  'M-14 -39 L14 -44 M-10 -40 L-15 -28 L-6 -30 L-10 -40 M12 -43 L7 -33 L17 -34 Z',
);
export function drawChancelleryBailiff(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const swing = computeWeaponWindupAngle(p);
  c.save();
  c.translate(0, p.actionState === 'run' ? Math.sin(time * 12) * r * 0.045 : 0);
  drawScaledRigPart(
    c,
    'minion',
    'e:bailiff_signum',
    r,
    2.7,
    2.75,
    1.35,
    1.53,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, bailiff);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, bailiffEyes, null, dead ? 1 : 1.8, '#dfb97d');
  c.translate(21, -1);
  c.rotate(0.2 + swing * 0.55);
  ink(c, halberd, '#a58b67', 2.1);
  ink(c, scales, null, 1.45, '#b29a75');
  rivet(c, 1, 1, 3, '#83725d');
  drawWeaponChargeRim(c, p, 48, '#ddbb75', 0.09, -0.96, 0.43, -0.91, 0.47, -0.7);
  c.restore();
  c.restore();
}
