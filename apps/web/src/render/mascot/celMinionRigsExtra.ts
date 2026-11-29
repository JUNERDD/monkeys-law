import type { PackedPlayer } from '@monkeys-law/shared';
import { computeWeaponWindupAngle, drawScaledRigPart } from './bossRigCache.js';
import { contour, enterRelief, ink, paintSurfaces, rivet, surface } from './celRigRelief.js';
export { drawPeachCourier, drawPixelDrone } from './celMinionRigsArcane.js';

const thrall = [
  surface(
    'M-19 -20 L-25 -23 L-35 -16 L-37 -5 L-29 -8 L-35 5 L-28 3 L-31 14 L-18 8 L-8 15 L8 9 L19 14 L17 4 L26 2 L21 -7 L26 -12 L16 -19 L2 -22 L-4 -17 Z',
    '#76616b',
  ),
  surface(
    'M-26 -13 L-24 -21 L-19 -23 L-19 -31 L-14 -26 L-7 -25 L-6 -20 L-13 -12 L-23 -8 Z M-13 -8 L-8 -10 L9 -3 L10 1 L5 3 L-9 -3 Z M-14 0 L10 5 L11 8 L4 11 L-12 6 Z',
    '#aba08a',
    1.65,
  ),
  surface(
    'M-13 -34 Q-16 -46 -4 -49 L6 -48 L15 -44 L17 -38 L16 -33 L12 -30 L11 -24 L7 -22 L3 -24 L0 -22 L-4 -25 L-9 -26 L-9 -31 Z',
    '#d3c4a6',
    1.95,
  ),
  surface(
    'M-18 -39 Q-18 -54 -7 -58 L-1 -60 L1 -68 L6 -60 L14 -57 L19 -47 L23 -44 L20 -39 L8 -42 L0 -39 L-9 -40 Z',
    '#85817a',
    2.15,
  ),
  surface(
    'M-9 -36 L-4 -39 L1 -36 L-1 -32 L-6 -32 Z M6 -36 L13 -39 L14 -35 L9 -32 L6 -33 Z M1 -32 L4 -31 L5 -28 L0 -29 Z',
    '#4b4643',
    1,
  ),
  surface(
    'M-5 -27 L-2 -25 L2 -26 L5 -25 L9 -28 M-13 -49 L-8 -54 M6 -56 L13 -50',
    null,
    1.35,
    '#786e61',
  ),
  surface(
    'M-13 8 L-6 9 L-6 20 L-14 29 L-11 33 L-20 34 L-21 29 L-13 16 Z M4 10 L11 6 L16 16 L15 22 L23 27 L20 30 L12 28 L8 21 Z',
    '#a4937e',
    1.7,
  ),
];
const sockets = contour('M-7 -35 L-4 -36 M8 -35 L11 -36');
const pike = contour('M-22 7 L-22 4 L21 -6 L23 -12 L34 -15 L44 -20 L41 -12 L35 -6 L27 -3 L27 -1 Z');
const boiler = [
  surface(
    'M-27 -14 L-31 -35 L-34 -37 L-34 -43 L-24 -47 L-18 -44 L-17 -39 L-20 -36 L-16 -16 Z',
    '#877359',
  ),
  surface(
    'M-25 -19 Q-12 -31 1 -27 L13 -26 L24 -17 L30 -4 L24 13 L14 23 L1 27 L-16 22 L-25 14 L-31 2 Z',
    '#736256',
  ),
  surface(
    'M-26 -14 L-20 -24 L-12 -26 L-9 -21 L-13 -13 L-22 -8 Z M10 -21 L21 -20 L26 -12 L22 -6 L15 -7 Z M-19 10 L-4 16 L10 13 L17 8 L20 12 L11 20 L-2 23 L-17 17 Z',
    '#a18a66',
    1.6,
  ),
  surface(
    'M-16 -22 L-15 -37 L-9 -46 L4 -49 L15 -44 L19 -34 L18 -23 L13 -16 L3 -13 L-9 -16 Z',
    '#87725a',
    2.1,
  ),
  surface(
    'M-12 -32 L-5 -37 L12 -37 L16 -32 L13 -26 L7 -24 L0 -25 L-6 -22 L-11 -25 Z',
    '#453c34',
    1.55,
  ),
  surface('M-12 -2 L-9 -10 L1 -13 L11 -10 L16 -3 L14 5 L7 11 L-2 12 L-9 7 Z', '#654637', 1.6),
  surface(
    'M-16 19 L-6 19 L-4 26 L-9 34 L-20 35 L-21 31 Z M5 22 L14 17 L19 26 L24 28 L24 33 L12 33 Z',
    '#766551',
    1.8,
  ),
  surface(
    'M-29 -39 L-22 -41 M-22 -15 L-16 -20 M10 -41 L16 -36 M18 -14 L21 -12',
    null,
    1.5,
    '#b99a77',
  ),
];
const slag = contour(
  'M-8 1 L-6 -6 L-3 -8 L-3 2 Z M0 4 L2 -8 L6 -9 L5 3 Z M8 1 L10 -5 L12 -4 L11 -1 Z',
);
const furnaceEyes = contour('M-8 -29 L-1 -31 M5 -31 L12 -32');
const tongs = contour(
  'M-9 -4 L-5 -9 L4 -8 L9 -4 L20 -6 L29 -12 L26 -5 L15 0 L23 3 L30 1 L26 7 L19 8 L7 3 L2 6 L-6 4 Z',
);
const steam = contour('M-3 0 Q-8 -5 -2 -11 Q2 -14 1 -19 Q10 -15 5 -8 L9 -10 Q8 -3 2 1 Z');
export function drawCryptThrall(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  c.save();
  c.translate(0, p.actionState === 'run' ? Math.sin(time * 14) * r * 0.055 : 0);
  drawScaledRigPart(
    c,
    'minion',
    'm:crypt_bone',
    r,
    2.6,
    2.85,
    1.3,
    1.61,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, thrall);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  if (!dead) ink(c, sockets, null, 1.4, '#c8c28e');
  c.translate(13, 0);
  c.rotate(-0.18 + computeWeaponWindupAngle(p) * 0.73);
  ink(c, pike, '#948b76', 2.15);
  rivet(c, 0, 3, 2.7, '#b2a38a');
  c.restore();
  c.restore();
}
export function drawFoundryRiveter(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const wave = Math.sin(time * 6);
  drawScaledRigPart(
    c,
    'minion',
    'm:riveter_stove',
    r,
    2.7,
    2.65,
    1.35,
    1.46,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, boiler);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, furnaceEyes, null, dead ? 1 : 1.8, dead ? '#796052' : '#ffc477');
  ink(c, slag, '#EA580C');
  c.save();
  c.translate(-27, -43);
  c.scale(0.66, 0.67 + wave * 0.11);
  ink(c, steam, '#97988a');
  c.restore();
  c.translate(19, 1);
  c.rotate(-0.09 + computeWeaponWindupAngle(p) * 0.68);
  ink(c, tongs, '#95816b', 2.25);
  rivet(c, 23, -4, 1.75, '#F97316');
  c.restore();
}
