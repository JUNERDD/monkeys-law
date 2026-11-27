import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_GOLD } from '../arenaTheme.js';
import { CEL_INK } from './celArtStyle.js';
import { computeThreePhaseCurve, getAttackTiming } from './mascotTypes.js';

const AFTERIMAGE_ECHO_SPECS: readonly (readonly [number, number])[] = [
  [1.35, 0.14],
  [0.7, 0.26],
];

export function drawMotionAfterimages(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
): void {
  const speed = Math.hypot(p.vx, p.vy) || 1;
  const nx = p.vx / speed;
  const ny = p.vy / speed;
  for (let i = 0; i < AFTERIMAGE_ECHO_SPECS.length; i++) {
    const spec = AFTERIMAGE_ECHO_SPECS[i]!;
    const dist = r * spec[0];
    ctx.save();
    ctx.translate(p.x - nx * dist, p.y - ny * dist);
    ctx.globalAlpha = spec[1];
    ctx.fillStyle = p.actionState === 'air_dodge' ? '#E0F2FE' : p.color;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.04, r * 0.78, r * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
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
  const fiery = p.damagePct >= 120;

  ctx.save();
  for (let i = 1; i <= 3; i++) {
    const dist = i * 15 + Math.sin(time * 28 + i) * 2;
    const rad = Math.max(3, r * (0.42 - i * 0.08));
    ctx.globalAlpha = 0.34 - i * 0.08;
    ctx.fillStyle = fiery ? (i % 2 === 0 ? '#F97316' : '#FFE14D') : '#B8A68E';
    ctx.beginPath();
    ctx.arc(p.x - nx * dist, p.y - ny * dist, rad, 0, Math.PI * 2);
    ctx.fill();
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
  const pulse = 1 + Math.sin(time * 28) * 0.08;
  const ringR = (r + 8 + ratio * 8) * pulse;
  const innerW = 3.2 + ratio * 3.5;
  ctx.save();
  ctx.globalAlpha = 0.56 + ratio * 0.34;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = innerW + 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = ratio > 0.7 ? '#FFE14D' : '#FB923C';
  ctx.lineWidth = innerW;
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a sweeping flat white (`#FFFFFF`) cel crescent blade smear
 * with a subtle pale-cyan/gold inner rim (zero grey pipe outlines, zero `vfx-atlas` stamps).
 */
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
  if (curve.activeAlpha <= 0.02) {
    return;
  }

  const isSmash = state === 'side_smash' || state === 'up_smash';
  const isMeteor = state === 'down_air';
  const isNeutralAir = state === 'neutral_air';
  const isUpMove = state === 'up_smash' || state === 'up_tilt' || state === 'up_air';
  const isForwardMove = state === 'forward_tilt' || state === 'forward_air';
  const fade = curve.activeAlpha;

  ctx.save();
  ctx.translate(p.x, p.y);

  if (isNeutralAir) {
    const outerR = r + 26;
    const innerR = r + 14;
    ctx.globalAlpha = 0.9 * fade;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, outerR, -0.35, Math.PI * 1.45);
    ctx.arc(0, 0, innerR, Math.PI * 1.45, -0.35, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.globalAlpha = 0.55 * fade;
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, innerR + 2, -0.2, Math.PI * 1.3);
    ctx.stroke();
    ctx.restore();
    return;
  }

  let baseAngle = p.facing === 1 ? 0 : Math.PI;
  if (isUpMove || p.attackDir === 'up') {
    baseAngle = -Math.PI * 0.5;
  } else if (isMeteor || p.attackDir === 'down') {
    baseAngle = Math.PI * 0.5;
  }

  const arcRadius = r + (isSmash ? 44 : isMeteor ? 38 : isForwardMove || isUpMove ? 34 : 30);
  const spread = isSmash ? 1.18 : isForwardMove ? 0.86 : 1.02;
  const bellyDepth = isSmash ? 24 : 18;
  const innerRadius = Math.max(r * 0.42, arcRadius - bellyDepth);
  const startA = baseAngle - spread;
  const endA = baseAngle + spread;
  const midA = baseAngle;
  const accentEdge = isMeteor ? '#FDBA74' : isSmash ? '#FEF08A' : '#BAE6FD';

  // Sweeping hand-inked tapered crescent polygon
  const tipStartX = Math.cos(startA) * (arcRadius * 0.94);
  const tipStartY = Math.sin(startA) * (arcRadius * 0.94);
  const midOuterX = Math.cos(midA) * (arcRadius + (isSmash ? 10 : 6));
  const midOuterY = Math.sin(midA) * (arcRadius + (isSmash ? 10 : 6));
  const tipEndX = Math.cos(endA) * (arcRadius * 0.96);
  const tipEndY = Math.sin(endA) * (arcRadius * 0.96);
  const midInnerX = Math.cos(midA - 0.1 * p.facing) * innerRadius;
  const midInnerY = Math.sin(midA - 0.1 * p.facing) * innerRadius;

  // 1) Pure flat-white main blade crescent fill
  ctx.globalAlpha = 0.92 * fade;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(tipStartX, tipStartY);
  ctx.quadraticCurveTo(midOuterX, midOuterY, tipEndX, tipEndY);
  ctx.quadraticCurveTo(midInnerX, midInnerY, tipStartX, tipStartY);
  ctx.closePath();
  ctx.fill();

  // 2) Subtle pale-cyan/gold inner crescent accent stripe
  const rimInnerX = Math.cos(midA - 0.08 * p.facing) * (innerRadius + bellyDepth * 0.28);
  const rimInnerY = Math.sin(midA - 0.08 * p.facing) * (innerRadius + bellyDepth * 0.28);
  ctx.globalAlpha = 0.62 * fade;
  ctx.fillStyle = accentEdge;
  ctx.beginPath();
  ctx.moveTo(tipStartX, tipStartY);
  ctx.quadraticCurveTo(rimInnerX, rimInnerY, tipEndX, tipEndY);
  ctx.quadraticCurveTo(midInnerX, midInnerY, tipStartX, tipStartY);
  ctx.closePath();
  ctx.fill();

  // 3) Hairline outer leading edge definition so white crescent reads sharply on light stone
  ctx.globalAlpha = 0.34 * fade;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tipStartX, tipStartY);
  ctx.quadraticCurveTo(midOuterX, midOuterY, tipEndX, tipEndY);
  ctx.stroke();

  ctx.restore();
}

export function drawSpecialBurstAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const isUpSpecial = p.actionState === 'up_special';
  const isDownSpecial = p.actionState === 'down_special';
  ctx.save();
  ctx.translate(p.x, p.y + r * 0.84);

  const rx = r * 1.18 + Math.sin(time * 22) * 2.5;
  const ry = Math.max(6, r * 0.28);
  ctx.globalAlpha = 0.72;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (isUpSpecial) {
    ctx.ellipse(0, -r * 0.4, rx, ry, 0, Math.PI, Math.PI * 2);
  } else {
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.4;
  ctx.stroke();
  ctx.strokeStyle = isDownSpecial ? CANVAS_GOLD : '#FFFDF5';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
}

export function drawUltimateReadyRim(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  // Subtle rising gold cel sparkles around shoulders instead of a loud neon ground ellipse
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
    const sz = 2.6 + (i === 0 ? 1.2 : 0.4);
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

  // Hand-inked golden cel flame licks rising behind fighter (no neon disc!)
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
