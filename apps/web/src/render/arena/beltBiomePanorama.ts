import { clamp } from '@monkeys-law/shared';
import type { PackedArena } from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';
import type { ArenaCamera } from './arenaCamera.js';
import { BELT_WALL_DRAW_OVERLAP } from './beltCourtyardGateGeometry.js';
import {
  BELT_PANORAMA_MID_H,
  BELT_PANORAMA_STRIP_W,
  clearBeltMidWallCache,
  getOrBakeBeltMidWallPair,
} from './beltBiomeMidWalls.js';
import { quantizeBeltBakeScale, resolveBeltBiome } from './beltBiomePalettes.js';
import { clearBeltSkyVistaCache, getOrBakeBeltSkyVista } from './beltBiomeSkyCache.js';
import { registerPanoramaCacheCleaner } from './beltScrollRoadCache.js';
import type { BeltPlaneSpec, ResolvedGraphicsProfile, WorldBounds } from './types.js';

export function clearBeltPanoramaCache(ctx: CanvasRenderingContext2D): void {
  clearBeltSkyVistaCache(ctx);
  clearBeltMidWallCache(ctx);
}

registerPanoramaCacheCleaner(clearBeltPanoramaCache);

/**
 * Renders Layer 0 for 2.5D belt-scroll stages:
 * - 100% stationary (`0.0x` scroll) HiDPI pre-baked sky + clouds + celestial body + far skyline vista.
 * - Solid matte ground safety backing underneath the horizon so screen shake never exposes seams.
 */
export function drawBeltPanoramaBackdrop(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  _arena: PackedArena,
  theme: MapVisualTheme,
  beltPlane: BeltPlaneSpec & { readonly biomeTheme?: string },
  dpr = 1,
  profile?: ResolvedGraphicsProfile,
): void {
  const { width, height, camWorldY, activeCenterY, activeScale } = camera;
  const biome = resolveBeltBiome(theme.themeStyle, beltPlane.biomeTheme);
  const horizonY = beltPlane.groundY + beltPlane.minZ - 12;
  const wallBaseY = clamp(
    activeCenterY + (horizonY - camWorldY) * activeScale,
    height * 0.2,
    height * 0.82,
  );
  // 24px overlap behind the world-locked horizon wall prevents any gap during screen shake
  const skyH = Math.max(128, Math.min(height, Math.ceil(wallBaseY + 24)));
  const roadBottomY = clamp(
    activeCenterY + (beltPlane.groundY + beltPlane.maxZ + 16 - camWorldY) * activeScale,
    wallBaseY,
    height,
  );

  // Safety matte ground fill below horizon + darker foreground backing below road curb
  if (wallBaseY - 16 < height) {
    const gy = Math.max(0, Math.floor(wallBaseY - 16));
    const fgY = Math.max(gy, Math.floor(roadBottomY));
    if (fgY > gy) {
      ctx.fillStyle = biome.ground[0];
      ctx.fillRect(0, gy, width, fgY - gy);
    }
    if (fgY < height) {
      ctx.fillStyle = biome.fg[0];
      ctx.fillRect(0, fgY, width, height - fgY);
    }
  }

  const bakeScale = quantizeBeltBakeScale(dpr, profile);
  const skyVista = getOrBakeBeltSkyVista(ctx, biome, width, skyH, bakeScale);
  if (skyVista && typeof ctx.drawImage === 'function') {
    // Slice the bottom skyH region at exact 1:1 vertical scale so 128px bucket crossings never squash sun/moon or clouds
    const visibleH = Math.min(skyVista.logicalH, skyH);
    const srcH = Math.max(1, (visibleH / skyVista.logicalH) * skyVista.surfaceH);
    const srcY = Math.max(0, skyVista.surfaceH - srcH);
    ctx.drawImage(
      skyVista.surface,
      0,
      srcY,
      skyVista.surfaceW,
      srcH,
      0,
      0,
      skyVista.logicalW,
      skyH,
    );
    return;
  }

  // Headless / non-OffscreenCanvas fallback (zero sliding)
  ctx.fillStyle = biome.sky[0];
  ctx.fillRect(0, 0, width, skyH * 0.45);
  ctx.fillStyle = biome.sky[1];
  ctx.fillRect(0, skyH * 0.45, width, skyH * 0.32);
  ctx.fillStyle = biome.sky[2];
  ctx.fillRect(0, skyH * 0.77, width, skyH * 0.23 + 4);
}

/**
 * Renders the belt-scroll horizon mid-wall architecture strictly inside the `1.0x` world pass
 * so walls, curb stones, road, landmarks, and actors stay rigidly locked with zero parallax shear
 * and zero horizon seam decoupling on screen shake. Returns the courtyard top only when its
 * illustrated gatehouses were actually drawn.
 */
export function drawBeltWorldMidWall(
  ctx: CanvasRenderingContext2D,
  arena: PackedArena,
  theme: MapVisualTheme,
  viewport?: WorldBounds,
  dpr = 1,
  profile?: ResolvedGraphicsProfile,
): number | undefined {
  const belt = arena.beltPlane;
  if (!belt) return;

  const roadTop = belt.groundY + belt.minZ - 12;
  const wallTop = roadTop - BELT_PANORAMA_MID_H + 10;
  if (viewport && (roadTop + 16 < viewport.top || wallTop - 16 > viewport.bottom)) {
    return;
  }

  const bz = arena.blastZone;
  const left = viewport
    ? Math.max(
        bz.left - 256,
        Math.floor(viewport.left / BELT_PANORAMA_STRIP_W) * BELT_PANORAMA_STRIP_W -
          BELT_PANORAMA_STRIP_W,
      )
    : bz.left;
  const right = viewport
    ? Math.min(
        bz.right + 256,
        Math.ceil(viewport.right / BELT_PANORAMA_STRIP_W) * BELT_PANORAMA_STRIP_W +
          BELT_PANORAMA_STRIP_W,
      )
    : bz.right;
  if (left >= right) return;

  const biome = resolveBeltBiome(theme.themeStyle, belt.biomeTheme);
  const bakeScale = quantizeBeltBakeScale(dpr, profile);
  const pair = getOrBakeBeltMidWallPair(ctx, biome, bakeScale);

  if (pair && typeof ctx.drawImage === 'function') {
    const startIdx = Math.floor(left / pair.width);
    const endIdx = Math.ceil(right / pair.width);
    for (let idx = startIdx; idx < endIdx; idx++) {
      const surface = (idx & 1) === 0 ? pair.chunkA : pair.chunkB;
      // 1px draw-width overlap seals bilinear subpixel seams under fractional world scale
      ctx.drawImage(
        surface,
        idx * pair.width,
        wallTop,
        pair.width + BELT_WALL_DRAW_OVERLAP,
        pair.height,
      );
    }
    return biome.variant === 'ramparts' ? wallTop : undefined;
  }

  ctx.fillStyle = biome.wall[0];
  ctx.fillRect(left, roadTop - 116, right - left, 124);
  return undefined;
}
