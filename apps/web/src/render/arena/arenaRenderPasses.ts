import type { PackedEntity, PackedPlayer, PackedProp, ServerSnapshot } from '@monkeys-law/shared';
import { prepareCastleGatePass } from '../props/castleGatePass.js';
import { depthSortIfNeeded } from '../depthOrder.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { drawEventOrModZone } from '../eventDraw.js';
import { drawPlayersLayer } from '../mascotDraw.js';
import type { MascotSpringStore } from '../mascotDraw.js';
import {
  drawLavaHazard,
  drawPlatformsLayer,
  drawPropOrEntity,
  drawPropsLayer,
} from '../propDraw.js';
import {
  drawLayer0StageBackdrop,
  drawLayer1StageBoundaries,
  drawLayer3PlatformShadows,
  drawLayer8EdgeVignette,
  drawLocalPlayerChevron,
} from './arenaBackdropLayers.js';
import type { ArenaCamera } from './arenaCamera.js';
import type { ArenaLoreLayers } from './arenaLoreLayers.js';
import type { ArenaSensoryState } from './arenaSensoryState.js';
import { prepareBeltCatwalkPass } from './beltCatwalkPass.js';
import { drawBeltObjectiveMarker } from './beltObjectiveMarker.js';
import { drawActiveCourtyardWeld } from '../cutscene/stageGlitchOverlay.js';
import { drawBeltWorldMidWall } from './beltBiomePanorama.js';
import { drawBeltScrollRoad, readArenaBeltPlane } from './beltScrollBackdrop.js';
import { drawCollapseMiasmaCurtain, drawFighterCataclysmCorrosion } from './collapseZoneDraw.js';
import { drawCanvasFpsBadge } from './fpsBadgeDraw.js';
import type { GroundDecalPool } from './groundDecalPool.js';
import type { KoEffectsDirector } from './koEffectsDirector.js';
import type { LocalFeedbackController } from './localFeedbackFx.js';
import {
  drawOffScreenMagnifiers,
  resolveOffscreenMagnifierOptions,
} from './offscreenMagnifiers.js';
import type { ParticleSystem } from './particleSystem.js';
import type { SpeechBubblePool } from './speechBubblePool.js';
import { drawStageMinimap } from './stageMinimap.js';
import type { ResolvedGraphicsProfile, WorldBounds } from './types.js';
import { drawSketchWorldOverlays } from '../sketch/sketchOverlayDraw.js';

const ZERO_SHAKE = { shakeX: 0, shakeY: 0 } as const;
const ZERO_IMPULSE = { x: 0, y: 0 } as const;
const scratchSortedProps: PackedProp[] = [];
const scratchSortedEntities: PackedEntity[] = [];

export interface ArenaRenderPassInput {
  readonly ctx: CanvasRenderingContext2D;
  readonly dpr: number;
  readonly camera: ArenaCamera;
  readonly sensory: ArenaSensoryState;
  readonly mascotSprings: MascotSpringStore;
  readonly localFeedback: LocalFeedbackController;
  readonly particleSystem: ParticleSystem;
  readonly groundDecals: GroundDecalPool;
  readonly koDirector: KoEffectsDirector;
  readonly speechBubbles: SpeechBubblePool;
  readonly frame: ServerSnapshot;
  readonly theme: MapVisualTheme;
  readonly localPlayer: PackedPlayer | null;
  readonly localPlayerId: string | null;
  readonly localActionOverride: PackedPlayer | null;
  readonly locale: 'en' | 'zh-CN';
  readonly isAttractMode: boolean;
  readonly reducedMotion: boolean;
  readonly nowMs: number;
  readonly viewport: WorldBounds;
  readonly profile: ResolvedGraphicsProfile;
  readonly currentFps: number | null;
  readonly packetLossPct: number | null;
  readonly loreLayers?: ArenaLoreLayers;
}

export function renderArenaPasses(input: ArenaRenderPassInput): void {
  const {
    ctx,
    dpr,
    camera,
    sensory,
    mascotSprings,
    localFeedback,
    particleSystem,
    groundDecals,
    koDirector,
    speechBubbles,
    frame,
    theme,
    localPlayer,
    localPlayerId,
    localActionOverride,
    locale,
    isAttractMode,
    reducedMotion,
    nowMs,
    viewport,
    profile,
    currentFps,
    packetLossPct,
    loreLayers,
  } = input;
  const { arena, players, entities, zones } = frame;
  const props = arena.props ?? [];
  const isPve = frame.pveState !== undefined;

  ctx.save();
  ctx.scale(dpr, dpr);

  drawLayer0StageBackdrop(ctx, camera, arena, theme, nowMs, reducedMotion, profile, isPve, dpr);

  const screenEffects = profile.enableScreenShake && !reducedMotion;
  const { shakeX, shakeY } = screenEffects ? sensory.computeShakeOffset(nowMs) : ZERO_SHAKE;
  const impulse = screenEffects ? camera.getImpulseOffset() : ZERO_IMPULSE;

  ctx.save();
  ctx.translate(
    camera.activeCenterX + shakeX + impulse.x,
    camera.activeCenterY + shakeY + impulse.y,
  );
  ctx.scale(camera.activeScale, camera.activeScale);
  ctx.translate(-camera.camWorldX, -camera.camWorldY);

  const beltPlane = readArenaBeltPlane(arena);
  const hasBeltPlane = beltPlane !== null;
  const isWalkableTown =
    !isAttractMode &&
    frame.pveState?.stageStyle === 'walkable_town' &&
    Boolean(frame.pveState.currentTownId);
  drawLayer1StageBoundaries(ctx, arena, players, nowMs);
  if (!isWalkableTown) {
    const wallTop = drawBeltWorldMidWall(ctx, arena, theme, viewport, dpr, profile);
    if (wallTop !== undefined && !isAttractMode && frame.pveState?.activeCutscene) {
      drawActiveCourtyardWeld(
        ctx,
        frame,
        viewport,
        wallTop,
        loreLayers?.cutsceneCamera.state.smoothTicks,
        nowMs,
        reducedMotion,
      );
    }
  }
  drawBeltScrollRoad(ctx, arena, theme, nowMs, viewport, dpr, profile);
  if (hasBeltPlane) drawBeltObjectiveMarker(ctx, frame.pveState, localPlayer, viewport);
  if (!isAttractMode) {
    loreLayers?.drawWorldTownBack(
      ctx,
      frame,
      localPlayer,
      viewport,
      nowMs,
      locale,
      profile.spriteCacheMaxScale,
    );
  }
  drawPlatformsLayer(
    ctx,
    arena.platforms,
    theme,
    nowMs,
    viewport,
    dpr * camera.activeScale,
    profile.spriteCacheMaxScale,
    profile.tier !== 'low',
    beltPlane,
    hasBeltPlane,
    arena.collapseBounds,
  );
  loreLayers?.collapseRuins.draw(ctx, viewport);
  groundDecals.draw(ctx, viewport);
  drawCollapseMiasmaCurtain(ctx, arena, theme, nowMs, viewport, reducedMotion);
  for (let i = 0; i < zones.length; i++) {
    drawEventOrModZone(
      ctx,
      zones[i]!,
      nowMs,
      locale,
      viewport,
      beltPlane?.groundY,
      arena,
      reducedMotion,
      frame,
      profile.tier === 'low',
    );
  }
  if (profile.enablePlatformShadows) {
    drawLayer3PlatformShadows(ctx, players, props, entities, arena.platforms, viewport, arena);
  }

  const orderedProps = depthSortIfNeeded(props, scratchSortedProps, hasBeltPlane);
  const maxSpriteScale = profile.spriteCacheMaxScale;
  const gatePass = hasBeltPlane
    ? prepareCastleGatePass(ctx, frame, theme, viewport, nowMs, maxSpriteScale)
    : undefined;
  const sceneryPass = prepareBeltCatwalkPass(
    ctx,
    arena.platforms,
    theme,
    viewport,
    beltPlane,
    nowMs,
    dpr * camera.activeScale,
    maxSpriteScale,
    profile.tier !== 'low',
    gatePass,
  );
  drawPropsLayer(
    ctx,
    orderedProps,
    theme,
    nowMs,
    viewport,
    hasBeltPlane,
    maxSpriteScale,
    hasBeltPlane,
  );
  scratchSortedProps.length = 0;

  const orderedEntities = depthSortIfNeeded(entities, scratchSortedEntities, hasBeltPlane);
  for (let i = 0; i < orderedEntities.length; i++) {
    drawPropOrEntity(
      ctx,
      orderedEntities[i]!,
      nowMs,
      locale,
      viewport,
      hasBeltPlane,
      maxSpriteScale,
      beltPlane?.groundY,
      frame,
    );
  }
  scratchSortedEntities.length = 0;

  const isCycle2 =
    frame.pveState?.epochState !== undefined && frame.pveState.epochState.cycle !== 'chronicle_1';
  drawPlayersLayer(
    ctx,
    players,
    arena,
    mascotSprings,
    nowMs,
    localActionOverride,
    viewport,
    theme,
    maxSpriteScale,
    isCycle2,
    reducedMotion,
    frame.pveState,
    sceneryPass,
  );
  sceneryPass?.(Infinity);
  drawFighterCataclysmCorrosion(ctx, arena, players, theme, nowMs, reducedMotion);
  if (!isAttractMode) loreLayers?.drawWorldTownFront(ctx, frame, viewport, maxSpriteScale);
  const visible = camera.getWorldViewportBounds(0);
  koDirector.draw(ctx, nowMs, viewport, visible);

  if (!isAttractMode) localFeedback.drawOverlay(ctx, localPlayer, hasBeltPlane);
  if (localPlayer && localPlayer.lifecycle === 'ALIVE') {
    drawLocalPlayerChevron(ctx, localPlayer, mascotSprings, nowMs, hasBeltPlane, reducedMotion);
  }
  if (arena.lavaY !== null) drawLavaHazard(ctx, arena.lavaY, arena.blastZone, nowMs, viewport);

  particleSystem.draw(ctx, viewport, visible, arena.lavaY);
  if (!isAttractMode) {
    drawSketchWorldOverlays(ctx, localPlayer, nowMs, locale, hasBeltPlane);
    loreLayers?.drawWorldTownBarks(ctx, frame, localPlayer, viewport, nowMs, locale);
  }
  if (frame.pveState?.activeCutscene == null) speechBubbles.draw(ctx, viewport);
  ctx.restore();

  if (!isAttractMode) {
    drawOffScreenMagnifiers(
      ctx,
      camera,
      players,
      nowMs,
      frame.pveState !== undefined,
      profile.tier === 'low',
      hasBeltPlane,
      resolveOffscreenMagnifierOptions(
        profile,
        hasBeltPlane,
        arena,
        localPlayerId,
        camera,
        frame.phase,
      ),
    );
  }

  if (
    profile.showMinimap &&
    !isAttractMode &&
    arena.platforms.length > 0 &&
    (frame.phase === 'LOBBY_WARMUP' ||
      frame.phase === 'ROUND_INTRO' ||
      frame.phase === 'ROUND_ACTIVE' ||
      frame.phase === 'WAVE_CLEAR')
  ) {
    drawStageMinimap(
      ctx,
      camera,
      arena,
      players,
      frame.phase,
      localPlayerId,
      nowMs,
      frame.pveState,
    );
  }

  drawLayer8EdgeVignette(
    ctx,
    camera.width,
    camera.height,
    arena,
    localPlayer,
    nowMs,
    profile.enableBackdropVignette,
  );
  sensory.drawScreenImpactFlash(ctx, camera, screenEffects);
  loreLayers?.drawScreenOverlays(ctx, camera, frame, nowMs, locale, isAttractMode, reducedMotion);

  const fpsToShow = profile.showFps && currentFps !== null ? currentFps : null;
  const lossToShow = profile.showPacketLoss && packetLossPct !== null ? packetLossPct : null;
  if (fpsToShow !== null || lossToShow !== null) {
    drawCanvasFpsBadge(
      ctx,
      camera,
      fpsToShow,
      profile.tier,
      lossToShow,
      locale,
      packetLossPct !== null,
    );
  }
  ctx.restore();
}
