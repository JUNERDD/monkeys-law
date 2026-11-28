import { clamp } from '@monkeys-law/shared';
import type {
  PackedPlayer,
  ServerSnapshot,
  StageBeatCue,
  StageBeatScript,
} from '@monkeys-law/shared';
import type { ArenaCamera } from '../arena/arenaCamera.js';
import { CANVAS_FONT_BADGE, CANVAS_FONT_NAMEPLATE } from '../arenaTheme.js';
import {
  layoutWrappedBubbleText,
  measureCachedTextWidth,
  type WrappedBubbleLayout,
} from '../canvasRenderUtils.js';
import { drawSingleStageBalloon, type ActiveStageBalloon } from './stageBalloonDraw.js';
import { findCutsceneActor, resolveActiveStageBeatScript } from './stageCutsceneCamera.js';

export type { ActiveStageBalloon };

export const CUTSCENE_BALLOON_HORIZONTAL_PAD = 36;
const MAX_ACTIVE_BALLOONS = 8;
const VIEWPORT_PAD = 24;
const REPULSION_GAP = 10;

export function layoutCutsceneBalloonBox(
  ctx: CanvasRenderingContext2D,
  fullText: string,
  speakerName: string,
  viewportWidth: number,
): WrappedBubbleLayout {
  const maxBoxW = Math.min(440, Math.max(180, viewportWidth - VIEWPORT_PAD * 2));
  ctx.font = CANVAS_FONT_BADGE;
  const minForSpeaker = Math.ceil(measureCachedTextWidth(ctx, CANVAS_FONT_BADGE, speakerName)) + 44;
  return layoutWrappedBubbleText(ctx, CANVAS_FONT_NAMEPLATE, fullText, {
    horizontalPad: CUTSCENE_BALLOON_HORIZONTAL_PAD,
    minBoxW: Math.max(156, Math.min(maxBoxW, minForSpeaker)),
    maxBoxW,
  });
}

// Pre-allocated collision repulsion scratch buffers (zero hot-path GC!)
const scratchLeft = new Float32Array(MAX_ACTIVE_BALLOONS);
const scratchRight = new Float32Array(MAX_ACTIVE_BALLOONS);
const scratchTop = new Float32Array(MAX_ACTIVE_BALLOONS);
const scratchBottom = new Float32Array(MAX_ACTIVE_BALLOONS);

export function resolveCutsceneBalloonLocale(explicitLocale?: 'en' | 'zh-CN'): 'en' | 'zh-CN' {
  if (explicitLocale === 'zh-CN' || explicitLocale === 'en') {
    return explicitLocale;
  }
  if (typeof document !== 'undefined' && typeof document.documentElement?.lang === 'string') {
    const lang = document.documentElement.lang.toLowerCase();
    if (lang.startsWith('zh')) return 'zh-CN';
  }
  return 'en';
}

export function collectActiveCutsceneBalloons(
  script: StageBeatScript,
  elapsedTicks: number,
  locale: 'en' | 'zh-CN',
): ActiveStageBalloon[] {
  const result: ActiveStageBalloon[] = [];
  const isZh = locale === 'zh-CN';
  const charsPerSec = isZh ? 24 : 46;

  for (let i = 0; i < script.cues.length && result.length < MAX_ACTIVE_BALLOONS; i++) {
    const cue = script.cues[i]!;
    const balloon = cue.balloon;
    if (!balloon) continue;
    const ageTicks = elapsedTicks - cue.atTick;
    if (ageTicks < 0 || ageTicks > balloon.holdTicks) continue;

    const ageSec = ageTicks / 30;
    const fullText = isZh ? balloon.line.textZh : balloon.line.text;
    const speakerName = isZh ? balloon.line.speakerZh : balloon.line.speaker;
    const revealedChars = Math.max(
      1,
      Math.min(fullText.length, Math.ceil((ageSec + 0.18) * charsPerSec)),
    );
    const visibleText = fullText.slice(0, revealedChars);

    const progress = clamp(ageTicks / Math.max(1, balloon.holdTicks), 0, 1);
    const alpha = progress > 0.86 ? clamp((1 - progress) / 0.14, 0, 1) : 1;
    const popScale =
      ageSec < 0.12
        ? 0.72 + (ageSec / 0.12) * 0.34
        : ageSec < 0.2
          ? 1.06 - ((ageSec - 0.12) / 0.08) * 0.06
          : 1;

    result.push({
      speakerActorId: balloon.speakerActorId,
      speakerName,
      fullText,
      visibleText,
      revealedChars,
      line1: fullText,
      line2: null,
      style: balloon.style,
      anchorX: 0,
      anchorY: 0,
      boxW: 220,
      boxH: 52,
      alpha,
      popScale,
    });
  }
  return result;
}

function resolveSpeakerScreenAnchor(
  camera: ArenaCamera,
  players: readonly PackedPlayer[],
  speakerActorId: string,
  hasBeltPlane: boolean,
  fallbackIndex: number,
): { x: number; y: number } {
  const actor = findCutsceneActor(players, speakerActorId);
  if (actor) {
    const worldY = actor.y + (hasBeltPlane ? (actor.z ?? 0) : 0) - Math.max(22, actor.radius) - 52;
    const sx = camera.activeCenterX + (actor.x - camera.camWorldX) * camera.activeScale;
    const sy = camera.activeCenterY + (worldY - camera.camWorldY) * camera.activeScale;
    return { x: sx, y: sy };
  }
  return {
    x: camera.width * (fallbackIndex % 2 === 0 ? 0.34 : 0.66),
    y: camera.height * 0.28,
  };
}

/**
 * Renders all active `StageBeatCue.balloon` comic speech balloons in screen space with
 * warm-ink `#181412` cel contours, bilingual `en`/`zh-CN` line selection, and AABB repulsion.
 */
export function drawCutsceneSpeechBalloons(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  frame: ServerSnapshot,
  smoothTicks: number,
  explicitLocale?: 'en' | 'zh-CN',
): number {
  const script = resolveActiveStageBeatScript(frame.pveState);
  if (!script) return 0;

  const locale = resolveCutsceneBalloonLocale(explicitLocale);
  const balloons = collectActiveCutsceneBalloons(script, smoothTicks, locale);
  if (balloons.length === 0) return 0;

  const hasBeltPlane = frame.arena.beltPlane !== undefined;
  let placed = 0;

  for (let i = 0; i < balloons.length; i++) {
    const b = balloons[i]!;
    const anchor = resolveSpeakerScreenAnchor(
      camera,
      frame.players,
      b.speakerActorId,
      hasBeltPlane,
      i,
    );
    const layout = layoutCutsceneBalloonBox(ctx, b.fullText, b.speakerName, camera.width);
    b.line1 = layout.line1;
    b.line2 = layout.line2;
    b.boxW = layout.boxW;
    b.boxH = layout.line2 ? 58 : 42;

    const halfW = b.boxW * 0.5;
    const halfH = b.boxH * 0.5;
    const bx = clamp(
      anchor.x,
      VIEWPORT_PAD + halfW,
      Math.max(VIEWPORT_PAD + halfW, camera.width - VIEWPORT_PAD - halfW),
    );
    let by = clamp(
      anchor.y,
      VIEWPORT_PAD + halfH + 14,
      Math.max(VIEWPORT_PAD + halfH + 14, camera.height - VIEWPORT_PAD - halfH - 20),
    );

    for (let iter = 0; iter < MAX_ACTIVE_BALLOONS; iter++) {
      let overlaps = false;
      const l = bx - halfW;
      const r = bx + halfW;
      const t = by - halfH;
      const bot = by + halfH;
      for (let j = 0; j < placed; j++) {
        if (
          l < scratchRight[j]! &&
          r > scratchLeft[j]! &&
          t < scratchBottom[j]! &&
          bot > scratchTop[j]!
        ) {
          overlaps = true;
          by = Math.max(VIEWPORT_PAD + halfH + 12, scratchTop[j]! - halfH - REPULSION_GAP);
          break;
        }
      }
      if (!overlaps) break;
    }

    if (placed < MAX_ACTIVE_BALLOONS) {
      scratchLeft[placed] = bx - halfW;
      scratchRight[placed] = bx + halfW;
      scratchTop[placed] = by - halfH;
      scratchBottom[placed] = by + halfH;
      placed += 1;
    }

    b.anchorX = bx;
    b.anchorY = by;
    drawSingleStageBalloon(ctx, b, bx, by, anchor.x);
  }
  return balloons.length;
}

export function extractStageBeatCuesWithBalloons(script: StageBeatScript): readonly StageBeatCue[] {
  return script.cues.filter((c) => c.balloon !== undefined);
}
