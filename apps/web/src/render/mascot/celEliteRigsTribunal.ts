import type { PackedPlayer } from '@monkeys-law/shared';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  drawWeaponChargeRim,
} from './bossRigCache.js';
import { contour, enterRelief, ink, paintSurfaces, rivet, surface } from './celRigRelief.js';
export { drawChancelleryBailiff } from './celEliteTribunalArmor.js';

const armor = [
  surface(
    'M-22 -23 Q-14 -32 -4 -28 L3 -24 L13 -29 Q24 -28 29 -15 L22 -8 L15 -7 L11 4 L21 16 L25 30 L13 24 L8 31 L1 22 L-8 32 L-10 25 L-22 29 L-18 14 L-20 5 L-27 -5 Z',
    '#516d7b',
  ),
  surface(
    'M-24 -18 L-17 -26 L-9 -26 L-5 -19 L-10 -12 L-20 -10 Z M-12 -10 Q0 -16 6 -22 L17 -23 L22 -17 L17 -11 L3 -3 L-6 -3 Z M-15 3 L13 -3 L15 1 L3 7 L-14 10 Z',
    '#9d8c66',
    1.75,
  ),
  surface(
    'M-14 -39 Q-16 -50 -9 -57 L0 -65 L7 -62 L16 -51 L18 -42 L12 -31 L5 -27 L-4 -30 L-8 -37 Z',
    '#879197',
  ),
  surface(
    'M-14 -47 L-3 -54 L4 -49 L11 -54 L17 -48 L15 -41 L8 -38 L4 -31 L0 -34 L0 -42 L-6 -39 L-10 -38 Z',
    '#424e53',
    1.5,
  ),
  surface(
    'M-14 -45 L-23 -51 L-25 -59 L-17 -56 L-19 -64 L-10 -58 L-5 -55 Z M10 -53 L20 -63 L24 -64 L21 -57 L26 -58 L22 -51 L16 -47 Z',
    '#ab9c71',
    1.75,
  ),
  surface(
    'M-10 21 L-2 20 L-1 26 L-6 32 L-1 36 L-4 39 L-15 33 Z M6 22 L14 19 L17 26 L24 30 L22 34 L12 32 Z',
    '#687c81',
    1.85,
  ),
  surface(
    'M-17 -20 L-11 -23 M4 -13 L13 -18 M-10 -51 L-3 -56 M5 -59 L10 -54',
    null,
    1.55,
    '#c5beb1',
  ),
];
const wing = contour(
  'M-2 2 Q-14 -1 -21 -15 L-14 -13 L-23 -27 L-19 -36 L-11 -26 L-3 -22 L-11 -35 L-6 -45 L1 -30 L8 -22 L10 -11 Z',
);
const shaft = contour('M-23 4 L-24 1 L15 -6 L18 -11 L33 -13 L45 -18 L41 -11 L31 -4 L19 -2 Z');
const edge = contour('M20 -7 L36 -12 M-14 -18 L0 -11 M-6 -30 L5 -18');
const eyes = contour('M-8 -46 L-2 -45 M7 -45 L13 -48');
export function drawSkyRelayInterceptor(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const beat = Math.sin(time * 6);
  c.save();
  c.translate(0, beat * r * 0.045);
  enterRelief(c, r);
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1;
    c.save();
    c.translate(side * 17, -17);
    c.scale(-side, 1);
    c.rotate(-0.13 + beat * 0.14);
    ink(c, wing, '#748e94', 2.2);
    ink(c, edge, null, 1.3, '#c0b58b');
    c.restore();
  }
  c.restore();
  drawScaledRigPart(
    c,
    'minion',
    'e:relay_armor',
    r,
    2.75,
    2.9,
    1.38,
    1.57,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, armor);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, eyes, null, dead ? 1 : 1.7, '#e4c789');
  c.translate(16, -4);
  c.rotate(-0.24 + computeWeaponWindupAngle(p) * 0.64);
  ink(c, shaft, '#9ca2a0', 2.15);
  rivet(c, 0, -2, 3, '#b79a66');
  drawWeaponChargeRim(c, p, 48, '#edce82', 0.42, -0.19, 0.7, -0.25, 0.91, -0.36);
  c.restore();
  c.restore();
}
