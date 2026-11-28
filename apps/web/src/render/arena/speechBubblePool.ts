import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_FONT_NAMEPLATE, CEL_INK } from '../arenaTheme.js';
import {
  isOutsideViewport,
  layoutWrappedBubbleText,
  resolveAabbRepulsion,
  type AabbRepulsionBuffers,
  type WrappedBubbleLayout,
} from '../canvasRenderUtils.js';
import type { WorldBounds } from './types.js';

export const WORLD_BUBBLE_HORIZONTAL_PAD = 32;
export const WORLD_BUBBLE_MAX_WIDTH = 320;
const WORLD_BUBBLE_TAIL_H = 9;
const WORLD_BUBBLE_REPULSION_GAP = 8;

export function layoutWorldSpeechBubble(
  ctx: CanvasRenderingContext2D,
  text: string,
): WrappedBubbleLayout {
  return layoutWrappedBubbleText(ctx, CANVAS_FONT_NAMEPLATE, text, {
    horizontalPad: WORLD_BUBBLE_HORIZONTAL_PAD,
    minBoxW: 72,
    maxBoxW: WORLD_BUBBLE_MAX_WIDTH,
  });
}

export const MAX_SPEECH_BUBBLES = 8;

export type SpeechBubbleTone = 'boss' | 'hero' | 'taunt' | 'shop' | 'panic' | 'chronicler';

export interface SpeechBubbleSlot {
  active: boolean;
  actorId: string | null;
  hasAnchorActor: boolean;
  text: string;
  x: number;
  y: number;
  renderX: number;
  renderY: number;
  age: number;
  life: number;
  tone: SpeechBubbleTone;
  accentColor: string;
}

export interface IncomingSpeechBubbleEvent {
  readonly text: string;
  readonly textZh?: string;
  readonly speakerId?: string;
  readonly actorId?: string;
  readonly playerId?: string;
  readonly x?: number;
  readonly y?: number;
  readonly ms?: number;
  readonly durationMs?: number;
  readonly tone?: SpeechBubbleTone;
  readonly color?: string;
}

interface WorldBubblePalette {
  readonly fill: string;
  readonly shade: string;
  readonly innerRim: string;
  readonly text: string;
  readonly defaultAccent: string;
}

const makePalette = (
  fill: string,
  shade: string,
  innerRim: string,
  text: string,
  defaultAccent: string,
): WorldBubblePalette => ({ fill, shade, innerRim, text, defaultAccent });

const PARCHMENT_PALETTE = makePalette('#F5EDE0', '#E6DAC4', '#CBB99B', CEL_INK, '#C89B3C');
const WORLD_BUBBLE_PALETTES: Readonly<Record<SpeechBubbleTone, WorldBubblePalette>> = {
  boss: makePalette('#241B24', '#181119', '#B87E2B', '#F5EDE0', '#D97706'),
  chronicler: makePalette('#F3EAD8', '#E3D5BC', '#A58B63', CEL_INK, '#8C6239'),
  shop: makePalette('#F7EFE0', '#E7D8BC', '#C99B3B', CEL_INK, '#D4A024'),
  panic: makePalette('#FAF0E2', '#EBD7BC', '#D4682A', CEL_INK, '#DC5B24'),
  hero: PARCHMENT_PALETTE,
  taunt: PARCHMENT_PALETTE,
};

// Pre-allocated AABB repulsion scratch buffers across the 8 pool slots (zero hot-path GC)
const poolRepulsionBuf: AabbRepulsionBuffers = {
  left: new Float32Array(MAX_SPEECH_BUBBLES),
  right: new Float32Array(MAX_SPEECH_BUBBLES),
  top: new Float32Array(MAX_SPEECH_BUBBLES),
  bottom: new Float32Array(MAX_SPEECH_BUBBLES),
};
const poolPosOut = { x: 0, y: 0 };

/**
 * Fixed 8-slot zero-GC storybook speech bubble pool anchored to bosses/heroes or world
 * coordinates when `speech_bubble` sensory events arrive.
 */
export class SpeechBubblePool {
  readonly slots: SpeechBubbleSlot[] = [];
  private cursor = 0;
  private activeCount = 0;

  constructor() {
    for (let i = 0; i < MAX_SPEECH_BUBBLES; i++) {
      this.slots.push({
        active: false,
        actorId: null,
        hasAnchorActor: false,
        text: '',
        x: 0,
        y: 0,
        renderX: 0,
        renderY: 0,
        age: 0,
        life: 2.2,
        tone: 'taunt',
        accentColor: '#C89B3C',
      });
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  push(
    ev: IncomingSpeechBubbleEvent,
    locale: 'en' | 'zh-CN',
    fallbackX = 0,
    fallbackY = -40,
  ): void {
    const text = (locale === 'zh-CN' && ev.textZh ? ev.textZh : ev.text).trim();
    if (!text) return;

    const clippedText = text.length > 88 ? `${text.slice(0, 87)}…` : text;
    const actorId = ev.speakerId ?? ev.actorId ?? ev.playerId ?? null;
    let slot: SpeechBubbleSlot | undefined;
    let freeSlot: SpeechBubbleSlot | undefined;
    for (let i = 0; i < MAX_SPEECH_BUBBLES; i++) {
      const candidate = this.slots[i]!;
      if (candidate.active && actorId && candidate.actorId === actorId) {
        slot = candidate;
        break;
      }
      if (!candidate.active && !freeSlot) freeSlot = candidate;
    }
    if (!slot && freeSlot) {
      slot = freeSlot;
      this.activeCount += 1;
    }
    if (!slot) {
      slot = this.slots[this.cursor]!;
      this.cursor = (this.cursor + 1) % MAX_SPEECH_BUBBLES;
    }

    const durationMs = clamp(ev.ms ?? ev.durationMs ?? 2400, 600, 6500);
    const tone: SpeechBubbleTone = ev.tone ?? 'taunt';
    const palette = WORLD_BUBBLE_PALETTES[tone] ?? WORLD_BUBBLE_PALETTES.taunt;
    const baseX = Number.isFinite(ev.x) ? ev.x! : fallbackX;
    const baseY = Number.isFinite(ev.y) ? ev.y! : fallbackY;

    slot.active = true;
    slot.actorId = actorId;
    slot.hasAnchorActor = false;
    slot.text = clippedText;
    slot.x = baseX;
    slot.y = baseY;
    slot.renderX = baseX;
    slot.renderY = baseY;
    slot.age = 0;
    slot.life = durationMs * 0.001;
    slot.tone = tone;
    slot.accentColor = ev.color ?? palette.defaultAccent;
  }

  step(dtSec: number, players: readonly PackedPlayer[], hasBeltPlane = false): void {
    if (dtSec <= 0 || this.activeCount === 0) return;

    for (let i = 0; i < MAX_SPEECH_BUBBLES; i++) {
      const b = this.slots[i]!;
      if (!b.active) continue;
      b.age += dtSec;
      if (b.age >= b.life) {
        b.active = false;
        b.hasAnchorActor = false;
        this.activeCount = Math.max(0, this.activeCount - 1);
        continue;
      }
      let matched = false;
      if (b.actorId) {
        for (let j = 0; j < players.length; j++) {
          const p = players[j]!;
          if (p.id === b.actorId && p.lifecycle === 'ALIVE') {
            const zOff = hasBeltPlane && typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0;
            b.x = p.x;
            b.y = p.y + zOff - Math.max(18, p.radius) - 58;
            matched = true;
            break;
          }
        }
      }
      b.hasAnchorActor = matched;
    }
  }

  draw(ctx: CanvasRenderingContext2D, viewport?: WorldBounds): void {
    if (this.activeCount === 0) return;

    ctx.save();
    ctx.font = CANVAS_FONT_NAMEPLATE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    let placed = 0;
    for (let i = 0; i < MAX_SPEECH_BUBBLES; i++) {
      const b = this.slots[i]!;
      if (!b.active || isOutsideViewport(viewport, b.x, b.y, 180, 72)) continue;

      const progress = clamp(b.age / b.life, 0, 1);
      const popIn =
        b.age < 0.14
          ? 0.6 + (b.age / 0.14) * 0.48
          : b.age < 0.22
            ? 1.08 - ((b.age - 0.14) / 0.08) * 0.08
            : 1;
      const alpha = progress < 0.78 ? 1 : (1 - progress) / 0.22;

      const layout = layoutWorldSpeechBubble(ctx, b.text);
      const boxW = layout.boxW;
      const boxH = layout.line2 ? 46 : 32;
      const halfW = boxW * 0.5;
      const halfH = boxH * 0.5;
      const botExt = halfH + (b.hasAnchorActor ? WORLD_BUBBLE_TAIL_H : 0);
      const minX = viewport ? viewport.left + 12 + halfW : -Infinity;
      const maxX = viewport ? Math.max(minX, viewport.right - 12 - halfW) : Infinity;
      const minY = viewport ? viewport.top + 14 + halfH : -Infinity;
      const maxY = viewport ? Math.max(minY, viewport.bottom - 16 - botExt) : Infinity;

      resolveAabbRepulsion(
        poolRepulsionBuf,
        {
          initX: b.x,
          initY: b.y,
          halfW,
          topExt: halfH,
          botExt,
          minX,
          maxX,
          minY,
          maxY,
          gap: WORLD_BUBBLE_REPULSION_GAP,
          placed,
          maxPlaced: MAX_SPEECH_BUBBLES,
        },
        poolPosOut,
      );
      b.renderX = poolPosOut.x;
      b.renderY = poolPosOut.y;

      if (placed < MAX_SPEECH_BUBBLES) {
        poolRepulsionBuf.left[placed] = poolPosOut.x - halfW;
        poolRepulsionBuf.right[placed] = poolPosOut.x + halfW;
        poolRepulsionBuf.top[placed] = poolPosOut.y - halfH;
        poolRepulsionBuf.bottom[placed] = poolPosOut.y + botExt;
        placed += 1;
      }

      const palette = WORLD_BUBBLE_PALETTES[b.tone] ?? WORLD_BUBBLE_PALETTES.taunt;
      const tailX = clamp(b.x - poolPosOut.x, -halfW + 14, halfW - 14);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(poolPosOut.x, poolPosOut.y);
      ctx.scale(popIn, popIn);

      // Warm drop shadow
      ctx.fillStyle = 'rgba(24, 18, 14, 0.32)';
      ctx.beginPath();
      ctx.roundRect(-halfW + 3, -halfH + 3.5, boxW, boxH, 10);
      ctx.fill();

      // Warm parchment body + lower-edge cel shade + warm ink contour
      ctx.fillStyle = palette.fill;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, boxW, boxH, 10);
      ctx.fill();
      ctx.fillStyle = palette.shade;
      ctx.beginPath();
      ctx.roundRect(-halfW + 2.5, halfH - 9, boxW - 5, 7, 5);
      ctx.fill();
      ctx.strokeStyle = palette.innerRim;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-halfW + 3, -halfH + 3, boxW - 6, boxH - 6, 7.5);
      ctx.stroke();
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, boxW, boxH, 10);
      ctx.stroke();

      // Seamless speech tail only when anchored to a live actor (omit tail for offscreen/unmatched voices)
      if (b.hasAnchorActor) {
        ctx.fillStyle = palette.shade;
        ctx.beginPath();
        ctx.moveTo(tailX - 7, halfH - 1.5);
        ctx.lineTo(tailX, halfH + WORLD_BUBBLE_TAIL_H);
        ctx.lineTo(tailX + 7, halfH - 1.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(tailX - 6, halfH - 3.5, 12, 3.2);
      }

      // Subtle warm storybook accent bar
      ctx.fillStyle = b.accentColor;
      ctx.fillRect(-halfW + 10, -halfH + 2.2, boxW - 20, 2.2);

      ctx.font = CANVAS_FONT_NAMEPLATE;
      ctx.fillStyle = palette.text;
      if (layout.line2) {
        ctx.fillText(layout.line1, 0, -6);
        ctx.fillText(layout.line2, 0, 9);
      } else {
        ctx.fillText(layout.line1, 0, 1);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  clear(): void {
    for (let i = 0; i < MAX_SPEECH_BUBBLES; i++) {
      this.slots[i]!.active = false;
      this.slots[i]!.hasAnchorActor = false;
    }
    this.cursor = 0;
    this.activeCount = 0;
  }
}
