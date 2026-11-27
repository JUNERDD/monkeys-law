import {
  CAMERA_DEFAULT_ZOOM,
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_MIN,
  DEFAULT_CAMERA_MODE,
  clamp,
  getMapCatalogEntry,
} from '@monkeys-law/shared';
import type { CameraMode, PackedArena, PackedPlayer } from '@monkeys-law/shared';
import {
  computeGlobalCameraFrame,
  playerRenderY,
  resolvePersonalFocusTarget,
} from './arenaCameraFraming.js';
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
  cameraMode: CameraMode = DEFAULT_CAMERA_MODE;
  safeInsets: ViewportSafeInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  private impulseZoom = 0;
  private impulseKickX = 0;
  private impulseKickY = 0;
  private readonly cachedViewport: { left: number; right: number; top: number; bottom: number } = {
    left: -1000,
    right: 1000,
    top: -600,
    bottom: 600,
  };
  private readonly scratchPriorityTargets: PackedPlayer[] = [];
  private readonly scratchFallbackTargets: PackedPlayer[] = [];
  private readonly scratchAutoFrame = { x: 0, y: -14, zoom: CAMERA_DEFAULT_ZOOM };

  getWorldViewportBounds(padding = DEFAULT_VIEWPORT_PADDING): WorldBounds {
    const invScale = 1 / Math.max(0.001, this.activeScale);
    this.cachedViewport.left = this.camWorldX - this.activeCenterX * invScale - padding;
    this.cachedViewport.right =
      this.camWorldX + (this.width - this.activeCenterX) * invScale + padding;
    this.cachedViewport.top = this.camWorldY - this.activeCenterY * invScale - padding;
    this.cachedViewport.bottom =
      this.camWorldY + (this.height - this.activeCenterY) * invScale + padding;
    return this.cachedViewport;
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
    this.impulseZoom = this.impulseKickX = this.impulseKickY = 0;
  }

  triggerImpulse(zoomDelta: number, kickX = 0, kickY = 0): void {
    this.impulseZoom = clamp(this.impulseZoom + zoomDelta, -0.06, 0.14);
    this.impulseKickX = clamp(this.impulseKickX + kickX, -28, 28);
    this.impulseKickY = clamp(this.impulseKickY + kickY, -28, 28);
  }

  getImpulseOffset(): { readonly x: number; readonly y: number } {
    return { x: this.impulseKickX, y: this.impulseKickY };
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
    // Reference arena stage framing window: 980 x 540 world units at zoom = 1.0
    return Math.min(safeW / 980, safeH / 540);
  }

  private computeAutoFrame(
    players: readonly PackedPlayer[],
    bz: PackedArena['blastZone'],
    isPve: boolean,
    isLargeMap: boolean,
    hasBeltPlane: boolean,
    safeW: number,
    safeH: number,
    baseScale: number,
    minZoom: number,
    maxZoom: number,
  ): { x: number; y: number; zoom: number } {
    const useSquadPriority = isPve || isLargeMap;
    const priorityTargets = this.scratchPriorityTargets;
    const fallbackTargets = this.scratchFallbackTargets;
    priorityTargets.length = 0;
    fallbackTargets.length = 0;

    try {
      for (let i = 0; i < players.length; i++) {
        const p = players[i]!;
        if (p.lifecycle !== 'ALIVE') continue;
        fallbackTargets.push(p);
        if (
          !useSquadPriority ||
          (p.team !== 'enemies' && p.team !== 'neutral') ||
          p.role === 'boss' ||
          p.role === 'miniboss'
        ) {
          priorityTargets.push(p);
        }
      }

      const tracked = priorityTargets.length > 0 ? priorityTargets : fallbackTargets;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      for (let i = 0; i < tracked.length; i++) {
        const p = tracked[i]!;
        const px = clamp(p.x + p.vx * 0.1, bz.left + 120, bz.right - 120);
        const py = clamp(
          playerRenderY(p, hasBeltPlane) + p.vy * 0.07,
          bz.top + 100,
          bz.bottom - 80,
        );
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }

      let x = 0;
      let y = -14;
      let zoom = clamp(CAMERA_DEFAULT_ZOOM, minZoom, maxZoom);

      if (tracked.length > 0) {
        const fighterMidX = (minX + maxX) * 0.5;
        const fighterMidY = (minY + maxY) * 0.5;
        const centerBiasX = isLargeMap ? 1.0 : 0.92;
        const centerBiasY = isLargeMap ? 1.0 : 0.86;
        x = fighterMidX * centerBiasX;
        y = fighterMidY * centerBiasY - 10;

        const spanX = Math.max(460, maxX - minX + 380);
        const spanY = Math.max(280, maxY - minY + 280);
        const desiredScale = Math.min(safeW / spanX, safeH / spanY);
        zoom = clamp(desiredScale / Math.max(0.001, baseScale), minZoom, maxZoom);
      }

      this.scratchAutoFrame.x = x;
      this.scratchAutoFrame.y = y;
      this.scratchAutoFrame.zoom = zoom;
      return this.scratchAutoFrame;
    } finally {
      priorityTargets.length = 0;
      fallbackTargets.length = 0;
    }
  }

  update(
    arena: PackedArena,
    players: readonly PackedPlayer[],
    isAttractMode: boolean,
    isPve: boolean,
    localPlayerId: string | null,
    safeDt: number,
  ): void {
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
    const isLargeMap = mapEntry !== undefined && mapEntry.sizeTier !== 'standard';

    if (isAttractMode) {
      this.camWorldX = 0;
      this.camWorldY = 38;
      this.camZoom = 0.82;
      this.activeScale = baseScale * this.camZoom;
      return;
    }

    let targetX = 0;
    let targetY = -14;
    let targetZoom = clamp(CAMERA_DEFAULT_ZOOM, minZoom, maxZoom);
    let posRate = 7.2;
    let zoomRate = 4.8;

    const hasBeltPlane = arena.beltPlane !== undefined;
    let useAutoFrame = this.cameraMode === 'auto';
    if (this.cameraMode === 'global') {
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
    } else if (this.cameraMode === 'personal') {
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
        targetZoom = clamp(PERSONAL_CAMERA_ZOOM, minZoom, maxZoom);
        posRate = 9.5;
        zoomRate = 6.5;
      } else {
        useAutoFrame = true;
      }
    }

    if (useAutoFrame) {
      const auto = this.computeAutoFrame(
        players,
        bz,
        isPve,
        isLargeMap,
        hasBeltPlane,
        safeW,
        safeH,
        baseScale,
        minZoom,
        maxZoom,
      );
      targetX = auto.x;
      targetY = auto.y;
      targetZoom = auto.zoom;
    }

    const targetScale = baseScale * targetZoom;
    const halfVisW = (safeW * 0.5) / Math.max(0.001, targetScale);
    const halfVisH = (safeH * 0.5) / Math.max(0.001, targetScale);
    const maxCamX = Math.max(0, (bz.right - bz.left) * 0.5 - halfVisW);
    const maxCamY = Math.max(0, (bz.bottom - bz.top) * 0.5 - halfVisH);
    const bzMidX = (bz.left + bz.right) * 0.5;
    const bzMidY = (bz.top + bz.bottom) * 0.5;

    targetX = clamp(targetX, bzMidX - maxCamX, bzMidX + maxCamX);
    targetY = clamp(targetY, bzMidY - maxCamY, bzMidY + maxCamY);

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
      this.cameraMode === 'global' ? this.camZoom : this.camZoom + this.impulseZoom;
    this.activeScale = baseScale * Math.max(0.1, effectiveZoom);
  }
}
