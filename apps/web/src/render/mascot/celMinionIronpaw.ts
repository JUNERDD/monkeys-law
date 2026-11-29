import type { PackedPlayer } from '@monkeys-law/shared';
import { computeWeaponWindupAngle, drawScaledRigPart } from './bossRigCache.js';
import { contour, enterRelief, ink, paintSurfaces, surface } from './celRigRelief.js';

const armor = [
  surface('M-19 -19 Q-33 -21 -35 -10 L-43 -3 L-35 -4 L-39 4 L-25 1 L-19 5 L-15 -6 Z', '#947157'),
  surface(
    'M-28 -9 Q-27 -22 -16 -25 L-4 -22 L9 -22 L22 -14 L25 -1 L18 6 L13 8 L17 22 L11 27 L1 23 L-9 28 L-21 24 L-17 12 L-27 6 Z',
    '#727565',
  ),
  surface(
    'M-29 -12 L-24 -23 L-18 -24 L-17 -34 L-11 -26 L-7 -24 L-5 -18 L-13 -11 L-24 -7 Z M-13 -4 L9 -13 L17 -9 L13 -2 L-11 5 Z M-15 11 L15 5 L15 10 L-15 17 Z',
    '#988873',
    1.8,
  ),
  surface(
    'M-13 -30 L-25 -37 L-29 -43 L-15 -42 L-8 -47 L10 -45 L16 -41 L26 -43 L23 -36 L16 -31 L15 -23 L9 -18 L2 -18 L-7 -24 L-13 -24 Z',
    '#879361',
    2.15,
  ),
  surface(
    'M-18 -38 Q-19 -50 -9 -56 L-1 -58 L2 -69 L7 -60 L8 -55 Q21 -50 20 -40 L15 -35 L5 -38 L-2 -33 L-10 -36 Z',
    '#858077',
  ),
  surface('M-13 -40 L-1 -44 L6 -39 L17 -43 L17 -38 L6 -34 L0 -37 L-10 -33 Z', '#534f47', 1.4),
  surface(
    'M-7 -27 L-3 -26 L-1 -31 L2 -26 L10 -28 L11 -33 L14 -28 L9 -23 L1 -22 Z',
    '#d0c098',
    1.25,
  ),
  surface('M-12 -46 L-5 -52 M4 -53 L11 -50 M-21 -18 L-16 -20 M-8 1 L1 -3', null, 1.55, '#c5b799'),
];
const boots = contour('M-8 -4 L6 -6 L10 0 L6 9 L12 13 L9 16 L-10 16 L-11 12 L-7 5 Z');
const eyes = contour('M-9 -35 L-3 -36 M7 -37 L13 -39');
const cleaver = contour(
  'M-10 3 L-7 -3 L2 -3 L4 -8 L11 -9 L16 -8 L30 -16 L41 -18 L44 -12 L41 5 L35 5 L31 2 L27 7 L23 5 L20 9 L8 9 L3 4 L-4 7 Z',
);
const bevel = contour('M11 4 L18 5 L23 1 L27 3 L32 -1 L39 0 L41 -12');
export function drawIronpawRaider(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const step = p.actionState === 'run' ? Math.sin(time * 13) * 4 : 0;
  enterRelief(c, r);
  c.save();
  c.translate(-12, 22 + step);
  ink(c, boots, '#5e594d', 2.1);
  c.translate(24, -step * 2);
  ink(c, boots, '#766c57', 2.05);
  c.restore();
  c.restore();
  drawScaledRigPart(
    c,
    'minion',
    'm:raider_iron',
    r,
    2.7,
    2.9,
    1.36,
    1.59,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, armor);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, eyes, null, dead ? 1 : 2, dead ? '#555043' : '#f1cc89');
  c.translate(15, -1);
  c.rotate(-0.14 + computeWeaponWindupAngle(p) * 0.76);
  ink(c, cleaver, '#84918c', 2.6);
  ink(c, bevel, null, 1.7, '#c4d2bd');
  c.restore();
}
