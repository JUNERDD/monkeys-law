import type { PackedPlayer } from '@monkeys-law/shared';
import { computeWeaponWindupAngle, drawScaledRigPart } from './bossRigCache.js';
import { contour, enterRelief, ink, paintSurfaces, rivet, surface } from './celRigRelief.js';

const leaves = [
  surface(
    'M-22 -18 L-33 -24 L-29 -11 L-38 -8 L-31 -4 L-40 5 L-30 4 L-34 16 L-23 11 L-23 22 L-15 18 L-10 28 L-2 19 L6 27 L9 19 L16 23 L19 12 L29 14 L24 5 L31 0 L24 -5 L31 -14 L18 -12 L20 -23 L3 -19 L-8 -25 Z',
    '#4c704e',
  ),
  surface(
    'M-25 -22 L-29 -35 L-20 -31 L-22 -44 L-12 -39 L-11 -51 L-3 -41 L5 -55 L10 -42 L18 -48 L18 -35 L28 -40 L23 -25 L27 -23 L19 -13 L9 -11 L3 -4 L-5 -10 L-13 -8 L-14 -15 Z',
    '#739050',
  ),
  surface(
    'M-16 -25 L-8 -29 L0 -23 L7 -27 L19 -29 L16 -21 L8 -18 L5 -13 L0 -15 L-3 -19 L-10 -17 Z',
    '#38533d',
    1.6,
  ),
  surface('M-12 -15 Q-3 -10 9 -14 L15 -18 Q10 -7 2 -5 L-5 -7 Z', '#a3b673', 1.5),
  surface(
    'M-23 -11 L-12 -15 L-4 -11 L-15 -2 L-22 0 Z M0 -5 L14 -10 L10 -3 L2 4 L-4 5 Z M-20 4 L-10 1 L-13 8 L-21 13 Z',
    '#86a263',
    1.25,
  ),
  surface('M-21 -30 L-16 -23 M-9 -38 L-5 -31 M11 -38 L9 -32 M-12 10 L-16 16', null, 1.4, '#a3b67c'),
];
const leafyEyes = contour('M-12 -23 L-5 -21 M7 -22 L15 -25');
const bombCarrier = [
  surface('M-20 -18 L-29 -23 L-39 -17 L-47 -7 L-47 2 L-39 12 L-27 15 L-15 7 L-12 -3 Z', '#80583c'),
  surface('M-38 -17 L-32 -20 L-22 8 L-29 13 Z M-44 -3 L-42 -10 L-33 11 L-38 9 Z', '#bb935d', 1.65),
  surface(
    'M-20 -17 Q-12 -26 -3 -23 L7 -24 L19 -16 L22 -5 L15 2 L7 1 L6 9 L13 15 L8 24 L2 20 L-9 23 L-18 19 L-15 7 L-24 2 Z',
    '#a65f43',
  ),
  surface('M-15 -12 L4 -21 L10 -17 L-10 -5 Z M-16 5 L8 2 L11 6 L-13 11 Z', '#ad8f5c', 1.65),
  surface(
    'M-12 -34 L-23 -42 L-26 -48 L-15 -45 L-7 -51 L7 -51 L17 -46 L15 -39 L24 -40 L20 -34 L12 -30 L10 -23 L2 -20 L-7 -24 L-10 -28 Z',
    '#95a16b',
  ),
  surface(
    'M-17 -40 Q-20 -52 -10 -57 L2 -61 L12 -57 L17 -48 L27 -48 L29 -45 L20 -42 L7 -45 L-2 -41 L-11 -39 Z',
    '#ab7851',
    2.1,
  ),
  surface(
    'M-12 -43 L-11 -50 L-4 -53 L2 -49 L1 -45 L6 -46 L6 -52 L12 -54 L16 -51 L16 -47 L11 -44 Z',
    '#c9aa75',
    1.5,
  ),
  surface(
    'M-13 18 L-3 16 L-1 22 L-8 29 L-4 33 L-10 36 L-20 32 L-17 26 Z M4 19 L12 16 L16 23 L22 24 L25 28 L16 30 L10 26 Z',
    '#77634e',
    1.85,
  ),
];
const goblinEyes = contour('M-8 -38 L-2 -38 M6 -39 L12 -41');
const charge = contour(
  'M-11 -2 Q-13 -12 -5 -16 L-6 -20 L2 -23 L5 -18 Q14 -15 15 -5 Q16 6 5 9 Q-4 12 -11 4 Z',
);
const fuse = contour('M-1 -19 Q-1 -27 6 -28 L9 -33');
export function drawVineStalker(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const sway = Math.sin(time * 6 + p.x * 0.012);
  c.save();
  c.translate(0, sway * r * 0.037);
  drawScaledRigPart(
    c,
    'minion',
    'm:vine_mask',
    r,
    2.7,
    2.55,
    1.4,
    1.42,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, leaves);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, leafyEyes, null, dead ? 1 : 2, dead ? '#536549' : '#d6dd77');
  c.translate(14, 0);
  c.rotate(computeWeaponWindupAngle(p) * 0.54);
  c.beginPath();
  c.moveTo(-1, 3);
  c.bezierCurveTo(12, -7, 19, 12 + sway * 5, 30, 7 + sway * 6);
  c.quadraticCurveTo(39, 4 + sway * 6, 42, -4 + sway * 3);
  c.strokeStyle = '#394336';
  c.lineWidth = 4.2;
  c.stroke();
  c.strokeStyle = '#8d9d61';
  c.lineWidth = 1.9;
  c.stroke();
  c.beginPath();
  c.moveTo(26, 8 + sway * 5);
  c.lineTo(26, 13 + sway * 5);
  c.lineTo(30, 7 + sway * 5);
  c.fillStyle = '#687952';
  c.fill();
  c.restore();
  c.restore();
}
export function drawBombGoblin(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const bob = p.actionState === 'run' ? Math.sin(time * 12) * r * 0.07 : 0;
  c.save();
  c.translate(0, bob);
  drawScaledRigPart(
    c,
    'minion',
    'm:goblin_kegger',
    r,
    2.8,
    2.7,
    1.4,
    1.48,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, bombCarrier);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  ink(c, goblinEyes, null, dead ? 1 : 1.8, '#524b37');
  c.translate(18, -4);
  c.rotate(-0.17 + computeWeaponWindupAngle(p) * 0.63);
  ink(c, charge, '#665548', 2.2);
  ink(c, fuse, null, 1.7, '#b7925f');
  rivet(c, 9, -33, 1.8 + Math.sin(time * 7) * 0.25, '#e7ab67');
  c.restore();
  c.restore();
}
