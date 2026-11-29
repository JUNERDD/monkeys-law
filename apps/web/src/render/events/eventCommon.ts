import { clamp } from '@monkeys-law/shared';
import type { PackedArena, PackedEntity, PackedZone } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_FONT_BADGE, CANVAS_VERMILION } from '../arenaTheme.js';
import { measureCachedTextWidth } from '../canvasRenderUtils.js';
import { drawFlowStrands, hasWorldBox, visibleColumnTop } from './eventFootprint.js';

export type EntitySilhouetteDrawer = (
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity,
  r: number,
  time: number,
  baseAlpha: number,
  maxSpriteScale?: number,
  viewport?: WorldBounds,
  renderY?: number,
  groundOffsetY?: number,
) => void;

export interface ZoneSilhouetteContext {
  readonly zone: PackedZone;
  readonly w: number;
  readonly h: number;
  readonly hw: number;
  readonly hh: number;
  readonly r: number;
  readonly isRectShape: boolean;
  readonly maxFillAlpha: number;
  readonly maxStrokeAlpha: number;
  readonly time: number;
  readonly groundOffsetY?: number;
}

export type ZoneSilhouetteDrawer = (
  ctx: CanvasRenderingContext2D,
  zctx: ZoneSilhouetteContext,
  arena?: PackedArena,
) => void;

export function resolveCaption(
  label: string | undefined,
  labelZh: string | undefined,
  locale: 'en' | 'zh-CN',
): string | null {
  if (locale === 'zh-CN' && labelZh) return labelZh;
  if (label) return label;
  if (labelZh) return labelZh;
  return null;
}

export function safeFinite(val: number | undefined, fallback: number): number {
  return val !== undefined && Number.isFinite(val) ? val : fallback;
}

export function safePositiveDim(
  val: number | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (val === undefined || !Number.isFinite(val) || val <= 0) {
    return clamp(fallback, min, max);
  }
  return clamp(val, min, max);
}

export function drawCaptionPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  yOffset: number,
  accentColor: string,
  maxAlpha = 0.94,
): void {
  ctx.save();
  try {
    ctx.globalAlpha = Math.min(ctx.globalAlpha, maxAlpha);
    ctx.font = CANVAS_FONT_BADGE;
    const textW = measureCachedTextWidth(ctx, CANVAS_FONT_BADGE, text);
    const pillW = Math.max(44, textW + 14);
    const pillH = 18;
    ctx.fillStyle = 'rgba(17, 28, 21, 0.9)';
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-pillW * 0.5, yOffset - pillH * 0.5, pillW, pillH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F6F7F2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, yOffset + 0.5);
  } finally {
    ctx.restore();
  }
}

export function drawEntityTelegraphOverlay(
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity,
  r: number,
  time: number,
  viewport?: WorldBounds,
  renderY?: number,
): void {
  const progress = clamp(safeFinite(ent.telegraphProgress, 0.5), 0, 1);
  const shape = ent.shape;
  if (shape !== 'beam' && shape !== 'column') return;
  const hw = safePositiveDim(ent.w, r * 2.2, 8, 3600) * 0.5;
  const hh = safePositiveDim(ent.h, r * 2.2, 8, 2400) * 0.5;
  const uprightColumn =
    shape === 'column' && (hasWorldBox(ent) || Math.abs(ent.rotation ?? 0) <= 0.0005);
  const visibleTop =
    uprightColumn && viewport && renderY !== undefined ? viewport.top - renderY : -Infinity;
  const top = visibleColumnTop(hh, visibleTop, hh);
  if (top >= hh) return;
  const accent = ent.color || CANVAS_VERMILION;
  ctx.save();
  try {
    const alpha = ctx.globalAlpha;
    const clipped = top > -hh;
    if (clipped) {
      ctx.beginPath();
      ctx.rect(-hw, top, hw * 2, hh - top);
      ctx.clip();
    }
    const vertical = shape === 'column';
    if (vertical) ctx.rotate(Math.PI * 0.5);
    if (((vertical ? ent.dirY : ent.dirX) ?? 1) < 0) ctx.scale(-1, 1);
    const reach = vertical ? hh : hw;
    const spread = vertical ? hw : hh;
    const muzzle = Math.min(39, reach * 0.35) * (0.46 + 0.54 * progress);
    const lip = Math.min(5, spread * 0.38);
    ctx.globalAlpha = alpha * (0.23 + progress * 0.21);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-reach, 0);
    ctx.quadraticCurveTo(-reach + muzzle * 0.24, -lip, -reach + muzzle, -lip * 0.16);
    ctx.quadraticCurveTo(-reach + muzzle * 0.44, lip * 0.8, -reach, 0);
    ctx.fill();
    ctx.fillStyle = '#FFEDCC';
    drawFlowStrands(
      ctx,
      reach,
      spread,
      time * 0.6 + progress * 0.4,
      5,
      Math.sin(ent.rotation ?? 0),
    );
  } finally {
    ctx.restore();
  }
}
