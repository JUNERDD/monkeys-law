import { clamp, getFighterAwakeningDef, getFighterDef } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { drawSpinningCelSlash, drawTaperedCelSlash } from '../arena/slashFxDraw.js';
import { CEL_INK } from './celArtStyle.js';
import {
  actorAttackDrive,
  computeThreePhaseCurve,
  getAttackTiming,
  type HandPose,
} from './mascotTypes.js';

/** Velocity-space wake drawn at the projected actor origin, before the puppet turns. */
export function drawMotionAfterimages(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
): void {
  const speed = Math.hypot(p.vx, p.vy);
  if (speed < 1) return;
  const reach = 1.05 + clamp(speed / 520, 0, 1.25);
  ctx.save();
  ctx.rotate(Math.atan2(p.vy, p.vx));
  ctx.scale(r, r);
  ctx.globalAlpha *= 0.34;
  ctx.fillStyle = p.actionState === 'air_dodge' ? '#9FD9E4' : p.color;
  ctx.beginPath();
  ctx.moveTo(-0.12, -0.55);
  ctx.bezierCurveTo(-0.76, -0.61, -reach * 0.66, -0.28, -reach, -0.41);
  ctx.bezierCurveTo(-reach * 0.65, -0.07, -0.78, -0.25, -0.38, 0.28);
  ctx.quadraticCurveTo(-0.14, 0.3, -0.12, -0.55);
  ctx.fill();
  ctx.fillStyle = '#FFF2D7';
  ctx.beginPath();
  ctx.moveTo(-0.46, 0.34);
  ctx.quadraticCurveTo(-0.88, 0.33, -reach * 0.85, 0.56);
  ctx.quadraticCurveTo(-0.96, 0.36, -0.52, 0.48);
  ctx.fill();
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
  const reach = 1.15 + clamp(speed / 540, 0, 1.65);
  const curl = Math.sin(time * 15) * 0.11;
  const fiery = p.damagePct >= 120;
  ctx.save();
  ctx.rotate(Math.atan2(p.vy, p.vx));
  ctx.scale(r, r);
  ctx.globalAlpha *= 0.68;
  ctx.fillStyle = fiery ? '#CF673D' : '#A18C78';
  ctx.beginPath();
  ctx.moveTo(-0.32, -0.38);
  ctx.bezierCurveTo(-0.95, -0.52, -reach * 0.72, 0.17 + curl, -reach, -0.21 + curl);
  ctx.bezierCurveTo(-reach * 0.72, 0.39 + curl, -1.14, 0.09, -0.49, 0.42);
  ctx.fill();
  ctx.fillStyle = fiery ? '#FFD789' : '#EBCC9F';
  ctx.beginPath();
  ctx.moveTo(-0.42, -0.18);
  ctx.quadraticCurveTo(-0.99, -0.27, -reach * 0.82, 0.05 + curl);
  ctx.quadraticCurveTo(-0.91, -0.05, -0.52, 0.14);
  ctx.fill();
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

/** A hot fold gathers against the braced hand as the stored charge grows. */
export function drawSmashChargeAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  hand?: HandPose,
): void {
  const charge = clamp(p.chargeRatio, 0, 1);
  const draw = 0.32 + charge * 0.57;
  const ripple = Math.sin(time * 12) * 0.05;
  ctx.save();
  ctx.translate(hand?.x ?? r * 0.55, hand?.y ?? r * 0.32);
  ctx.rotate(hand?.angle ?? 0);
  ctx.scale(r, r);
  ctx.globalAlpha *= 0.65 + charge * 0.3;
  ctx.fillStyle = charge > 0.7 ? '#F8BD5D' : '#D78954';
  ctx.beginPath();
  ctx.moveTo(0.16, -0.2);
  ctx.bezierCurveTo(-0.06, -0.39, -draw * 0.86, -0.12, -draw, -0.46 + ripple);
  ctx.bezierCurveTo(-draw * 0.87, -0.05, -0.43, -0.08, -0.23, 0.14);
  ctx.quadraticCurveTo(-0.35, -0.21, 0.16, -0.2);
  ctx.fill();
  ctx.strokeStyle = '#FFF0BC';
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.04 + charge * 0.035;
  ctx.beginPath();
  ctx.moveTo(-0.22, 0.12);
  ctx.quadraticCurveTo(-0.34, -0.13, -0.09, -0.23);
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

/** The discharge leaves the moving wrist in the direction of the special. */
export function drawSpecialBurstAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  hand?: HandPose,
): void {
  const drive = actorAttackDrive(p);
  const thrust = Math.max(0, drive);
  const up = p.actionState === 'up_special';
  const down = p.actionState === 'down_special';
  const kit = getFighterDef(p.fighterId);
  const guard =
    down &&
    (kit?.downSpecialKind === 'thorn_counter' ||
      kit?.downSpecialKind === 'iron_bulwark' ||
      kit?.downSpecialKind === 'unblinking_stance');
  const reach = 0.42 + thrust * (guard ? 0.16 : up ? 1.05 : down ? 0.68 : 1.28);
  const bend = (up ? -0.28 : down ? 0.24 : -0.12) + Math.sin(time * 12) * 0.035;
  ctx.save();
  ctx.translate(hand?.x ?? r * 0.58, hand?.y ?? r * (up ? -0.35 : 0.33));
  ctx.rotate(up ? -1.46 : down ? 0.98 : (hand?.angle ?? 0) * 0.65);
  ctx.scale(r, r * (guard ? 1.55 : (kit?.weight ?? 1)));
  ctx.globalAlpha *= 0.5 + Math.abs(drive) * 0.4;
  ctx.fillStyle = up ? '#85CEE4' : down ? '#E3A455' : p.color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.055;
  ctx.beginPath();
  ctx.moveTo(-0.24, 0.02);
  ctx.bezierCurveTo(-0.09, -0.46, reach * 0.67, 0.02, reach, bend);
  ctx.bezierCurveTo(reach * 0.62, bend + 0.41, 0.18, -0.14, -0.06, 0.16);
  ctx.quadraticCurveTo(-0.18, 0.23, -0.24, 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFF1CA';
  ctx.beginPath();
  ctx.moveTo(-0.04, -0.13);
  ctx.quadraticCurveTo(reach * 0.22, -0.23, reach * 0.7, bend + 0.11);
  ctx.quadraticCurveTo(reach * 0.23, -0.12, 0.02, -0.03);
  ctx.fill();
  ctx.restore();
}

/** A metal glint runs across the wrist plate in the same pose as the hand. */
export function drawUltimateReadyRim(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  hand?: HandPose,
): void {
  const pulse = (1 + Math.sin(time * 4.8)) * 0.5;
  const handR = r * 0.21 * (hand?.scale ?? 1);
  ctx.save();
  ctx.translate(hand?.x ?? r * 0.6, hand?.y ?? r * 0.3);
  ctx.rotate(hand?.angle ?? 0);
  ctx.scale(handR, handR);
  ctx.globalAlpha *= 0.79 + pulse * 0.2;
  ctx.fillStyle =
    p.actionState === 'ultimate' || (p.ultimateActiveTicks ?? 0) > 0 ? '#FFCE72' : '#E3A950';
  ctx.beginPath();
  ctx.moveTo(-1.1, 0.49);
  ctx.quadraticCurveTo(-1.34, -0.67, -0.49, -0.78);
  ctx.quadraticCurveTo(0.22, -1.02, 0.83, -0.49);
  ctx.quadraticCurveTo(-0.59, -0.74, -0.69, 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#FFF2B6';
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.31;
  ctx.beginPath();
  ctx.moveTo(-0.91, 0.05 - pulse * 0.16);
  ctx.quadraticCurveTo(-0.79, -0.66, -0.23 + pulse * 0.42, -0.68);
  ctx.stroke();
  ctx.restore();
}

/** The surge rises from the weight-bearing hip and shears behind the shoulder. */
export function drawUltimateSuperAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const thrust = Math.max(0, actorAttackDrive(p));
  const travel = clamp((p.vx * p.facing) / 540, -0.31, 0.48);
  const tail = -1.34 - travel - thrust * 0.45;
  const crest = -0.92 - thrust * 0.48 + Math.sin(time * 8.5) * 0.13;
  ctx.save();
  ctx.scale(r, r);
  ctx.globalAlpha *= 0.88;
  ctx.fillStyle = getFighterAwakeningDef(p.fighterId)?.rimStrokeHex ?? '#DC9956';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 0.075;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0.34, 0.67);
  ctx.bezierCurveTo(-0.57, 1.03, -1.65, 0.68, -1.34 - travel, -0.1);
  ctx.bezierCurveTo(-1.14 - travel, -0.54, tail + 0.23, crest + 0.2, tail, crest);
  ctx.bezierCurveTo(-0.65, crest + 0.23, -1.21, 0.16, -0.34, 0.19);
  ctx.quadraticCurveTo(-0.04, 0.27, 0.34, 0.67);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFE3A4';
  ctx.beginPath();
  ctx.moveTo(0.13, 0.66);
  ctx.bezierCurveTo(-0.69, 0.9, -1.43 - travel, 0.38, -1.16 - travel, -0.32);
  ctx.bezierCurveTo(-1.28, 0.36, -0.54, 0.34, 0.13, 0.66);
  ctx.fill();
  ctx.restore();
}
