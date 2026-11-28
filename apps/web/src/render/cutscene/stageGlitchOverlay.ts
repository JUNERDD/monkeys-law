import { clamp } from '@monkeys-law/shared';
import type { ServerSnapshot, StageTransformKind } from '@monkeys-law/shared';
import type { ArenaCamera } from '../arena/arenaCamera.js';
import { CANVAS_FONT_BADGE, CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { resolveActiveStageBeatScript } from './stageCutsceneCamera.js';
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
): void {
  const p = clamp(progress, 0, 1);
  const t = nowMs * 0.001;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (kind) {
    case 'keep_gate_weld':
      drawKeepGateWeld(ctx, p, originScreenX, height, t);
      break;
    case 'canopy_sap_purge':
      drawCanopySapPurge(ctx, p, width, height, t);
      break;
    case 'citadel_bridge_sever':
      drawCitadelBridgeSever(ctx, p, originScreenX, width, height);
      break;
    case 'glacier_oracle_thaw':
      drawGlacierOracleThaw(ctx, p, originScreenX, height);
      break;
    case 'worldline_seam_glitch':
      drawWorldlineSeamGlitch(ctx, p, width, height, t);
      break;
    case 'veil_strip_wipe':
      drawVeilStripWipe(ctx, p, width, height);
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

function drawWorldlineSeamGlitch(
  ctx: CanvasRenderingContext2D,
  p: number,
  w: number,
  h: number,
  t: number,
): void {
  const seamY = h * (0.46 + Math.sin(t * 28) * 0.04);
  const bandH = 34 + Math.sin(p * Math.PI) * 52;
  // Horizontal cel reality-seam flashing IV-A molten orange vs V-B brass harbor teal
  ctx.globalAlpha = 0.78 * Math.sin(p * Math.PI);
  ctx.fillStyle = '#EA580C';
  ctx.fillRect(0, seamY - bandH * 0.5, w * 0.5, bandH);
  ctx.fillStyle = '#14B8A6';
  ctx.fillRect(w * 0.5, seamY - bandH * 0.5, w * 0.5, bandH);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, seamY - bandH * 0.5);
  ctx.lineTo(w, seamY - bandH * 0.5);
  ctx.moveTo(0, seamY + bandH * 0.5);
  ctx.lineTo(w, seamY + bandH * 0.5);
  ctx.stroke();
}

function drawVeilStripWipe(ctx: CanvasRenderingContext2D, p: number, w: number, h: number): void {
  const sweepX = p * (w + 180) - 90;
  // Forged crimson-wax parchment veil retreating rightward
  ctx.globalAlpha = 0.24 * (1 - p);
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(Math.max(0, sweepX), 0, Math.max(0, w - sweepX), h);

  // Sweeping gold-and-ink Counter-Quill calligraphy arc
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(sweepX + 26, -10);
  ctx.quadraticCurveTo(sweepX - 32, h * 0.5, sweepX + 18, h + 10);
  ctx.stroke();
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 5;
  ctx.stroke();
}

function drawTwentyTickFreeze(
  ctx: CanvasRenderingContext2D,
  p: number,
  w: number,
  h: number,
  t: number,
): void {
  // Deep sapphire wireframe sandbox dry-run grid
  ctx.globalAlpha = 0.26;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, w, h);

  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let gx = 0; gx < w; gx += 64) {
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
  }
  for (let gy = 0; gy < h; gy += 64) {
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
  }
  ctx.stroke();

  // Translucent cyan DRY_RUN_0x04..0x08 test-soul echo silhouettes
  ctx.globalAlpha = 0.72;
  ctx.font = CANVAS_FONT_BADGE;
  ctx.textAlign = 'center';
  for (let i = 0; i < 4; i++) {
    const ex = w * (0.2 + i * 0.2);
    const ey = h * 0.56 + Math.sin(t * 3 + i) * 6;
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(ex, ey - 18, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(ex - 11, ey - 4, 22, 26);
    ctx.fillStyle = '#22D3EE';
    ctx.fillText(`0x0${i + 4}`, ex, ey + 36);
  }
  ctx.fillStyle = CEL_INK;
  ctx.fillRect(16, 16, 134, 24);
  ctx.strokeStyle = '#22D3EE';
  ctx.strokeRect(16, 16, 134, 24);
  ctx.fillStyle = '#22D3EE';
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

  // Cyan-gold reverse-time atmospheric wash
  ctx.globalAlpha = 0.16 + Math.sin(p * Math.PI) * 0.12;
  ctx.fillStyle = '#0EA5E9';
  ctx.fillRect(0, 0, w, h);

  // Giant translucent brass chronometer spinning COUNTER-CLOCKWISE
  ctx.globalAlpha = 0.65;
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(cx, cy, dialR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(cx, cy, dialR * 0.86, 0, Math.PI * 2);
  ctx.stroke();

  // Reverse-ticking hands (counter-clockwise negative angle!)
  const handAng = -t * 5.2 - p * Math.PI * 6;
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(handAng) * dialR * 0.76, cy + Math.sin(handAng) * dialR * 0.76);
  ctx.moveTo(cx, cy);
  ctx.lineTo(
    cx + Math.cos(handAng * 0.25) * dialR * 0.48,
    cy + Math.sin(handAng * 0.25) * dialR * 0.48,
  );
  ctx.stroke();

  // Rising cyan-gold reverse rubble ink streaks
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 8; i++) {
    const rx = ((i + 0.5) / 8) * w;
    const ry = h - ((t * 240 + i * 97) % (h + 80));
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx, ry + 36);
    ctx.stroke();
  }
}

/**
 * Draws subtle full-screen cel seam glitch lines driven by `veilGlitchPct` (`0..1`).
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
  const t = nowMs * 0.001;
  const count = Math.max(1, Math.round(pct * 5));
  ctx.save();
  ctx.globalAlpha = clamp(pct * 0.48, 0.08, 0.52);
  for (let i = 0; i < count; i++) {
    const sy = ((i * 0.19 + ((t * 0.27) % 1)) % 1) * height;
    ctx.fillStyle = i % 2 === 0 ? '#22D3EE' : '#F43F5E';
    ctx.fillRect(0, sy, width, 2.5);
    ctx.fillStyle = CEL_INK;
    ctx.fillRect(0, sy + 2.5, width, 1.5);
  }
  ctx.restore();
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
      if (!tf) continue;
      const elapsed = smoothTicks - cue.atTick;
      if (elapsed < 0 || elapsed > tf.durationTicks) continue;
      const progress = clamp(elapsed / Math.max(1, tf.durationTicks), 0, 1);
      const originX =
        tf.originX !== undefined
          ? camera.activeCenterX + (tf.originX - camera.camWorldX) * camera.activeScale
          : camera.width * 0.5;
      drawStageTransformVfx(ctx, tf.kind, progress, originX, camera.width, camera.height, nowMs);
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
