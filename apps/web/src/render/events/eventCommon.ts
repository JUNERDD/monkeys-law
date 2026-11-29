import { clamp } from '@monkeys-law/shared';
import type { PackedEntity, PackedZone } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_FONT_BADGE, CANVAS_VERMILION } from '../arenaTheme.js';
import { measureCachedTextWidth } from '../canvasRenderUtils.js';
import {
  drawFlowStrands,
  fillEventMargins,
  hasWorldBox,
  traceEventFootprint,
  visibleColumnTop,
} from './eventFootprint.js';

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
  const rectangular = shape === 'beam' || shape === 'column' || shape === 'rect';
  const hw = rectangular ? safePositiveDim(ent.w, r * 2.2, 8, 3600) * 0.5 : r;
  const hh = rectangular ? safePositiveDim(ent.h, r * 2.2, 8, 2400) * 0.5 : r;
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
    ctx.globalAlpha = alpha * (0.08 + progress * 0.09);
    ctx.fillStyle = accent;
    if (clipped) {
      const fade = Math.min(84, (hh - top) * 0.46);
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.quadraticCurveTo(-hw * 0.88, top + fade * 0.64, -hw, top + fade);
      ctx.lineTo(-hw, hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(hw, top + fade);
      ctx.quadraticCurveTo(hw * 0.75, top + fade * 0.5, 0, top);
    } else {
      traceEventFootprint(ctx, hw, hh, rectangular);
    }
    ctx.fill();
    ctx.globalAlpha = alpha * (0.26 + progress * 0.18);
    ctx.fillStyle = accent;
    fillEventMargins(ctx, hw, hh, rectangular, progress);
    if (shape === 'beam' || shape === 'column') {
      const vertical = shape === 'column';
      if (vertical) ctx.rotate(Math.PI * 0.5);
      const dir = vertical ? ent.dirY : ent.dirX;
      if ((dir ?? 1) < 0) ctx.scale(-1, 1);
      ctx.fillStyle = '#FFEDCC';
      drawFlowStrands(
        ctx,
        vertical ? hh : hw,
        vertical ? hw : hh,
        time * 0.6 + progress * 0.4,
        5,
        Math.sin(ent.rotation ?? 0),
      );
    }
  } finally {
    ctx.restore();
  }
}

/** Custom emblems occupy the interior of the same piercing area used by the simulation. */
export function clipPiercingEmblem(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  color: string,
  alpha: number,
  warning: boolean,
): void {
  traceEventFootprint(ctx, hw, hh, true);
  ctx.clip();
  if (warning) return;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha * 0.075;
  ctx.fill();
  ctx.globalAlpha = alpha * 0.55;
  fillEventMargins(ctx, hw, hh, true, 1);
}
