import type { PackedPlayer } from '@monkeys-law/shared';
import { drawScaledRigPart } from './bossRigCache.js';
import { actorAttackDrive } from './mascotTypes.js';
import { contour, enterRelief, ink, paintSurfaces, rivet, surface } from './celRigRelief.js';

const chest = [
  surface('M-40 -1 Q-35 -8 -28 -6 L24 -9 L39 -5 L43 4 L37 20 L28 25 L-27 26 L-37 21 Z', '#856345'),
  surface(
    'M-37 3 L-29 -1 L-23 0 L-19 20 L-25 24 L-32 21 Z M23 -5 L31 -5 L36 -1 L31 17 L25 22 L20 20 Z',
    '#a38358',
    1.75,
  ),
  surface('M-25 4 Q-12 -1 4 3 Q17 6 28 -2 L24 7 L16 12 L4 11 L-6 14 L-20 12 Z', '#482f34', 1.6),
  surface(
    'M-22 8 L-17 9 L-15 0 L-11 10 L-7 10 L-3 3 L0 10 L8 8 L11 0 L14 7 L20 6 L24 -2 L24 6 L19 11 L5 14 L-9 15 L-19 13 Z',
    '#d5c3a2',
    1.25,
  ),
  surface('M-14 19 Q-7 16 1 19 L9 17 M-33 9 L-29 16 M25 13 L29 5', null, 1.4, '#bb956c'),
];
const lid = contour(
  'M-41 0 Q-44 -10 -37 -20 Q-33 -28 -21 -30 L16 -32 Q27 -33 33 -25 L39 -16 L39 -7 L32 -4 Q17 -7 6 -3 L-4 -1 L-19 -3 L-31 2 Z',
);
const brass = contour(
  'M-31 -23 L-25 -27 L-20 -28 Q-27 -17 -24 -6 L-30 -3 L-33 -6 Q-35 -16 -31 -23 Z M17 -30 L24 -29 L29 -25 Q23 -17 24 -9 L17 -8 Q15 -18 19 -25 Z',
);
const fangs = contour(
  'M-31 -2 L-21 -3 L-23 8 L-27 3 L-28 7 Z M-13 -4 L-4 -3 L-9 6 Z M3 -6 L9 -8 L11 -6 L6 3 Z M15 -8 L23 -8 L18 2 Z M26 -7 L35 -8 L30 4 Z',
);
const legs = contour('M-4 -4 L2 -5 L7 1 L9 9 L16 12 L18 17 L11 15 L13 19 L6 16 L5 9 L-2 4 Z');
const tongue = contour(
  'M-12 1 Q-5 -7 7 -5 Q22 -2 25 7 Q29 13 36 8 Q37 17 30 18 Q23 19 17 11 Q9 0 0 6 Q-7 10 -12 5 Z',
);
export function drawTreasureMimic(
  c: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  dead: boolean,
  maxScale = 2,
): void {
  const wave = Math.sin(time * 8),
    drive = actorAttackDrive(p);
  enterRelief(c, r);
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    c.save();
    c.translate(side * (18 + Math.floor(i / 2) * 13), 15 + wave * side * 2);
    c.scale(side, 1);
    c.rotate(Math.sin(time * 8 + i) * 0.18);
    ink(c, legs, '#8f724c', 2.15);
    c.restore();
  }
  c.restore();
  drawScaledRigPart(
    c,
    'minion',
    'e:mimic_casket',
    r,
    2.6,
    2.4,
    1.3,
    1.2,
    (s, q) => {
      enterRelief(s, q);
      paintSurfaces(s, chest);
      s.restore();
    },
    maxScale,
  );
  enterRelief(c, r);
  c.save();
  c.translate(-22, -1);
  c.rotate(-0.09 - 0.13 * Math.abs(wave) - Math.max(0, drive) * 0.24);
  c.translate(22, -7);
  ink(c, lid, '#ad8256', 2.7);
  ink(c, brass, '#b39a70', 1.65);
  ink(c, fangs, '#dfd1ae', 1.4);
  rivet(c, -29, -12, 1.7, '#d3b883');
  rivet(c, 20, -13, 1.7, '#d3b883');
  c.restore();
  c.translate(6, 4);
  c.rotate(wave * 0.07);
  ink(c, tongue, dead ? '#7f8e80' : '#70a799', 1.85);
  c.restore();
}
