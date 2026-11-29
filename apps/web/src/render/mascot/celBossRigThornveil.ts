import { CEL_INK } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';
import {
  carveLine,
  closeCarving,
  paintThornveilCarving,
  thornLeaf,
} from './celThornveilCarving.js';
import { actorAttackDrive } from './mascotTypes.js';

type Context = CanvasRenderingContext2D;

function rootFeet(c: Context, step: number, breath: number): void {
  // The far root grips first. The two near roots cross it with daylight between their toes.
  c.beginPath();
  c.moveTo(-9, 8);
  c.bezierCurveTo(-16, 19, -12, 26, -26, 29 - step);
  c.quadraticCurveTo(-34, 28 - step, -34, 23 - step);
  c.quadraticCurveTo(-39, 29 - step, -31, 34 - step);
  c.bezierCurveTo(-23, 38 - step, -15, 32, -6, 29);
  c.quadraticCurveTo(1, 24, 4, 15);
  closeCarving(c, '#534b38', 2.8);
  c.beginPath();
  c.moveTo(-3, 7);
  c.bezierCurveTo(2, 18, -6, 24 + breath, -14, 25);
  c.bezierCurveTo(-24, 25, -25, 34 + step, -31, 34 + step);
  c.quadraticCurveTo(-36, 32 + step, -39, 35 + step);
  c.quadraticCurveTo(-32, 35 + step, -35, 40 + step);
  c.quadraticCurveTo(-26, 41 + step, -23, 36 + step);
  c.quadraticCurveTo(-19, 31, -13, 31);
  c.bezierCurveTo(0, 35, 6, 22, 8, 15);
  closeCarving(c, '#866a47', 2.8);
  c.beginPath();
  c.moveTo(-26, 34 + step);
  c.bezierCurveTo(-19, 23.5, -7, 32, 0, 19);
  carveLine(c, '#b29864', 1.8);
  c.beginPath();
  c.moveTo(1, 7);
  c.bezierCurveTo(16.5, 11, 8.5, 22, 19, 25 + step);
  c.bezierCurveTo(28, 28 + step, 32, 29 + step, 33.5, 33 + step);
  c.quadraticCurveTo(35.5, 36 + step, 39.5, 34 + step);
  c.quadraticCurveTo(36.6, 40 + step, 30, 37 + step);
  c.quadraticCurveTo(21, 32 + step, 13.5, 33 + step);
  c.bezierCurveTo(2, 31, -4.5, 24, -3, 14);
  closeCarving(c, '#785f43', 2.7);
  c.beginPath();
  c.moveTo(3.2, 15);
  c.quadraticCurveTo(8, 26.8, 17, 28 + step);
  c.quadraticCurveTo(23, 28.1 + step, 28.6, 32 + step);
  carveLine(c, '#af9360', 1.7);
  c.beginPath();
  c.moveTo(3, 17.5);
  c.bezierCurveTo(0, 28, -4.2, 26, -9.2, 33 - step);
  c.quadraticCurveTo(-11, 39 - step, -18, 40 - step);
  c.quadraticCurveTo(-12, 42 - step, -8.5, 39.7 - step);
  c.quadraticCurveTo(-6, 40.5 - step, -6, 43 - step);
  c.quadraticCurveTo(-3.8, 36 - step, 1, 34);
  c.quadraticCurveTo(11, 28, 11, 21);
  closeCarving(c, '#968059', 2.2);
  thornLeaf(c, -23.5, 31 + step * 0.65, -1.6, 9, 3.3, false);
}

function seedCage(c: Context, inhale: number, cycle: boolean): void {
  c.save();
  c.translate(1.6, -3.8);
  c.beginPath();
  c.moveTo(0, -9);
  c.bezierCurveTo(-9.5, -6, -12, 0.5, -6.4, 7.5);
  c.quadraticCurveTo(-2.3, 11.2, 0, 12.1);
  c.bezierCurveTo(12, 4.9, 10.4, -4.2, 0, -9);
  closeCarving(c, '#52432f', 2.2);
  c.save();
  c.translate(0.4, inhale * -0.7);
  c.scale(1 + inhale * 0.09, 1 + inhale * 0.065);
  c.beginPath();
  c.moveTo(1, -5.8);
  c.bezierCurveTo(-5.4, -2, -6.6, 3.8, -1, 7);
  c.quadraticCurveTo(6.8, 4, 4.8, -0.9);
  c.quadraticCurveTo(2, -3, 1, -5.8);
  closeCarving(c, cycle ? '#7bd2ac' : '#c6ad54', 1.4);
  c.beginPath();
  c.moveTo(-1.2, 5.1);
  c.quadraticCurveTo(-1.7, 1.2, 1.2, -2.5);
  carveLine(c, cycle ? '#d8f4c1' : '#fff4b0', 1.65);
  c.restore();
  c.beginPath();
  c.moveTo(-1.2, -8);
  c.quadraticCurveTo(-11.3, -0.4, -2.8, 7.8);
  c.moveTo(1, -7.8);
  c.quadraticCurveTo(8.7, 0.7, 3.7, 5.8);
  carveLine(c, '#caaf6b', 1.8);
  c.beginPath();
  c.moveTo(-5.5, -4.3);
  c.quadraticCurveTo(1.1, -1, 4.8, 6.7);
  carveLine(c, '#6a5839', 2.1);
  carveLine(c, '#d3b775', 0.9);
  c.restore();
}

function faceLight(
  c: Context,
  breath: number,
  blink: boolean,
  dead: boolean,
  cycle: boolean,
): void {
  const light = cycle ? '#a6eed5' : '#edf2ac';
  c.beginPath();
  c.moveTo(-3.6, -37.8);
  c.quadraticCurveTo(0, -37.9, 3.8, -35);
  c.quadraticCurveTo(-0.3, blink || dead ? -36 : -31.2, -3.6, -37.8);
  c.moveTo(11.8, -37.2);
  c.quadraticCurveTo(15.7, -40.5, 17.7, -40.6);
  c.quadraticCurveTo(15.9, blink || dead ? -38.9 : -34, 11.8, -37.2);
  closeCarving(c, dead ? '#c97468' : light, 1.05);
  if (dead) {
    c.beginPath();
    c.moveTo(-2.4, -34.6);
    c.lineTo(1.3, -38);
    c.moveTo(13.7, -39.9);
    c.lineTo(16.2, -36.3);
    carveLine(c, '#bf695e', 1.3);
  } else if (!blink) {
    c.beginPath();
    c.moveTo(1.65, -36.8);
    c.lineTo(1.2, -35);
    c.moveTo(16.1, -39.1);
    c.lineTo(15.5, -37.2);
    carveLine(c, '#253e34', 1.05);
  }
  c.beginPath();
  c.moveTo(4.8, -49.8);
  c.lineTo(3, -46.7);
  c.lineTo(5.9, -44.2);
  c.lineTo(6.1, -40.9);
  c.moveTo(0, -32.2);
  c.lineTo(1.5, -30.6);
  c.lineTo(1.3, -28.8);
  c.globalAlpha *= dead ? 0.35 : 0.78 + breath * 0.16;
  carveLine(c, light, 1.25);
}

function arm(c: Context, far: boolean, drive: number): void {
  c.beginPath();
  c.moveTo(-4.5, -3.5);
  c.quadraticCurveTo(1, -7, 6.5, -2.5);
  c.quadraticCurveTo(9.5, 0.6, 9, 4);
  c.quadraticCurveTo(6, 6.5, 6.6, 11 + drive);
  c.quadraticCurveTo(3.8, 15, -1, 14);
  c.quadraticCurveTo(-5.5, 12.7, -5.4, 8);
  c.quadraticCurveTo(-7.4, 2.8, -4.5, -3.5);
  closeCarving(c, far ? '#68573e' : '#96734f', 2.35);
  c.beginPath();
  c.moveTo(-2.8, -1);
  c.quadraticCurveTo(-5.7, 6.5, -1.3, 9.3);
  c.moveTo(1.1, -1.9);
  c.quadraticCurveTo(-0.8, 2.8, 0.3, 5);
  carveLine(c, far ? '#998461' : '#bfa171', 1.45);
  c.beginPath();
  c.moveTo(-4.2, 5.4);
  c.quadraticCurveTo(-1.9, 4, -1.2, 1.3);
  c.quadraticCurveTo(0.7, 1, 2.7, 3);
  c.quadraticCurveTo(2.7, 0.4, 4.8, 0.8);
  c.lineTo(6.5, 2.4);
  carveLine(c, '#554431', 1.15);
  c.beginPath();
  c.moveTo(-3.5, 6.8);
  c.quadraticCurveTo(0, 9, 6.2, 5.6);
  carveLine(c, CEL_INK, 3.9);
  carveLine(c, '#bd9964', 1.65);
}

function vineWhip(c: Context, wave: number, drive: number, cycle: boolean): void {
  // The thorns follow the tangent of the same cubic that draws the whip out of the wrist.
  const cx = 23 + 11 * drive,
    cy = 10 - wave * 5;
  const dx = -6 + 22 * drive,
    dy = -32 + wave * 8 - drive * 10;
  const ex = 23 + 20 * drive,
    ey = -30 - wave * 9 + drive * 6;
  c.beginPath();
  c.moveTo(0, -2.2);
  c.bezierCurveTo(cx, cy - 2, dx - 0.5, dy - 1.1, ex, ey);
  c.bezierCurveTo(dx + 1.4, dy + 1, cx + 1.2, cy + 4, 0, 2.1);
  closeCarving(c, cycle ? '#60ae85' : '#83965a', 1.65);
  for (let i = 1; i <= 3; i++) {
    const t = i * 0.237,
      u = 1 - t;
    const x = 3 * u * u * t * cx + 3 * u * t * t * dx + t * t * t * ex;
    const y = 3 * u * u * t * cy + 3 * u * t * t * dy + t * t * t * ey;
    const tx = u * u * cx + 2 * u * t * (dx - cx) + t * t * (ex - dx);
    const ty = u * u * cy + 2 * u * t * (dy - cy) + t * t * (ey - dy);
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(ty, tx));
    const side = i === 2 ? -1 : 1;
    c.beginPath();
    c.moveTo(-1.8, side * 0.6);
    c.quadraticCurveTo(-0.1, side * 2.2, -2.2, side * (5.8 - t * 2.4));
    c.quadraticCurveTo(1.7, side * 3, 2.3, side * 0.6);
    closeCarving(c, '#a48b61', 1);
    c.restore();
  }
}

function movingCanes(c: Context, sway: number, drive: number, whip: number, cycle: boolean): void {
  c.save();
  c.translate(-23.3, -12);
  c.scale(1.4, 1.29);
  c.rotate(-0.48 - drive * 0.14);
  arm(c, true, 0);
  thornLeaf(c, -2.3, -0.6, -0.93, 10, 4.8, true);
  c.restore();
  c.save();
  c.translate(20.3, -17.5);
  c.rotate(-0.54 + whip * 0.55 - drive * 0.83);
  c.scale(1.23, 1.2);
  arm(c, false, drive);
  thornLeaf(c, 0, -0.5, 0.94, 11.2, 5, true);
  c.translate(2, 12);
  c.scale(1 / 1.23, 1 / 1.2);
  c.rotate(0.54 + drive * 0.23);
  vineWhip(c, sway, drive, cycle);
  c.restore();
}

function crownTips(c: Context, sway: number, open: boolean, bloom: boolean): void {
  c.save();
  c.scale(open ? 1.13 : 1, open ? 1.04 : 1);
  thornLeaf(c, -21, -62, -0.46 + sway * 0.1, open ? 13 : 9, 2.8, true);
  thornLeaf(c, 18.5, -58, 0.39 + sway * 0.1, open ? 12 : 9, 3, false);
  if (bloom) {
    // The two outer sepals open like jaws around the original braided crown.
    for (let side = -1; side <= 1; side += 2) {
      c.save();
      c.translate(side < 0 ? -21 : 17, -54);
      c.rotate(side * (1.03 + sway * 0.09));
      c.beginPath();
      c.moveTo(-2.1, 1.5);
      c.quadraticCurveTo(-7.6, -7, -3, -15);
      c.quadraticCurveTo(1, -19, 0.6, -22);
      c.quadraticCurveTo(7.5, -17, 3.7, -10.8);
      c.quadraticCurveTo(4.2, -11, 5.5, -13.4);
      c.quadraticCurveTo(4, -7, 0.7, -5.5);
      c.lineTo(1.5, 1.5);
      closeCarving(c, '#a45161', 1.9);
      c.beginPath();
      c.moveTo(-4, -9);
      c.quadraticCurveTo(-3.9, -14, -1.6, -16.4);
      carveLine(c, '#e99394', 1.1);
      c.restore();
    }
  }
  c.restore();
}

export function drawThornveilRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const open = phase >= 2;
  const drive = deadEyes ? 0 : actorAttackDrive(p);
  const moving = p.actionState === 'run';
  const hurt = p.actionState === 'hitstun' || p.hitstunTicks > 0;
  const breath = deadEyes ? -0.7 : Math.sin(time * 2.6);
  const sway = deadEyes ? 0 : Math.sin(time * 3.65 + drive);
  const step = deadEyes ? 0 : moving ? Math.sin(time * 8) * 3 : breath * 0.72;
  const scale = r / 48;

  if (isRigPartEnabled(partMask, 1)) {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    rootFeet(ctx, step, breath);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(
    (drive * 2.3 + step * 0.18) * scale,
    (-breath * 0.95 + Math.abs(step) * 0.24) * scale,
  );
  ctx.rotate(hurt ? -0.13 : drive * 0.085 + (deadEyes ? -0.09 : sway * 0.014));
  const bloom = open && isRigPartEnabled(partMask, 5);
  if (isRigPartEnabled(partMask, 3)) {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    crownTips(ctx, sway, open, bloom);
    ctx.restore();
  }
  // The root trunk, shawl, mask and unlocked flowers form a single rigid carving.
  const carving = partMask & (open ? 0x2e : 0x0e);
  if (carving) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:thornveil:${open ? 2 : 1}:${carving}`,
      r,
      2.6,
      2.6,
      1.3,
      1.72,
      (c, qr) => paintThornveilCarving(c, qr, carving, open),
      maxSpriteScale,
    );
  }
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (isRigPartEnabled(partMask, 0)) seedCage(ctx, breath, isCycle2);
  if (isRigPartEnabled(partMask, 3)) {
    ctx.save();
    faceLight(ctx, breath, !deadEyes && time % 4.7 < 0.095, deadEyes, isCycle2);
    ctx.restore();
  }
  if (isRigPartEnabled(partMask, 4))
    movingCanes(ctx, sway, drive, deadEyes ? 0 : computeWeaponWindupAngle(p), isCycle2);
  ctx.restore();
}
