import { clamp } from '@monkeys-law/shared';
import type {
  PackedPlayer,
  ServerSnapshot,
  StageBeatBalloonStyle,
  StageBeatCue,
  StageBeatScript,
} from '@monkeys-law/shared';
import type { ArenaCamera } from '../arena/arenaCamera.js';
import { CANVAS_FONT_BADGE, CANVAS_FONT_NAMEPLATE } from '../arenaTheme.js';
import {
  layoutWrappedBubbleText,
  measureCachedTextWidth,
  resolveAabbRepulsion,
  type AabbRepulsionBuffers,
  type WrappedBubbleLayout,
} from '../canvasRenderUtils.js';
import {
  BALLOON_BADGE_PROTRUSION,
  BALLOON_TAIL_HEIGHT,
  drawSingleStageBalloon,
  type ActiveStageBalloon,
  type BalloonOffscreenSide,
  type BalloonTailDirection,
} from './stageBalloonDraw.js';
import { findCutsceneActor, resolveActiveStageBeatScript } from './stageCutsceneCamera.js';

export type { ActiveStageBalloon };

export const CUTSCENE_BALLOON_HORIZONTAL_PAD = 36;
const MAX_ACTIVE_BALLOONS = 8;
const VIEWPORT_PAD = 20;
const REPULSION_GAP = 10;

export interface CutsceneBalloonSafeBounds {
  readonly topSafeY: number;
  readonly bottomSafeY: number;
  readonly sidePad: number;
  readonly isCompactViewport: boolean;
}

interface ResolvedSpeakerAnchor {
  readonly x: number;
  readonly y: number;
  readonly actorHeadY: number | null;
  readonly hasVisibleSpeaker: boolean;
  readonly offscreenSide: BalloonOffscreenSide;
}

/**
 * Computes HUD-safe screen bounds for cutscene dialogue balloons so they never collide with
 * top-left hero cards, FPS telemetry, or mobile `TouchHudHeader` bars.
 */
export function computeCutsceneBalloonSafeBounds(
  camera: Pick<ArenaCamera, 'width' | 'height' | 'safeInsets'>,
  hasBeltPlane: boolean,
): CutsceneBalloonSafeBounds {
  const isCompactViewport = camera.height < 500 || camera.width < 900;
  const minTopHud = isCompactViewport ? 64 : hasBeltPlane ? 104 : 76;
  const topSafeY = Math.max(minTopHud, Math.ceil(camera.safeInsets.top) + 12);
  const bottomSafeY = Math.max(24, Math.ceil(camera.safeInsets.bottom) + 14);
  const sidePad = Math.max(
    VIEWPORT_PAD,
    Math.ceil(Math.max(camera.safeInsets.left, camera.safeInsets.right)) + 12,
  );
  return { topSafeY, bottomSafeY, sidePad, isCompactViewport };
}

export function layoutCutsceneBalloonBox(
  ctx: CanvasRenderingContext2D,
  fullText: string,
  speakerName: string,
  viewportWidth: number,
  isCompactViewport = false,
): WrappedBubbleLayout {
  const capW = isCompactViewport ? 380 : 440;
  const maxBoxW = Math.min(capW, Math.max(180, Math.floor(viewportWidth - VIEWPORT_PAD * 2)));
  ctx.font = CANVAS_FONT_BADGE;
  const minForSpeaker = Math.ceil(measureCachedTextWidth(ctx, CANVAS_FONT_BADGE, speakerName)) + 48;
  return layoutWrappedBubbleText(ctx, CANVAS_FONT_NAMEPLATE, fullText, {
    horizontalPad: CUTSCENE_BALLOON_HORIZONTAL_PAD,
    minBoxW: Math.max(156, Math.min(maxBoxW, minForSpeaker)),
    maxBoxW,
  });
}

// Pre-allocated collision repulsion scratch buffers (zero hot-path GC!)
const repulsionBuf: AabbRepulsionBuffers = {
  left: new Float32Array(MAX_ACTIVE_BALLOONS),
  right: new Float32Array(MAX_ACTIVE_BALLOONS),
  top: new Float32Array(MAX_ACTIVE_BALLOONS),
  bottom: new Float32Array(MAX_ACTIVE_BALLOONS),
};
const placementOut = { x: 0, y: 0 };

export function resolveCutsceneBalloonLocale(explicitLocale?: 'en' | 'zh-CN'): 'en' | 'zh-CN' {
  if (explicitLocale === 'zh-CN' || explicitLocale === 'en') {
    return explicitLocale;
  }
  if (typeof document !== 'undefined' && typeof document.documentElement?.lang === 'string') {
    if (document.documentElement.lang.toLowerCase().startsWith('zh')) return 'zh-CN';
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
      visibleText: fullText.slice(0, revealedChars),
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
      hasVisibleSpeaker: true,
      offscreenSide: null,
      tailDirection: 'down',
    });
  }
  return result;
}

function resolveSpeakerScreenAnchor(
  camera: ArenaCamera,
  players: readonly PackedPlayer[],
  speakerActorId: string,
  style: StageBeatBalloonStyle,
  hasBeltPlane: boolean,
  safe: CutsceneBalloonSafeBounds,
  halfH: number,
  fallbackIndex: number,
): ResolvedSpeakerAnchor {
  const actor = findCutsceneActor(players, speakerActorId);
  if (actor && actor.lifecycle === 'ALIVE') {
    const baseY = actor.y + (hasBeltPlane ? (actor.z ?? 0) : 0) - Math.max(22, actor.radius);
    const sx = camera.activeCenterX + (actor.x - camera.camWorldX) * camera.activeScale;
    const sy = camera.activeCenterY + (baseY - 52 - camera.camWorldY) * camera.activeScale;
    const headSy = camera.activeCenterY + (baseY - camera.camWorldY) * camera.activeScale;
    if (sx >= 16 && sx <= camera.width - 16 && headSy >= 0 && headSy <= camera.height + 24) {
      return { x: sx, y: sy, actorHeadY: headSy, hasVisibleSpeaker: true, offscreenSide: null };
    }
    return {
      x: camera.width * 0.5,
      y: safe.topSafeY + BALLOON_BADGE_PROTRUSION + halfH + 4,
      actorHeadY: null,
      hasVisibleSpeaker: false,
      offscreenSide: sx < camera.width * 0.5 ? 'left' : 'right',
    };
  }

  // Speaker absent from live actors (e.g. offscreen sovereign rallying across Six-Realm Bridge)
  const side: 'left' | 'right' =
    style === 'boss' || style === 'referee' ? 'right' : fallbackIndex % 2 === 0 ? 'left' : 'right';
  return {
    x: camera.width * 0.5,
    y: safe.topSafeY + BALLOON_BADGE_PROTRUSION + halfH + 4,
    actorHeadY: null,
    hasVisibleSpeaker: false,
    offscreenSide: side,
  };
}

/**
 * Renders all active `StageBeatCue.balloon` storybook speech balloons in screen space with
 * warm parchment cel styling, HUD-safe insets, offscreen heraldic callouts, and 2-way repulsion.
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
  return drawStageScriptBalloons(ctx, camera, frame, script, smoothTicks, explicitLocale);
}

/**
 * Renders active balloons for a resolved `StageBeatScript` with HUD-safe bounds and 2-way AABB repulsion.
 */
export function drawStageScriptBalloons(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  frame: ServerSnapshot,
  script: StageBeatScript,
  smoothTicks: number,
  explicitLocale?: 'en' | 'zh-CN',
): number {
  const locale = resolveCutsceneBalloonLocale(explicitLocale);
  const balloons = collectActiveCutsceneBalloons(script, smoothTicks, locale);
  if (balloons.length === 0) return 0;

  const hasBeltPlane = frame.arena.beltPlane !== undefined;
  const safe = computeCutsceneBalloonSafeBounds(camera, hasBeltPlane);
  let placed = 0;

  for (let i = 0; i < balloons.length; i++) {
    const b = balloons[i]!;
    const layout = layoutCutsceneBalloonBox(
      ctx,
      b.fullText,
      b.speakerName,
      camera.width,
      safe.isCompactViewport,
    );
    b.line1 = layout.line1;
    b.line2 = layout.line2;
    b.leadingTrimChars = layout.leadingTrimChars;
    b.lineGapChars = layout.lineGapChars;
    b.truncated = layout.truncated;
    b.boxW = layout.boxW;
    b.boxH = layout.line2 ? 58 : 44;

    const halfW = b.boxW * 0.5;
    const halfH = b.boxH * 0.5;
    const anchor = resolveSpeakerScreenAnchor(
      camera,
      frame.players,
      b.speakerActorId,
      b.style,
      hasBeltPlane,
      safe,
      halfH,
      i,
    );
    const topExt = halfH + BALLOON_BADGE_PROTRUSION;
    const botExt = halfH + (anchor.hasVisibleSpeaker ? BALLOON_TAIL_HEIGHT : 4);
    const minX = safe.sidePad + halfW;
    const maxX = Math.max(minX, camera.width - safe.sidePad - halfW);
    const minY = safe.topSafeY + topExt;
    const maxY = Math.max(minY, camera.height - safe.bottomSafeY - botExt);

    // Keep offscreen voice boxes clear of compact mobile right-aligned Skip Scene pill
    let desiredX = anchor.x;
    if (!anchor.hasVisibleSpeaker && safe.isCompactViewport && camera.width >= 600) {
      const skipClearRight = camera.width - 240;
      if (desiredX + halfW > skipClearRight) desiredX = Math.max(minX, skipClearRight - halfW);
    }

    resolveAabbRepulsion(
      repulsionBuf,
      {
        initX: desiredX,
        initY: anchor.y,
        halfW,
        topExt,
        botExt,
        minX,
        maxX,
        minY,
        maxY,
        gap: REPULSION_GAP,
        placed,
        maxPlaced: MAX_ACTIVE_BALLOONS,
      },
      placementOut,
    );

    if (placed < MAX_ACTIVE_BALLOONS) {
      repulsionBuf.left[placed] = placementOut.x - halfW;
      repulsionBuf.right[placed] = placementOut.x + halfW;
      repulsionBuf.top[placed] = placementOut.y - topExt;
      repulsionBuf.bottom[placed] = placementOut.y + botExt;
      placed += 1;
    }

    const tailDirection: BalloonTailDirection = !anchor.hasVisibleSpeaker
      ? 'none'
      : anchor.actorHeadY !== null && placementOut.y - halfH > anchor.actorHeadY + 12
        ? 'up'
        : 'down';

    b.anchorX = placementOut.x;
    b.anchorY = placementOut.y;
    b.hasVisibleSpeaker = anchor.hasVisibleSpeaker;
    b.offscreenSide = anchor.offscreenSide;
    b.tailDirection = tailDirection;
    drawSingleStageBalloon(ctx, b, placementOut.x, placementOut.y, anchor.x);
  }
  return balloons.length;
}

export function extractStageBeatCuesWithBalloons(script: StageBeatScript): readonly StageBeatCue[] {
  return script.cues.filter((c) => c.balloon !== undefined);
}
