import { CAMERA_MODES, DEFAULT_CAMERA_MODE, clamp } from '@monkeys-law/shared';
import type {
  CameraMode,
  PackedArena,
  PackedPlayer,
  SensoryEvent,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { clearAirWallBarrierState } from './arena/airWallBarrierDraw.js';
import { ArenaCamera } from './arena/arenaCamera.js';
import { renderArenaPasses } from './arena/arenaRenderPasses.js';
import { ArenaSensoryState } from './arena/arenaSensoryState.js';
import { CanvasRectCache } from './arena/canvasRectCache.js';
import { GroundDecalPool } from './arena/groundDecalPool.js';
import { KoEffectsDirector } from './arena/koEffectsDirector.js';
import { LocalFeedbackController } from './arena/localFeedbackFx.js';
import { drawOffScreenMagnifiers } from './arena/offscreenMagnifiers.js';
import { ParticleSystem } from './arena/particleSystem.js';
import { SpeechBubblePool } from './arena/speechBubblePool.js';
import type {
  ArenaRenderer,
  FloatingText,
  Particle,
  ResolvedGraphicsProfile,
  ViewportSafeInsets,
} from './arena/types.js';
import { arenaAssets, resolveMapTheme } from './arenaTheme.js';
import {
  buildAttractSnapshot,
  collectAttractBurstEvents,
  prefersReducedMotion,
} from './attractMode.js';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  areResolvedGraphicsProfilesEqual,
  resolveGraphicsProfile,
} from './graphicsSettings.js';
import { MascotSpringStore } from './mascotDraw.js';
import { clearBeltScrollRoadCache } from './arena/beltScrollBackdrop.js';
import { clearVfxSpriteCaches, warmVfxSpriteCaches } from './arena/decalSpriteCache.js';
import { clearStaticPlatformCache } from './props/platformSpriteCache.js';
import { clearSketchSpriteCache } from './sketch/sketchSpriteCache.js';

export { CAMERA_MODES, DEFAULT_CAMERA_MODE };
export type { ArenaRenderer, CameraMode, ResolvedGraphicsProfile, ViewportSafeInsets };

function acquireOpaque2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try {
    return canvas.getContext('2d', { alpha: false }) ?? canvas.getContext('2d');
  } catch {
    return canvas.getContext('2d');
  }
}

/** 60fps 2.5D Arcade Canvas Renderer with adaptive scaling, cached cel-vector scenes & zero-GC FX. */
export class CanvasArenaRenderer implements ArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly rectCache: CanvasRectCache;

  private dpr = 1;
  private rawDpr = 1;
  private locale: 'en' | 'zh-CN' = 'en';
  private graphicsProfile: ResolvedGraphicsProfile = resolveGraphicsProfile(
    DEFAULT_GRAPHICS_SETTINGS,
    'high',
  );
  private currentFps: number | null = null;
  private packetLossPct: number | null = null;

  private readonly camera = new ArenaCamera();
  private readonly particleSystem = new ParticleSystem();
  private readonly sensory = new ArenaSensoryState();
  private readonly mascotSprings = new MascotSpringStore();
  private readonly localFeedback = new LocalFeedbackController();
  private readonly groundDecals = new GroundDecalPool();
  private readonly koDirector = new KoEffectsDirector();
  private readonly speechBubbles = new SpeechBubblePool();
  private lastArena: PackedArena | null = null;
  private prevAttractTimeSec: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = acquireOpaque2dContext(canvas);
    if (!context) {
      throw new Error('Failed to acquire 2D canvas context');
    }
    this.ctx = context;
    this.rectCache = new CanvasRectCache(canvas);
    arenaAssets.preloadAll();
    warmVfxSpriteCaches();
    this.particleSystem.setQualityProfile(
      this.graphicsProfile.particleCap,
      this.graphicsProfile.particleDensity,
      this.graphicsProfile.tier,
    );
    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
  }

  private get particles(): Particle[] {
    return this.particleSystem.particles;
  }
  private get floatingTexts(): FloatingText[] {
    return this.particleSystem.floatingTexts;
  }
  private get activeCenterX(): number {
    return this.camera.activeCenterX;
  }
  private get activeCenterY(): number {
    return this.camera.activeCenterY;
  }

  private applyCanvasResolution(): void {
    const maxDpr = Math.max(1, this.graphicsProfile.maxDpr);
    const resScale = Number.isFinite(this.graphicsProfile.resolutionScale)
      ? Math.max(0.5, this.graphicsProfile.resolutionScale)
      : 1;
    this.dpr = Math.max(0.5, clamp(this.rawDpr, 1, maxDpr) * resScale);
    this.canvas.width = Math.max(1, Math.round(this.camera.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.camera.height * this.dpr));
    this.rectCache.invalidate();
  }

  resize(width: number, height: number, dpr?: number): void {
    this.camera.resize(width, height);
    const resolvedRaw = dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio : 1);
    this.rawDpr = Number.isFinite(resolvedRaw) && resolvedRaw > 0 ? resolvedRaw : 1;
    this.applyCanvasResolution();
  }

  setGraphicsProfile(profile: ResolvedGraphicsProfile): void {
    const prev = this.graphicsProfile;
    if (areResolvedGraphicsProfilesEqual(prev, profile)) return;
    this.graphicsProfile = { ...profile };
    this.particleSystem.setQualityProfile(
      profile.particleCap,
      profile.particleDensity,
      profile.tier,
    );
    if (prev.maxDpr !== profile.maxDpr || prev.resolutionScale !== profile.resolutionScale) {
      this.applyCanvasResolution();
    }
    if (prev.spriteCacheMaxScale !== profile.spriteCacheMaxScale || prev.tier !== profile.tier) {
      clearStaticPlatformCache(this.ctx);
      clearBeltScrollRoadCache(this.ctx);
      clearVfxSpriteCaches();
    }
  }

  getGraphicsProfile(): ResolvedGraphicsProfile {
    return { ...this.graphicsProfile };
  }
  setCurrentFps(fps: number | null): void {
    this.currentFps = fps !== null && Number.isFinite(fps) ? Math.max(0, Math.round(fps)) : null;
  }
  setPacketLossPct(lossPct: number | null): void {
    this.packetLossPct =
      lossPct !== null && Number.isFinite(lossPct) ? clamp(lossPct, 0, 100) : null;
  }
  setSafeInsets(insets: ViewportSafeInsets): void {
    this.camera.setSafeInsets(insets);
  }
  setLocale(locale: 'en' | 'zh-CN'): void {
    this.locale = locale;
  }
  setCameraMode(mode: CameraMode): void {
    this.camera.cameraMode = mode;
  }
  getCameraMode(): CameraMode {
    return this.camera.cameraMode;
  }
  getCameraWorldPosition(): { x: number; y: number } {
    return { x: this.camera.camWorldX, y: this.camera.camWorldY };
  }
  getCameraZoom(): number {
    return this.camera.camZoom;
  }

  screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
    const rect = this.rectCache.get(this.camera.width, this.camera.height);
    return this.camera.screenToWorld(screenX, screenY, rect);
  }

  worldToScreen(worldX: number, worldY: number): { x: number; y: number } {
    const rect = this.rectCache.get(this.camera.width, this.camera.height);
    return this.camera.worldToScreen(worldX, worldY, rect);
  }

  ingestSensoryEvents(events: readonly SensoryEvent[], nowMs?: number): void {
    this.sensory.ingest(
      events,
      this.particleSystem,
      this.camera.camWorldX,
      this.camera.camWorldY,
      this.locale,
      {
        arena: this.lastArena,
        koDirector: this.koDirector,
        decals: this.groundDecals,
        speechBubbles: this.speechBubbles,
        camera: this.camera,
      },
      nowMs,
    );
  }

  triggerLocalJumpFeedback(x: number, y: number, _color: string): void {
    this.particleSystem.spawn('smoke', x, y + 18, 2, '#FFFFFF');
  }
  triggerLocalAttackFeedback(facing: 1 | -1, color: string): void {
    this.localFeedback.trigger('attack', facing, color);
  }
  triggerLocalSpecialFeedback(facing: 1 | -1, color: string): void {
    this.localFeedback.trigger('special', facing, color);
  }
  triggerLocalUltimateFeedback(facing: 1 | -1, color: string): void {
    this.localFeedback.trigger('ultimate', facing, color);
  }

  clearEffects(): void {
    this.particleSystem.clear();
    this.mascotSprings.clear();
    this.localFeedback.clear();
    this.groundDecals.clear();
    this.koDirector.clear();
    this.speechBubbles.clear();
    this.sensory.reset();
    this.lastArena = null;
    this.prevAttractTimeSec = null;
    this.camera.reset();
    clearAirWallBarrierState(this.ctx);
    clearSketchSpriteCache(this.ctx);
  }

  dispose(): void {
    this.clearEffects();
    clearStaticPlatformCache(this.ctx);
    clearBeltScrollRoadCache(this.ctx);
    clearVfxSpriteCaches();
    this.rectCache.dispose();
  }

  render(
    frame: ServerSnapshot | null,
    nowMs: number,
    dtSec: number,
    localPlayerId: string | null,
  ): void {
    const safeDt = clamp(dtSec, 0, 0.05);
    const { hitstopActive, particleDt } = this.sensory.stepTimers(safeDt);

    const isAttractMode = frame === null;
    const reducedMotion = isAttractMode ? prefersReducedMotion() : false;
    const effectiveFrame = isAttractMode
      ? buildAttractSnapshot(nowMs, reducedMotion, this.locale)
      : frame;

    const { arena, players } = effectiveFrame;
    this.lastArena = arena;
    this.particleSystem.setBlastZone(arena.blastZone);
    const theme = resolveMapTheme(arena.mapId);
    const localPlayer =
      !isAttractMode && localPlayerId !== null
        ? (players.find((p) => p.id === localPlayerId) ?? null)
        : null;

    if (isAttractMode) {
      const nowSec = nowMs * 0.001;
      if (this.prevAttractTimeSec !== null) {
        const bursts = collectAttractBurstEvents(this.prevAttractTimeSec, nowSec, reducedMotion);
        if (bursts.length > 0) this.ingestSensoryEvents(bursts);
      }
      this.prevAttractTimeSec = nowSec;
    } else this.prevAttractTimeSec = null;

    this.mascotSprings.step(players, safeDt, localPlayerId, hitstopActive);
    const localActionOverride = isAttractMode
      ? null
      : this.localFeedback.step(safeDt, localPlayer, this.mascotSprings);
    this.koDirector.observeAndStep(
      effectiveFrame.phase,
      effectiveFrame.round,
      arena,
      players,
      safeDt,
      isAttractMode,
      this.particleSystem,
      this.groundDecals,
      this.sensory,
      this.camera,
    );
    this.particleSystem.stepParticles(particleDt);
    this.particleSystem.stepFloatingTexts(safeDt);
    this.groundDecals.step(safeDt);
    this.speechBubbles.step(safeDt, players, arena.beltPlane !== undefined);
    this.camera.update(
      arena,
      players,
      isAttractMode,
      effectiveFrame.pveState !== undefined,
      localPlayerId,
      safeDt,
      effectiveFrame.pveState?.scrollBounds ?? null,
    );
    renderArenaPasses({
      ctx: this.ctx,
      dpr: this.dpr,
      camera: this.camera,
      sensory: this.sensory,
      mascotSprings: this.mascotSprings,
      localFeedback: this.localFeedback,
      particleSystem: this.particleSystem,
      groundDecals: this.groundDecals,
      koDirector: this.koDirector,
      speechBubbles: this.speechBubbles,
      frame: effectiveFrame,
      theme,
      localPlayer,
      localPlayerId,
      localActionOverride,
      locale: this.locale,
      isAttractMode,
      reducedMotion,
      nowMs,
      viewport: this.camera.getWorldViewportBounds(140),
      profile: this.graphicsProfile,
      currentFps: this.currentFps,
      packetLossPct: this.packetLossPct,
    });
  }

  private drawOffScreenMagnifiers(
    ctx: CanvasRenderingContext2D,
    players: readonly PackedPlayer[],
    nowMs: number,
    isPve = false,
  ): void {
    const low = this.graphicsProfile.tier === 'low';
    drawOffScreenMagnifiers(
      ctx,
      this.camera,
      players,
      nowMs,
      isPve,
      low,
      this.lastArena?.beltPlane !== undefined,
    );
  }
}
