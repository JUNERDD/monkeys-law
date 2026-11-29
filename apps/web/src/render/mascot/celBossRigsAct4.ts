import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

export { drawArchonNullRig } from './celBossRigArchonNull.js';
export { drawJusticiarVowRig } from './celBossRigJusticiar.js';

const mantle = contour(
  'M-27 -31 Q-16 -39 -3 -39 Q12 -38 25 -28 L38 -18 L35 -5 L23 4 Q16 14 18 28 L9 25 L3 34 L-4 28 L-15 34 L-18 27 L-29 29 L-24 16 Q-25 6 -37 3 L-44 -4 L-36 -13 L-42 -17 Z',
);
const scales = contour(
  'M-27 -22 Q-14 -31 1 -29 L8 -21 Q-2 -17 -8 -9 L-17 -6 L-26 -13 Z M10 -25 Q20 -30 30 -20 L27 -13 Q18 -14 10 -10 L4 -12 Z M-19 -3 L-9 -6 L-5 -1 L-12 8 L-20 9 Z M-8 9 L0 1 L6 4 L2 12 L-5 15 Z M9 -5 L20 -8 L24 -4 L14 4 L6 5 Z',
);
const coral = contour(
  'M-6 5 Q-14 -6 -14 -14 L-22 -16 L-25 -24 L-20 -20 L-16 -20 L-18 -31 L-14 -29 L-11 -21 L-8 -25 L-7 -32 L-4 -30 Q-1 -21 -7 -14 L-4 -7 Q1 -9 2 -17 L5 -18 L5 -10 L10 -16 L12 -14 L8 -6 L1 -1 L1 5 Z',
);
const anchorSeal = contour(
  'M0 -6 L3 -4 L1 10 Q7 11 12 5 L9 5 L14 0 L14 11 L12 9 Q4 20 0 16 Q-8 18 -14 12 L-14 14 L-17 5 L-9 9 L-12 9 Q-5 13 -2 11 Z',
);
const hood = contour(
  'M-21 -37 Q-24 -54 -15 -61 L-9 -62 L0 -73 L8 -68 Q19 -65 24 -53 L24 -45 L18 -38 L18 -30 L9 -26 L-2 -31 L-11 -27 L-15 -35 Z',
);
const socket = contour(
  'M-13 -43 Q-12 -54 -4 -58 L3 -57 L8 -60 Q16 -55 18 -49 L16 -41 L12 -34 L4 -31 L-1 -36 L-8 -36 Z',
);
const crown = contour(
  'M-19 -56 L-25 -66 L-16 -63 L-18 -77 L-10 -69 L-7 -82 L-1 -70 L6 -87 L8 -69 L17 -79 L16 -67 L24 -70 L20 -56 L10 -60 L3 -58 L-7 -61 Z',
);
const rim = contour(
  'M-18 -60 L-11 -65 M-5 -64 L3 -69 L7 -65 M10 -62 L17 -65 M-15 -45 Q-13 -53 -8 -55 M14 -55 L17 -51',
);
const eyes = contour(
  'M-10 -49 Q-5 -50 -2 -46 Q-7 -43 -10 -49 Z M6 -47 Q11 -53 16 -51 Q15 -45 6 -45 Z',
);
const claw = contour(
  'M-13 -6 Q-5 -11 4 -6 L12 -14 Q15 -8 7 0 L9 3 L20 -2 Q20 5 7 9 L2 14 L5 20 Q-4 19 -5 11 L-10 7 Z',
);
const jawFrill = contour(
  'M-12 -36 Q-17 -21 -11 -9 Q-20 -13 -20 -26 Q-22 -36 -16 -42 Z M10 -35 Q22 -29 15 -16 Q22 -20 23 -29 Q23 -37 17 -41 Z',
);
const trident = contour(
  'M-3 27 L-4 -45 Q-14 -45 -19 -52 L-17 -65 L-14 -56 L-10 -53 L-5 -53 L-5 -61 L0 -75 L5 -62 L3 -53 L11 -55 L16 -65 L17 -52 Q14 -44 3 -43 L2 25 Z',
);
const tridentEdge = contour('M-1 -63 L0 -69 M7 -49 L13 -52 M-1 18 L-1 -39');
const foam = contour('M-24 22 Q-15 20 -8 26 Q1 35 12 29 M18 19 Q29 15 33 6 M-43 12 Q-47 2 -39 -5');

function tendril(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  bend: number,
  color: string,
): void {
  c.beginPath();
  c.moveTo(x - 4, y);
  c.bezierCurveTo(
    x - 7,
    y + length * 0.39,
    x + bend + 6,
    y + length * 0.46,
    x + bend + 3,
    y + length * 0.68,
  );
  c.quadraticCurveTo(x + bend, y + length * 0.88, x + bend - 8, y + length);
  c.bezierCurveTo(
    x + bend + 5,
    y + length * 0.91,
    x + bend + 13,
    y + length * 0.59,
    x + bend + 6,
    y + length * 0.48,
  );
  c.quadraticCurveTo(x + 2, y + length * 0.2, x + 4, y);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 2.1;
  c.strokeStyle = '#181412';
  c.stroke();
  c.beginPath();
  c.moveTo(x + 1, y + 4);
  c.quadraticCurveTo(x + 1, y + length * 0.26, x + bend + 2, y + length * 0.4);
  c.lineWidth = 1.4;
  c.strokeStyle = '#799c91';
  c.stroke();
}

export function drawMaelstromRig({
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
  const wave = Math.sin(time * 3.5),
    swing = computeWeaponWindupAngle(p);
  if (isRigPartEnabled(mask, 0)) {
    enterRelief(c, r);
    const curl = wave * 7;
    c.beginPath();
    c.moveTo(2, 12);
    c.bezierCurveTo(-20, 14, -25, 40, -45, 29);
    c.bezierCurveTo(-54, 24, -53, 11 + curl, -63, 12 + curl);
    c.quadraticCurveTo(-72, 12 + curl, -69, 23 + curl);
    c.quadraticCurveTo(-64, 12 + curl, -61, 20 + curl);
    c.bezierCurveTo(-56, 39, -30, 52, -13, 36);
    c.quadraticCurveTo(4, 22, 10, 23);
    c.closePath();
    c.fillStyle = '#385d67';
    c.fill();
    c.lineWidth = 2.8;
    c.strokeStyle = '#181412';
    c.stroke();
    c.beginPath();
    c.moveTo(-8, 28);
    c.bezierCurveTo(-34, 48, -43, 36, -51, 28);
    c.strokeStyle = '#659289';
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }
  const rigid = mask & 6;
  if (rigid)
    drawScaledRigPart(
      c,
      'boss',
      `boss:mael_reef:${rigid}:${phase}:${+isCycle2}`,
      r,
      3,
      3.36,
      1.53,
      1.92,
      (s, q) => {
        enterRelief(s, q);
        if (isRigPartEnabled(mask, 1)) {
          ink(s, mantle, '#253e48', 3.1);
          ink(s, scales, '#486b71', 1.8);
          s.save();
          s.translate(-22, -9);
          s.rotate(-0.34);
          ink(s, coral, '#486d70', 2);
          s.restore();
          s.save();
          s.translate(22, -13);
          s.scale(-0.73, 0.73);
          ink(s, coral, '#5c827f', 2);
          s.restore();
          s.save();
          s.translate(3, 2);
          s.rotate(-0.34);
          ink(s, anchorSeal, isCycle2 ? '#b89866' : '#8d7661', 1.6);
          rivet(s, 1, -7, 2.7, '#aa916d');
          s.restore();
        }
        if (isRigPartEnabled(mask, 2)) {
          ink(s, hood, '#345461', 2.8);
          ink(s, socket, '#17282f', 1.7);
          ink(s, crown, phase >= 2 ? '#48787b' : '#355962', 2.3);
          ink(s, rim, null, 1.6, '#8aa69a');
        }
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 2)) {
    ink(c, jawFrill, '#365e64', 1.8);
    tendril(c, -7, -35, 28, -8 + wave * 4, '#526679');
    tendril(c, 10, -36, 33, 9 + wave * 4, '#4a6972');
    tendril(c, 1, -34, 24, -1 - wave * 4, '#617384');
    ink(c, eyes, deadEyes ? '#546a64' : '#80e4cf', 1.3);
  }
  if (isRigPartEnabled(mask, 3)) {
    c.save();
    c.translate(-32, -3);
    c.rotate(-0.5 + swing * 0.36);
    ink(c, claw, '#51777a', 2.3);
    c.restore();
  }
  if (isRigPartEnabled(mask, 4)) {
    c.save();
    c.translate(42, 5);
    c.rotate(0.12 + swing * 0.48);
    ink(c, trident, '#769591', 2.5);
    ink(c, tridentEdge, null, 1.6, '#b8d8c3');
    ink(c, claw, '#4c696c', 2);
    c.restore();
  }
  if (phase >= 2 && isRigPartEnabled(mask, 5)) {
    c.translate(wave * 1.4, Math.cos(time * 3.5) * 2);
    ink(c, foam, null, 2.1, '#78b6ab');
  }
  c.restore();
}
