import type { PackedPlatform } from '@monkeys-law/shared';
import type { BeltPlaneSpec, WorldBounds } from '../arena/types.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import {
  computeDamageRatio,
  drawBrokenPlatformGhost,
  drawCompactHpBar,
  drawFractureCracks,
  drawSecretWallShimmer,
  resolvePlatformMaterial,
} from './platformCommon.js';
import {
  drawBumperPlatform,
  drawConveyorPlatform,
  drawCrumblingPlatform,
  drawMovingPlatform,
  drawSpringPlatform,
} from './platformDynamic.js';
import { drawBeltScrollScaffoldSupports } from './platformPassThrough.js';
import { drawSolidArchitecturalPlatform } from './platformSolid.js';
import {
  drawBreakableFloorPlatform,
  drawBreakableWallPlatform,
  drawPassthroughArchitecturalPlatform,
} from './platformSpecials.js';
import { drawInkSketchPlatform } from '../sketch/sketchSpriteCache.js';

/**
 * Draws all multi-tiered arena side-view platforms with stylized Flash-arcade architecture
 * keyed by `kind`, `material`, `styleTag`, and destructible damage state.
 * Every platform is center-anchored at `(p.x, p.y)` with dimensions `p.w x p.h` and optional `tilt`.
 */
export function drawPlatformsLayer(
  ctx: CanvasRenderingContext2D,
  platforms: readonly PackedPlatform[],
  theme: MapVisualTheme,
  nowMs: number,
  viewport?: WorldBounds,
  pixelScale?: number,
  maxSpriteScale?: number,
  enableLiveOverlays = true,
  beltPlane?: BeltPlaneSpec | null,
): void {
  const time = nowMs * 0.001;

  for (const plat of platforms) {
    // In 2.5D belt-scroll stages, skip the flat ground-plane collision deck so it never cuts
    // across the painted 2.5D road; only genuinely elevated ledges (y < groundY - 48) render.
    if (beltPlane && plat.kind === 'solid' && Math.abs(plat.y - beltPlane.groundY) <= 48) {
      continue;
    }
    if (isOutsideViewport(viewport, plat.x, plat.y, plat.w * 0.6 + 64, plat.h * 0.6 + 96)) {
      continue;
    }
    ctx.save();
    ctx.translate(plat.x, plat.y);
    if (plat.tilt && Math.abs(plat.tilt) > 0.0005) {
      ctx.rotate(plat.tilt);
    }

    if (plat.state === 'broken') {
      drawBrokenPlatformGhost(ctx, plat, theme, time);
      ctx.restore();
      continue;
    }

    const material = resolvePlatformMaterial(plat, theme);
    const damageRatio = computeDamageRatio(plat.state, plat.hp, plat.maxHp);
    const isDestructible =
      plat.destructible === true ||
      plat.kind === 'breakable_floor' ||
      plat.kind === 'breakable_wall' ||
      plat.kind === 'crumbling';

    if (isDestructible && (plat.state === 'cracked' || damageRatio > 0.35)) {
      const amp = plat.state === 'cracked' ? 2.2 : 1.1 * damageRatio;
      ctx.translate(Math.sin(time * 58 + plat.x) * amp, Math.cos(time * 67 + plat.y) * amp * 0.6);
    }

    if (
      plat.styleTag === 'ink_platform' ||
      plat.styleTag === 'ink_wall' ||
      plat.styleTag === 'ink_spring'
    ) {
      drawInkSketchPlatform(ctx, plat, time, maxSpriteScale);
      if (
        isDestructible &&
        (plat.state === 'cracked' || damageRatio > 0.02) &&
        plat.hp !== undefined &&
        plat.maxHp !== undefined &&
        plat.hp < plat.maxHp
      ) {
        drawCompactHpBar(ctx, plat.w, plat.h, plat.hp / plat.maxHp);
      }
      ctx.restore();
      continue;
    }

    switch (plat.kind) {
      case 'solid':
        drawSolidArchitecturalPlatform(
          ctx,
          plat,
          material,
          theme,
          time,
          pixelScale,
          maxSpriteScale,
          enableLiveOverlays,
        );
        break;
      case 'passthrough':
        if (beltPlane) {
          drawBeltScrollScaffoldSupports(ctx, plat, theme, beltPlane, pixelScale, maxSpriteScale);
        }
        drawPassthroughArchitecturalPlatform(
          ctx,
          plat,
          beltPlane ? 'wood' : material,
          theme,
          time,
          pixelScale,
          maxSpriteScale,
          enableLiveOverlays,
        );
        break;
      case 'moving':
        drawMovingPlatform(ctx, plat, theme, time, pixelScale, maxSpriteScale);
        break;
      case 'conveyor':
        drawConveyorPlatform(ctx, plat, theme, time, pixelScale, maxSpriteScale);
        break;
      case 'crumbling':
        drawCrumblingPlatform(ctx, plat, material, theme, damageRatio, pixelScale, maxSpriteScale);
        break;
      case 'spring':
        drawSpringPlatform(ctx, plat, theme, time, pixelScale, maxSpriteScale);
        break;
      case 'bumper':
        drawBumperPlatform(ctx, plat, theme, time, pixelScale, maxSpriteScale);
        break;
      case 'breakable_floor':
        drawBreakableFloorPlatform(
          ctx,
          plat,
          material,
          theme,
          time,
          damageRatio,
          pixelScale,
          maxSpriteScale,
          enableLiveOverlays,
        );
        break;
      case 'breakable_wall':
        drawBreakableWallPlatform(
          ctx,
          plat,
          material,
          theme,
          time,
          damageRatio,
          pixelScale,
          maxSpriteScale,
          enableLiveOverlays,
        );
        break;
    }

    // Overlay fracture cracks & compact HP crack bar on any damaged destructible platform
    if (
      isDestructible &&
      plat.kind !== 'crumbling' &&
      (plat.state === 'cracked' || damageRatio > 0.02)
    ) {
      drawFractureCracks(
        ctx,
        plat.w,
        plat.h,
        Math.max(damageRatio, plat.state === 'cracked' ? 0.5 : 0.25),
        material === 'glass' || material === 'crystal',
      );
      if (plat.hp !== undefined && plat.maxHp !== undefined && plat.hp < plat.maxHp) {
        drawCompactHpBar(ctx, plat.w, plat.h, plat.hp / plat.maxHp);
      }
    }

    // Subtle secret crack shimmer on breakable Referee Tea Room alcove wall
    if (plat.id === 'secret_tearoom_wall') {
      drawSecretWallShimmer(ctx, plat.w, plat.h, time);
    }

    ctx.restore();
  }
}
