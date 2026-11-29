import type { PackedPlayer } from '@monkeys-law/shared';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  drawWeaponChargeRim,
} from './bossRigCache.js';
import { contour, enterRelief, ink, paintSurfaces, surface } from './celRigRelief.js';

export { drawTreasureMimic } from './celEliteRigMimic.js';
const sentinel = [
  surface('M-24 -14 L-39 -22 L-35 -25 L-42 -45 L-28 -35 L-24 -57 L-14 -45 L-18 -22 Z', '#568fa5'),
  surface(
    'M-23 0 L-29 17 L-24 22 L-29 36 L-20 35 L-18 41 L-12 30 L-11 36 L-7 25 L-8 7 Z M8 4 L6 19 L15 34 L23 39 L27 37 L22 21 L24 14 L19 -2 Z',
    '#436d83',
  ),
  surface(
    'M-32 -12 L-20 -26 L-7 -24 L1 -29 L16 -23 L24 -21 L30 -12 L24 -2 L17 0 L13 13 L5 22 L-5 20 L-14 14 L-18 4 L-27 2 Z',
    '#68b0c3',
  ),
  surface(
    'M-24 -12 L-14 -19 L-4 -16 L1 -11 L-4 -3 L-16 -6 Z M4 -13 L16 -21 L23 -16 L18 -8 L6 -5 Z M-8 3 L1 -1 L6 1 L3 9 L-2 12 Z',
    '#a6d5d6',
    1.6,
  ),
  surface(
    'M-17 -40 L-18 -53 L-12 -50 L-13 -63 L-4 -56 L2 -70 L7 -56 L17 -64 L15 -51 L23 -53 L16 -40 L12 -29 L4 -25 L-6 -28 L-9 -35 Z',
    '#78bfd0',
  ),
  surface(
    'M-14 -46 L-6 -50 L2 -45 L10 -50 L16 -49 L13 -40 L6 -36 L1 -29 L-2 -40 L-8 -36 Z',
    '#365466',
    1.8,
  ),
  surface(
    'M-33 -40 L-28 -28 M-23 -50 L-21 -34 M-6 -57 L-4 -50 M7 -59 L6 -52 M-18 -13 L-13 -15 M12 -14 L17 -17',
    null,
    1.6,
    '#d1f0e4',
  ),
];
const frostEyes = contour('M-9 -44 L-4 -42 M7 -43 L12 -46');
const staff = contour(
  'M-2 27 L-3 -35 L-8 -40 L-9 -51 L-4 -47 L-1 -62 L5 -54 L8 -57 L10 -44 L4 -36 L2 26 Z',
);
const crystal = contour('M-5 -43 L-3 -50 L-1 -46 L1 -55 L6 -47 L3 -40 Z');
const cloak = [
  surface(
    'M-20 -32 Q-29 -33 -31 -42 Q-36 -30 -29 -21 Q-35 -9 -47 -8 L-41 -4 L-47 1 Q-33 2 -24 -5 Q-20 5 -30 13 Q-25 13 -20 10 Q-18 17 -25 29 Q-8 25 -3 14 L0 23 L5 18 L12 24 Q9 11 18 4 L25 -1 Q13 0 17 -11 Q27 -16 29 -26 L20 -22 L21 -32 Z',
    '#365b64',
  ),
  surface(
    'M-20 -22 Q-31 -12 -36 -10 Q-28 -8 -19 -14 L-12 -18 L-13 -9 Q-20 -2 -20 7 Q-19 14 -24 20 Q-8 12 -9 2 L-3 6 L2 -10 L13 -19 Z',
    '#729a98',
    1.55,
  ),
  surface(
    'M-19 -31 Q-25 -40 -17 -55 Q-11 -67 3 -70 Q10 -70 17 -64 L24 -65 Q25 -59 19 -56 Q26 -48 24 -40 L21 -30 L14 -24 L7 -26 L-1 -21 L-9 -24 L-15 -20 Z',
    '#456c75',
  ),
  surface('M-12 -43 Q-6 -55 4 -57 Q16 -57 18 -48 L15 -37 L7 -31 Q-2 -29 -8 -36 Z', '#21373f', 1.75),
  surface(
    'M-17 -42 Q-12 -59 1 -63 M17 -54 L20 -48 M-17 -15 Q-25 -10 -28 -9 M-1 -12 L-5 -2',
    null,
    1.6,
    '#9abeb0',
  ),
];
const shadeEyes = contour('M-8 -44 L-2 -42 M6 -43 L13 -46');
const sickle = contour(
  'M-10 12 L-14 10 L4 -11 L2 -18 L-3 -22 Q20 -26 33 -13 Q40 -2 36 12 Q32 -7 20 -10 L10 -9 Z',
);
const bladeEdge = contour('M6 -20 Q26 -22 34 -4');
export function drawFrostSentinel(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  c.save();
  c.translate(0, Math.sin(time * 4) * r * 0.05);
  drawScaledRigPart(
    c,
    'minion',
    'e:frost_sentinel',
    r,
    2.5,
    2.7,
    1.25,
    1.6,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, sentinel);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, frostEyes, null, dead ? 1.1 : 2, '#d6f6e9');
  c.translate(28, -6);
  c.rotate(0.1 + computeWeaponWindupAngle(p) * 0.38);
  ink(c, staff, '#577f90', 2.35);
  ink(c, crystal, '#bce6dc', 1.4);
  drawWeaponChargeRim(c, p, 48, '#BAE6FD', -0.06, -0.9, -0.03, -1.08, -0.02, -1.22);
  c.restore();
  c.restore();
}
export function drawAbyssShade(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const drift = Math.sin(time * 4 + p.x * 0.006);
  c.save();
  c.translate(0, drift * r * 0.08);
  c.rotate(drift * 0.04);
  drawScaledRigPart(
    c,
    'minion',
    'e:abyss_mist',
    r,
    2.55,
    2.65,
    1.3,
    1.55,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, cloak);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, shadeEyes, null, dead ? 1.1 : 2.1, dead ? '#526464' : '#7ddbd1');
  c.translate(19, -8);
  c.rotate(computeWeaponWindupAngle(p) * 0.7);
  ink(c, sickle, '#87b0b7', 2.4);
  ink(c, bladeEdge, null, 1.5, '#d3e4d9');
  drawWeaponChargeRim(c, p, 48, '#9beade', 0.21, -0.43, 0.65, -0.43, 0.73, -0.16);
  c.restore();
  c.restore();
}
