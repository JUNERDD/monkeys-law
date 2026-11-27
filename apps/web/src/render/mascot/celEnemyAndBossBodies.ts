import type { EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import {
  CEL_INK,
  CEL_INNER_LINE,
  computePuppetStrideBob,
  drawCartoonXEyes,
  drawCelSpecularDot,
  drawChunkyTunic,
  getContourWidth,
} from './celArtStyle.js';
import { drawChapterBossBody, isChapterBossId } from './celBossBodies.js';
import {
  drawForestStalkerOrFrostSentinel,
  drawMimicOrCourier,
  drawPointyHoodGoblin,
  drawTatteredNecromancer,
} from './celEnemySpecialBodies.js';
import { drawMascotFeet } from './mascotBodiesCore.js';

const HORN_SIDES = [-1, 1] as const;
const BRUTE_EYE_SPECS: readonly (readonly [number, number])[] = [
  [0.04, 0.25],
  [0.58, 0.2],
];
const RAIDER_MOUTH_DOTS: readonly (readonly [number, number])[] = [
  [0.24, 0.36],
  [0.44, 0.36],
  [0.34, 0.56],
];
const SKELETON_EYE_SPECS: readonly (readonly [number, number])[] = [
  [0.06, 0.24],
  [0.58, 0.21],
];

function isStunnedOrDead(p: PackedPlayer, forceDeadEyes: boolean): boolean {
  return (
    forceDeadEyes ||
    p.lifecycle === 'FALLING' ||
    p.actionState === 'hitstun' ||
    p.actionState === 'dizzy'
  );
}

function drawHornedBarbarian(
  ctx: CanvasRenderingContext2D,
  r: number,
  headY: number,
  deadEyes: boolean,
  isBrute: boolean,
): void {
  const inkW = getContourWidth(r);
  drawChunkyTunic(
    ctx,
    r,
    isBrute ? '#7C2D12' : '#7C4D2B',
    '#4F2B13',
    '#3E2723',
    '#D97706',
    isBrute ? 1.24 : 1.0,
  );

  if (isBrute) {
    ctx.fillStyle = '#7C2D12';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.ellipse(-r * 0.56, r * 0.14, r * 0.42, r * 0.34, -0.25, 0, Math.PI * 2);
    ctx.ellipse(r * 0.52, r * 0.14, r * 0.38, r * 0.3, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Curved ivory barbarian bull horns
  ctx.fillStyle = '#DCD4BE';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.92;
  ctx.lineJoin = 'round';
  for (let i = 0; i < HORN_SIDES.length; i++) {
    const side = HORN_SIDES[i]!;
    ctx.beginPath();
    ctx.moveTo(side * r * 0.46, headY - r * 0.14);
    ctx.quadraticCurveTo(side * r * 1.12, headY - r * 0.24, side * r * 0.92, headY - r * 0.94);
    ctx.quadraticCurveTo(side * r * 0.66, headY - r * 0.52, side * r * 0.3, headY - r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const hr = r * (isBrute ? 0.68 : 0.62);
  ctx.fillStyle = isBrute ? '#8E7D5E' : '#B5A57E';
  ctx.beginPath();
  ctx.roundRect(-hr * 0.92, headY - hr * 0.92, hr * 1.9, hr * 1.82, hr * 0.46);
  ctx.fill();
  ctx.fillStyle = isBrute ? '#6B5D44' : '#8F7F5B';
  ctx.beginPath();
  ctx.roundRect(-hr * 0.92, headY - hr * 0.92, hr * 0.66, hr * 1.82, hr * 0.38);
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.roundRect(-hr * 0.92, headY - hr * 0.92, hr * 1.9, hr * 1.82, hr * 0.46);
  ctx.stroke();

  ctx.fillStyle = '#52525B';
  ctx.fillRect(-hr * 0.92, headY - hr * 0.86, hr * 1.9, hr * 0.36);
  ctx.strokeRect(-hr * 0.92, headY - hr * 0.86, hr * 1.9, hr * 0.36);

  if (deadEyes) {
    drawCartoonXEyes(ctx, hr * 0.06, hr * 0.58, headY - hr * 0.02, hr * 0.19);
    return;
  }

  if (isBrute) {
    for (let i = 0; i < BRUTE_EYE_SPECS.length; i++) {
      const spec = BRUTE_EYE_SPECS[i]!;
      const ex = hr * spec[0];
      const rad = hr * spec[1];
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(ex, headY, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = CEL_INK;
      ctx.beginPath();
      ctx.arc(ex + rad * 0.24, headY, rad * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#FFFDF5';
    ctx.fillRect(-hr * 0.08, headY + hr * 0.38, hr * 0.86, hr * 0.32);
    ctx.strokeRect(-hr * 0.08, headY + hr * 0.38, hr * 0.86, hr * 0.32);
  } else {
    ctx.fillStyle = CEL_INK;
    ctx.beginPath();
    ctx.arc(hr * 0.06, headY - hr * 0.04, hr * 0.13, 0, Math.PI * 2);
    ctx.arc(hr * 0.56, headY - hr * 0.04, hr * 0.13, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < RAIDER_MOUTH_DOTS.length; i++) {
      const dot = RAIDER_MOUTH_DOTS[i]!;
      ctx.beginPath();
      ctx.arc(hr * dot[0], headY + hr * dot[1], Math.max(1.5, hr * 0.075), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCartoonSkeleton(
  ctx: CanvasRenderingContext2D,
  r: number,
  headY: number,
  deadEyes: boolean,
  isDarkClone: boolean,
): void {
  const inkW = getContourWidth(r);
  const boneFill = isDarkClone ? '#DDD6FE' : '#F4F1EA';
  const boneShadow = isDarkClone ? '#A78BFA' : '#CFC9BC';
  const eyeGlow = isDarkClone ? '#E879F9' : '#22D3EE';

  drawChunkyTunic(ctx, r, '#2D2832', '#1C1821', '#475569', boneFill, 0.86);
  ctx.strokeStyle = boneFill;
  ctx.lineWidth = Math.max(2, r * 0.09);
  ctx.lineCap = 'round';
  for (let row = 0; row < 2; row++) {
    const ry = r * (0.34 + row * 0.14);
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, ry);
    ctx.lineTo(r * 0.32, ry);
    ctx.stroke();
  }

  // Oversized round cartoon cel skull
  const sr = r * 0.68;
  ctx.fillStyle = boneFill;
  ctx.beginPath();
  ctx.arc(0, headY - sr * 0.08, sr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = boneShadow;
  ctx.beginPath();
  ctx.arc(0, headY - sr * 0.08, sr * 0.94, Math.PI * 0.62, Math.PI * 1.48);
  ctx.fill();

  ctx.fillStyle = boneFill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.roundRect(-sr * 0.42, headY + sr * 0.42, sr * 1.12, sr * 0.42, 4);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, headY - sr * 0.08, sr, 0, Math.PI * 2);
  ctx.stroke();
  drawCelSpecularDot(ctx, -sr * 0.24, headY - sr * 0.56, sr * 0.22, sr * 0.12);

  ctx.lineWidth = CEL_INNER_LINE;
  for (let t = 1; t <= 2; t++) {
    const tx = -sr * 0.14 + t * sr * 0.32;
    ctx.beginPath();
    ctx.moveTo(tx, headY + sr * 0.44);
    ctx.lineTo(tx, headY + sr * 0.82);
    ctx.stroke();
  }

  if (deadEyes) {
    drawCartoonXEyes(ctx, sr * 0.06, sr * 0.58, headY - sr * 0.06, sr * 0.21);
  } else {
    for (let i = 0; i < SKELETON_EYE_SPECS.length; i++) {
      const spec = SKELETON_EYE_SPECS[i]!;
      const ex = sr * spec[0];
      const er = sr * spec[1];
      ctx.fillStyle = CEL_INK;
      ctx.beginPath();
      ctx.arc(ex, headY - sr * 0.06, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = eyeGlow;
      ctx.beginPath();
      ctx.arc(ex + er * 0.18, headY - sr * 0.06, er * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBastionKnight(
  ctx: CanvasRenderingContext2D,
  r: number,
  headY: number,
  deadEyes: boolean,
): void {
  const inkW = getContourWidth(r);
  drawChunkyTunic(ctx, r, '#475569', '#334155', '#1E293B', '#EAB308', 1.08);

  const hw = r * 0.66;
  const hh = r * 0.72;
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.roundRect(-hw * 0.9, headY - hh * 0.82, hw * 1.88, hh * 1.64, r * 0.2);
  ctx.fill();
  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.roundRect(-hw * 0.9, headY - hh * 0.82, hw * 0.68, hh * 1.64, r * 0.16);
  ctx.fill();
  ctx.fillStyle = '#EAB308';
  ctx.fillRect(hw * 0.22, headY - hh * 0.8, hw * 0.24, hh * 1.6);
  ctx.fillRect(-hw * 0.12, headY - hh * 0.16, hw * 1.08, hh * 0.24);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.roundRect(-hw * 0.9, headY - hh * 0.82, hw * 1.88, hh * 1.64, r * 0.2);
  ctx.stroke();

  if (deadEyes) {
    drawCartoonXEyes(ctx, hw * 0.08, hw * 0.6, headY - hh * 0.04, hw * 0.22);
  } else {
    ctx.fillStyle = CEL_INK;
    ctx.fillRect(hw * 0.02, headY - hh * 0.1, hw * 0.76, hh * 0.16);
  }

  // Bold Heater Shield
  const sx = r * 0.62;
  const sy = r * 0.22;
  ctx.fillStyle = '#64748B';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(sx - r * 0.34, sy - r * 0.44);
  ctx.lineTo(sx + r * 0.38, sy - r * 0.44);
  ctx.lineTo(sx + r * 0.34, sy + r * 0.16);
  ctx.quadraticCurveTo(sx + r * 0.04, sy + r * 0.58, sx - r * 0.34, sy + r * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#EAB308';
  ctx.fillRect(sx - r * 0.04, sy - r * 0.34, r * 0.14, r * 0.68);
  ctx.fillRect(sx - r * 0.24, sy - r * 0.1, r * 0.52, r * 0.14);
}

/**
 * Renders all 11 PvE Enemy archetypes and all 8 Chapter Bosses as articulated
 * hand-inked 2D vector-cel rigs.
 */
export function drawEnemyOrBossPuppetBody(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  enemyKind: EnemyArchetypeId,
  r: number,
  time: number,
  forceDeadEyes = false,
): void {
  const deadEyes = isStunnedOrDead(p, forceDeadEyes);
  const bob = forceDeadEyes ? 0 : computePuppetStrideBob(p, r, time);
  const headY = -r * 0.22 + bob;

  drawMascotFeet(ctx, p, r, time, enemyKind === 'abyss_shade' ? '#475569' : '#2B2420');

  if (isChapterBossId(enemyKind)) {
    drawChapterBossBody(ctx, enemyKind, r, p, time, deadEyes);
    return;
  }

  switch (enemyKind) {
    case 'ironpaw_raider':
      drawHornedBarbarian(ctx, r, headY, deadEyes, false);
      break;
    case 'siege_brute':
      drawHornedBarbarian(ctx, r, headY - r * 0.08, deadEyes, true);
      break;
    case 'abyss_shade':
      drawCartoonSkeleton(ctx, r, headY, deadEyes, false);
      break;
    case 'dark_clone':
      drawCartoonSkeleton(ctx, r, headY, deadEyes, true);
      break;
    case 'bastion_knight':
      drawBastionKnight(ctx, r, headY, deadEyes);
      break;
    case 'bomb_goblin':
      drawPointyHoodGoblin(ctx, r, headY, deadEyes);
      break;
    case 'necromancer_adept':
      drawTatteredNecromancer(ctx, r, headY, deadEyes, time);
      break;
    case 'vine_stalker':
    case 'frost_sentinel':
      drawForestStalkerOrFrostSentinel(ctx, enemyKind, r, headY, deadEyes);
      break;
    case 'treasure_mimic':
    case 'peach_courier':
      drawMimicOrCourier(ctx, enemyKind, r, headY, deadEyes, time);
      break;
  }
}
