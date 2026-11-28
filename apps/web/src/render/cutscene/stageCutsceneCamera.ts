import { clamp, getStageBeatScriptById, getStageBeatScriptsForMission } from '@monkeys-law/shared';
import type {
  PackedPlayer,
  PackedPveState,
  ServerSnapshot,
  StageBeatScript,
} from '@monkeys-law/shared';
import type { ArenaCamera } from '../arena/arenaCamera.js';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { drawSplitFrameClashChrome } from './stageTransformPainters.js';

export interface ActiveCutsceneCameraState {
  active: boolean;
  scriptId: string | null;
  smoothTicks: number;
  overrideWeight: number;
  targetX: number;
  targetY: number;
  targetScale: number;
  shakeAmp: number;
  letterboxRatio: number;
  splitFrameAlpha: number;
  splitPrimaryId: string | null;
  splitSecondaryId: string | null;
}

export function resolveActiveStageBeatScript(
  pveState: PackedPveState | undefined,
): StageBeatScript | null {
  const active = pveState?.activeCutscene;
  if (!active) return null;
  const direct = getStageBeatScriptById(active.scriptId);
  if (direct) return direct;
  const cycle = pveState.epochState?.cycle ?? 'chronicle_1';
  const missionScripts = getStageBeatScriptsForMission(pveState.missionId, cycle);
  for (let i = 0; i < missionScripts.length; i++) {
    if (missionScripts[i]!.id === active.scriptId) return missionScripts[i]!;
  }
  return null;
}

export function findCutsceneActor(
  players: readonly PackedPlayer[],
  actorId: string | undefined,
): PackedPlayer | null {
  if (!actorId) return null;
  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.id === actorId || p.enemyKind === actorId || p.fighterId === actorId) {
      return p;
    }
  }
  return null;
}

/**
 * Zero-allocation 60fps cutscene camera director interpreting `StageBeatScript` camera cues
 * (`pan`, `zoom`, `focusActor`, `splitFrame`, `shake`, `letterbox`, `reset`).
 */
export class StageCutsceneCameraController {
  readonly state: ActiveCutsceneCameraState = {
    active: false,
    scriptId: null,
    smoothTicks: 0,
    overrideWeight: 0,
    targetX: 0,
    targetY: 0,
    targetScale: 1,
    shakeAmp: 0,
    letterboxRatio: 0,
    splitFrameAlpha: 0,
    splitPrimaryId: null,
    splitSecondaryId: null,
  };

  private lastServerTick = -1;
  private subTickAccum = 0;
  private lastAppliedZoomMult = 1;
  private lastOutputActiveScale = -1;

  reset(): void {
    this.state.active = false;
    this.state.scriptId = null;
    this.state.smoothTicks = 0;
    this.state.overrideWeight = 0;
    this.state.targetScale = 1;
    this.state.shakeAmp = 0;
    this.state.letterboxRatio = 0;
    this.state.splitFrameAlpha = 0;
    this.state.splitPrimaryId = null;
    this.state.splitSecondaryId = null;
    this.lastServerTick = -1;
    this.subTickAccum = 0;
    this.lastAppliedZoomMult = 1;
    this.lastOutputActiveScale = -1;
  }

  /**
   * Advances smooth 60fps sub-tick cutscene interpolation and blends camera pan/zoom/shake onto `camera`.
   */
  stepAndApply(
    camera: ArenaCamera,
    frame: ServerSnapshot,
    dtSec: number,
    reducedMotion = false,
  ): void {
    const pve = frame.pveState;
    const active = pve?.activeCutscene;
    const script = resolveActiveStageBeatScript(pve);
    const safeDt = clamp(dtSec, 0, 0.05);

    const prevScaleUnchanged =
      this.lastOutputActiveScale > 0 &&
      Math.abs(camera.activeScale - this.lastOutputActiveScale) < 1e-5;
    const baseActiveScale = prevScaleUnchanged
      ? camera.activeScale / Math.max(0.01, this.lastAppliedZoomMult)
      : camera.activeScale;

    if (!active || !script) {
      this.state.active = false;
      this.state.scriptId = null;
      const decay = safeDt > 0 ? Math.exp(-10 * safeDt) : 0;
      this.state.overrideWeight =
        this.state.overrideWeight * decay < 0.01 ? 0 : this.state.overrideWeight * decay;
      this.state.letterboxRatio =
        this.state.letterboxRatio * decay < 0.005 ? 0 : this.state.letterboxRatio * decay;
      this.state.splitFrameAlpha =
        this.state.splitFrameAlpha * decay < 0.01 ? 0 : this.state.splitFrameAlpha * decay;
      this.state.shakeAmp = 0;
      this.lastServerTick = -1;
      this.subTickAccum = 0;
      this.lastAppliedZoomMult = 1;
      this.lastOutputActiveScale = -1;
      return;
    }

    if (this.state.scriptId !== script.id || active.elapsedTicks !== this.lastServerTick) {
      this.state.scriptId = script.id;
      this.lastServerTick = active.elapsedTicks;
      this.subTickAccum = 0;
    } else {
      this.subTickAccum = clamp(this.subTickAccum + safeDt * 30, 0, 1.25);
    }

    const tick = active.elapsedTicks + this.subTickAccum;
    this.state.active = true;
    this.state.smoothTicks = tick;

    let desiredX = camera.camWorldX;
    let desiredY = camera.camWorldY;
    let desiredScale = 1;
    let hasCameraOverride = false;
    let hasPosOverride = false;
    let wantLetterbox = script.mode === 'micro_cutscene';
    let wantSplit = false;
    let splitA: string | null = null;
    let splitB: string | null = null;
    let shakeAmp = 0;

    for (let i = 0; i < script.cues.length; i++) {
      const cue = script.cues[i]!;
      const camCue = cue.camera;
      if (!camCue || cue.atTick > tick) continue;
      const dur = Math.max(1, camCue.durationTicks ?? 30);
      const localElapsed = tick - cue.atTick;

      switch (camCue.op) {
        case 'pan':
          hasCameraOverride = true;
          hasPosOverride = true;
          if (camCue.targetX !== undefined) desiredX = camCue.targetX;
          if (camCue.targetY !== undefined) desiredY = camCue.targetY;
          break;
        case 'zoom':
          hasCameraOverride = true;
          if (camCue.scale !== undefined) desiredScale = clamp(camCue.scale, 0.75, 1.5);
          break;
        case 'focusActor': {
          const actor = findCutsceneActor(frame.players, camCue.actorId);
          if (actor) {
            hasCameraOverride = true;
            hasPosOverride = true;
            desiredX = actor.x;
            desiredY = actor.y + (frame.arena.beltPlane ? (actor.z ?? 0) : 0) - 24;
            if (camCue.scale !== undefined) desiredScale = clamp(camCue.scale, 0.75, 1.5);
          }
          break;
        }
        case 'splitFrame':
          if (localElapsed <= dur) {
            wantSplit = true;
            splitA = camCue.actorId ?? null;
            splitB = camCue.secondaryActorId ?? null;
            hasCameraOverride = true;
            desiredScale = clamp(camCue.scale ?? 1.25, 1.0, 1.45);
          }
          break;
        case 'shake':
          if (localElapsed <= dur) {
            const fade = 1 - clamp(localElapsed / dur, 0, 1);
            shakeAmp = Math.max(shakeAmp, (camCue.intensity ?? 6) * fade);
          }
          break;
        case 'letterbox':
          wantLetterbox = localElapsed <= dur;
          break;
        case 'reset':
          hasCameraOverride = false;
          hasPosOverride = false;
          desiredScale = 1;
          wantSplit = false;
          wantLetterbox = false;
          break;
      }
    }

    const blendAlpha = safeDt > 0 ? 1 - Math.exp(-8.5 * safeDt) : 1;
    const splitRate = safeDt > 0 ? clamp(safeDt / 0.12, 0, 1) : 1; // 120ms comic slash entry
    this.state.overrideWeight +=
      ((hasCameraOverride ? 1 : 0) - this.state.overrideWeight) * blendAlpha;
    this.state.targetX += (desiredX - this.state.targetX) * blendAlpha;
    this.state.targetY += (desiredY - this.state.targetY) * blendAlpha;
    this.state.targetScale += (desiredScale - this.state.targetScale) * blendAlpha;
    this.state.letterboxRatio +=
      ((wantLetterbox ? 0.08 : 0) - this.state.letterboxRatio) * blendAlpha;
    this.state.splitFrameAlpha += ((wantSplit ? 1 : 0) - this.state.splitFrameAlpha) * splitRate;
    this.state.splitPrimaryId = splitA;
    this.state.splitSecondaryId = splitB;
    this.state.shakeAmp = shakeAmp;

    const w = this.state.overrideWeight;
    if (!reducedMotion && w > 0.01) {
      if (hasPosOverride) {
        camera.camWorldX = camera.camWorldX + (this.state.targetX - camera.camWorldX) * w;
        camera.camWorldY = camera.camWorldY + (this.state.targetY - camera.camWorldY) * w;
      }
      // Never mutate persistent camera.camZoom (prevents frame-to-frame compounding against camera.update)
      const rawMult = 1 + (this.state.targetScale - 1) * w;
      const baseZoom = Math.max(0.1, camera.camZoom);
      const appliedMult = clamp(rawMult, 0.55 / baseZoom, 1.65 / baseZoom);
      camera.activeScale = baseActiveScale * appliedMult;
      this.lastAppliedZoomMult = appliedMult;
      this.lastOutputActiveScale = camera.activeScale;
    } else {
      this.lastAppliedZoomMult = 1;
      this.lastOutputActiveScale = -1;
    }
    if (!reducedMotion && shakeAmp > 0.1) {
      camera.triggerImpulse(
        0,
        Math.sin(tick * 3.1) * shakeAmp * 0.6,
        Math.cos(tick * 2.7) * shakeAmp * 0.5,
      );
    }
  }

  /**
   * Draws screen-space cutscene framing chrome: diagonal 18-deg `splitFrame` comic clash gutter
   * with inked speed-corner vignettes and smooth 8% warm-ink `#181412` `letterbox` cinema bars.
   * React `CutsceneSkipOverlay` owns skip controls (no duplicate Canvas skip text).
   */
  drawScreenChrome(
    ctx: CanvasRenderingContext2D,
    camera: ArenaCamera,
    frame: ServerSnapshot,
    nowMs: number,
    _locale: 'en' | 'zh-CN',
  ): void {
    const { width, height } = camera;
    const splitA = this.state.splitFrameAlpha;

    if (splitA > 0.02) {
      const leftActor = findCutsceneActor(frame.players, this.state.splitPrimaryId ?? undefined);
      const rightActor = findCutsceneActor(frame.players, this.state.splitSecondaryId ?? undefined);
      drawSplitFrameClashChrome(ctx, width, height, leftActor, rightActor, splitA, nowMs);
    }

    const lb = this.state.letterboxRatio;
    if (lb > 0.004) {
      const barH = Math.round(height * lb);
      ctx.save();
      ctx.fillStyle = CEL_INK;
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);
      ctx.fillStyle = CANVAS_GOLD;
      ctx.fillRect(0, barH - 2, width, 2);
      ctx.fillRect(0, height - barH, width, 2);
      ctx.restore();
    }
  }
}
