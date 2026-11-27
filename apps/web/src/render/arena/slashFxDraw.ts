import { CEL_INK } from '../mascot/celArtStyle.js';
import { resolveParticleAtlasMeta } from './particlePresets.js';
import type { PooledParticle } from './particlePresets.js';
import { blitParticleAtlasSprite } from './particleSpriteAtlas.js';
import type { ParticleAtlasSurface } from './particleSpriteAtlas.js';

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

function drawFourPointTipSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  tint: string,
): void {
  if (size <= 1.2) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const rad = k % 2 === 0 ? size * (k % 4 === 0 ? 1.32 : 0.92) : size * 0.24;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.45);
  ctx.lineTo(size * 0.16, 0);
  ctx.lineTo(0, size * 0.45);
  ctx.lineTo(-size * 0.16, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Unified hand-inked 2D cel tapered slash smear ribbon:
 * variable-width warm-ink contour, move/elemental wake band, blazing white leading core,
 * 2-3 directional speedlines, and an asymmetric 4-point impact spark at the blade tip.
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
    drawFourPointTipSpark(ctx, headX, headY, tipSparkSize, headA + 0.35 * direction, wakeColor);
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

/**
 * Shape-first cel impact shock-arcs & cross-slash burst (NO generic overlapping plain circles!).
 */
export function drawImpactShockBurst(
  ctx: CanvasRenderingContext2D,
  p: PooledParticle,
  progress: number,
  alpha: number,
  atlas: ParticleAtlasSurface | null,
): void {
  const isShockwave = p.preset === 'shockwave';
  const spread = p.size * 0.7 + progress * (isShockwave ? 58 : 34);
  const arcR = Math.max(8, (isShockwave ? 22 : 14) * (1 - progress * 0.42));
  const spriteId = resolveParticleAtlasMeta(p);

  if (spriteId === 'heal_cross_mint') {
    ctx.globalAlpha = alpha * 0.92;
    if (atlas) {
      blitParticleAtlasSprite(ctx, atlas, 'heal_cross_mint', p.x, p.y - progress * 24, arcR);
    } else {
      const s = arcR * 0.85;
      ctx.fillStyle = '#34D399';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.rect(p.x - s * 0.3, p.y - s, s * 0.6, s * 2);
      ctx.rect(p.x - s, p.y - s * 0.3, s * 2, s * 0.6);
      ctx.fill();
      ctx.stroke();
    }
    return;
  }

  const axis = p.rotation;
  const cosA = Math.cos(axis);
  const sinA = Math.sin(axis);
  ctx.globalAlpha = alpha * (isShockwave ? 0.86 : 0.78);
  for (let side = -1; side <= 1; side += 2) {
    ctx.save();
    ctx.translate(p.x + cosA * spread * side, p.y + sinA * spread * side);
    ctx.rotate(side > 0 ? axis : axis + Math.PI);
    if (atlas && spriteId) {
      blitParticleAtlasSprite(ctx, atlas, spriteId, 0, 0, arcR);
    } else {
      ctx.fillStyle = p.variant === 0 ? '#FFFFFF' : '#FFE14D';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-arcR * 0.25, -arcR * 1.05);
      ctx.quadraticCurveTo(arcR * 0.92, 0, -arcR * 0.25, arcR * 1.05);
      ctx.quadraticCurveTo(arcR * 0.35, 0, -arcR * 0.25, -arcR * 1.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  if (atlas && progress < 0.32) {
    ctx.globalAlpha = alpha * (1 - progress / 0.32) * 0.92;
    blitParticleAtlasSprite(ctx, atlas, 'cross_slash_flash', p.x, p.y, arcR * 0.95);
  }
}
