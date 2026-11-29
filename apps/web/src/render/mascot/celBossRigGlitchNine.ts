import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

const coat = contour(
  'M-25 -22 Q-19 -35 -5 -33 L6 -31 Q20 -34 28 -23 L29 -14 L21 -8 L13 -10 L11 0 Q15 11 27 18 L23 18 L30 25 L17 22 L19 30 Q8 26 0 18 L-12 36 L-12 25 L-29 32 Q-28 24 -22 15 L-29 17 Q-20 1 -21 -8 L-31 -10 Z',
);
const fold = contour(
  'M-24 -20 L-15 -26 L-10 -23 Q-18 -9 -15 -2 L-22 14 L-27 16 L-21 -7 Z M1 0 L8 -6 Q8 10 20 17 L18 20 L26 24 Q11 22 1 10 Z',
);
const scarf = contour(
  'M-18 -28 Q-7 -22 4 -25 L18 -32 L21 -27 L15 -18 L6 -12 L5 7 L-2 20 L-4 9 L-10 14 L-7 -10 L-16 -15 Z',
);
const trim = contour('M-15 -22 L-5 -18 L8 -21 M0 -9 L-3 7 M10 9 Q15 16 21 17');
const hood = contour(
  'M-21 -31 Q-25 -42 -19 -57 Q-14 -67 0 -74 Q9 -77 13 -72 L20 -76 Q22 -69 15 -64 Q24 -55 24 -46 L19 -33 L12 -27 L5 -30 L-5 -26 L-13 -31 L-20 -25 Z',
);
const shade = contour('M-20 -42 Q-18 -61 -2 -67 L7 -66 Q-6 -58 -8 -50 L-8 -37 L-14 -31 Z');
const mask = contour(
  'M-12 -48 Q-7 -58 5 -59 Q17 -56 18 -48 L16 -42 L11 -37 L4 -34 L-2 -36 L-8 -40 Z',
);
const visor = contour('M-11 -49 Q0 -52 14 -53 L17 -50 L12 -46 L5 -44 L2 -47 L-4 -44 L-10 -45 Z');
const gleam = contour('M-8 -48 L-2 -49 M5 -50 L12 -51 M1 -40 Q5 -38 10 -42');
const seam = contour('M-17 -49 Q-12 -62 0 -66 L9 -66 M17 -59 L20 -53');
const glove = contour(
  'M-11 -6 L-7 -13 L-2 -14 L2 -11 L6 -14 L10 -11 L10 -7 L14 -8 L15 -4 L12 0 L13 3 L6 7 L3 13 L-6 11 L-6 6 L-11 3 Z',
);
const knuckles = contour('M-7 -6 L-5 -9 L-1 -7 M2 -6 L5 -10 L7 -9 M7 -3 L10 -5 M-5 6 L3 8');
const note = contour('M-5 -8 L0 -10 L6 -8 L5 3 L1 8 L-4 7 L-6 3 Z');
const glyph = contour('M-2 -4 L3 -5 L0 -1 L3 0 L-1 4');
const echo = contour('M-20 -19 Q-26 -11 -20 1 L-27 13 L-23 11 M10 2 Q15 15 26 19');
export function drawGlitchNineRig({
  ctx: c,
  p,
  r,
  time,
  phase,
  partMask: bits,
  isCycle2,
  deadEyes,
  maxSpriteScale,
}: BossRigDrawParams): void {
  const sway = Math.sin(time * 3.7),
    swing = computeWeaponWindupAngle(p);
  c.save();
  c.translate(0, sway * r * 0.07);
  enterRelief(c, r);
  if (isRigPartEnabled(bits, 0)) {
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1,
        f = (time * 0.55 + i * 0.37) % 1;
      c.save();
      c.translate(side * (27 + (i % 2) * 10 + Math.sin(f * 6.28) * 4), 8 - f * 36);
      c.rotate(side * (0.3 - f * 0.7));
      c.scale(0.56 + 0.12 * (i % 2), 0.56 + 0.12 * (i % 2));
      ink(c, note, isCycle2 ? '#b5c4ca' : '#b8a1b8', 1.7);
      ink(c, glyph, null, 1.2, '#5e476c');
      c.restore();
    }
  }
  c.restore();
  if (isRigPartEnabled(bits, 1))
    drawScaledRigPart(
      c,
      'boss',
      `boss:nine_fracture:${+isCycle2}`,
      r,
      2.8,
      2.6,
      1.4,
      1.33,
      (s, q) => {
        enterRelief(s, q);
        ink(s, coat, '#6b517c', 2.7);
        ink(s, fold, '#473d60', 1.6);
        ink(s, scarf, '#947ca5', 1.8);
        ink(s, trim, null, 1.6, isCycle2 ? '#e0d1ae' : '#82c1be');
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (phase >= 2 && isRigPartEnabled(bits, 5)) {
    c.save();
    c.translate(-3 + sway, 1);
    ink(c, echo, null, 1.8, '#6bb6bb');
    c.translate(6, 0);
    ink(c, echo, null, 1.6, '#c080a1');
    c.restore();
  }
  if (isRigPartEnabled(bits, 2)) {
    c.save();
    c.rotate(sway * 0.035);
    ink(c, hood, '#85648f', 2.6);
    ink(c, shade, '#57466a', 1.5);
    ink(c, mask, '#5b506c', 1.8);
    ink(c, visor, '#302d40', 1.45);
    ink(c, seam, null, 1.5, '#aba4b9');
    ink(c, gleam, null, deadEyes ? 1.0 : 1.85, deadEyes ? '#826a83' : '#83d1d2');
    c.restore();
  }
  for (let i = 0; i < 2; i++) {
    if (!isRigPartEnabled(bits, i + 3)) continue;
    const side = i ? 1 : -1;
    c.save();
    c.translate(side * (26 + i * 4), -5 + side * sway * 4);
    c.scale(side, 1);
    c.rotate(-0.25 + swing * (i ? 0.62 : 0.23));
    ink(c, glove, '#897191', 2.25);
    ink(c, knuckles, null, 1.45, '#b7a0b6');
    rivet(c, 0, 6, 1.5, '#73afba');
    if (phase >= 2) {
      c.translate(4, 21);
      c.rotate(0.42);
      c.scale(0.7, 0.73);
      ink(c, glove, '#665773', 2);
      ink(c, knuckles, null, 1.2, '#9cabb4');
    }
    c.restore();
  }
  c.restore();
  c.restore();
}
