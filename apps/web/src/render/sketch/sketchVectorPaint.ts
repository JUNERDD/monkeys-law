import { buildCanonicalSketchStrokes, clamp } from '@monkeys-law/shared';
import type { SketchDisplayMode, SketchPoint, SketchVectorDef } from '@monkeys-law/shared';
import { CEL_INK, drawCelSpecularDot } from '../mascot/celArtStyle.js';

function traceNormalizedStroke(
  ctx: CanvasRenderingContext2D,
  stroke: readonly SketchPoint[],
  halfW: number,
  halfH: number,
): void {
  if (stroke.length < 2) return;
  const first = stroke[0]!;
  ctx.beginPath();
  ctx.moveTo(first.x * halfW, first.y * halfH);
  for (let i = 1; i < stroke.length; i++) {
    const pt = stroke[i]!;
    ctx.lineTo(pt.x * halfW, pt.y * halfH);
  }
}

function drawStylizedBodyFill(
  ctx: CanvasRenderingContext2D,
  def: SketchVectorDef,
  halfW: number,
  halfH: number,
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const fillColor = def.color;
  const accentColor = def.accentColor;

  if (def.kind === 'platform') {
    const r = Math.min(8, halfH * 0.65);
    ctx.fillStyle = fillColor;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, r);
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(-halfW + 3, 0, halfW * 2 - 6, halfH - 2, [0, 0, r * 0.7, r * 0.7]);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, r);
    ctx.stroke();
  } else if (def.kind === 'wall') {
    const r = Math.min(9, halfW * 0.65);
    ctx.fillStyle = fillColor;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, r);
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.fillRect(-halfW + 3, -halfH + 4, Math.max(4, halfW * 0.55), halfH * 2 - 8);
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, r);
    ctx.stroke();
  } else if (def.kind === 'spring') {
    ctx.fillStyle = accentColor;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, Math.max(8, halfH * 0.65), 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.roundRect(-halfW * 0.85, halfH * 0.45, halfW * 1.7, Math.max(6, halfH * 0.55), 4);
    ctx.fill();
    ctx.stroke();
  } else if (def.kind === 'explosive') {
    const radius = Math.min(halfW, halfH) * 0.74;
    ctx.fillStyle = fillColor;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, radius * 0.12, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(0, radius * 0.12, radius * 0.86, 0.25 * Math.PI, 0.92 * Math.PI);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, radius * 0.12, radius, 0, Math.PI * 2);
    ctx.stroke();
    drawCelSpecularDot(ctx, -radius * 0.34, -radius * 0.22, radius * 0.22);
  }
  ctx.restore();
}

function drawAttachmentAccents(
  ctx: CanvasRenderingContext2D,
  def: SketchVectorDef,
  halfW: number,
  halfH: number,
): void {
  if (def.attachment === 'scope') {
    ctx.save();
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-halfW * 0.28, -halfH * 0.64, halfW * 0.62, Math.max(8, halfH * 0.32), 4);
    ctx.fill();
    ctx.stroke();
    drawCelSpecularDot(ctx, halfW * 0.2, -halfH * 0.48, 2.2);
    ctx.restore();
  } else if (def.attachment === 'heavy_head') {
    ctx.save();
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(halfW * 0.28, -halfH * 0.62, halfW * 0.66, halfH * 1.24, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (def.attachment === 'fuse_mine') {
    ctx.save();
    ctx.fillStyle = '#FF595E';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(5, Math.min(halfW, halfH) * 0.26), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

export function paintSketchToContext(
  ctx: CanvasRenderingContext2D,
  def: SketchVectorDef,
  logicalW: number,
  logicalH: number,
  displayMode: SketchDisplayMode,
): void {
  const halfW = logicalW * 0.42;
  const halfH = logicalH * 0.42;
  const strokes =
    displayMode === 'raw' ? def.strokes : buildCanonicalSketchStrokes(def.kind, def.attachment);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (displayMode === 'stylized') {
    drawStylizedBodyFill(ctx, def, halfW, halfH);
  }

  const coreW = clamp(Math.min(logicalW, logicalH) * 0.14, 4.2, 9.5);
  const inkW = coreW + 5.2;

  for (let s = 0; s < strokes.length; s++) {
    const stroke = strokes[s]!;
    traceNormalizedStroke(ctx, stroke, halfW, halfH);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = inkW;
    ctx.stroke();

    ctx.strokeStyle = s === 0 ? def.color : def.accentColor;
    ctx.lineWidth = coreW;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 253, 245, 0.72)';
    ctx.lineWidth = Math.max(1.4, coreW * 0.32);
    ctx.stroke();
  }

  ctx.strokeStyle = CEL_INK;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 1.4;
  const hatchStep = Math.max(12, logicalW * 0.16);
  for (let hx = -halfW * 0.65; hx <= halfW * 0.65; hx += hatchStep) {
    ctx.beginPath();
    ctx.moveTo(hx - 4, -halfH * 0.35);
    ctx.lineTo(hx + 4, halfH * 0.35);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  drawAttachmentAccents(ctx, def, halfW, halfH);
  ctx.restore();
}
