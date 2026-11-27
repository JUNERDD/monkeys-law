import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import {
  drawDirectionalWindChevronBurst,
  drawSpinningCelSlash,
  drawTaperedCelSlash,
} from '../arena/slashFxDraw.js';
import { CANVAS_GOLD } from '../arenaTheme.js';
import { CEL_INK } from './celArtStyle.js';
import { computeThreePhaseCurve, getAttackTiming } from './mascotTypes.js';

const AFTERIMAGE_ECHO_SPECS: readonly (readonly [number, number])[] = [
  [1.42, 0.16],
  [0.74, 0.28],
];

function drawSweptChevronGhost(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  sz: number,
  fill: string,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(sz * 0.82, 0);
  ctx.lineTo(-sz * 0.66, -sz * 0.72);
  ctx.lineTo(-sz * 0.26, 0);
  ctx.lineTo(-sz * 0.66, sz * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawMotionAfterimages(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
): void {
  const speed = Math.hypot(p.vx, p.vy) || 1;
  const nx = p.vx / speed;
  const ny = p.vy / speed;
  const ang = Math.atan2(ny, nx);
  const tint = p.actionState === 'air_dodge' ? '#7DD3FC' : p.color;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let i = 0; i < AFTERIMAGE_ECHO_SPECS.length; i++) {
    const spec = AFTERIMAGE_ECHO_SPECS[i]!;
    const dist = r * spec[0];
    drawSweptChevronGhost(ctx, p.x - nx * dist, p.y - ny * dist, ang, r, tint, spec[1]);
  }
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#FFFDF5';
  ctx.lineWidth = 2.0;
  for (let s = -1; s <= 1; s += 2) {
    const px = -ny * r * 0.52 * s;
    const py = nx * r * 0.52 * s;
    ctx.beginPath();
    ctx.moveTo(p.x + px - nx * r * 0.45, p.y + py - ny * r * 0.45);
    ctx.lineTo(p.x + px - nx * r * 1.95, p.y + py - ny * r * 1.95);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHighDamageKnockbackTrail(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const speed = Math.hypot(p.vx, p.vy);
  if (speed < 120) return;
  const nx = p.vx / speed;
  const ny = p.vy / speed;
  const ang = Math.atan2(ny, nx);
  const fiery = p.damagePct >= 120;

  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 1; i <= 3; i++) {
    const dist = i * 16 + Math.sin(time * 28 + i) * 2.5;
    const sz = Math.max(4, r * (0.48 - i * 0.09));
    const fill = fiery ? (i % 2 === 0 ? '#F97316' : '#FFE14D') : '#C6B59C';
    drawSweptChevronGhost(ctx, p.x - nx * dist, p.y - ny * dist, ang, sz, fill, 0.48 - i * 0.11);
  }
  ctx.restore();
}

export function drawRespawnPlatform(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(p.x, p.y + r + 8);
  ctx.fillStyle = '#FFFDF5';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.85 + Math.sin(time * 10) * 0.12;
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.lineTo(28, 0);
  ctx.lineTo(14, 12);
  ctx.lineTo(-14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawSmashChargeAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const ratio = clamp(p.chargeRatio, 0, 1);
  const pulse = (time * 3.8) % 1;
  const pullR = r + 22 - pulse * (14 + ratio * 6);
  const accent = ratio > 0.7 ? '#FFE14D' : '#FB923C';

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.68 + ratio * 0.28;
  ctx.fillStyle = accent;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(time * 2.2 + (i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(pullR - 7, 0);
    ctx.lineTo(pullR + 6 + ratio * 6, -5 - ratio * 2);
    ctx.lineTo(pullR + 2, 0);
    ctx.lineTo(pullR + 6 + ratio * 6, 5 + ratio * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const innerR = r + 4 + ratio * 5;
  ctx.globalAlpha = 0.45 + ratio * 0.35;
  ctx.strokeStyle = ratio > 0.75 ? '#FFFDF5' : accent;
  ctx.lineWidth = 2.2 + ratio * 1.4;
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 - time * 3.2;
    const rad = k % 2 === 0 ? innerR + 5 : innerR - 2;
    if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

export function drawCombatSlashArc(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
): void {
  const state = p.actionState;
  const timing = getAttackTiming(state);
  const curve = computeThreePhaseCurve(
    p.actionTick,
    timing.startupTicks,
    timing.activeTicks,
    timing.endlagTicks,
  );
  if (curve.activeAlpha <= 0.02) return;

  const isSmash = state === 'side_smash' || state === 'up_smash';
  const isMeteor = state === 'down_air';
  const isNeutralAir = state === 'neutral_air';
  const isUpMove = state === 'up_smash' || state === 'up_tilt' || state === 'up_air';
  const isForwardMove = state === 'forward_tilt' || state === 'forward_air';
  const fade = curve.activeAlpha;
  const wakeColor = isMeteor ? '#FB923C' : isSmash ? '#FFE14D' : '#7DD3FC';

  ctx.save();
  ctx.translate(p.x, p.y);
  if (isNeutralAir) {
    drawSpinningCelSlash(ctx, r + 26, 13, p.actionTick * 0.55 * p.facing, wakeColor, fade * 0.94);
    ctx.restore();
    return;
  }

  let baseAngle = p.facing === 1 ? 0 : Math.PI;
  if (isUpMove || p.attackDir === 'up') baseAngle = -Math.PI * 0.5;
  else if (isMeteor || p.attackDir === 'down') baseAngle = Math.PI * 0.5;

  drawTaperedCelSlash(ctx, {
    cx: 0,
    cy: 0,
    radius: r + (isSmash ? 44 : isMeteor ? 38 : isForwardMove || isUpMove ? 34 : 30),
    thickness: isSmash ? 24 : isMeteor ? 21 : 17,
    baseAngle,
    spread: isSmash ? 1.18 : isForwardMove ? 0.88 : 1.02,
    direction: p.facing,
    wakeColor,
    alpha: fade * 0.95,
    speedLineCount: isSmash ? 3 : 2,
    tipSparkSize: isSmash ? 11.5 : isMeteor ? 10 : 7.5,
  });
  ctx.restore();
}

export function drawSpecialBurstAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const pulse = (time * 5.2) % 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.actionState === 'up_special') {
    ctx.rotate(-Math.PI * 0.5);
    drawDirectionalWindChevronBurst(ctx, r * 1.08, 1, pulse, '#7DD3FC', 0.85 * (1 - pulse * 0.35));
  } else if (p.actionState === 'down_special') {
    ctx.lineJoin = 'round';
    ctx.fillStyle = CANVAS_GOLD;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.84;
    for (let side = -1; side <= 1; side += 2) {
      const gx = side * (r * 0.9 + pulse * 14);
      ctx.beginPath();
      ctx.moveTo(gx - side * 8, r * 0.82);
      ctx.quadraticCurveTo(gx + side * 12, r * 0.24, gx + side * 16, r * 0.58);
      ctx.quadraticCurveTo(gx + side * 4, r * 0.68, gx - side * 8, r * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else {
    drawDirectionalWindChevronBurst(
      ctx,
      r * 1.04,
      p.facing,
      pulse,
      p.color || '#38BDF8',
      0.82 * (1 - pulse * 0.35),
    );
  }
  ctx.restore();
}

export function drawUltimateReadyRim(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const pulse = 0.5 + Math.sin(time * 8) * 0.5;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = '#FFE14D';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.48 + pulse * 0.35;
  for (let i = 0; i < 3; i++) {
    const a = time * 2.8 + (i * Math.PI * 2) / 3;
    const sx = Math.cos(a) * (r * 0.96);
    const sy = -r * 0.1 + Math.sin(a * 1.5) * (r * 0.42);
    const sz = 2.8 + (i === 0 ? 1.2 : 0.4);
    ctx.beginPath();
    ctx.moveTo(sx, sy - sz);
    ctx.lineTo(sx + sz * 0.55, sy);
    ctx.lineTo(sx, sy + sz);
    ctx.lineTo(sx - sz * 0.55, sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawUltimateSuperAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const pulse = 1 + Math.sin(time * 26) * 0.08;
  ctx.save();
  ctx.translate(p.x, p.y + r * 0.82);
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = '#FFE14D';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';
  for (let i = -1; i <= 1; i++) {
    const rx = i * r * 0.52;
    const h = r * (1.28 + (i === 0 ? 0.42 : 0.08)) * pulse;
    const sway = Math.sin(time * 16 + i * 2) * 5;
    ctx.beginPath();
    ctx.moveTo(rx - 6, 0);
    ctx.quadraticCurveTo(rx + sway - 3, -h * 0.55, rx + sway * 0.5, -h);
    ctx.quadraticCurveTo(rx + sway + 5, -h * 0.5, rx + 6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
