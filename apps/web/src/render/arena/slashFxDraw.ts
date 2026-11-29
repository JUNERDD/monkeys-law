import { CEL_INK } from '../mascot/celArtStyle.js';
import { drawImpactFlare } from './impactFlareDraw.js';
import type { Particle } from './types.js';

const HEAL_RING_COLORS = new Set([
  '#4ADE80',
  '#4ade80',
  '#34D399',
  '#34d399',
  '#10B981',
  '#10b981',
  '#84CC16',
  '#84cc16',
  '#8AC926',
  '#8ac926',
  '#BBF7D0',
  '#bbf7d0',
]);

export interface TaperedSlashSpec {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly thickness: number;
  readonly baseAngle: number;
  readonly spread: number;
  readonly direction: 1 | -1;
  readonly wakeColor: string;
  readonly coreColor?: string;
  readonly alpha: number;
  readonly speedLineCount?: number;
  readonly tipSparkSize?: number;
}

/**
 * Unified hand-inked 2D cel tapered slash smear ribbon:
 * variable-width warm-ink contour, move/elemental wake band, blazing white leading core,
 * 2-3 directional speedlines, and a hot edge that follows the blade tip.
 */
export function drawTaperedCelSlash(ctx: CanvasRenderingContext2D, spec: TaperedSlashSpec): void {
  const {
    cx,
    cy,
    radius,
    thickness,
    baseAngle,
    spread,
    direction,
    wakeColor,
    coreColor = '#FFFFFF',
    alpha,
    speedLineCount = 3,
    tipSparkSize = Math.max(6, thickness * 0.48),
  } = spec;
  if (alpha <= 0.02 || radius <= 2) return;

  const tailA = baseAngle - spread * direction;
  const headA = baseAngle + spread * direction;
  const midA = baseAngle + spread * 0.18 * direction;
  const wakeMidA = baseAngle - spread * 0.06 * direction;

  const outerMidR = radius + thickness * 0.34;
  const innerMidR = Math.max(4, radius - thickness * 0.78);
  const coreInnerR = Math.max(4, radius - thickness * 0.34);

  const tailX = cx + Math.cos(tailA) * (radius * 0.88);
  const tailY = cy + Math.sin(tailA) * (radius * 0.88);
  const headX = cx + Math.cos(headA) * (radius * 1.03);
  const headY = cy + Math.sin(headA) * (radius * 1.03);
  const outerCtrlX = cx + Math.cos(midA) * (outerMidR * 1.12);
  const outerCtrlY = cy + Math.sin(midA) * (outerMidR * 1.12);
  const innerCtrlX = cx + Math.cos(wakeMidA) * (innerMidR * 1.02);
  const innerCtrlY = cy + Math.sin(wakeMidA) * (innerMidR * 1.02);
  const coreCtrlX = cx + Math.cos(midA - 0.04 * direction) * (coreInnerR * 1.06);
  const coreCtrlY = cy + Math.sin(midA - 0.04 * direction) * (coreInnerR * 1.06);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1) Move/element-tinted outer wake ribbon + warm-ink cel outline
  ctx.globalAlpha = 0.88 * alpha;
  ctx.fillStyle = wakeColor;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.quadraticCurveTo(outerCtrlX, outerCtrlY, headX, headY);
  ctx.quadraticCurveTo(innerCtrlX, innerCtrlY, tailX, tailY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 2) Bright leading blade core stripe nested along the cutting edge
  ctx.globalAlpha = 0.96 * alpha;
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.quadraticCurveTo(outerCtrlX, outerCtrlY, headX, headY);
  ctx.quadraticCurveTo(coreCtrlX, coreCtrlY, tailX, tailY);
  ctx.closePath();
  ctx.fill();

  // 3) Crisp warm-ink leading cutting-edge accent
  ctx.globalAlpha = 0.72 * alpha;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.quadraticCurveTo(outerCtrlX, outerCtrlY, headX, headY);
  ctx.stroke();

  // 4) 2-3 tapered directional speedlines along the wake
  const lines = Math.min(3, Math.max(0, speedLineCount));
  for (let i = 0; i < lines; i++) {
    const laneR =
      radius + (i === 0 ? thickness * 0.36 : i === 1 ? -thickness * 0.42 : thickness * 0.16);
    const a0 = tailA + (0.18 + i * 0.14) * spread * direction;
    const a1 = headA - (0.08 + i * 0.12) * spread * direction;
    const am = (a0 + a1) * 0.5;
    const sx = cx + Math.cos(a0) * laneR;
    const sy = cy + Math.sin(a0) * laneR;
    const mx = cx + Math.cos(am) * (laneR * 1.06);
    const my = cy + Math.sin(am) * (laneR * 1.06);
    const ex = cx + Math.cos(a1) * laneR;
    const ey = cy + Math.sin(a1) * laneR;

    ctx.globalAlpha = (0.72 - i * 0.16) * alpha;
    ctx.strokeStyle = i === 1 ? wakeColor : '#FFFDF5';
    ctx.lineWidth = Math.max(1.4, (2.6 - i * 0.55) * alpha);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();
  }

  // 5) Crisp tip impact spark at the leading edge
  if (tipSparkSize > 1.5) {
    ctx.globalAlpha = 0.94 * alpha;
    ctx.translate(headX, headY);
    ctx.rotate(headA + Math.PI * 0.5 * direction);
    drawImpactFlare(ctx, tipSparkSize, wakeColor, 0.55 * direction);
  }
  ctx.restore();
}

/**
 * Twin opposing tapered cel crescent ribbons for spinning / neutral-air sweeps
 * (replaces flat circular arcs with directional motion choreography).
 */
export function drawSpinningCelSlash(
  ctx: CanvasRenderingContext2D,
  outerR: number,
  thickness: number,
  phaseAngle: number,
  wakeColor: string,
  alpha: number,
): void {
  drawTaperedCelSlash(ctx, {
    cx: 0,
    cy: 0,
    radius: outerR,
    thickness,
    baseAngle: phaseAngle,
    spread: 1.05,
    direction: 1,
    wakeColor,
    alpha,
    speedLineCount: 2,
    tipSparkSize: Math.max(6, thickness * 0.46),
  });
  drawTaperedCelSlash(ctx, {
    cx: 0,
    cy: 0,
    radius: outerR * 0.94,
    thickness: thickness * 0.85,
    baseAngle: phaseAngle + Math.PI,
    spread: 0.96,
    direction: 1,
    wakeColor,
    alpha: alpha * 0.86,
    speedLineCount: 2,
    tipSparkSize: Math.max(5, thickness * 0.38),
  });
}

/**
 * Directional cel-inked wind-chevron & speedline burst for dashes, jumps, and specials
 * (replaces generic expanding circles).
 */
export function drawDirectionalWindChevronBurst(
  ctx: CanvasRenderingContext2D,
  radius: number,
  facing: 1 | -1,
  progress: number,
  accentColor: string,
  alpha: number,
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (let i = 0; i < 3; i++) {
    const spreadX = facing * (radius * (0.45 + progress * 0.95) - i * 11);
    const h = radius * (0.72 - i * 0.14) * (1 - progress * 0.25);
    const w = radius * (0.42 - i * 0.06);
    ctx.globalAlpha = alpha * (0.9 - i * 0.22);
    ctx.fillStyle = i === 0 ? '#FFFDF5' : accentColor;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = i === 0 ? 2.4 : 2.0;
    ctx.beginPath();
    ctx.moveTo(spreadX - facing * w, -h);
    ctx.lineTo(spreadX + facing * w * 0.85, 0);
    ctx.lineTo(spreadX - facing * w, h);
    ctx.lineTo(spreadX - facing * w * 0.36, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Twin upper/lower kinetic speedlines
  ctx.globalAlpha = alpha * 0.78;
  ctx.strokeStyle = '#FFFDF5';
  ctx.lineWidth = 2.0;
  for (let s = -1; s <= 1; s += 2) {
    const ly = s * radius * 0.56;
    const x0 = -facing * radius * (0.55 + progress * 0.35);
    const x1 = facing * radius * (0.9 + progress * 0.7);
    ctx.beginPath();
    ctx.moveTo(x0, ly);
    ctx.lineTo(x1, ly);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawImpactShockBurst(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  progress: number,
  alpha: number,
): void {
  const shock = p.preset === 'shockwave';
  const spread = p.size * 0.65 + progress * (shock ? 57 : 34);
  const reach = (shock ? 22 : 14) * (1 - progress * 0.42);
  if (!shock && HEAL_RING_COLORS.has(p.color)) {
    const arm = reach * 0.78;
    const stem = arm * 0.35;
    const y = p.y - progress * 24;
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.rect(p.x - stem, y - arm, stem * 2, arm * 2);
    ctx.rect(p.x - arm, y - stem, arm * 2, stem * 2);
    ctx.fill();
    return;
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.globalAlpha = alpha * 0.86;
  ctx.fillStyle = p.color;
  ctx.beginPath();
  for (let side = -1; side <= 1; side += 2) {
    const x = spread * side;
    ctx.moveTo(x - side * reach * 0.24, -reach);
    ctx.quadraticCurveTo(x + side * reach, -reach * 0.12, x - side * reach * 0.32, reach);
    ctx.quadraticCurveTo(
      x + side * reach * (0.3 + progress * 0.4),
      0,
      x - side * reach * 0.24,
      -reach,
    );
    ctx.closePath();
  }
  ctx.fill();
  if (progress < 0.32) {
    ctx.globalAlpha = alpha;
    drawImpactFlare(ctx, reach * (1 - progress / 0.32), p.color, p.spin >= 0 ? 0.65 : -0.65);
  }
  ctx.restore();
}
