import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';
export { drawCryovexRig, drawDuneSultanRig } from './celBossRigsAct2Extra.js';
export { drawMirageSirenRig } from './celBossRigMirage.js';

const plume = contour(
  'M-3 3 Q-9 -3 -8 -18 L-6 -16 Q-7 -29 -5 -40 L0 -51 L2 -42 L7 -47 Q11 -34 6 -23 L9 -25 L7 -14 L2 -4 Z',
);
const vane = contour('M-2 0 Q2 -19 0 -39 M1 -18 L5 -27 M0 -25 L-4 -34');
const wingroot = contour('M-3 2 Q-13 -8 -5 -18 L0 -26 L8 -24 L13 -14 L5 -5 Z');
const body = contour(
  'M-18 -23 Q-11 -33 -2 -30 L9 -32 L21 -25 L26 -17 L22 -9 L11 -3 L9 4 Q11 10 19 16 L22 32 L15 29 L11 41 L2 27 L-6 40 L-8 31 L-20 36 L-18 21 L-23 24 L-16 6 L-17 -1 L-25 -10 Z',
);
const cuirass = contour(
  'M-18 -20 Q-9 -27 -3 -20 L3 -15 L7 -20 Q14 -28 21 -20 L18 -10 L5 -5 L-6 -8 L-13 -7 Z',
);
const belt = contour(
  'M-13 -3 L1 0 L11 -5 L15 -1 L3 6 L-13 3 Z M-4 7 L2 10 L-5 25 L-11 30 Z M6 9 L10 7 L16 23 L12 29 Z',
);
const paul = contour('M-9 5 Q-14 -3 -7 -10 Q-3 -15 3 -13 L11 -8 L14 -1 L8 5 L0 7 Z');
const leg = contour('M-3 -3 L4 -4 L7 0 L7 9 L15 15 L12 19 L5 16 L1 11 L-2 14 L-5 12 L-4 7 Z');
const face = contour(
  'M-12 -44 Q-12 -55 -2 -58 L8 -57 L16 -49 L16 -43 L19 -40 L15 -38 L12 -32 L6 -29 L-2 -32 L-9 -39 Z',
);
const helm = contour(
  'M-16 -40 L-16 -52 L-10 -59 L-14 -71 L-8 -67 L-3 -60 L4 -66 L7 -74 L13 -71 L15 -59 L22 -65 L18 -54 L11 -48 L5 -41 L1 -48 L-6 -49 L-9 -41 L-11 -32 Z',
);
const iris = contour('M-3 -44 L2 -42 M8 -43 L14 -45');
const hair = contour(
  'M-10 -52 Q-23 -67 -33 -55 Q-40 -51 -44 -59 Q-44 -45 -32 -43 Q-19 -46 -15 -38 Z',
);
const lance = contour('M-20 1 L34 -1 L42 -8 L63 -10 L55 -3 L48 2 L38 3 L-18 5 Z');
const fork = contour('M29 -5 L39 -8 L36 -4 L48 -7 M36 6 L47 3 L45 7 L53 5');
function wing(c: CanvasRenderingContext2D, side: number, bend: number, charged: boolean): void {
  c.save();
  c.translate(side * 12, -23);
  c.scale(side, 1);
  c.rotate(bend);
  for (let i = 3; i >= 0; i--) {
    c.save();
    c.translate(5 + i * 2, 4 + i * 4);
    c.rotate(0.62 + i * 0.2);
    c.scale(0.84, 1 - i * 0.07);
    ink(c, plume, i % 2 ? '#85b2bf' : '#c5d4cd', 2.05);
    ink(c, vane, null, 1.32, charged ? '#e7c983' : '#507c92');
    c.restore();
  }
  ink(c, wingroot, '#648d9e', 2);
  c.restore();
}

export function drawZephyrAerisRig({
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
  const beat = Math.sin(time * (phase >= 2 ? 8.2 : 5)),
    swing = computeWeaponWindupAngle(p);
  c.save();
  c.translate(0, Math.sin(time * 4) * r * 0.06);
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 0)) wing(c, -1, -0.18 + beat * 0.15, phase >= 2);
  if (isRigPartEnabled(mask, 1)) wing(c, 1, -0.25 - beat * 0.16, phase >= 2);
  c.restore();
  if (isRigPartEnabled(mask, 2))
    drawScaledRigPart(
      c,
      'boss',
      `boss:aeris_armor:${+isCycle2}`,
      r,
      2.2,
      2.5,
      1.1,
      1.15,
      (s, q) => {
        enterRelief(s, q);
        s.save();
        s.translate(-11, 29);
        ink(s, leg, '#657e86', 2.1);
        s.translate(16, -1);
        ink(s, leg, '#96aab0', 2.1);
        s.restore();
        ink(s, body, '#416e85', 2.7);
        ink(s, cuirass, '#80acb9', 1.8);
        ink(s, belt, '#c2a471', 1.35);
        s.save();
        s.translate(-16, -21);
        ink(s, paul, '#648c9c', 2);
        s.translate(34, -1);
        ink(s, paul, '#9ab9bd', 1.9);
        s.restore();
        rivet(s, 2, -10, 2.6, isCycle2 ? '#e9c66b' : '#c1a16b');
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 3)) {
    ink(c, hair, '#a18758', 2.1);
    ink(c, face, '#c49a78', 2.1);
    ink(c, helm, '#ab915c', 2.4);
    ink(c, iris, null, deadEyes ? 1.1 : 1.8, '#2e4b51');
    rivet(c, 6, -57, 2.3, '#6eb0b8');
  }
  if (isRigPartEnabled(mask, 4)) {
    c.translate(11, -4);
    c.rotate(-0.16 + swing * 0.58);
    ink(c, lance, '#8da6a8', 2.3);
    rivet(c, 8, 1, 3.2, '#bca16b');
    if (phase >= 2 && isRigPartEnabled(mask, 5)) ink(c, fork, null, 1.8, '#ffdfa0');
  }
  c.restore();
  c.restore();
}
