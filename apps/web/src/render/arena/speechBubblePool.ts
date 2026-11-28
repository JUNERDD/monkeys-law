import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_FONT_NAMEPLATE, CANVAS_INK } from '../arenaTheme.js';
import {
  isOutsideViewport,
  layoutWrappedBubbleText,
  type WrappedBubbleLayout,
} from '../canvasRenderUtils.js';
import type { WorldBounds } from './types.js';

export const WORLD_BUBBLE_HORIZONTAL_PAD = 32;
export const WORLD_BUBBLE_MAX_WIDTH = 320;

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
  text: string;
  x: number;
  y: number;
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

/**
 * Fixed 8-slot zero-GC comic-book speech bubble pool anchored to bosses/heroes or world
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
        text: '',
        x: 0,
        y: 0,
        age: 0,
        life: 2.2,
        tone: 'taunt',
        accentColor: '#F4C430',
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

    const actorId = ev.speakerId ?? ev.actorId ?? ev.playerId ?? null;
    let slot: SpeechBubbleSlot | undefined;
    if (actorId) {
      for (let i = 0; i < MAX_SPEECH_BUBBLES; i++) {
        const candidate = this.slots[i]!;
        if (candidate.active && candidate.actorId === actorId) {
          slot = candidate;
          break;
        }
      }
    }
    if (!slot) {
      for (let i = 0; i < MAX_SPEECH_BUBBLES; i++) {
        if (!this.slots[i]!.active) {
          slot = this.slots[i]!;
          this.activeCount += 1;
          break;
        }
      }
    }
    if (!slot) {
      slot = this.slots[this.cursor]!;
      this.cursor = (this.cursor + 1) % MAX_SPEECH_BUBBLES;
    }

    const durationMs = clamp(ev.ms ?? ev.durationMs ?? 2400, 600, 6500);
    slot.active = true;
    slot.actorId = actorId;
    slot.text = text.length > 88 ? `${text.slice(0, 87)}…` : text;
    slot.x = Number.isFinite(ev.x) ? ev.x! : fallbackX;
    slot.y = Number.isFinite(ev.y) ? ev.y! : fallbackY;
    slot.age = 0;
    slot.life = durationMs * 0.001;
    slot.tone = ev.tone ?? 'taunt';
    slot.accentColor =
      ev.color ??
      (slot.tone === 'boss'
        ? '#EF4444'
        : slot.tone === 'chronicler'
          ? '#A855F7'
          : slot.tone === 'shop'
            ? '#FACC15'
            : slot.tone === 'panic'
              ? '#FB923C'
              : '#38BDF8');
  }

  step(dtSec: number, players: readonly PackedPlayer[], hasBeltPlane = false): void {
    if (dtSec <= 0 || this.activeCount === 0) return;

    for (let i = 0; i < MAX_SPEECH_BUBBLES; i++) {
      const b = this.slots[i]!;
      if (!b.active) continue;
      b.age += dtSec;
      if (b.age >= b.life) {
        b.active = false;
        this.activeCount = Math.max(0, this.activeCount - 1);
        continue;
      }
      if (b.actorId) {
        for (let j = 0; j < players.length; j++) {
          const p = players[j]!;
          if (p.id === b.actorId && p.lifecycle === 'ALIVE') {
            const zOff = hasBeltPlane && typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0;
            b.x = p.x;
            b.y = p.y + zOff - Math.max(18, p.radius) - 58;
            break;
          }
        }
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, viewport?: WorldBounds): void {
    if (this.activeCount === 0) return;

    ctx.save();
    ctx.font = CANVAS_FONT_NAMEPLATE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < MAX_SPEECH_BUBBLES; i++) {
      const b = this.slots[i]!;
      if (!b.active) continue;
      if (isOutsideViewport(viewport, b.x, b.y, 180, 72)) {
        continue;
      }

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
      const boxH = layout.line2 ? 44 : 30;
      const halfW = boxW * 0.5;
      const halfH = boxH * 0.5;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(b.x, b.y);
      ctx.scale(popIn, popIn);

      // Comic drop-shadow offset
      ctx.fillStyle = 'rgba(17, 28, 21, 0.36)';
      ctx.beginPath();
      ctx.roundRect(-halfW + 3, -halfH + 3, boxW, boxH, 10);
      ctx.fill();

      // Bubble body + speech pointer
      ctx.fillStyle = b.tone === 'boss' ? '#FFF1F2' : '#FFFDF5';
      ctx.strokeStyle = CANVAS_INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      // Pointer triangle
      ctx.beginPath();
      ctx.moveTo(-7, halfH - 1);
      ctx.lineTo(0, halfH + 9);
      ctx.lineTo(7, halfH - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Accent top bar inside comic bubble
      ctx.fillStyle = b.accentColor;
      ctx.fillRect(-halfW + 8, -halfH + 2, boxW - 16, 3);

      ctx.font = CANVAS_FONT_NAMEPLATE;
      ctx.fillStyle = CANVAS_INK;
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
    }
    this.cursor = 0;
    this.activeCount = 0;
  }
}
