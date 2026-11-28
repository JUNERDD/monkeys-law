import { clamp } from '@monkeys-law/shared';
import type { StageBeatBalloonStyle } from '@monkeys-law/shared';
import { CANVAS_FONT_BADGE, CANVAS_FONT_NAMEPLATE, CEL_INK } from '../arenaTheme.js';
import {
  fitTextWithEllipsis,
  measureCachedTextWidth,
  sliceWrappedTypewriterText,
} from '../canvasRenderUtils.js';

export const BALLOON_BADGE_PROTRUSION = 12;
export const BALLOON_TAIL_HEIGHT = 12;
const BADGE_INSET_X = 10;
const BADGE_PAD_X = 9;
const BADGE_CHEVRON_W = 12;

export type BalloonTailDirection = 'down' | 'up' | 'none';
export type BalloonOffscreenSide = 'left' | 'right' | null;

export interface ActiveStageBalloon {
  speakerActorId: string;
  speakerName: string;
  fullText: string;
  visibleText: string;
  revealedChars: number;
  line1: string;
  line2: string | null;
  leadingTrimChars?: number;
  lineGapChars?: number;
  truncated?: boolean;
  style: StageBeatBalloonStyle;
  anchorX: number;
  anchorY: number;
  boxW: number;
  boxH: number;
  alpha: number;
  popScale: number;
  hasVisibleSpeaker?: boolean;
  offscreenSide?: BalloonOffscreenSide;
  tailDirection?: BalloonTailDirection;
}

export interface BalloonColors {
  readonly fill: string;
  readonly shade: string;
  readonly highlight: string;
  readonly border: string;
  readonly trim: string;
  readonly text: string;
  readonly tagFill: string;
  readonly tagTrim: string;
  readonly tagText: string;
}

export interface SpeakerBadgeLayout {
  readonly label: string;
  readonly tagW: number;
  readonly maxTagW: number;
  readonly maxLabelW: number;
  readonly textWidth: number;
  readonly hasChevron: boolean;
}

const BALLOON_STYLE_MAP: Readonly<Record<StageBeatBalloonStyle, BalloonColors>> = {
  hero: {
    fill: '#F5EDE0',
    shade: '#E6DAC4',
    highlight: 'rgba(255, 253, 248, 0.58)',
    border: CEL_INK,
    trim: '#CBB99B',
    text: CEL_INK,
    tagFill: '#1C1816',
    tagTrim: '#D4A441',
    tagText: '#F5E6C4',
  },
  boss: {
    fill: '#241B24',
    shade: '#181119',
    highlight: 'rgba(245, 226, 190, 0.14)',
    border: CEL_INK,
    trim: '#B87E2B',
    text: '#F5EDE0',
    tagFill: '#D48A22',
    tagTrim: '#F6D37A',
    tagText: CEL_INK,
  },
  referee: {
    fill: '#2C2314',
    shade: '#1F180D',
    highlight: 'rgba(252, 232, 168, 0.16)',
    border: CEL_INK,
    trim: '#D4A441',
    text: '#F8EED6',
    tagFill: '#E0B038',
    tagTrim: '#FFF3C4',
    tagText: CEL_INK,
  },
  awakening_shout: {
    fill: '#F7DF9A',
    shade: '#E6C167',
    highlight: 'rgba(255, 252, 238, 0.5)',
    border: CEL_INK,
    trim: '#C9651B',
    text: CEL_INK,
    tagFill: '#B84218',
    tagTrim: '#F7C66A',
    tagText: '#FFF8EC',
  },
};

export function getStageBalloonColors(style: StageBeatBalloonStyle): BalloonColors {
  return BALLOON_STYLE_MAP[style] ?? BALLOON_STYLE_MAP.hero;
}

/**
 * Computes speaker badge pill width and ellipsized label so long names never overflow
 * the pill or balloon border on narrow mobile (`390px`) viewports.
 */
export function layoutSpeakerBadge(
  ctx: CanvasRenderingContext2D,
  speakerName: string,
  boxW: number,
  hasChevron = false,
): SpeakerBadgeLayout {
  const maxTagW = Math.max(56, Math.floor(boxW - BADGE_INSET_X * 2));
  const extraIconW = hasChevron ? BADGE_CHEVRON_W : 0;
  const maxLabelW = Math.max(20, maxTagW - BADGE_PAD_X * 2 - extraIconW);
  const label = fitTextWithEllipsis(ctx, CANVAS_FONT_BADGE, speakerName, maxLabelW);
  const textWidth = measureCachedTextWidth(ctx, CANVAS_FONT_BADGE, label);
  const tagW = Math.min(maxTagW, Math.ceil(textWidth) + BADGE_PAD_X * 2 + extraIconW);
  return { label, tagW, maxTagW, maxLabelW, textWidth, hasChevron };
}

function drawSpikyShoutPath(ctx: CanvasRenderingContext2D, halfW: number, halfH: number): void {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const isOut = i % 2 === 0;
    const px = Math.cos(a) * (halfW + (isOut ? 10 : -2));
    const py = Math.sin(a) * (halfH + (isOut ? 8 : -2));
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawSpeechTail(
  ctx: CanvasRenderingContext2D,
  cols: BalloonColors,
  tailX: number,
  halfH: number,
  direction: 'down' | 'up',
): void {
  const baseY = direction === 'down' ? halfH - 1.5 : -halfH + 1.5;
  const tipY = direction === 'down' ? halfH + BALLOON_TAIL_HEIGHT : -halfH - BALLOON_TAIL_HEIGHT;
  ctx.fillStyle = direction === 'down' ? cols.shade : cols.fill;
  ctx.strokeStyle = cols.border;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(tailX - 8, baseY);
  ctx.lineTo(tailX, tipY);
  ctx.lineTo(tailX + 8, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(tailX - 7, direction === 'down' ? halfH - 4 : -halfH + 0.5, 14, 3.6);
}

function drawHeraldicCornerPips(
  ctx: CanvasRenderingContext2D,
  cols: BalloonColors,
  halfW: number,
  halfH: number,
): void {
  ctx.fillStyle = cols.tagTrim;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.2;
  const pts: readonly [number, number][] = [
    [-halfW + 10, halfH - 9],
    [halfW - 10, halfH - 9],
    [halfW - 10, -halfH + 9],
  ];
  for (const [cx, cy] of pts) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 3);
    ctx.lineTo(cx + 3, cy);
    ctx.lineTo(cx, cy + 3);
    ctx.lineTo(cx - 3, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawDirectionalChevron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: 'left' | 'right',
  fill: string,
): void {
  const dir = side === 'left' ? -1 : 1;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x + dir * 3.5, y);
  ctx.lineTo(x - dir * 2.5, y - 3.6);
  ctx.lineTo(x - dir * 2.5, y + 3.6);
  ctx.closePath();
  ctx.fill();
}

export function drawSingleStageBalloon(
  ctx: CanvasRenderingContext2D,
  b: ActiveStageBalloon,
  x: number,
  y: number,
  tailTargetX: number,
): void {
  const cols = getStageBalloonColors(b.style);
  const halfW = b.boxW * 0.5;
  const halfH = b.boxH * 0.5;
  const vis = sliceWrappedTypewriterText(
    b.line1,
    b.line2,
    b.revealedChars,
    b.fullText,
    b.leadingTrimChars,
    b.lineGapChars,
    b.truncated,
  );
  const hasVisibleSpeaker = b.hasVisibleSpeaker !== false;
  const tailDir: BalloonTailDirection =
    !hasVisibleSpeaker || b.tailDirection === 'none' ? 'none' : (b.tailDirection ?? 'down');
  const offscreenSide = !hasVisibleSpeaker ? (b.offscreenSide ?? 'left') : null;

  ctx.save();
  ctx.globalAlpha = b.alpha;
  ctx.translate(x, y);
  ctx.scale(b.popScale, b.popScale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Warm grounded drop shadow
  ctx.fillStyle = 'rgba(24, 18, 14, 0.34)';
  if (b.style === 'awakening_shout') {
    ctx.save();
    ctx.translate(3.5, 4);
    drawSpikyShoutPath(ctx, halfW, halfH);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.roundRect(-halfW + 3.5, -halfH + 4, b.boxW, b.boxH, 12);
    ctx.fill();
  }

  // Warm parchment body + lower-edge cel shade + ink contour
  ctx.fillStyle = cols.fill;
  ctx.strokeStyle = cols.border;
  ctx.lineWidth = 2.8;
  if (b.style === 'awakening_shout') {
    drawSpikyShoutPath(ctx, halfW, halfH);
    ctx.fill();
    ctx.fillStyle = cols.shade;
    ctx.beginPath();
    ctx.roundRect(-halfW + 6, halfH - 11, b.boxW - 12, 8.5, 5);
    ctx.fill();
    ctx.strokeStyle = cols.border;
    drawSpikyShoutPath(ctx, halfW, halfH);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, b.boxW, b.boxH, 12);
    ctx.fill();
    ctx.fillStyle = cols.shade;
    ctx.beginPath();
    ctx.roundRect(-halfW + 3, halfH - 11.5, b.boxW - 6, 9, 6);
    ctx.fill();
    ctx.fillStyle = cols.highlight;
    ctx.fillRect(-halfW + 10, -halfH + 2.5, b.boxW - 20, 2);
    ctx.strokeStyle = cols.trim;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(-halfW + 3.5, -halfH + 3.5, b.boxW - 7, b.boxH - 7, 8.5);
    ctx.stroke();
    ctx.strokeStyle = cols.border;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, b.boxW, b.boxH, 12);
    ctx.stroke();
  }

  // Compute speaker badge layout upfront so upward tails never collide with the badge pill
  ctx.font = CANVAS_FONT_BADGE;
  const badge = layoutSpeakerBadge(ctx, b.speakerName, b.boxW, offscreenSide !== null);
  const tagX = -halfW + BADGE_INSET_X;
  const tagY = -halfH - 11;

  // Speech tail ONLY for on-screen visible speakers; offscreen voices render as heraldic callouts
  if (tailDir === 'down') {
    drawSpeechTail(ctx, cols, clamp(tailTargetX - x, -halfW + 20, halfW - 20), halfH, 'down');
  } else if (tailDir === 'up') {
    const minUpTailX = tagX + badge.tagW + 14;
    if (minUpTailX <= halfW - 20) {
      drawSpeechTail(ctx, cols, clamp(tailTargetX - x, minUpTailX, halfW - 20), halfH, 'up');
    }
  } else if (b.style !== 'awakening_shout') {
    drawHeraldicCornerPips(ctx, cols, halfW, halfH);
  }

  // Speaker badge pill (obsidian & antique gold) with strict ellipsis clamping
  ctx.fillStyle = cols.tagFill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.roundRect(tagX, tagY, badge.tagW, 19, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = cols.tagTrim;
  ctx.fillRect(tagX + 6, tagY + 2, Math.max(4, badge.tagW - 12), 1.6);

  const labelY = tagY + 10;
  ctx.fillStyle = cols.tagText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const labelX = tagX + BADGE_PAD_X + (offscreenSide === 'left' ? BADGE_CHEVRON_W : 0);
  if (offscreenSide) {
    const chevX =
      offscreenSide === 'left' ? tagX + BADGE_PAD_X + 3 : tagX + badge.tagW - BADGE_PAD_X - 3;
    const chevFill = cols.tagText === CEL_INK ? CEL_INK : cols.tagTrim;
    drawDirectionalChevron(ctx, chevX, labelY, offscreenSide, chevFill);
  }
  ctx.fillStyle = cols.tagText;
  ctx.fillText(badge.label, labelX, labelY);

  // Dialogue text
  ctx.font = CANVAS_FONT_NAMEPLATE;
  ctx.fillStyle = cols.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (b.line2) {
    ctx.fillText(vis.line1, 0, -7);
    if (vis.line2) ctx.fillText(vis.line2, 0, 10);
  } else {
    ctx.fillText(vis.line1, 0, 2);
  }
  ctx.restore();
}
