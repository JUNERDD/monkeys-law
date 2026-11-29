import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import { contour, enterRelief, ink, rivet } from './celRigRelief.js';

export { drawArchAuditorRig } from './celBossRigAuditor.js';
export { drawGlitchNineRig } from './celBossRigGlitchNine.js';

const furnace = contour(
  'M-33 -23 Q-22 -35 -8 -31 L5 -29 L15 -33 Q29 -31 38 -20 L37 -8 L29 0 L26 19 Q16 32 3 35 L-13 31 L-25 23 L-32 9 L-38 2 L-40 -11 Z',
);
const shell = contour(
  'M-34 -18 L-24 -24 L-13 -20 L-15 -11 L-23 -6 L-22 7 L-29 9 L-34 1 Z M14 -23 Q26 -25 31 -16 L27 -8 L19 -6 L15 -12 Z M-20 12 L-12 14 L-4 24 L2 28 L-7 29 L-18 23 Z M8 23 L19 15 L25 7 L22 21 L11 29 L3 30 Z',
);
const furnaceDoor = contour(
  'M-15 -9 Q-13 -18 -3 -20 L7 -19 L15 -14 L19 -6 L17 7 L9 16 L0 19 L-10 13 L-17 4 Z',
);
const coals = contour(
  'M-12 1 Q-13 -4 -7 -8 L-6 -2 Q2 -9 0 -16 Q10 -10 8 -3 L14 -7 Q15 4 8 9 L2 12 L-6 10 Z',
);
const edge = contour('M-26 -18 L-30 -7 M-17 9 L-11 16 L-9 20 M21 -22 L28 -17 M20 3 L17 8');
const seams = contour(
  'M-24 -12 L-21 -5 L-16 -2 M-28 5 L-22 9 L-20 16 L-10 19 M19 -10 L23 -4 L20 3 M11 17 L8 24 L1 29',
);
const head = contour(
  'M-18 -45 L-17 -57 L-6 -63 L5 -62 L16 -56 L19 -47 L16 -37 L11 -28 L3 -24 L-7 -27 L-11 -34 L-17 -36 Z',
);
const cheek = contour(
  'M-16 -49 L-12 -55 L-1 -51 L4 -47 L9 -52 L16 -53 L16 -45 L9 -42 L7 -38 L2 -39 L-2 -44 L-9 -43 L-14 -45 Z',
);
const jaw = contour(
  'M-10 -38 L-5 -36 L0 -38 L6 -36 L11 -38 L13 -33 L7 -27 L2 -28 L-4 -26 L-10 -31 Z',
);
const eyes = contour('M-12 -48 L-4 -46 M7 -46 L14 -49');
const horn = contour(
  'M-11 -49 Q-26 -46 -33 -55 Q-39 -63 -34 -71 L-31 -62 L-25 -60 L-26 -73 Q-18 -68 -20 -59 L-10 -56 Z',
);
const hornRim = contour('M-32 -65 Q-32 -57 -23 -56 M-24 -68 L-22 -64');
const hat = contour(
  'M-24 -53 Q-13 -56 -7 -66 Q2 -73 7 -62 Q13 -58 23 -60 L17 -52 Q5 -48 -5 -51 L-17 -48 Z',
);
const flue = contour('M-5 2 L-7 -13 L-4 -15 L-5 -23 L0 -26 L8 -24 L10 -18 L8 -14 L10 -2 Z');
const flame = contour(
  'M-6 0 Q-10 -6 -4 -15 Q-4 -9 -1 -9 Q4 -15 3 -23 Q11 -14 7 -7 L10 -10 Q9 0 2 2 Z',
);
const flueLip = contour('M-6 -22 L1 -25 L8 -23 L5 -20 L0 -19 Z');
const bellows = contour(
  'M-14 -12 L-6 -18 L3 -18 L11 -10 L12 -1 L9 4 L14 11 L8 17 L-2 16 L-9 11 L-14 3 Z',
);
const casing = contour('M-11 -8 L-4 -12 L7 -8 M-12 -2 L-3 -6 L10 -1 M-8 5 L-2 1 L8 5');
const boot = contour(
  'M-10 -10 L7 -12 L13 -4 L9 6 L12 11 L15 13 L14 17 L-11 17 L-14 12 L-11 5 L-13 -2 Z',
);
const handle = contour('M-3 -52 L3 -55 L6 -50 L5 24 L1 28 L-3 26 Z');
const hammer = contour(
  'M-21 -57 L-14 -64 L-4 -59 L1 -67 L9 -62 L16 -64 L24 -56 L21 -44 L13 -41 L6 -45 L-4 -43 L-16 -46 Z',
);
const anchor = contour(
  'M-25 -56 L-16 -51 L-21 -50 Q-12 -39 -2 -48 L-3 -61 L3 -69 L8 -59 L4 -47 Q13 -41 19 -51 L13 -52 L23 -59 L26 -44 L22 -47 Q12 -32 1 -39 Q-10 -31 -22 -43 L-27 -40 Z',
);
const hand = contour('M-7 0 L-1 -5 L7 -3 L10 2 L8 6 L11 8 L7 12 L1 13 L-6 9 L-9 4 Z');

export function drawCinderIgnisRig({
  ctx: c,
  p,
  r,
  time,
  phase,
  partMask: mask,
  isCycle2,
  deadEyes,
  mapId,
  maxSpriteScale,
}: BossRigDrawParams): void {
  const admiral = mapId === 'clockwork_harbor' || (mask & (1 << 12)) !== 0;
  const swing = computeWeaponWindupAngle(p);
  const hot = phase >= 2 && isRigPartEnabled(mask, 5);
  const metal = admiral ? '#a77748' : '#705854';
  const rigid = mask & 7;
  if (rigid)
    drawScaledRigPart(
      c,
      'boss',
      `boss:ignis_stove:${rigid}:${phase}:${+isCycle2}:${+admiral}`,
      r,
      3,
      3.15,
      1.5,
      1.78,
      (s, q) => {
        enterRelief(s, q);
        if (isRigPartEnabled(mask, 0)) {
          for (let i = 0; i < 2; i++) {
            s.save();
            s.translate(i ? 26 : -30, i ? -19 : -22);
            s.rotate(i ? 0.19 : -0.26);
            ink(s, flue, metal, 2.6);
            ink(s, flueLip, '#da8a4e', 1.6);
            s.restore();
          }
          if (admiral) {
            s.save();
            s.translate(-30, -23);
            s.beginPath();
            s.arc(0, 0, 13, 0, Math.PI * 2);
            s.lineWidth = 4;
            s.strokeStyle = '#8e613e';
            s.stroke();
            for (let i = 0; i < 3; i++) {
              s.rotate(Math.PI / 3);
              s.beginPath();
              s.moveTo(-15, 0);
              s.lineTo(15, 0);
              s.lineWidth = 2;
              s.stroke();
            }
            s.restore();
          }
        }
        if (isRigPartEnabled(mask, 1)) {
          s.save();
          s.translate(-16, 28);
          ink(s, boot, metal, 2.6);
          s.translate(32, -1);
          ink(s, boot, metal, 2.6);
          s.restore();
          ink(s, furnace, '#463c3b', 3.2);
          ink(s, shell, metal, 2);
          ink(s, furnaceDoor, '#a55935', 2.5);
          ink(s, edge, null, 1.7, isCycle2 ? '#e8c377' : '#b99376');
          rivet(s, -28, -7, 2, '#ac8868');
          rivet(s, 25, -15, 1.8, '#ac8868');
        }
        if (isRigPartEnabled(mask, 2)) {
          ink(s, horn, '#745640', 2.6);
          ink(s, hornRim, null, 1.6, '#dd964f');
          s.save();
          s.scale(-1, 1);
          ink(s, horn, '#78593e', 2.6);
          ink(s, hornRim, null, 1.6, '#e09b54');
          s.restore();
          ink(s, head, '#5d4742', 2.8);
          ink(s, cheek, '#8a6551', 1.6);
          ink(s, jaw, '#916847', 1.7);
          if (admiral) ink(s, hat, '#3b454c', 2.6);
        }
        s.restore();
      },
      maxSpriteScale,
    );
  enterRelief(c, r);
  if (isRigPartEnabled(mask, 0)) {
    for (let i = 0; i < 2; i++) {
      c.save();
      c.translate(i ? 27 : -36, i ? -42 : -44);
      c.rotate(0.13 * Math.sin(time * 7 + i));
      c.scale(0.75, 0.57 + Math.sin(time * 5 + i) * 0.18);
      ink(c, flame, '#ed8c42', 1.45);
      c.scale(0.52, 0.67);
      ink(c, flame, '#ffcd74');
      c.restore();
    }
  }
  if (isRigPartEnabled(mask, 1)) {
    c.save();
    c.scale(1, 0.92 + Math.sin(time * 8) * 0.07);
    ink(c, coals, hot ? '#ffe7a0' : '#ef913e', 1.6);
    c.restore();
  }
  if (hot) ink(c, seams, null, 2.3, '#ffab52');
  if (isRigPartEnabled(mask, 2))
    ink(c, eyes, null, deadEyes ? 1.1 : 2.7, deadEyes ? '#493730' : '#ffc668');
  if (isRigPartEnabled(mask, 3)) {
    c.save();
    c.translate(-34, 6 + Math.sin(time * 3.1) * 2);
    c.rotate(-0.23 - swing * 0.24);
    ink(c, bellows, '#725041', 2.8);
    ink(c, casing, null, 2.3, '#d88a4f');
    c.restore();
  }
  if (isRigPartEnabled(mask, 4)) {
    c.translate(37 + Math.sin(swing) * 9, 2);
    c.rotate(swing * 0.68 + 0.09);
    ink(c, handle, '#72523d', 2.7);
    ink(c, admiral ? anchor : hammer, hot ? '#ce8251' : '#928373', 2.8);
    ink(c, hand, metal, 2.3);
  }
  c.restore();
}
