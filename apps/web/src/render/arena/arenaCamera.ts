import {
  CAMERA_DEFAULT_ZOOM,
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_MIN,
  DEFAULT_CAMERA_MODE,
  clamp,
  getMapCatalogEntry,
  resolveDefaultCameraMode,
} from '@monkeys-law/shared';
import type { CameraMode, PackedArena, PackedPlayer } from '@monkeys-law/shared';
import {
  computeAutoCameraFrame,
  computeGlobalCameraFrame,
  playerRenderY,
  resolveEffectiveAutoMinZoom,
  resolvePersonalFocusTarget,
} from './arenaCameraFraming.js';
import { computePveBeltCameraFrame } from './pveBeltCamera.js';
import type { ViewportSafeInsets, WorldBounds } from './types.js';

const PERSONAL_CAMERA_ZOOM = 0.92;
const DEFAULT_VIEWPORT_PADDING = 140;

/**
 * Dynamic platform-fighter camera controller supporting `'auto'`, `'personal'`, and `'global'` framing modes
 * with exponential smoothing, velocity lookahead, blast-zone clamping, and coordinate transforms.
 */
export class ArenaCamera {
  width = 1280;
  height = 720;
  activeCenterX = 640;
  activeCenterY = 360;
  activeScale = 1;
  camWorldX = 0;
  camWorldY = -20;
  camZoom = CAMERA_DEFAULT_ZOOM;
  camInitialized = false;
  private _cameraMode: CameraMode = DEFAULT_CAMERA_MODE;
  private hasExplicitMode = false;
  safeInsets: ViewportSafeInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  lastArena: PackedArena | null = null;
  lastLocalPlayerId: string | null = null;
  private impulseZoom = 0;
  private impulseKickX = 0;
  private impulseKickY = 0;
  private readonly cachedViewport: { left: number; right: number; top: number; bottom: number } = {
    left: -1000,
    right: 1000,
    top: -600,
    bottom: 600,
  };
  private readonly visibleViewport = { left: 0, right: 0, top: 0, bottom: 0 };
  private readonly cachedImpulseOffset = { x: 0, y: 0 };

  get cameraMode(): CameraMode {
    return this._cameraMode;
  }

  set cameraMode(mode: CameraMode) {
    this._cameraMode = mode;
    this.hasExplicitMode = true;
  }

  getWorldViewportBounds(padding = DEFAULT_VIEWPORT_PADDING): WorldBounds {
    const bounds = padding === 0 ? this.visibleViewport : this.cachedViewport;
    const invScale = 1 / Math.max(0.001, this.activeScale);
    bounds.left = this.camWorldX - this.activeCenterX * invScale - padding;
    bounds.right = this.camWorldX + (this.width - this.activeCenterX) * invScale + padding;
    bounds.top = this.camWorldY - this.activeCenterY * invScale - padding;
    bounds.bottom = this.camWorldY + (this.height - this.activeCenterY) * invScale + padding;
    return bounds;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(320, Math.floor(width));
    this.height = Math.max(240, Math.floor(height));
    this.activeCenterX = this.width * 0.5;
    this.activeCenterY = this.height * 0.5;
    this.activeScale = this.computeBaseFitScale(this.width, this.height) * this.camZoom;
  }

  setSafeInsets(insets: ViewportSafeInsets): void {
    const s = (v: number): number => (Number.isFinite(v) ? Math.max(0, v) : 0);
    this.safeInsets = {
      top: s(insets.top),
      bottom: s(insets.bottom),
      left: s(insets.left),
      right: s(insets.right),
    };
  }

  reset(): void {
    this.camWorldX = 0;
    this.camWorldY = -20;
    this.camZoom = CAMERA_DEFAULT_ZOOM;
    this.camInitialized = false;
    this.lastArena = null;
    this.lastLocalPlayerId = null;
    this.impulseZoom = this.impulseKickX = this.impulseKickY = 0;
  }

  triggerImpulse(zoomDelta: number, kickX = 0, kickY = 0): void {
    this.impulseZoom = clamp(this.impulseZoom + zoomDelta, -0.06, 0.14);
    this.impulseKickX = clamp(this.impulseKickX + kickX, -28, 28);
    this.impulseKickY = clamp(this.impulseKickY + kickY, -28, 28);
  }

  getImpulseOffset(): { readonly x: number; readonly y: number } {
    this.cachedImpulseOffset.x = this.impulseKickX;
    this.cachedImpulseOffset.y = this.impulseKickY;
    return this.cachedImpulseOffset;
  }

  screenToWorld(
    screenX: number,
    screenY: number,
    rect: { left: number; top: number },
  ): { x: number; y: number } {
    return {
      x: (screenX - rect.left - this.activeCenterX) / this.activeScale + this.camWorldX,
      y: (screenY - rect.top - this.activeCenterY) / this.activeScale + this.camWorldY,
    };
  }

  worldToScreen(
    worldX: number,
    worldY: number,
    rect: { left: number; top: number },
  ): { x: number; y: number } {
    return {
      x: rect.left + this.activeCenterX + (worldX - this.camWorldX) * this.activeScale,
      y: rect.top + this.activeCenterY + (worldY - this.camWorldY) * this.activeScale,
    };
  }

  private computeBaseFitScale(safeW: number, safeH: number): number {
    // Reference arena stage framing window: 980 x 540 world units at zoom = 1.0.
    // On portrait escape viewports (`safeH > safeW`), use a portrait framing window so fighters
    // retain legible scale (>= 28 CSS px) instead of shrinking to fit a 980w landscape slice.
    if (safeH > safeW) {
      return Math.min(safeW / 540, safeH / 760);
    }
    return Math.min(safeW / 980, safeH / 540);
  }

  update(
    arena: PackedArena,
    players: readonly PackedPlayer[],
    isAttractMode: boolean,
    isPve: boolean,
    localPlayerId: string | null,
    safeDt: number,
    enableImpulse = true,
  ): void {
    this.lastArena = arena;
    this.lastLocalPlayerId = localPlayerId;
    const insetLeft = isAttractMode ? 0 : this.safeInsets.left;
    const insetRight = isAttractMode ? 0 : this.safeInsets.right;
    const insetTop = isAttractMode ? 0 : this.safeInsets.top;
    const insetBottom = isAttractMode ? 0 : this.safeInsets.bottom;
    const safeW = Math.max(160, this.width - insetLeft - insetRight);
    const safeH = Math.max(140, this.height - insetTop - insetBottom);
    this.activeCenterX = insetLeft + safeW * 0.5;
    this.activeCenterY = insetTop + safeH * 0.5;

    const baseScale = this.computeBaseFitScale(safeW, safeH);
    const bz = arena.blastZone;
    const mapEntry = getMapCatalogEntry(arena.mapId);
    const minZoom = mapEntry?.cameraMinZoom ?? CAMERA_ZOOM_MIN;
    const maxZoom = mapEntry?.cameraMaxZoom ?? CAMERA_ZOOM_MAX;
    const autoMinZoom = resolveEffectiveAutoMinZoom(
      minZoom,
      maxZoom,
      baseScale,
      this.width,
      this.height,
    );
    const autoMaxZoom = Math.max(maxZoom, autoMinZoom);
    const isLargeMap = mapEntry !== undefined && mapEntry.sizeTier !== 'standard';

    if (isAttractMode) {
      this.camWorldX = 0;
      this.camWorldY = 38;
      this.camZoom = 0.82;
      this.activeScale = baseScale * this.camZoom;
      return;
    }

    const mode: CameraMode = this.hasExplicitMode
      ? this._cameraMode
      : resolveDefaultCameraMode(isPve);

    let targetX = 0;
    let targetY = -14;
    let targetZoom = clamp(CAMERA_DEFAULT_ZOOM, minZoom, maxZoom);
    let posRate = 7.2;
    let zoomRate = 4.8;
    let beltFocusX: number | null = null;

    const hasBeltPlane = arena.beltPlane !== undefined;
    const useGroundedBeltCamera = hasBeltPlane && isPve;

    if (useGroundedBeltCamera) {
      const beltMinZoom = mode === 'global' ? minZoom : autoMinZoom;
      const beltMaxZoom = mode === 'global' ? maxZoom : autoMaxZoom;
      const beltFrame = computePveBeltCameraFrame(
        arena,
        players,
        mode,
        localPlayerId,
        this.camWorldX,
        this.camWorldY,
        this.camInitialized,
        safeW,
        safeH,
        baseScale,
        beltMinZoom,
        beltMaxZoom,
      );
      targetX = beltFrame.x;
      targetY = beltFrame.y;
      targetZoom = beltFrame.zoom;
      beltFocusX = beltFrame.focusX;
      posRate = beltFrame.posRate;
      zoomRate = beltFrame.zoomRate;
    } else {
      let useAutoFrame = mode === 'auto';
      if (mode === 'global') {
        const gf = computeGlobalCameraFrame(
          arena,
          mapEntry,
          safeW,
          safeH,
          baseScale,
          minZoom,
          maxZoom,
        );
        targetX = gf.x;
        targetY = gf.y;
        targetZoom = gf.zoom;
        posRate = 10.0;
        zoomRate = 8.0;
      } else if (mode === 'personal') {
        const focusTarget = resolvePersonalFocusTarget(
          players,
          localPlayerId,
          isPve,
          hasBeltPlane,
          this.camWorldX,
          this.camWorldY,
        );
        if (focusTarget !== null) {
          targetX = clamp(focusTarget.x + focusTarget.vx * 0.08, bz.left + 120, bz.right - 120);
          targetY = clamp(
            playerRenderY(focusTarget, hasBeltPlane) + focusTarget.vy * 0.05,
            bz.top + 100,
            bz.bottom - 80,
          );
          targetZoom = clamp(PERSONAL_CAMERA_ZOOM, autoMinZoom, autoMaxZoom);
          posRate = 9.5;
          zoomRate = 6.5;
        } else {
          useAutoFrame = true;
        }
      }

      if (useAutoFrame) {
        const auto = computeAutoCameraFrame(
          players,
          bz,
          isPve,
          isLargeMap,
          hasBeltPlane,
          safeW,
          safeH,
          baseScale,
          autoMinZoom,
          autoMaxZoom,
          localPlayerId,
        );
        targetX = auto.x;
        targetY = auto.y;
        targetZoom = auto.zoom;
      }
    }

    const targetScale = baseScale * targetZoom;
    const halfVisW = (safeW * 0.5) / Math.max(0.001, targetScale);
    const halfVisH = (safeH * 0.5) / Math.max(0.001, targetScale);
    const maxCamX = Math.max(0, (bz.right - bz.left) * 0.5 - halfVisW);
    const maxCamY = Math.max(0, (bz.bottom - bz.top) * 0.5 - halfVisH);
    const bzMidX = (bz.left + bz.right) * 0.5;
    const bzMidY = (bz.top + bz.bottom) * 0.5;

    targetX = clamp(targetX, bzMidX - maxCamX, bzMidX + maxCamX);
    if (!useGroundedBeltCamera) {
      targetY = clamp(targetY, bzMidY - maxCamY, bzMidY + maxCamY);
    }

    if (!this.camInitialized || safeDt <= 0) {
      this.camWorldX = targetX;
      this.camWorldY = targetY;
      this.camZoom = targetZoom;
      this.camInitialized = true;
    } else {
      const posAlpha = 1 - Math.exp(-posRate * safeDt);
      const zoomAlpha = 1 - Math.exp(-zoomRate * safeDt);
      this.camWorldX += (targetX - this.camWorldX) * posAlpha;
      this.camWorldY += (targetY - this.camWorldY) * posAlpha;
      this.camZoom += (targetZoom - this.camZoom) * zoomAlpha;
    }

    if (beltFocusX !== null) {
      // A respawn or snapshot correction can cross the entire screen in one frame.
      const margin = (safeW * 0.42) / (baseScale * this.camZoom);
      this.camWorldX = clamp(
        this.camWorldX,
        Math.min(targetX, beltFocusX - margin),
        Math.max(targetX, beltFocusX + margin),
      );
    }

    if (
      safeDt > 0 &&
      (this.impulseZoom !== 0 || this.impulseKickX !== 0 || this.impulseKickY !== 0)
    ) {
      const decay = Math.exp(-12 * safeDt);
      this.impulseZoom = Math.abs(this.impulseZoom * decay) < 0.001 ? 0 : this.impulseZoom * decay;
      this.impulseKickX =
        Math.abs(this.impulseKickX * decay) < 0.15 ? 0 : this.impulseKickX * decay;
      this.impulseKickY =
        Math.abs(this.impulseKickY * decay) < 0.15 ? 0 : this.impulseKickY * decay;
    }
    const effectiveZoom =
      mode === 'global' || useGroundedBeltCamera || !enableImpulse
        ? this.camZoom
        : this.camZoom + this.impulseZoom;
    this.activeScale = baseScale * Math.max(0.001, effectiveZoom);
  }
}
