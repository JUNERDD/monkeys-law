import { CEL_INK } from '../arenaTheme.js';
import {
  drawFuseEmber,
  fillPawStamp,
  fillSurfaceReflection,
  type SurfaceCurve,
} from './materialReflection.js';

// Normalized along the facets of the four spires and the chest's shallow crowned lid.
const MAIN_FACET: SurfaceCurve = [-0.05, -0.91, -0.14, -0.49, -0.22, -0.12];
const LEFT_FACET: SurfaceCurve = [-0.87, -0.2, -0.61, 0.12, -0.4, 0.4];
const RIGHT_FACET: SurfaceCurve = [0.83, -0.31, 0.69, -0.04, 0.45, 0.3];
const REAR_FACET: SurfaceCurve = [0.45, -0.61, 0.4, -0.42, 0.31, -0.16];
const ARCADE_FACETS = [LEFT_FACET, REAR_FACET, RIGHT_FACET] as const;
const LID_RIM: SurfaceCurve = [-0.74, -0.72, 0, -0.98, 0.73, -0.72];

export function drawCrystalReflection(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  color: string,
): void {
  const travel = 0.5 + 0.5 * Math.sin(time * 2.65);
  ctx.save();
  ctx.globalAlpha *= 0.28 + 0.55 * (1 - (2 * travel - 1) ** 2);
  ctx.fillStyle = color;
  fillSurfaceReflection(ctx, LEFT_FACET, w * 0.5, h * 0.5, travel, Math.min(3.6, w * 0.08));
  ctx.restore();
}

export function drawCorruptionVeins(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pulse = 0.5 + 0.5 * Math.sin(time * 5.1);
  ctx.save();
  const alpha = ctx.globalAlpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#57324F';
  ctx.lineWidth = Math.min(3.8, hw * 0.16);
  ctx.beginPath();
  ctx.moveTo(-hw * 0.09, -hh * 0.61);
  ctx.quadraticCurveTo(-hw * 0.08, -hh * 0.36, hw * 0.13, -hh * 0.17);
  ctx.lineTo(hw * 0.04, hh * 0.01);
  ctx.quadraticCurveTo(hw * 0.13, hh * 0.1, hw * 0.08, hh * 0.3);
  ctx.moveTo(hw * 0.13, -hh * 0.17);
  ctx.quadraticCurveTo(hw * 0.21, -hh * 0.22, hw * 0.21, -hh * 0.3);
  ctx.stroke();
  ctx.globalAlpha = alpha * (0.34 + 0.58 * pulse);
  ctx.strokeStyle = '#F2C9E6';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.fillStyle = '#F8DCEF';
  fillSurfaceReflection(ctx, REAR_FACET, hw, hh, pulse, Math.min(3.1, hw * 0.13));
  ctx.restore();
}

export function drawGoldenPawSeal(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const travel = 0.5 + 0.5 * Math.sin(time * 2.3);
  ctx.save();
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * (0.62 + 0.3 * travel);
  ctx.fillStyle = '#FFF2BE';
  fillSurfaceReflection(ctx, MAIN_FACET, hw, hh, travel, Math.min(4.2, hw * 0.19), 0.72);
  // The mark is struck into the front of the rock supporting the gold spires.
  ctx.translate(-hw * 0.08, hh * 0.73);
  ctx.rotate(-0.12);
  const size = Math.min(hw * 0.32, hh * 0.23);
  ctx.fillStyle = '#DBB877';
  fillPawStamp(ctx, 0, 0, size);
  ctx.restore();
}

export function drawTreasureChestGlint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isPopped: boolean,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const seam = -hh * 0.14;
  const travel = 0.5 + 0.5 * Math.sin(time * 2.7);
  ctx.save();
  const alpha = ctx.globalAlpha;
  if (isPopped) {
    // The lid pivots up on the left. The visible gap widens toward the right strap.
    const left = Math.max(-hw * 0.74, -20);
    const right = hw * 0.9;
    ctx.fillStyle = '#DEA25C';
    ctx.beginPath();
    ctx.moveTo(left, seam);
    ctx.lineTo(right, seam - 4 - right * 0.12);
    ctx.lineTo(right, seam);
    ctx.quadraticCurveTo(hw * 0.05, seam + 0.9, left, seam);
    ctx.fill();
    ctx.globalAlpha = alpha * (0.67 + 0.28 * travel);
    ctx.fillStyle = '#FFF0AA';
    ctx.beginPath();
    ctx.moveTo(hw * 0.1, seam - 0.8);
    ctx.quadraticCurveTo(hw * 0.56, seam - 1.8, hw * 0.86, seam - 4.7);
    ctx.quadraticCurveTo(hw * 0.62, seam - 0.4, hw * 0.1, seam - 0.8);
    ctx.fill();
    ctx.translate(0, -6);
    ctx.rotate(-0.12);
  }
  ctx.globalAlpha = alpha * (0.4 + 0.5 * travel);
  ctx.fillStyle = '#FFE7AA';
  fillSurfaceReflection(ctx, LID_RIM, hw, hh, travel, Math.min(3.2, w * 0.06));
  // Pick up the edge of the hinged clasp in its actual lid coordinates.
  ctx.strokeStyle = '#FFF1C7';
  ctx.lineWidth = 1.45;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5.4, seam - 2.0);
  ctx.quadraticCurveTo(-5.6, seam - 4.0, -3.8, seam - 4.0);
  ctx.lineTo(-0.4 + 3 * travel, seam - 4.0);
  ctx.stroke();
  ctx.restore();
}

export function drawBarrelIgniteOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fuseRatio: number,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const ratio = Math.max(0, Math.min(1, fuseRatio));
  const socket = -hw * 0.34;
  const span = Math.min(hw * 1.04, 25);
  const lift = Math.min(12, hh * 0.43);
  // The unburnt length itself shows time remaining. The hot end follows the braided fuse.
  const tipX = socket + span * ratio;
  const tipY = -hh + 0.3 - lift * ratio * (2 - ratio);
  const flicker = Math.sin(time * 17.2) * 1.7;
  const flame = 5.8 + (1 - ratio) * 6.2 + flicker * 0.4;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.7;
  ctx.beginPath();
  ctx.moveTo(socket, -hh + 0.3);
  ctx.quadraticCurveTo(socket + span * ratio * 0.5, -hh + 0.3 - lift * ratio, tipX, tipY);
  ctx.stroke();
  ctx.strokeStyle = '#CDAB75';
  ctx.lineWidth = 1.65;
  ctx.stroke();
  drawFuseEmber(ctx, tipX, tipY, flame, flicker, ratio < 0.35);
  ctx.restore();
}

export function drawOracleMonolithRunes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const travel = 0.5 + Math.sin(time * 2.5) * 0.5;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3D6471';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.24, -hh * 0.13);
  ctx.quadraticCurveTo(-hw * 0.03, -hh * 0.39, hw * 0.2, -hh * 0.19);
  ctx.quadraticCurveTo(hw * 0.01, -hh * 0.04, -hw * 0.24, -hh * 0.13);
  ctx.moveTo(-hw * 0.025, -hh * 0.11);
  ctx.lineTo(-hw * 0.01, hh * 0.06);
  ctx.lineTo(hw * 0.1, hh * 0.13);
  ctx.stroke();
  ctx.globalAlpha *= 0.62 + travel * 0.3;
  ctx.strokeStyle = '#C3F1DF';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.fillStyle = '#D7F8E8';
  fillSurfaceReflection(ctx, MAIN_FACET, hw, hh, travel, Math.min(3.6, hw * 0.14));
  ctx.restore();
}

export function drawArcadeCrystalResonance(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  ctx.save();
  const alpha = ctx.globalAlpha;
  for (let i = 0; i < ARCADE_FACETS.length; i++) {
    const phase = 0.5 + 0.5 * Math.sin(time * 4.4 + i * 2.2);
    ctx.globalAlpha = alpha * (0.3 + 0.64 * phase);
    ctx.fillStyle = i === 1 ? '#CAE9F1' : '#9FE6D0';
    fillSurfaceReflection(ctx, ARCADE_FACETS[i]!, w * 0.5, h * 0.5, phase, 2.9, 0.7);
  }
  ctx.restore();
}
