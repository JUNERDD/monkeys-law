import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

const robe = contour(
  'M-21 -32 Q-13 -39 -1 -35 L10 -36 L22 -28 L26 -14 L20 -7 L16 5 Q17 20 29 41 L21 39 L18 45 L10 42 L0 46 L-8 41 L-19 45 L-23 40 L-31 43 Q-20 20 -22 1 L-28 -14 Z',
);
const velvet = contour(
  'M-22 -25 L-11 -29 L-9 -14 L-13 -3 Q-19 17 -23 36 L-28 39 Q-19 13 -22 2 Z M8 -28 L20 -24 L23 -15 L17 -8 L12 6 L22 36 L14 38 L6 16 L1 8 Z',
);
const collar = contour(
  'M-22 -32 L-29 -45 L-18 -42 L-11 -44 L-3 -30 L1 -26 L8 -39 L23 -44 L21 -30 L13 -17 L5 -9 L-2 -14 L-12 -23 Z',
);
const gilt = contour('M-23 -39 L-12 -28 L-2 -20 M8 -23 L18 -37 M-17 30 L-18 37 M11 24 L15 35');
const stole = contour(
  'M-8 -26 L-1 -22 L8 -27 L5 -15 L0 -11 L6 27 L4 39 L-2 36 L-6 39 L-7 28 L-4 -8 L-10 -16 Z',
);
const book = contour('M-33 4 Q-29 -2 -19 0 L-12 -4 L-6 20 L-14 24 L-23 24 L-28 28 Z');
const bookEdge = contour('M-30 8 Q-25 4 -20 5 L-15 2 M-25 19 L-21 17');
const face = contour(
  'M-15 -46 Q-16 -59 -6 -63 Q7 -69 16 -58 L20 -49 L17 -42 L15 -37 L13 -30 L7 -29 L4 -33 L1 -30 L-4 -31 L-8 -38 L-13 -38 Z',
);
const cheek = contour(
  'M-14 -49 L-7 -57 L0 -55 L4 -48 L1 -41 L-3 -39 L0 -33 L-6 -35 L-9 -42 L-13 -42 Z',
);
const brow = contour(
  'M-11 -48 Q-7 -50 -1 -45 Q-5 -39 -9 -42 Z M7 -46 Q10 -52 16 -50 Q15 -44 9 -42 Z M3 -43 L7 -38 L2 -38 Z',
);
const teeth = contour('M3 -35 L5 -33 L8 -35 L10 -33 L13 -36');
const crown = contour(
  'M-15 -53 L-22 -63 L-16 -62 L-17 -73 L-8 -66 L-6 -77 L0 -68 L7 -83 L10 -68 L18 -76 L16 -64 L24 -67 L18 -55 L10 -58 L2 -56 L-6 -59 Z',
);
const crownLight = contour('M-16 -63 L-10 -61 M-5 -69 L-2 -63 M6 -72 L8 -65 M12 -62 L16 -65');
const lens = contour(
  'M-9 -47 Q-9 -52 -4 -52 Q1 -51 1 -46 Q0 -40 -5 -41 Q-10 -41 -9 -47 Z M-8 -42 Q-12 -38 -11 -30',
);
const gem = contour('M-10 -6 L-5 -15 L3 -18 L12 -13 L15 -5 L11 4 L3 10 L-7 6 Z');
const gemCut = contour('M-7 -7 L-2 -13 L5 -13 L1 -8 L-5 -3 Z M2 0 L9 -6 L10 -3 L5 4 Z');
const claws = contour('M-11 -10 L-14 -6 L-12 3 L-6 6 M5 -17 L13 -12 L15 -6 M1 9 L6 8 L11 4');
const page = contour(
  'M-5 3 Q-10 -5 -6 -19 Q-3 -27 -4 -40 L2 -37 L5 -43 Q12 -32 7 -19 L11 -22 Q11 -11 4 -3 L1 5 Z',
);
const crease = contour('M-2 2 Q3 -16 3 -32 M3 -15 L7 -23');
const quill = contour(
  'M-2 28 L-4 23 L-2 -25 L-8 -29 L-13 -46 L-11 -43 L-14 -61 L-8 -57 Q-6 -70 4 -76 L6 -68 L10 -73 Q16 -61 8 -48 L14 -52 L10 -38 L4 -28 L2 21 Z',
);
const shaft = contour('M0 16 L0 -24 Q0 -44 4 -66 M1 -38 L8 -47 M0 -44 L-6 -53');
const nib = contour('M-1 15 L4 16 L6 24 L1 32 L-3 24 Z');
const hand = contour('M-8 -2 L-3 -6 L1 -4 L6 -5 L10 0 L7 4 L9 7 L3 10 L-4 8 L-9 3 Z');
const blankFold = contour(
  'M-4 0 Q-9 -8 -5 -19 L-1 -31 L-2 -37 L4 -32 L6 -35 Q11 -25 6 -17 L3 -11 L5 -12 L2 -4 Z',
);
const swash = contour('M-4 -3 Q-5 -11 -2 -17 Q3 -24 2 -28 Q6 -22 1 -14 Q-2 -9 -1 -5 Z');

function wing(c: CanvasRenderingContext2D, side: number, flap: number, bleached: boolean): void {
  c.save();
  c.translate(side * 15, -24);
  c.scale(side, 1);
  c.rotate(0.12 + flap);
  for (let i = 3; i >= 0; i--) {
    c.save();
    c.translate(10 + i * 2, 3 + i * 5);
    c.rotate(0.49 + i * 0.35);
    c.scale(1.04, 1.13 - i * 0.06);
    ink(c, page, bleached ? (i % 2 ? '#d7cfc0' : '#eee7da') : i % 2 ? '#c6a86e' : '#e2ca91', 2.2);
    ink(c, crease, null, 1.35, bleached ? '#91857a' : '#927447');
    c.restore();
  }
  c.restore();
}

export function drawCensorVellumRig({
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
  const blank = phase === 3,
    returning = blank && p.maxHp !== undefined && p.hp !== undefined && p.hp < p.maxHp * 0.45;
  const fade = Math.sin(time * 3.6),
    swing = computeWeaponWindupAngle(p);
  c.save();
  c.translate(0, phase >= 2 ? fade * r * 0.075 : 0);
  enterRelief(c, r);
  if (blank && isRigPartEnabled(mask, 6)) {
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      const curl = Math.sin(time * 3.2 + i * 1.8);
      c.save();
      c.translate(side * (25 + (i % 2) * 8), 7 + (i % 2) * 13);
      c.rotate(side * (0.68 + curl * 0.16));
      c.scale(side * (0.77 + (i % 2) * 0.16), 1.12 - 0.14 * (i % 2));
      ink(c, blankFold, '#e7ddc9', 1.9);
      ink(
        c,
        swash,
        returning
          ? i === 0
            ? '#a94244'
            : i === 1
              ? '#507879'
              : i === 2
                ? '#866b93'
                : '#b48f44'
          : '#b6aa98',
      );
      c.restore();
    }
  }
  if (phase >= 2 && isRigPartEnabled(mask, 5)) {
    for (let i = 0; i < 3; i++) {
      const side = i === 1 ? -1 : 1;
      const k = Math.sin(time * 3.3 + i);
      c.beginPath();
      c.moveTo(side * 13, -22 + i * 5);
      c.bezierCurveTo(
        side * 31,
        8 + i * 3,
        side * (48 + k * 7),
        6 - i * 4,
        side * (42 + k * 6),
        26 - i * 4,
      );
      c.bezierCurveTo(side * 39, 11 - i * 4, side * 26, 16 + i * 3, side * 9, -16 + i * 4);
      c.closePath();
      c.fillStyle = blank ? '#756a64' : '#4a333a';
      c.fill();
    }
  }
  if (phase >= 2 && isRigPartEnabled(mask, 3)) {
    wing(c, -1, fade * 0.14, blank);
    wing(c, 1, -fade * 0.13, blank);
  }
  c.restore();
  if (isRigPartEnabled(mask, 0))
    drawScaledRigPart(
      c,
      'boss',
      `boss:vellum_robe:${phase}:${+isCycle2}`,
      r,
      2.5,
      2.6,
      1.25,
      1.42,
      (s, q) => {
        enterRelief(s, q);
        ink(s, robe, blank ? '#d8cfc0' : phase === 1 ? '#4c4246' : '#843e3d', 2.9);
        ink(s, velvet, blank ? '#aaa297' : phase === 1 ? '#383139' : '#582f35', 1.5);
        ink(s, collar, blank ? '#e7dfcf' : '#b38c54', 2.3);
        ink(s, stole, blank ? '#c0b3a1' : '#ab6550', 1.7);
        ink(s, gilt, null, 1.7, isCycle2 ? '#f6daa0' : '#d8bb80');
        ink(s, book, blank ? '#c4bcb0' : '#79503a', 2.1);
        ink(s, bookEdge, null, 1.4, '#dbc69b');
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 1)) {
    c.save();
    c.scale(1, 0.94 + 0.06 * Math.sin(time * 7));
    ink(c, gem, blank && !returning ? '#b9b0a5' : '#bd5544', 2.4);
    ink(c, gemCut, blank && !returning ? '#e9dfc7' : '#f4ae60');
    ink(c, claws, null, 2.4, blank ? '#837971' : '#b69460');
    c.restore();
  }
  if ((phase === 1 && isRigPartEnabled(mask, 0)) || isRigPartEnabled(mask, 4)) {
    ink(c, face, '#ddcbb0', 2.6);
    ink(c, cheek, blank ? '#b2a598' : '#ae9280', 1.5);
    ink(c, crown, blank ? '#d4c5ab' : '#bc9752', 2.1);
    ink(c, crownLight, null, 1.55, blank ? '#f4e9d4' : '#efcf88');
    ink(c, brow, '#3c3435', 1.2);
    ink(c, teeth, null, 1.1, '#64534d');
    if (!deadEyes) rivet(c, 11, -47, 1.8, blank && !returning ? '#f3e8ca' : '#ec7654');
    if (phase === 1) ink(c, lens, null, 1.6, '#d6ac60');
  }
  if (isRigPartEnabled(mask, 2)) {
    c.translate(30, -4);
    c.rotate(0.31 + swing * 0.58);
    ink(c, quill, blank ? '#afa99c' : '#78674f', 2.5);
    ink(c, shaft, null, 1.7, blank ? '#eadfca' : '#dec48c');
    ink(c, nib, '#c4a166', 1.6);
    ink(c, hand, '#c8a77d', 1.9);
  }
  c.restore();
  c.restore();
}
