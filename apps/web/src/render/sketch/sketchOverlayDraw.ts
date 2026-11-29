import { SKETCH_KINDS, SKETCH_KIND_LABELS, clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK } from '../mascot/celArtStyle.js';
import {
  BADGE_PILL_FONT,
  DRAFT_BOUNDS_DASH,
  SOLID_LINE_DASH,
  WHEEL_IDLE_FONT,
  WHEEL_RADIUS,
  WHEEL_SECTORS,
  WHEEL_SELECTED_FONT,
  getCachedCanonicalStrokes,
  getFreehandBadgeText,
  getWheelBadgeText,
  getWheelTintColor,
  measureCachedTextWidth,
} from './sketchOverlayCache.js';
import {
  getActiveSketchDraft,
  pruneAndGetPeelEffects,
  type ActiveFreehandSketchDraft,
  type ActiveGamepadWheelDraft,
} from './sketchStore.js';

function drawBadgePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bgColor: string,
  textColor: string,
): void {
  ctx.save();
  ctx.font = BADGE_PILL_FONT;
  const w = Math.max(68, measureCachedTextWidth(ctx, text) + 18);
  const h = 24;
  ctx.fillStyle = bgColor;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

// Loose pressure strokes curl around the guard's shoulder and trailing elbow.
const LEADING_INK = [
  0.27, -0.96, 0.49, -0.86, 0.7, -0.7, 0.84, -0.48, 0.93, -0.18, 0.94, 0.06, 0.87, 0.32, 0.77, 0.48,
  0.81, 0.27, 0.76, 0.33, 0.8, 0.03, 0.77, -0.18, 0.68, -0.4, 0.61, -0.54, 0.42, -0.77,
] as const;
const TRAILING_INK = [
  -0.83, -0.2, -0.82, 0.07, -0.72, 0.35, -0.6, 0.53, -0.39, 0.69, -0.28, 0.76, -0.4, 0.75, -0.2,
  0.86, -0.46, 0.81, -0.69, 0.68, -0.86, 0.45, -0.91, 0.18, -0.89, -0.05,
] as const;

function drawGuardInk(ctx: CanvasRenderingContext2D, path: readonly number[], size: number): void {
  ctx.beginPath();
  ctx.moveTo(path[0]! * size, path[1]! * size);
  for (let i = 2; i < path.length; i += 2) ctx.lineTo(path[i]! * size, path[i + 1]! * size);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawInkGuardAura(
  ctx: CanvasRenderingContext2D,
  localPlayer: PackedPlayer,
  color: string,
  nowMs: number,
  hasBeltPlane: boolean,
): void {
  const breath = Math.sin(nowMs * 0.004 + localPlayer.x * 0.02);
  const size = Math.max(24, localPlayer.radius * 1.44) * (1 + 0.025 * breath);
  const z = hasBeltPlane && Number.isFinite(localPlayer.z) ? (localPlayer.z ?? 0) : 0;
  ctx.save();
  const alpha = ctx.globalAlpha;
  ctx.translate(localPlayer.x, localPlayer.y + z);
  ctx.scale(localPlayer.facing < 0 ? -1 : 1, 1);
  ctx.lineJoin = 'round';
  ctx.fillStyle = color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.7;
  ctx.globalAlpha = alpha * (0.83 + 0.09 * breath);
  drawGuardInk(ctx, LEADING_INK, size);
  ctx.globalAlpha = alpha * (0.58 - 0.12 * breath);
  drawGuardInk(ctx, TRAILING_INK, size);
  ctx.restore();
}

function drawFreehandDraft(
  ctx: CanvasRenderingContext2D,
  draft: ActiveFreehandSketchDraft,
  locale: 'en' | 'zh-CN',
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let s = 0; s < draft.strokes.length; s++) {
    const stroke = draft.strokes[s]!;
    if (stroke.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(stroke[0]!.x, stroke[0]!.y);
    for (let i = 1; i < stroke.length; i++) {
      ctx.lineTo(stroke[i]!.x, stroke[i]!.y);
    }

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 10.5;
    ctx.stroke();

    ctx.strokeStyle = s === 0 ? draft.color : draft.accentColor;
    ctx.lineWidth = 5.4;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 253, 245, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  if (draft.recognition && draft.previewStats) {
    const { bounds, kind, attachment } = draft.recognition;
    const stats = draft.previewStats;

    ctx.strokeStyle = draft.canAfford ? draft.accentColor : '#FF595E';
    ctx.lineWidth = 2;
    ctx.setLineDash(DRAFT_BOUNDS_DASH as number[]);
    ctx.strokeRect(
      bounds.minX - 6,
      bounds.minY - 6,
      Math.max(24, bounds.width + 12),
      Math.max(24, bounds.height + 12),
    );
    ctx.setLineDash(SOLID_LINE_DASH as number[]);

    const text = getFreehandBadgeText(
      kind,
      attachment,
      stats.chalkCost,
      stats.peeledFromWall,
      draft.canAfford,
      locale,
    );
    drawBadgePill(
      ctx,
      bounds.centerX,
      bounds.minY - 22,
      text,
      draft.canAfford ? '#16241b' : '#4c1414',
      draft.canAfford ? '#FFFDF5' : '#FDA4AF',
    );

    if (draft.awaitingSecondStroke) {
      const hint =
        locale === 'zh-CN'
          ? '+ 第 2 笔添加配件（瞄准镜 / 重锤头 / 感应雷）'
          : '+ 2nd stroke for Scope / Heavy Head / Mine';
      drawBadgePill(ctx, bounds.centerX, bounds.maxY + 22, hint, '#1e293b', '#67E8F9');
    }
  }
  ctx.restore();
}

function drawGamepadWheelDraft(
  ctx: CanvasRenderingContext2D,
  draft: ActiveGamepadWheelDraft,
  localPlayer: PackedPlayer,
  locale: 'en' | 'zh-CN',
): void {
  const cx = localPlayer.x;
  const cy = localPlayer.y - 12;

  ctx.save();
  if (!draft.hideWorldWheel) {
    ctx.fillStyle = 'rgba(13, 22, 17, 0.84)';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, WHEEL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < SKETCH_KINDS.length; i++) {
      const sector = WHEEL_SECTORS[i]!;
      const selected = i === draft.selectedIndex;

      if (selected) {
        ctx.fillStyle = draft.canAfford
          ? getWheelTintColor(draft.color)
          : 'rgba(239, 68, 68, 0.35)';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, WHEEL_RADIUS - 3, sector.startA, sector.endA);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(24, 20, 18, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + sector.edgeX, cy + sector.edgeY);
      ctx.stroke();

      const kind = SKETCH_KINDS[i]!;
      ctx.font = selected ? WHEEL_SELECTED_FONT : WHEEL_IDLE_FONT;
      ctx.fillStyle = selected ? '#FEF08A' : '#CBD5E1';
      ctx.fillText(SKETCH_KIND_LABELS[kind][locale], cx + sector.labelX, cy + sector.labelY);
    }
  }

  const previewX = localPlayer.x + draft.offsetX;
  const previewY = localPlayer.y + draft.offsetY;
  const halfSpan = 28 + draft.sizeRatio * 48;
  const strokes = getCachedCanonicalStrokes(draft.kind, draft.attachment);
  ctx.save();
  ctx.translate(previewX, previewY);
  ctx.globalAlpha = 0.85;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let s = 0; s < strokes.length; s++) {
    const stroke = strokes[s]!;
    ctx.beginPath();
    ctx.moveTo(stroke[0]!.x * halfSpan, stroke[0]!.y * halfSpan);
    for (let j = 1; j < stroke.length; j++) {
      ctx.lineTo(stroke[j]!.x * halfSpan, stroke[j]!.y * halfSpan);
    }
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 8.5;
    ctx.stroke();
    ctx.strokeStyle = draft.color;
    ctx.lineWidth = 4.2;
    ctx.stroke();
  }
  ctx.restore();

  if (!draft.hideWorldWheel) {
    const badge = getWheelBadgeText(draft.kind, draft.attachment, draft.chalkCost, locale);
    drawBadgePill(
      ctx,
      cx,
      cy - WHEEL_RADIUS - 18,
      badge,
      draft.canAfford ? '#16241b' : '#4c1414',
      draft.canAfford ? '#FEF08A' : '#FDA4AF',
    );
  }
  ctx.restore();
}

export function drawSketchWorldOverlays(
  ctx: CanvasRenderingContext2D,
  localPlayer: PackedPlayer | null,
  nowMs: number,
  locale: 'en' | 'zh-CN',
  hasBeltPlane = false,
): void {
  const peelEffects = pruneAndGetPeelEffects(nowMs);
  for (let i = 0; i < peelEffects.length; i++) {
    const fx = peelEffects[i]!;
    const t = clamp((nowMs - fx.startedAtMs) / fx.durationMs, 0, 1);
    const popScale = t < 0.45 ? 0.55 + (t / 0.45) * 0.62 : 1.17 - ((t - 0.45) / 0.55) * 0.17;
    const alpha = 1 - t * t;
    const span = 26 + fx.sketch.sizeRatio * 44;

    ctx.save();
    ctx.translate(fx.worldX, fx.worldY);
    ctx.globalAlpha *= alpha;
    ctx.transform(popScale, (1 - t) * 0.22, -(1 - t) * 0.16, popScale, 0, -(1 - t) * 10);

    // As the paint peels away, the shrinking trace follows the actual submitted strokes.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const stroke of fx.sketch.strokes) {
      if (stroke.length < 2) continue;
      const last = stroke.length - 1;
      const first = Math.min(last - 1, Math.floor(t * last * 0.74));
      const stride = Math.max(1, Math.ceil((last - first) / 18));
      ctx.beginPath();
      ctx.moveTo(stroke[first]!.x * span, stroke[first]!.y * span);
      for (let j = first + stride; j < last; j += stride) {
        ctx.lineTo(stroke[j]!.x * span, stroke[j]!.y * span);
      }
      ctx.lineTo(stroke[last]!.x * span, stroke[last]!.y * span);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 4.2 - t * 1.6;
      ctx.stroke();
      ctx.strokeStyle = fx.sketch.peeledFromWall ? '#F4D17B' : fx.sketch.color;
      ctx.lineWidth = 2.1 - t;
      ctx.stroke();
    }

    if (fx.sketch.peeledFromWall && t < 0.72) {
      drawBadgePill(
        ctx,
        0,
        -span * 0.9 - t * 18,
        locale === 'zh-CN' ? '墙面剥离 -25%' : 'WALL PEEL -25%',
        '#241b0c',
        '#FDE047',
      );
    }
    ctx.restore();
  }

  const draft = getActiveSketchDraft();
  if (!draft || !localPlayer || localPlayer.lifecycle !== 'ALIVE') return;

  drawInkGuardAura(ctx, localPlayer, draft.color, nowMs, hasBeltPlane);

  if (draft.mode === 'freehand') {
    drawFreehandDraft(ctx, draft, locale);
  } else {
    drawGamepadWheelDraft(ctx, draft, localPlayer, locale);
  }
}
