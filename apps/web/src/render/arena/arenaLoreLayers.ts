import { getWalkableTownStage } from '@monkeys-law/shared';
import type { PackedPlayer, ServerSnapshot } from '@monkeys-law/shared';
import { resolveMapTheme } from '../arenaTheme.js';
import { StageCutsceneCameraController } from '../cutscene/stageCutsceneCamera.js';
import { drawActiveCutsceneTransforms } from '../cutscene/stageGlitchOverlay.js';
import { drawCutsceneSpeechBalloons } from '../cutscene/stageSpeechBubbles.js';
import { clearSecondarySpringPool } from '../mascot/bossRigCache.js';
import {
  TownCutawayState,
  drawWalkableTownBackdrop,
  drawWalkableTownCutawayFacades,
  resolveTownCycleLayer,
} from '../town/townBackdropCache.js';
import { drawWalkableTownNpcBarks, drawWalkableTownNpcs } from '../town/townNpcLayer.js';
import { drawWalkableTownProps } from '../town/townPropsLayer.js';
import type { ArenaCamera } from './arenaCamera.js';
import { CollapseRuinPool } from './collapseRuinPool.js';
import type { WorldBounds } from './types.js';

/**
 * Coordinates M1 live 60fps Canvas cutscenes (camera cues, speech balloons, stage transforms),
 * M3 walkable 2.5D sanctuary town layers, and tumbling stage-collapse ruin chunks
 * while keeping `arenaRenderer.ts` strictly below the 350-line cap.
 */
export class ArenaLoreLayers {
  readonly cutsceneCamera = new StageCutsceneCameraController();
  readonly townCutaways = new TownCutawayState();
  readonly collapseRuins = new CollapseRuinPool();

  reset(): void {
    this.cutsceneCamera.reset();
    this.townCutaways.reset();
    this.collapseRuins.clear();
    clearSecondarySpringPool();
  }

  stepBeforeRender(
    camera: ArenaCamera,
    frame: ServerSnapshot,
    localPlayer: PackedPlayer | null,
    dtSec: number,
    isAttractMode: boolean,
    reducedMotion = false,
  ): void {
    this.collapseRuins.observeAndStep(
      frame.arena,
      frame.round,
      dtSec,
      resolveMapTheme(frame.arena.mapId),
      reducedMotion,
    );
    if (isAttractMode) return;
    this.cutsceneCamera.stepAndApply(camera, frame, dtSec, reducedMotion);
    const pve = frame.pveState;
    if (pve?.stageStyle === 'walkable_town' && pve.currentTownId) {
      const town = getWalkableTownStage(pve.currentTownId);
      if (town) {
        this.townCutaways.step(town, localPlayer, dtSec);
      }
    }
  }

  drawWorldTownBack(
    ctx: CanvasRenderingContext2D,
    frame: ServerSnapshot,
    localPlayer: PackedPlayer | null,
    viewport: WorldBounds | undefined,
    nowMs: number,
    locale: 'en' | 'zh-CN',
    maxSpriteScale: number,
  ): void {
    const pve = frame.pveState;
    if (pve?.stageStyle !== 'walkable_town' || !pve.currentTownId) return;
    const town = getWalkableTownStage(pve.currentTownId);
    if (!town) return;
    const cycleLayer = resolveTownCycleLayer(pve.epochState);
    drawWalkableTownBackdrop(ctx, town, cycleLayer, viewport, maxSpriteScale);
    drawWalkableTownProps(
      ctx,
      town,
      cycleLayer,
      pve.epochState,
      localPlayer,
      viewport,
      nowMs,
      locale,
      maxSpriteScale,
    );
    drawWalkableTownNpcs(ctx, town, cycleLayer, localPlayer, viewport, nowMs, locale, {
      skipBarks: true,
    });
  }

  drawWorldTownFront(
    ctx: CanvasRenderingContext2D,
    frame: ServerSnapshot,
    viewport: WorldBounds | undefined,
    maxSpriteScale = 2,
  ): void {
    const pve = frame.pveState;
    if (pve?.stageStyle !== 'walkable_town' || !pve.currentTownId) return;
    const town = getWalkableTownStage(pve.currentTownId);
    if (!town) return;
    drawWalkableTownCutawayFacades(ctx, town, this.townCutaways, viewport, maxSpriteScale);
  }

  drawWorldTownBarks(
    ctx: CanvasRenderingContext2D,
    frame: ServerSnapshot,
    localPlayer: PackedPlayer | null,
    viewport: WorldBounds | undefined,
    nowMs: number,
    locale: 'en' | 'zh-CN',
  ): void {
    const pve = frame.pveState;
    if (pve?.stageStyle !== 'walkable_town' || !pve.currentTownId) return;
    const town = getWalkableTownStage(pve.currentTownId);
    if (!town) return;
    const cycleLayer = resolveTownCycleLayer(pve.epochState);
    drawWalkableTownNpcBarks(ctx, town, cycleLayer, localPlayer, viewport, nowMs, locale);
  }

  drawScreenOverlays(
    ctx: CanvasRenderingContext2D,
    camera: ArenaCamera,
    frame: ServerSnapshot,
    nowMs: number,
    locale: 'en' | 'zh-CN',
    isAttractMode: boolean,
    reducedMotion = false,
  ): void {
    if (isAttractMode) return;
    const smoothTicks = this.cutsceneCamera.state.smoothTicks;
    if (!reducedMotion) drawActiveCutsceneTransforms(ctx, camera, frame, smoothTicks, nowMs);
    this.cutsceneCamera.drawScreenChrome(ctx, camera, frame, nowMs, locale);
    drawCutsceneSpeechBalloons(ctx, camera, frame, smoothTicks, locale);
  }
}
