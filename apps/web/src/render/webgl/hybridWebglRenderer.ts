import { clamp } from '@monkeys-law/shared';
import type { CameraMode, SensoryEvent, ServerSnapshot } from '@monkeys-law/shared';
import { CanvasRectCache } from '../arena/canvasRectCache.js';
import type { ArenaRenderer, ResolvedGraphicsProfile, ViewportSafeInsets } from '../arena/types.js';
import { CanvasArenaRenderer } from '../arenaRenderer.js';
import { resolveMapTheme } from '../arenaTheme.js';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  areResolvedGraphicsProfilesEqual,
  resolveGraphicsProfile,
} from '../graphicsSettings.js';
import { SceneTextureUploader, acquireWebGL2Context, bindWebGLContextEvents } from './glContext.js';
import { GlInstancedBatch } from './glInstancedBatch.js';
import { GlPostProcessPipeline } from './glPostProcess.js';
import { findAliveLocalPlayer } from './glSceneExtract.js';
import type { WorldToUvTransform } from './glSceneExtract.js';
import { hashSensoryEvents } from './glSensoryEvents.js';

export interface HybridWebGL2RendererOptions {
  readonly sceneCanvas?: HTMLCanvasElement;
  readonly createScratchCanvas?: () => HTMLCanvasElement;
  readonly ownsSceneCanvas?: boolean;
}

const EXTERNAL_INGEST_RING_SIZE = 8;

/**
 * Zero-dependency high-tier Hybrid WebGL2 Arena Compositor: delegates cel-vector 2D rendering
 * to an offscreen `CanvasArenaRenderer`, uploads via `texSubImage2D`, and adds instanced lights/sparks,
 * Dual-Kawase bloom, radial shockwaves, and KO chromatic punch.
 */
export class HybridWebGL2ArenaRenderer implements ArenaRenderer {
  readonly backend = 'webgl2' as const;

  private readonly canvas: HTMLCanvasElement;
  private readonly sceneCanvas: HTMLCanvasElement;
  private readonly ownsSceneCanvas: boolean;
  private readonly sceneRenderer: CanvasArenaRenderer;
  private readonly gl: WebGL2RenderingContext;
  private readonly rectCache: CanvasRectCache;
  private readonly sceneUploader: SceneTextureUploader;
  private readonly instancedBatch: GlInstancedBatch;
  private readonly postProcess: GlPostProcessPipeline;
  private readonly unbindContextEvents: () => void;

  private graphicsProfile = resolveGraphicsProfile(DEFAULT_GRAPHICS_SETTINGS, 'high');
  private cssWidth = 1280;
  private cssHeight = 720;
  private contextLost = false;
  private disposed = false;

  private lastProcessedSnapshotTick: number | null = null;
  private readonly externalIngestHashes = new Uint32Array(EXTERNAL_INGEST_RING_SIZE);
  private externalIngestCursor = 0;

  private lastLocalX = 0;
  private lastLocalY = 0;
  private hasLocalPos = false;
  private readonly scratchRectOffset = { left: 0, top: 0 };
  private readonly scratchAnchor = { x: 0, y: 0 };
  private readonly transform: WorldToUvTransform = {
    originX: 640,
    originY: 360,
    scale: 1,
    cssWidth: 1280,
    cssHeight: 720,
  };
  private readonly scratchCompositeOpts: Parameters<GlPostProcessPipeline['renderHighTier']>[1] & {
    sceneTexture: WebGLTexture;
    backingWidth: number;
    backingHeight: number;
    enableVignette: boolean;
    vignetteColor: string;
    themeTint: string | null;
  };

  constructor(canvas: HTMLCanvasElement, options?: HybridWebGL2RendererOptions) {
    this.canvas = canvas;
    const ownsSceneCanvas = options?.ownsSceneCanvas ?? options?.sceneCanvas === undefined;
    const offscreen =
      options?.sceneCanvas ??
      options?.createScratchCanvas?.() ??
      (typeof document !== 'undefined' ? document.createElement?.('canvas') : null);
    if (!offscreen) throw new Error('Cannot create offscreen 2D scene canvas');
    this.ownsSceneCanvas = ownsSceneCanvas;
    this.sceneCanvas = offscreen;
    try {
      this.sceneRenderer = new CanvasArenaRenderer(this.sceneCanvas);
    } catch (err) {
      this.releaseOwnedSceneCanvas();
      throw err;
    }

    const gl = acquireWebGL2Context(canvas);
    if (!gl) {
      this.sceneRenderer.dispose();
      this.releaseOwnedSceneCanvas();
      throw new Error('Failed to acquire WebGL2 context');
    }
    this.gl = gl;
    this.rectCache = new CanvasRectCache(canvas);

    const initW = Math.max(1, canvas.clientWidth || 1280);
    const initH = Math.max(1, canvas.clientHeight || 720);
    this.cssWidth = Math.max(320, Math.floor(initW));
    this.cssHeight = Math.max(240, Math.floor(initH));
    this.sceneRenderer.resize(initW, initH);
    this.syncBackingDimensions();

    let uploader: SceneTextureUploader | null = null;
    let batch: GlInstancedBatch | null = null;
    try {
      this.sceneUploader = uploader = new SceneTextureUploader(gl);
      this.instancedBatch = batch = new GlInstancedBatch(gl);
      this.postProcess = new GlPostProcessPipeline(gl, this.canvas.width, this.canvas.height);
    } catch (err) {
      batch?.dispose(gl);
      uploader?.dispose(gl);
      this.rectCache.dispose();
      this.sceneRenderer.dispose();
      this.releaseOwnedSceneCanvas();
      throw err;
    }

    this.scratchCompositeOpts = {
      sceneTexture: this.sceneUploader.texture,
      instancedBatch: this.instancedBatch,
      transform: this.transform,
      backingWidth: this.canvas.width,
      backingHeight: this.canvas.height,
      enableVignette: this.graphicsProfile.enableBackdropVignette,
      vignetteColor: resolveMapTheme(undefined).vignetteEdge,
      themeTint: null,
    };

    this.unbindContextEvents = bindWebGLContextEvents(
      canvas,
      () => {
        this.contextLost = true;
      },
      () => {
        if (this.disposed) return;
        this.sceneUploader.rebuild(this.gl);
        this.instancedBatch.rebuild(this.gl);
        this.postProcess.rebuild(this.gl, this.canvas.width, this.canvas.height);
        this.contextLost = false;
      },
    );
  }

  private readSceneRectOffset(): { readonly left: number; readonly top: number } {
    const r = this.sceneCanvas.getBoundingClientRect?.();
    this.scratchRectOffset.left = r ? r.left : 0;
    this.scratchRectOffset.top = r ? r.top : 0;
    return this.scratchRectOffset;
  }
  private syncBackingDimensions(): void {
    const w = Math.max(1, this.sceneCanvas.width);
    const h = Math.max(1, this.sceneCanvas.height);
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }
  private resolveLocalAnchor(): { readonly x: number; readonly y: number } {
    if (!this.hasLocalPos) return this.sceneRenderer.getCameraWorldPosition();
    this.scratchAnchor.x = this.lastLocalX;
    this.scratchAnchor.y = this.lastLocalY;
    return this.scratchAnchor;
  }
  private releaseOwnedSceneCanvas(): void {
    if (this.ownsSceneCanvas) this.sceneCanvas.width = this.sceneCanvas.height = 0;
  }
  private resetTransientGpuEffects(): void {
    this.instancedBatch.clear();
    this.postProcess.clearEffects();
    this.externalIngestHashes.fill(0);
    this.externalIngestCursor = 0;
  }

  isContextLost = (): boolean => this.contextLost;
  isFastBlitMode = (): boolean => this.graphicsProfile.tier !== 'high';
  getActiveLightCount = (): number => this.instancedBatch.getActiveLightCount();
  getActiveSparkCount = (): number => this.instancedBatch.getActiveSparkCount();
  getActiveShockwaveCount = (): number => this.postProcess.getActiveShockwaveCount();
  getChromaStrength = (): number => this.postProcess.getChromaStrength();
  setSafeInsets = (insets: ViewportSafeInsets): void => this.sceneRenderer.setSafeInsets(insets);
  setLocale = (locale: 'en' | 'zh-CN'): void => this.sceneRenderer.setLocale(locale);
  getGraphicsProfile = (): ResolvedGraphicsProfile => this.sceneRenderer.getGraphicsProfile();
  setCurrentFps = (fps: number | null): void => this.sceneRenderer.setCurrentFps(fps);
  setCameraMode = (mode: CameraMode): void => this.sceneRenderer.setCameraMode(mode);
  getCameraMode = (): CameraMode => this.sceneRenderer.getCameraMode();
  getCameraWorldPosition = (): { x: number; y: number } =>
    this.sceneRenderer.getCameraWorldPosition();
  triggerLocalJumpFeedback = (x: number, y: number, color: string): void =>
    this.sceneRenderer.triggerLocalJumpFeedback(x, y, color);
  triggerLocalAttackFeedback = (facing: 1 | -1, color: string): void =>
    this.sceneRenderer.triggerLocalAttackFeedback(facing, color);

  resize(width: number, height: number, dpr?: number): void {
    this.cssWidth = Math.max(320, Math.floor(width));
    this.cssHeight = Math.max(240, Math.floor(height));
    this.sceneRenderer.resize(width, height, dpr);
    this.syncBackingDimensions();
    this.rectCache.invalidate();
    if (!this.contextLost && !this.disposed) {
      this.postProcess.resize(this.gl, this.canvas.width, this.canvas.height);
    }
  }

  setGraphicsProfile(profile: ResolvedGraphicsProfile): void {
    if (areResolvedGraphicsProfilesEqual(this.graphicsProfile, profile)) return;
    const prevTier = this.graphicsProfile.tier;
    this.graphicsProfile = { ...profile };
    if (prevTier !== profile.tier) this.resetTransientGpuEffects();
    this.sceneRenderer.setGraphicsProfile(profile);
    this.syncBackingDimensions();
    this.rectCache.invalidate();
    if (!this.contextLost && !this.disposed && profile.tier === 'high') {
      this.postProcess.resize(this.gl, this.canvas.width, this.canvas.height);
    }
  }

  screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
    const dr = this.rectCache.get(this.cssWidth, this.cssHeight);
    const sr = this.readSceneRectOffset();
    return this.sceneRenderer.screenToWorld(screenX - dr.left + sr.left, screenY - dr.top + sr.top);
  }

  worldToScreen(worldX: number, worldY: number): { x: number; y: number } {
    const dr = this.rectCache.get(this.cssWidth, this.cssHeight);
    const sr = this.readSceneRectOffset();
    const pt = this.sceneRenderer.worldToScreen(worldX, worldY);
    return { x: dr.left + (pt.x - sr.left), y: dr.top + (pt.y - sr.top) };
  }

  ingestSensoryEvents(events: readonly SensoryEvent[], nowMs?: number): void {
    this.sceneRenderer.ingestSensoryEvents(events, nowMs);
    if (events.length === 0) return;
    this.externalIngestHashes[this.externalIngestCursor] = hashSensoryEvents(events);
    this.externalIngestCursor = (this.externalIngestCursor + 1) % EXTERNAL_INGEST_RING_SIZE;
    if (this.graphicsProfile.tier === 'high') {
      this.instancedBatch.ingestSensoryEvents(events);
      this.postProcess.ingestSensoryEvents(events);
    }
  }

  triggerLocalSpecialFeedback(facing: 1 | -1, color: string): void {
    this.sceneRenderer.triggerLocalSpecialFeedback(facing, color);
    if (this.graphicsProfile.tier !== 'high') return;
    const a = this.resolveLocalAnchor();
    this.instancedBatch.triggerLocalBurst(a.x + facing * 18, a.y, color, false);
  }

  triggerLocalUltimateFeedback(facing: 1 | -1, color: string): void {
    this.sceneRenderer.triggerLocalUltimateFeedback(facing, color);
    if (this.graphicsProfile.tier !== 'high') return;
    const a = this.resolveLocalAnchor();
    this.instancedBatch.triggerLocalBurst(a.x + facing * 22, a.y, color, true);
    this.postProcess.spawnShockwave(a.x, a.y, 0.4, 0.36, 0.03, 0.05, 0.52);
    this.postProcess.triggerChromaticPunch(0.008);
  }

  render(
    frame: ServerSnapshot | null,
    nowMs: number,
    dtSec: number,
    localPlayerId: string | null,
  ): void {
    if (this.disposed) return;
    const safeDt = clamp(dtSec, 0, 0.05);
    this.sceneRenderer.render(frame, nowMs, dtSec, localPlayerId);

    const local = frame ? findAliveLocalPlayer(frame.players, localPlayerId) : undefined;
    if (local) {
      this.lastLocalX = local.x;
      this.lastLocalY =
        local.y + (typeof local.z === 'number' && Number.isFinite(local.z) ? local.z : 0);
      this.hasLocalPos = true;
    }
    if (this.contextLost || this.gl.isContextLost?.()) return;

    this.syncBackingDimensions();
    this.sceneUploader.upload(this.gl, this.sceneCanvas);

    if (this.graphicsProfile.tier !== 'high') {
      if (frame !== null) this.lastProcessedSnapshotTick = frame.tick;
      this.instancedBatch.step(safeDt);
      this.postProcess.step(safeDt);
      this.postProcess.renderFastBlit(
        this.gl,
        this.sceneUploader.texture,
        this.canvas.width,
        this.canvas.height,
      );
      return;
    }

    if (frame !== null && frame.tick !== this.lastProcessedSnapshotTick) {
      this.lastProcessedSnapshotTick = frame.tick;
      if (frame.events.length > 0) {
        const hitIdx = this.externalIngestHashes.indexOf(hashSensoryEvents(frame.events));
        if (hitIdx >= 0) this.externalIngestHashes[hitIdx] = 0;
        else {
          this.instancedBatch.ingestSensoryEvents(frame.events);
          this.postProcess.ingestSensoryEvents(frame.events);
        }
      }
    }

    const sr = this.readSceneRectOffset();
    const p0 = this.sceneRenderer.worldToScreen(0, 0);
    const p1 = this.sceneRenderer.worldToScreen(1, 0);
    this.transform.originX = p0.x - sr.left;
    this.transform.originY = p0.y - sr.top;
    this.transform.scale = Math.max(0.05, p1.x - p0.x);
    this.transform.cssWidth = this.cssWidth;
    this.transform.cssHeight = this.cssHeight;

    this.instancedBatch.step(safeDt);
    this.instancedBatch.buildInstanceBuffer(frame, this.transform, nowMs);
    this.postProcess.step(safeDt);

    const opts = this.scratchCompositeOpts;
    opts.sceneTexture = this.sceneUploader.texture;
    opts.backingWidth = this.canvas.width;
    opts.backingHeight = this.canvas.height;
    opts.enableVignette = this.graphicsProfile.enableBackdropVignette;
    opts.vignetteColor = resolveMapTheme(frame?.arena.mapId).vignetteEdge;
    opts.themeTint = frame?.arena.themeTint ?? null;
    this.postProcess.renderHighTier(this.gl, opts);
  }

  clearEffects(): void {
    this.sceneRenderer.clearEffects();
    this.resetTransientGpuEffects();
    this.lastProcessedSnapshotTick = null;
    this.hasLocalPos = false;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unbindContextEvents();
    this.instancedBatch.dispose(this.gl);
    this.postProcess.dispose(this.gl);
    this.sceneUploader.dispose(this.gl);
    this.rectCache.dispose();
    this.sceneRenderer.dispose();
    this.releaseOwnedSceneCanvas();
  }
}
