import { clamp } from '@monkeys-law/shared';
import type { PackedEntity, PackedZone } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_FONT_BADGE, CANVAS_VERMILION } from '../arenaTheme.js';
import { measureCachedTextWidth } from '../canvasRenderUtils.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import {
  BEAM_TOP_FADE_SPAN,
  BEAM_VIEWPORT_PAD,
  createTopEdgeTaperStyle,
} from './entitySilhouettesBeams.js';

export const EMPTY_LINE_DASH: number[] = [];
const TELEGRAPH_BEAM_DASH: number[] = [12, 8];
const TELEGRAPH_HEX_DASH: number[] = [8, 6];
const CORNER_SIGNS = [-1, 1] as const;

export type EntitySilhouetteDrawer = (
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity,
  r: number,
  time: number,
  baseAlpha: number,
  maxSpriteScale?: number,
  viewport?: WorldBounds,
  renderY?: number,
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
  const pulse = 0.55 + Math.sin(time * 22) * 0.35;
  const accent = ent.color || CANVAS_VERMILION;
  const shape = ent.shape ?? 'circle';
  const w = safePositiveDim(ent.w, r * 2.2, 8, 3600);
  const h = safePositiveDim(ent.h, r * 2.2, 8, 2400);

  ctx.save();
  try {
    const baseAlpha = ctx.globalAlpha;
    if (shape === 'beam' || shape === 'column' || shape === 'rect') {
      const hw = w * 0.5;
      const hh = h * 0.5;
      const visibleTopLocal =
        shape === 'column' && viewport !== undefined && renderY !== undefined
          ? viewport.top + BEAM_VIEWPORT_PAD - renderY
          : -Infinity;
      const taperColumnTop = shape === 'column' && -hh < visibleTopLocal + BEAM_TOP_FADE_SPAN;
      const colTop = taperColumnTop ? Math.max(-hh, visibleTopLocal) : -hh;
      const colH = Math.max(8, hh - colTop);
      const colFadeEnd = Math.min(hh, colTop + BEAM_TOP_FADE_SPAN);

      ctx.globalAlpha = baseAlpha * (0.14 + progress * 0.2);
      ctx.fillStyle = taperColumnTop
        ? createTopEdgeTaperStyle(ctx, colTop, colFadeEnd, accent)
        : accent;
      ctx.fillRect(-hw, colTop, w, colH);

      ctx.globalAlpha = baseAlpha * (0.28 + progress * 0.28);
      if (shape === 'beam') {
        const innerH = h * Math.max(0.08, progress);
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(-hw, -innerH * 0.5, w, innerH);
      } else if (shape === 'column') {
        const innerW = w * Math.max(0.08, progress);
        ctx.fillStyle = taperColumnTop
          ? createTopEdgeTaperStyle(ctx, colTop, colFadeEnd, '#FEF08A')
          : '#FEF08A';
        ctx.fillRect(-innerW * 0.5, colTop, innerW, colH);
      } else {
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(-hw, hh - h * progress, w, h * progress);
      }

      // Scrolling directional hazard chevrons inside beam/column danger corridor
      ctx.globalAlpha = baseAlpha * 0.65;
      ctx.strokeStyle = '#FFFDF5';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (shape === 'beam') {
        const dir = (ent.dirX ?? 1) >= 0 ? 1 : -1;
        const step = Math.max(48, Math.min(96, w / 5));
        const shift = ((time * 120) % step) * dir;
        for (let cx = -hw + 20 + shift; cx < hw - 20; cx += step) {
          const ch = Math.min(12, hh * 0.55);
          ctx.beginPath();
          ctx.moveTo(cx - dir * 8, -ch);
          ctx.lineTo(cx + dir * 6, 0);
          ctx.lineTo(cx - dir * 8, ch);
          ctx.stroke();
        }
      } else if (shape === 'column') {
        const step = Math.max(44, Math.min(84, h / 5));
        const shift = (time * 110) % step;
        const chevronStart = taperColumnTop ? Math.max(-hh + 18, colFadeEnd - 16) : -hh + 18;
        for (let cy = chevronStart + shift; cy < hh - 18; cy += step) {
          const cw = Math.min(12, hw * 0.55);
          ctx.beginPath();
          ctx.moveTo(-cw, cy - 7);
          ctx.lineTo(0, cy + 5);
          ctx.lineTo(cw, cy - 7);
          ctx.stroke();
        }
      }

      ctx.globalAlpha = baseAlpha * clamp(pulse, 0.45, 0.95);
      ctx.strokeStyle = taperColumnTop
        ? createTopEdgeTaperStyle(ctx, colTop, colFadeEnd, accent)
        : accent;
      ctx.lineWidth = 3;
      ctx.setLineDash(TELEGRAPH_BEAM_DASH);
      ctx.lineDashOffset = -time * 48;
      ctx.strokeRect(-hw, colTop, w, colH);
      ctx.setLineDash(EMPTY_LINE_DASH);

      const b = Math.min(14, hw * 0.4, hh * 0.4);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.6;
      for (let ix = 0; ix < CORNER_SIGNS.length; ix++) {
        const sx = CORNER_SIGNS[ix]!;
        for (let iy = 0; iy < CORNER_SIGNS.length; iy++) {
          const sy = CORNER_SIGNS[iy]!;
          if (taperColumnTop && sy < 0) continue;
          ctx.beginPath();
          ctx.moveTo(sx * hw, sy * (hh - b));
          ctx.lineTo(sx * hw, sy * hh);
          ctx.lineTo(sx * (hw - b), sy * hh);
          ctx.stroke();
        }
      }
    } else {
      // Hexagonal target reticle + shrinking lock-on diamond + corner brackets (zero circles)
      const reticleR = Math.max(r * 1.25, 24);
      ctx.globalAlpha = baseAlpha * (0.22 + progress * 0.22);
      ctx.fillStyle = accent;
      traceRegularPolygon(ctx, 6, reticleR * (0.4 + 0.6 * progress), time * 2);
      ctx.fill();

      ctx.globalAlpha = baseAlpha * clamp(pulse, 0.5, 0.95);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.setLineDash(TELEGRAPH_HEX_DASH);
      ctx.lineDashOffset = -time * 36;
      traceRegularPolygon(ctx, 6, reticleR, 0);
      ctx.stroke();
      ctx.setLineDash(EMPTY_LINE_DASH);

      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.4;
      const tick = reticleR * 0.45;
      ctx.beginPath();
      ctx.moveTo(-reticleR - 6, 0);
      ctx.lineTo(-reticleR + tick, 0);
      ctx.moveTo(reticleR + 6, 0);
      ctx.lineTo(reticleR - tick, 0);
      ctx.moveTo(0, -reticleR - 6);
      ctx.lineTo(0, -reticleR + tick);
      ctx.moveTo(0, reticleR + 6);
      ctx.lineTo(0, reticleR - tick);
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }
}
