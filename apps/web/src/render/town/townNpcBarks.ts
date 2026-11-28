import { clamp } from '@monkeys-law/shared';
import type {
  PackedPlayer,
  TownCycleLayer,
  TownNpcScheduleDef,
  WalkableTownStageDef,
} from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_FONT_BADGE, CEL_INK } from '../arenaTheme.js';
import {
  isOutsideViewport,
  layoutWrappedBubbleText,
  type WrappedBubbleLayout,
} from '../canvasRenderUtils.js';
import { NPC_VISUALS } from './townNpcSpecs.js';
import { computeActiveTownPropPromptRect, type TownWorldRect } from './townPropsLayer.js';

interface PendingBarkBox {
  readonly line1: string;
  readonly line2: string | null;
  readonly w: number;
  readonly h: number;
  readonly anchorX: number;
  x: number;
  top: number;
}

const scratchBarks: PendingBarkBox[] = [];

export function selectTownNpcBark(
  schedule: TownNpcScheduleDef,
  cycleLayer: TownCycleLayer,
  locale: 'en' | 'zh-CN',
): string {
  const isCycle2OrLater = cycleLayer !== 'cycle1_veiled';
  if (locale === 'zh-CN') {
    return isCycle2OrLater ? schedule.ambientBarkCycle2Zh : schedule.ambientBarkCycle1Zh;
  }
  return isCycle2OrLater ? schedule.ambientBarkCycle2 : schedule.ambientBarkCycle1;
}

export function resolveTownNpcPosition(
  schedule: TownNpcScheduleDef,
  timeSec: number,
): { x: number; z: number; facing: 1 | -1 } {
  const wps = schedule.patrolWaypoints;
  if (wps.length < 2) {
    return { x: schedule.homeX, z: schedule.homeZ, facing: 1 };
  }
  const cycle = (((timeSec * 0.14 + schedule.homeX * 0.001) % 2) + 2) % 2;
  const t = cycle <= 1 ? cycle : 2 - cycle;
  const [x0, z0] = wps[0]!;
  const [x1, z1] = wps[1]!;
  return {
    x: x0 + (x1 - x0) * t,
    z: z0 + (z1 - z0) * t,
    facing: cycle <= 1 ? (x1 >= x0 ? 1 : -1) : x0 >= x1 ? 1 : -1,
  };
}

export function layoutNpcBarkBubble(
  ctx: CanvasRenderingContext2D,
  text: string,
): WrappedBubbleLayout {
  return layoutWrappedBubbleText(ctx, CANVAS_FONT_BADGE, text, {
    horizontalPad: 32,
    minBoxW: 96,
    maxBoxW: 320,
  });
}

function clampBarkToViewport(b: PendingBarkBox, viewport: WorldBounds | undefined): void {
  if (!viewport) return;
  const minX = viewport.left + b.w * 0.5 + 12;
  const maxX = viewport.right - b.w * 0.5 - 12;
  b.x = minX <= maxX ? clamp(b.x, minX, maxX) : (viewport.left + viewport.right) * 0.5;
  const minTop = viewport.top + 54;
  const maxTop = viewport.bottom - b.h - 18;
  b.top = minTop <= maxTop ? clamp(b.top, minTop, maxTop) : minTop;
}

function overlapsFixedRect(b: PendingBarkBox, rect: TownWorldRect, pad: number): boolean {
  const bLeft = b.x - b.w * 0.5;
  const bRight = b.x + b.w * 0.5;
  const bBot = b.top + b.h;
  return (
    bRight > rect.left - pad &&
    bLeft < rect.right + pad &&
    bBot > rect.top - pad &&
    b.top < rect.bottom + pad
  );
}

function countSiblingOverlaps(
  barks: readonly PendingBarkBox[],
  selfIdx: number,
  cx: number,
  top: number,
  w: number,
  h: number,
  pad: number,
): number {
  let hits = 0;
  for (let i = 0; i < barks.length; i++) {
    if (i === selfIdx) continue;
    const o = barks[i]!;
    if (
      Math.abs(cx - o.x) < (w + o.w) * 0.5 + pad &&
      Math.abs(top + h * 0.5 - (o.top + o.h * 0.5)) < (h + o.h) * 0.5 + pad
    ) {
      hits += 1;
    }
  }
  return hits;
}

function separateBarkFromFixedRect(
  barks: readonly PendingBarkBox[],
  selfIdx: number,
  rect: TownWorldRect,
  viewport: WorldBounds | undefined,
): void {
  const b = barks[selfIdx]!;
  const pad = 8;
  if (!overlapsFixedRect(b, rect, pad)) return;

  const minX = viewport ? viewport.left + b.w * 0.5 + 12 : -Infinity;
  const maxX = viewport ? viewport.right - b.w * 0.5 - 12 : Infinity;
  const minTop = viewport ? viewport.top + 54 : -Infinity;
  const maxTop = viewport ? viewport.bottom - b.h - 18 : Infinity;

  const candidates: readonly [number, number, number][] = [
    [b.x, rect.top - pad - b.h, 0],
    [rect.right + pad + b.w * 0.5, b.top, 20],
    [rect.left - pad - b.w * 0.5, b.top, 20],
    [b.x, rect.bottom + pad, 35],
  ];

  let bestX = b.x;
  let bestTop = b.top;
  let bestScore = Infinity;
  for (let c = 0; c < candidates.length; c++) {
    const [rawX, rawTop, bias] = candidates[c]!;
    const cx = minX <= maxX ? clamp(rawX, minX, maxX) : b.x;
    const ct = minTop <= maxTop ? clamp(rawTop, minTop, maxTop) : b.top;
    const stillHitsRect =
      cx + b.w * 0.5 > rect.left - pad &&
      cx - b.w * 0.5 < rect.right + pad &&
      ct + b.h > rect.top - pad &&
      ct < rect.bottom + pad;
    const sibHits = countSiblingOverlaps(barks, selfIdx, cx, ct, b.w, b.h, pad);
    const dist = Math.hypot(cx - b.x, ct - b.top);
    const score = (stillHitsRect ? 10000 : 0) + sibHits * 1000 + bias + dist;
    if (score < bestScore) {
      bestScore = score;
      bestX = cx;
      bestTop = ct;
    }
  }
  b.x = bestX;
  b.top = bestTop;
  clampBarkToViewport(b, viewport);
}

function resolveBarkCollisions(
  barks: PendingBarkBox[],
  propPromptRect: TownWorldRect | null,
  viewport: WorldBounds | undefined,
): void {
  const pad = 8;
  for (let i = 0; i < barks.length; i++) {
    clampBarkToViewport(barks[i]!, viewport);
  }
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < barks.length; i++) {
      const a = barks[i]!;
      for (let j = i + 1; j < barks.length; j++) {
        const b = barks[j]!;
        const overlapX = (a.w + b.w) * 0.5 + pad - Math.abs(a.x - b.x);
        const overlapY =
          (a.h + b.h) * 0.5 + pad - Math.abs(a.top + a.h * 0.5 - (b.top + b.h * 0.5));
        if (overlapX <= 0 || overlapY <= 0) continue;
        if (overlapY <= overlapX) {
          const shift = overlapY * 0.55;
          if (a.top <= b.top) {
            a.top -= shift;
            b.top += shift;
          } else {
            b.top -= shift;
            a.top += shift;
          }
        } else {
          const shift = overlapX * 0.55;
          if (a.x <= b.x) {
            a.x -= shift;
            b.x += shift;
          } else {
            b.x -= shift;
            a.x += shift;
          }
        }
        clampBarkToViewport(a, viewport);
        clampBarkToViewport(b, viewport);
      }
    }
    if (propPromptRect) {
      for (let i = 0; i < barks.length; i++) {
        separateBarkFromFixedRect(barks, i, propPromptRect, viewport);
      }
    }
  }
}

function drawResolvedBarkBubble(ctx: CanvasRenderingContext2D, b: PendingBarkBox): void {
  const left = b.x - b.w * 0.5;
  const bot = b.top + b.h;
  const tailX = clamp(b.anchorX, left + 16, left + b.w - 16);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = 'rgba(24, 20, 18, 0.24)';
  ctx.beginPath();
  ctx.roundRect(left + 2.5, b.top + 3, b.w, b.h, 9);
  ctx.fill();

  ctx.fillStyle = '#F5EDE0';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(left, b.top, b.w, b.h, 9);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#D8C6A8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(left + 2.5, b.top + 2.5, b.w - 5, b.h - 5, 7);
  ctx.stroke();

  ctx.fillStyle = '#F5EDE0';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(tailX - 5.5, bot - 0.5);
  ctx.lineTo(tailX, bot + 7.5);
  ctx.lineTo(tailX + 5.5, bot - 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#F5EDE0';
  ctx.fillRect(tailX - 4.5, bot - 2.5, 9, 3);

  ctx.font = CANVAS_FONT_BADGE;
  ctx.fillStyle = CEL_INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (b.line2) {
    ctx.fillText(b.line1, b.x, b.top + 13.5);
    ctx.fillText(b.line2, b.x, b.top + 27.5);
  } else {
    ctx.fillText(b.line1, b.x, b.top + b.h * 0.5 + 0.5);
  }
  ctx.restore();
}

/**
 * Draws cycle-aware warm parchment NPC bark bubbles with viewport clamping and AABB
 * repulsion against sibling barks and the active `[E]` prop prompt pill.
 * Exported standalone so the arena render pass can invoke barks ABOVE the hero `▼` chevron.
 */
export function drawWalkableTownNpcBarks(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  cycleLayer: TownCycleLayer,
  localPlayer: PackedPlayer | null,
  viewport: WorldBounds | undefined,
  nowMs: number,
  locale: 'en' | 'zh-CN',
): number {
  const time = nowMs * 0.001;
  scratchBarks.length = 0;

  for (let i = 0; i < town.npcSchedules.length; i++) {
    const schedule = town.npcSchedules[i]!;
    const pos = resolveTownNpcPosition(schedule, time);
    const wy = town.groundY + pos.z;
    if (isOutsideViewport(viewport, pos.x, wy - 32, 120, 120)) continue;

    const nearHero =
      localPlayer !== null &&
      Math.hypot(localPlayer.x - pos.x, (localPlayer.z ?? 0) - pos.z) <= 155;
    const ambientPulse = Math.floor(time / 6 + i) % Math.max(1, town.npcSchedules.length) === 0;
    if (!nearHero && !ambientPulse) continue;

    const bark = selectTownNpcBark(schedule, cycleLayer, locale);
    const layout = layoutNpcBarkBubble(ctx, bark);
    const h = layout.line2 ? 40 : 26;
    const spec = NPC_VISUALS[schedule.npcId];
    scratchBarks.push({
      line1: layout.line1,
      line2: layout.line2,
      w: layout.boxW,
      h,
      anchorX: pos.x,
      x: pos.x,
      top: wy - spec.height - 20 - h,
    });
  }

  if (scratchBarks.length === 0) return 0;
  const promptRect = computeActiveTownPropPromptRect(
    ctx,
    town,
    cycleLayer,
    localPlayer,
    viewport,
    nowMs,
    locale,
  );
  resolveBarkCollisions(scratchBarks, promptRect, viewport);
  for (let i = 0; i < scratchBarks.length; i++) {
    drawResolvedBarkBubble(ctx, scratchBarks[i]!);
  }
  const count = scratchBarks.length;
  scratchBarks.length = 0;
  return count;
}
