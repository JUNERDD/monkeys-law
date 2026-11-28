import { clamp } from '@monkeys-law/shared';
import type { StageBeatBalloonStyle } from '@monkeys-law/shared';
import { CANVAS_FONT_BADGE, CANVAS_FONT_NAMEPLATE, CEL_INK } from '../arenaTheme.js';
import { measureCachedTextWidth } from '../canvasRenderUtils.js';

export interface ActiveStageBalloon {
  speakerActorId: string;
  speakerName: string;
  fullText: string;
  visibleText: string;
  style: StageBeatBalloonStyle;
  anchorX: number;
  anchorY: number;
  boxW: number;
  boxH: number;
  alpha: number;
  popScale: number;
}

interface BalloonColors {
  readonly fill: string;
  readonly border: string;
  readonly trim: string;
  readonly text: string;
  readonly tagFill: string;
  readonly tagText: string;
}

function getBalloonColors(style: StageBeatBalloonStyle): BalloonColors {
  switch (style) {
    case 'boss':
      return {
        fill: '#1A1625',
        border: CEL_INK,
        trim: '#F59E0B',
        text: '#FFFDF5',
        tagFill: '#F59E0B',
        tagText: CEL_INK,
      };
    case 'referee':
      return {
        fill: '#2B210A',
        border: CEL_INK,
        trim: '#FACC15',
        text: '#FEF9C3',
        tagFill: '#FACC15',
        tagText: CEL_INK,
      };
    case 'awakening_shout':
      return {
        fill: '#FEF08A',
        border: CEL_INK,
        trim: '#F97316',
        text: CEL_INK,
        tagFill: '#F97316',
        tagText: '#FFFDF5',
      };
    case 'hero':
    default:
      return {
        fill: '#FFFDF5',
        border: CEL_INK,
        trim: '#38BDF8',
        text: CEL_INK,
        tagFill: CEL_INK,
        tagText: '#FFFDF5',
      };
  }
}

export function splitBalloonTwoLines(
  text: string,
  maxChars: number,
): readonly [string, string | null] {
  if (text.length <= maxChars) return [text, null];
  let splitIdx = maxChars;
  const spaceBack = text.lastIndexOf(' ', maxChars);
  if (spaceBack >= Math.floor(maxChars * 0.55)) {
    splitIdx = spaceBack;
  }
  return [text.slice(0, splitIdx).trim(), text.slice(splitIdx).trim()];
}

function drawSpikyShoutPath(ctx: CanvasRenderingContext2D, halfW: number, halfH: number): void {
  const spikes = 16;
  ctx.beginPath();
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2;
    const isOut = i % 2 === 0;
    const rx = halfW + (isOut ? 11 : -2);
    const ry = halfH + (isOut ? 9 : -2);
    const px = Math.cos(a) * rx;
    const py = Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawSingleStageBalloon(
  ctx: CanvasRenderingContext2D,
  b: ActiveStageBalloon,
  x: number,
  y: number,
  tailTargetX: number,
): void {
  const cols = getBalloonColors(b.style);
  const halfW = b.boxW * 0.5;
  const halfH = b.boxH * 0.5;
  const maxLineChars = /[\u4e00-\u9fff]/.test(b.fullText) ? 24 : 44;
  const [line1, line2] = splitBalloonTwoLines(b.visibleText, maxLineChars);

  ctx.save();
  ctx.globalAlpha = b.alpha;
  ctx.translate(x, y);
  ctx.scale(b.popScale, b.popScale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = 'rgba(24, 20, 18, 0.34)';
  ctx.beginPath();
  ctx.roundRect(-halfW + 4, -halfH + 4, b.boxW, b.boxH, 12);
  ctx.fill();

  ctx.fillStyle = cols.fill;
  ctx.strokeStyle = cols.border;
  ctx.lineWidth = 2.8;
  if (b.style === 'awakening_shout') {
    drawSpikyShoutPath(ctx, halfW, halfH);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, b.boxW, b.boxH, 12);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = cols.trim;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(-halfW + 3, -halfH + 3, b.boxW - 6, b.boxH - 6, 9);
    ctx.stroke();
  }

  const tailX = clamp(tailTargetX - x, -halfW + 18, halfW - 18);
  ctx.fillStyle = cols.fill;
  ctx.strokeStyle = cols.border;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(tailX - 8, halfH - 1);
  ctx.lineTo(tailX, halfH + 12);
  ctx.lineTo(tailX + 8, halfH - 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.font = CANVAS_FONT_BADGE;
  const tagW = Math.min(
    b.boxW - 16,
    measureCachedTextWidth(ctx, CANVAS_FONT_BADGE, b.speakerName) + 16,
  );
  ctx.fillStyle = cols.tagFill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.roundRect(-halfW + 10, -halfH - 11, tagW, 18, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = cols.tagText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.speakerName, -halfW + 18, -halfH - 2);

  ctx.font = CANVAS_FONT_NAMEPLATE;
  ctx.fillStyle = cols.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (line2) {
    ctx.fillText(line1, 0, -6);
    ctx.fillText(line2, 0, 11);
  } else {
    ctx.fillText(line1, 0, 3);
  }
  ctx.restore();
}
