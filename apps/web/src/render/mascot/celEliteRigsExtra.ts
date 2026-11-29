import type { PackedPlayer } from '@monkeys-law/shared';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  drawWeaponChargeRim,
} from './bossRigCache.js';
import { contour, enterRelief, ink, paintSurfaces, rivet, surface } from './celRigRelief.js';

export { drawTreasureMimic } from './celEliteRigsArcane.js';
const adept = [
  surface(
    'M-20 -24 Q-15 -31 -8 -29 L4 -26 L14 -29 L23 -23 L28 -11 L21 -2 L16 1 Q17 14 28 26 L16 24 L10 34 L2 27 L-3 40 L-9 31 L-17 34 L-23 29 L-31 34 L-26 17 L-32 20 Q-22 2 -23 -7 L-31 -10 Z',
    '#6e4f63',
  ),
  surface(
    'M-22 -19 L-15 -25 L-10 -22 L-15 -9 Q-20 10 -25 17 L-22 4 Z M4 -2 L12 -9 L13 2 L21 19 L14 16 L10 22 L5 15 Z',
    '#4b3c4d',
    1.45,
  ),
  surface(
    'M-24 -21 L-17 -28 L-12 -27 L-10 -23 L-20 -16 L-24 -17 Z M-17 0 L16 -6 L17 -2 L7 2 L-2 9 L-6 7 L-15 8 Z',
    '#ad946c',
    1.65,
  ),
  surface(
    'M-14 -40 Q-19 -51 -10 -59 Q1 -66 13 -57 L17 -48 L13 -40 L8 -37 L7 -31 L3 -33 L-1 -30 L-4 -34 L-9 -34 L-10 -39 Z',
    '#c7b69d',
    1.9,
  ),
  surface(
    'M-23 -31 Q-28 -43 -17 -58 L-11 -65 Q-14 -69 -21 -70 Q-9 -77 -1 -69 Q12 -68 17 -60 L23 -57 L22 -50 L14 -53 L8 -57 L1 -55 L-8 -48 L-13 -38 L-8 -33 L-14 -28 L-20 -32 Z',
    '#81627a',
  ),
  surface(
    'M-9 -45 L-4 -47 L0 -45 L-2 -40 L-7 -40 Z M5 -45 L13 -49 L13 -44 L8 -41 Z M1 -41 L4 -37 L0 -37 Z',
    '#4a4244',
    1.05,
  ),
  surface(
    'M-19 -45 Q-16 -59 -6 -62 M10 -57 L17 -53 M-10 18 L-14 25 M-5 -36 L1 -34 L5 -36',
    null,
    1.45,
    '#c1a193',
  ),
];
const emberEyes = contour('M-7 -44 L-3 -43 M7 -44 L11 -46');
const stave = contour(
  'M-3 33 Q0 14 -3 2 L-2 -21 L1 -30 L5 -37 L13 -39 L20 -34 L19 -29 L15 -29 L15 -32 L9 -33 L5 -29 L2 -18 L3 6 L1 30 Z',
);
const lamp = contour('M-5 -2 L-2 -7 L1 -5 L4 -8 L6 -1 L3 6 L-2 6 Z');
const brute = [
  surface(
    'M-31 -18 Q-29 -34 -16 -35 L-5 -30 L6 -30 Q17 -36 29 -28 L36 -18 L32 -6 L24 -3 L20 9 L15 19 L2 21 L-13 19 L-24 10 L-24 1 L-34 -4 Z',
    '#936751',
  ),
  surface(
    'M-31 -23 Q-23 -33 -15 -29 L-8 -23 L-13 -17 L-23 -14 Z M-10 -18 Q-5 -21 2 -16 L5 -11 L1 -5 L-9 -6 L-15 -13 Z M8 -14 L17 -20 L24 -18 L26 -13 L16 -6 L7 -6 Z',
    '#b27d5f',
    1.6,
  ),
  surface(
    'M-20 4 L16 0 L21 4 L16 11 L4 10 L-1 16 L-5 11 L-17 13 L-22 9 Z M-19 14 L-7 15 L-4 25 L-12 23 L-17 28 L-24 26 Z M4 13 L17 10 L22 18 L24 26 L14 25 L9 30 L5 22 Z',
    '#756348',
    1.75,
  ),
  surface(
    'M-12 -42 L-18 -46 L-19 -52 L-10 -49 Q-7 -58 5 -58 L13 -55 L17 -48 L22 -47 L19 -39 L15 -36 L14 -30 L9 -27 L-1 -29 L-4 -34 L-10 -34 Z',
    '#a87757',
  ),
  surface(
    'M-14 -47 Q-10 -60 1 -62 L12 -60 L20 -53 L18 -49 L9 -51 L3 -47 L-6 -49 Z',
    '#805c47',
    1.95,
  ),
  surface(
    'M-6 -43 L-1 -45 L4 -41 L6 -44 L15 -46 L14 -41 L8 -39 L7 -36 L2 -37 L0 -40 L-5 -39 Z',
    '#5c483b',
    1.35,
  ),
  surface('M-5 -35 L0 -34 L1 -39 L4 -34 L12 -36 L14 -41 L15 -34 L11 -31 L0 -31 Z', '#cbb89b', 1.15),
];
const legs = contour('M-9 -5 L8 -8 L12 -1 L8 8 L15 13 L13 17 L-11 16 L-13 11 L-8 5 Z');
const ram = contour(
  'M-39 -4 L-34 -10 L-24 -9 L-23 -13 L3 -14 L18 -13 L23 -17 L34 -14 L42 -5 L46 -5 L47 2 L39 6 L37 11 L27 12 L20 7 L-25 6 L-33 9 L-39 5 Z',
);
const rings = contour(
  'M-25 -10 L-19 -10 L-16 7 L-23 8 Z M14 -12 L20 -13 L27 6 L20 7 Z M24 -12 L31 -10 L37 -4 L32 -2 L31 5 L25 3 Z',
);
const grip = contour('M-12 0 L-8 -5 L-3 -5 L0 -2 L5 -4 L8 0 L6 4 L8 6 L2 11 L-5 10 L-11 6 Z');
export function drawNecromancerAdept(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const wave = Math.sin(time * 4.1);
  c.save();
  c.translate(0, wave * r * 0.045);
  drawScaledRigPart(
    c,
    'minion',
    'e:adept_marrow',
    r,
    2.55,
    2.9,
    1.28,
    1.65,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, adept);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, emberEyes, null, dead ? 1 : 1.85, dead ? '#715c53' : '#bed48b');
  c.translate(26, -7);
  c.rotate(0.13 + computeWeaponWindupAngle(p) * 0.46);
  ink(c, stave, '#978465', 2.2);
  c.translate(16, -18);
  c.rotate(wave * 0.13);
  ink(c, lamp, '#aec67e', 1.8);
  drawWeaponChargeRim(c, p, 48, '#d2e9a0', -0.08, 0.03, -0.08, -0.06, -0.03, -0.13);
  c.restore();
  c.restore();
}
export function drawSiegeBrute(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const swing = computeWeaponWindupAngle(p),
    stride = p.actionState === 'run' ? Math.sin(time * 9) * 4 : 0;
  enterRelief(c, r);
  c.save();
  c.translate(-12, 22 + stride);
  ink(c, legs, '#75614b', 2.3);
  c.translate(25, -2 * stride);
  ink(c, legs, '#806a4d', 2.3);
  c.restore();
  c.restore();
  drawScaledRigPart(
    c,
    'minion',
    'e:brute_ram',
    r,
    2.8,
    2.7,
    1.4,
    1.5,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, brute);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, bruteEyes, null, dead ? 1 : 1.75, dead ? '#654b41' : '#ebc78e');
  c.translate(-8, -15);
  c.rotate(-0.38 + swing * 0.67);
  ink(c, ram, '#87705a', 2.6);
  ink(c, rings, '#9e8a6c', 1.5);
  rivet(c, 29, -4, 1.75, '#bca579');
  ink(c, grip, '#a5785c', 1.65);
  drawWeaponChargeRim(c, p, 48, '#d7a578', 0.51, -0.22, 0.78, -0.23, 0.94, -0.06);
  c.restore();
}
const bruteEyes = contour('M-4 -43 L0 -42 M9 -42 L13 -44');
