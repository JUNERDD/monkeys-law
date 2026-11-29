import { clamp } from '@monkeys-law/shared';
import type { PackedPlatform, ServerSnapshot, StageTransformKind } from '@monkeys-law/shared';
import type { ArenaCamera } from '../arena/arenaCamera.js';
import { COURTYARD_GATE_RAILS, courtyardGateNear } from '../arena/beltCourtyardGateGeometry.js';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_FONT_BADGE, CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { resolveActiveStageBeatScript } from './stageCutsceneCamera.js';
import {
  drawCornerParchmentFractures,
  drawVeilParchmentWipe,
  drawWorldlineSeamRift,
} from './stageRiftPainters.js';
import {
  drawCanopySapPurge,
  drawCitadelBridgeSever,
  drawGlacierOracleThaw,
  drawKeepGateWeld,
} from './stageTransformPainters.js';

/**
 * Renders any of the 8 canonical `STAGE_TRANSFORM_KINDS` in 100% procedural hand-inked
 * 2D cel-vector style (zero per-frame gradient allocations, zero raster sprites).
 */
export function drawStageTransformVfx(
  ctx: CanvasRenderingContext2D,
  kind: StageTransformKind,
  progress: number,
  originScreenX: number,
  width: number,
  height: number,
  nowMs: number,
  contactY?: number,
): void {
  const p = clamp(progress, 0, 1);
  const t = nowMs * 0.001;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (kind) {
    case 'keep_gate_weld':
      // Its ironwork belongs to the world-space courtyard wall, underneath the actors.
      break;
    case 'canopy_sap_purge':
      drawCanopySapPurge(ctx, p, width, height, t);
      break;
    case 'citadel_bridge_sever':
      drawCitadelBridgeSever(ctx, p, originScreenX, width, height, contactY);
      break;
    case 'glacier_oracle_thaw':
      drawGlacierOracleThaw(ctx, p, originScreenX, height);
      break;
    case 'worldline_seam_glitch':
      drawWorldlineSeamRift(ctx, p, width, height, t);
      break;
    case 'veil_strip_wipe':
      drawVeilParchmentWipe(ctx, p, width, height);
      break;
    case 'twenty_tick_freeze':
      drawTwentyTickFreeze(ctx, p, width, height, t);
      break;
    case 'epochal_rewind_field':
      drawEpochalRewindField(ctx, p, width, height, t);
      break;
  }
  ctx.restore();
}

function drawTwentyTickFreeze(
  ctx: CanvasRenderingContext2D,
  p: number,
  w: number,
  h: number,
  t: number,
): void {
  // Subtle indigo parchment-drafting wash with inked compass corner ticks (no harsh debug grid)
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, w, h);

  ctx.globalAlpha = 0.24;
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let gx = 96; gx < w - 48; gx += 128) {
    for (let gy = 96; gy < h - 48; gy += 128) {
      ctx.moveTo(gx - 5, gy);
      ctx.lineTo(gx + 5, gy);
      ctx.moveTo(gx, gy - 5);
      ctx.lineTo(gx, gy + 5);
    }
  }
  ctx.stroke();

  // Hand-inked dry-run test-soul echo silhouettes
  ctx.globalAlpha = 0.7;
  ctx.font = CANVAS_FONT_BADGE;
  ctx.textAlign = 'center';
  for (let i = 0; i < 4; i++) {
    const ex = w * (0.2 + i * 0.2);
    const ey = h * 0.56 + Math.sin(t * 3 + i) * 6;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(ex, ey - 18, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(ex - 11, ey - 4, 22, 26, 5);
    ctx.stroke();
    ctx.fillStyle = '#E0F2FE';
    ctx.fillText(`0x0${i + 4}`, ex, ey + 36);
  }
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.roundRect(16, 16, 134, 24, 6);
  ctx.fill();
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#FEF08A';
  ctx.fillText(`DRY_RUN ${Math.min(20, Math.ceil(p * 20))}/20T`, 83, 32);
}

function drawEpochalRewindField(
  ctx: CanvasRenderingContext2D,
  p: number,
  w: number,
  h: number,
  t: number,
): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const dialR = Math.min(w, h) * 0.36;

  // Restrained celestial twilight reverse-time atmospheric tint
  ctx.globalAlpha = 0.1 + Math.sin(p * Math.PI) * 0.08;
  ctx.fillStyle = '#1E3A5F';
  ctx.fillRect(0, 0, w, h);

  // Giant translucent brass chronometer spinning COUNTER-CLOCKWISE
  ctx.globalAlpha = 0.62;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.arc(cx, cy, dialR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 3.4;
  ctx.stroke();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(cx, cy, dialR * 0.86, 0, Math.PI * 2);
  ctx.stroke();

  // Reverse-ticking hands (counter-clockwise negative angle)
  const handAng = -t * 5.2 - p * Math.PI * 6;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(handAng) * dialR * 0.76, cy + Math.sin(handAng) * dialR * 0.76);
  ctx.moveTo(cx, cy);
  ctx.lineTo(
    cx + Math.cos(handAng * 0.25) * dialR * 0.48,
    cy + Math.sin(handAng * 0.25) * dialR * 0.48,
  );
  ctx.stroke();
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 3.6;
  ctx.stroke();

  // Rising warm-gold & slate reverse-time ink streaks near margins
  ctx.strokeStyle = '#EAB308';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 6; i++) {
    const rx = i < 3 ? w * (0.06 + i * 0.07) : w * (0.74 + (i - 3) * 0.07);
    const ry = h - ((t * 220 + i * 113) % (h + 80));
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx, ry + 28);
    ctx.stroke();
  }
}

/**
 * Draws refined hand-inked corner parchment fracture vignettes driven by `veilGlitchPct` (`0..1`).
 */
export function drawAmbientVeilGlitch(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  veilGlitchPct: number,
  nowMs: number,
): void {
  const pct = clamp(veilGlitchPct, 0, 1);
  if (pct <= 0.01) return;
  drawCornerParchmentFractures(ctx, width, height, pct, nowMs * 0.001);
}

function nearbyBridgeSpan(
  platforms: readonly PackedPlatform[],
  x: number,
): PackedPlatform | undefined {
  let nearest: PackedPlatform | undefined;
  let nearestGap = Infinity;
  for (const span of platforms) {
    if (
      span.state === 'broken' ||
      (span.styleTag !== 'catwalk' && !span.id.startsWith('belt_elev_'))
    )
      continue;
    const gap = Math.max(0, Math.abs(span.x - x) - span.w * 0.5);
    if (gap <= span.w && gap < nearestGap) {
      nearest = span;
      nearestGap = gap;
    }
  }
  return nearest;
}

/** Called only for a painted courtyard strip while the world camera and depth order are active. */
export function drawActiveCourtyardWeld(
  ctx: CanvasRenderingContext2D,
  frame: ServerSnapshot,
  viewport: WorldBounds,
  wallTop: number,
  smoothTicks: number | undefined,
  nowMs: number,
  reducedMotion: boolean,
): boolean {
  const pve = frame.pveState;
  const active = pve?.activeCutscene;
  if (!active || !frame.arena.beltPlane || pve.missionId !== 'ch1_crownhold_keep') return false;
  const script = resolveActiveStageBeatScript(pve);
  if (!script) return false;
  for (const cue of script.cues) {
    const tf = cue.stageTransform;
    if (tf?.kind !== 'keep_gate_weld' || tf.originX === undefined) continue;
    const elapsed = (smoothTicks ?? active.elapsedTicks) - cue.atTick;
    if (elapsed < 0 || elapsed > tf.durationTicks) continue;
    // Each story cue belongs to one gatehouse. Panning past another copy must not move the weld.
    const x = courtyardGateNear(tf.originX);
    const bounds = frame.arena.blastZone;
    if (
      x < bounds.left ||
      x > bounds.right ||
      x + 15 < viewport.left ||
      x - 15 > viewport.right ||
      wallTop + COURTYARD_GATE_RAILS[2] + 12 < viewport.top ||
      wallTop + COURTYARD_GATE_RAILS[0] - 12 > viewport.bottom
    )
      continue;
    drawKeepGateWeld(
      ctx,
      elapsed / Math.max(1, tf.durationTicks),
      x,
      wallTop,
      nowMs,
      reducedMotion,
    );
    return true;
  }
  return false;
}

/**
 * Evaluates and renders all active `stageTransform` cues for the running cutscene plus
 * maximum ambient `veilGlitchPct` across players.
 */
export function drawActiveCutsceneTransforms(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  frame: ServerSnapshot,
  smoothTicks: number,
  nowMs: number,
): number {
  let rendered = 0;
  const script = resolveActiveStageBeatScript(frame.pveState);
  if (script) {
    for (let i = 0; i < script.cues.length; i++) {
      const cue = script.cues[i]!;
      const tf = cue.stageTransform;
      if (!tf || tf.kind === 'keep_gate_weld') continue;
      const elapsed = smoothTicks - cue.atTick;
      if (elapsed < 0 || elapsed > tf.durationTicks) continue;
      const progress = clamp(elapsed / Math.max(1, tf.durationTicks), 0, 1);
      let originX =
        tf.originX !== undefined
          ? camera.activeCenterX + (tf.originX - camera.camWorldX) * camera.activeScale
          : camera.width * 0.5;
      let contactY: number | undefined;
      if (tf.kind === 'citadel_bridge_sever' && tf.originX !== undefined) {
        const span = nearbyBridgeSpan(frame.arena.platforms, tf.originX);
        if (span) {
          const dx = clamp(tf.originX - span.x, -span.w * 0.5, span.w * 0.5);
          const dy = -span.h * 0.5;
          const cos = Math.cos(span.tilt ?? 0);
          const sin = Math.sin(span.tilt ?? 0);
          const wx = span.x + dx * cos - dy * sin;
          const wy = span.y + dx * sin + dy * cos;
          originX = camera.activeCenterX + (wx - camera.camWorldX) * camera.activeScale;
          contactY = camera.activeCenterY + (wy - camera.camWorldY) * camera.activeScale;
        }
      }
      drawStageTransformVfx(
        ctx,
        tf.kind,
        progress,
        originX,
        camera.width,
        camera.height,
        nowMs,
        contactY,
      );
      rendered += 1;
    }
  }

  let maxGlitch = 0;
  for (let i = 0; i < frame.players.length; i++) {
    const g = frame.players[i]!.veilGlitchPct ?? 0;
    if (g > maxGlitch) maxGlitch = g;
  }
  if (maxGlitch > 0.01) {
    drawAmbientVeilGlitch(ctx, camera.width, camera.height, maxGlitch, nowMs);
  }
  return rendered;
}
