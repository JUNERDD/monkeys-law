import { clamp, getBeltPlatformHalfDepth } from '@monkeys-law/shared';
import type { BlastZone, PackedPlatform } from '@monkeys-law/shared';
import type { BeltPlaneSpec, WorldBounds } from '../arena/types.js';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { drawBeltCatwalkSurface } from './beltCatwalkSurface.js';
import {
  computeDamageRatio,
  isBeltCollisionFloor,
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
 * Anchors floating belt-scroll log/timber passthrough platforms with a soft ground drop shadow
 * and grounded end-posts + forged iron gusset brackets whenever the platform sits too close to
 * the horizon line for full watch-scaffold legs to span down.
 */
function drawBeltPlatformGrounding(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  beltPlane: BeltPlaneSpec,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(7, plat.h * 0.5);
  const horizonY = beltPlane.groundY + beltPlane.minZ - 12;
  const legBottomLocalY = horizonY - plat.y + 8;
  const needsLowAnchorPosts = legBottomLocalY <= hh + 4;

  // Soft cel oval drop shadow cast onto the belt-scroll surface beneath the platform
  const groundDist = clamp(beltPlane.groundY - (plat.y + hh), 14, 150);
  const shadowLocalY = needsLowAnchorPosts
    ? Math.min(34, groundDist)
    : Math.min(legBottomLocalY + 2, 186);
  const shadowAlpha = clamp(0.28 - (groundDist / 180) * 0.1, 0.14, 0.28);
  ctx.save();
  ctx.fillStyle = `rgba(18, 14, 12, ${shadowAlpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(0, hh + shadowLocalY, Math.max(24, hw * 0.88), 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (needsLowAnchorPosts) {
    const postInset = Math.min(18, hw * 0.3);
    const postH = Math.min(32, Math.max(18, groundDist));
    const postMain = theme.themeStyle === 'foundry' ? '#52433A' : '#73563A';
    const postShade = theme.themeStyle === 'foundry' ? '#3A2F29' : '#523C27';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = CEL_INK;

    for (const sx of [-1, 1] as const) {
      const px = sx * (hw - postInset);
      // Grounded vertical timber end-post with 2-tone cel shading
      ctx.fillStyle = postMain;
      ctx.fillRect(px - 5, hh - 2, 10, postH);
      ctx.fillStyle = postShade;
      ctx.fillRect(px, hh - 1, 4.5, postH - 1);
      ctx.lineWidth = 2.2;
      ctx.strokeRect(px - 5, hh - 2, 10, postH);

      // Stone base footing pad anchoring post onto the lane
      ctx.fillStyle = '#6B6E68';
      ctx.beginPath();
      ctx.roundRect(px - 8.5, hh + postH - 5, 17, 7, 2.5);
      ctx.fill();
      ctx.lineWidth = 1.9;
      ctx.stroke();

      // Forged iron gusset bracket bracing the deck underside to the post
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(px - sx * 5, hh - 1);
      ctx.lineTo(px - sx * 17, hh - 1);
      ctx.lineTo(px - sx * 5, hh + 12);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function isPlatformSwallowedByCollapse(
  plat: PackedPlatform,
  collapseBounds: BlastZone | undefined,
): boolean {
  if (!collapseBounds) return false;
  return (
    plat.x < collapseBounds.left ||
    plat.x > collapseBounds.right ||
    plat.y < collapseBounds.top ||
    plat.y > collapseBounds.bottom
  );
}

function drawCrackedPlatformSpalls(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  seed: number,
  color: string,
): void {
  const hw = w * 0.42;
  const baseY = h * 0.5;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const phase = (((time * 1.9 + i * 0.37 + Math.abs(seed) * 0.013) % 1) + 1) % 1;
    const sx = (i - 1) * hw * 0.68 + Math.sin(seed + i * 4.1) * 10;
    const sy = baseY + phase * phase * 38;
    const sz = 3.2 + (i % 2) * 1.4;
    ctx.globalAlpha = 1 - phase * 0.85;
    ctx.beginPath();
    ctx.moveTo(sx - sz, sy - sz * 0.5);
    ctx.lineTo(sx + sz * 0.8, sy - sz * 0.7);
    ctx.lineTo(sx + sz, sy + sz * 0.6);
    ctx.lineTo(sx - sz * 0.6, sy + sz * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws all multi-tiered arena side-view platforms with stylized cel-vector architecture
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
  deferBeltCatwalks = false,
  collapseBounds?: BlastZone,
): void {
  const time = nowMs * 0.001;

  for (const plat of platforms) {
    // In 2.5D belt-scroll stages, skip the flat ground-plane collision deck so it never cuts
    // across the painted 2.5D road; only genuinely elevated ledges (y < groundY - 48) render.
    if (beltPlane && isBeltCollisionFloor(plat, beltPlane.groundY)) {
      continue;
    }
    if (isOutsideViewport(viewport, plat.x, plat.y, plat.w * 0.6 + 64, plat.h * 0.6 + 96)) {
      continue;
    }
    const halfDepth = beltPlane ? getBeltPlatformHalfDepth(plat) : Infinity;
    const laneDeck = Number.isFinite(halfDepth);
    if (laneDeck && deferBeltCatwalks) continue;
    ctx.save();
    ctx.translate(plat.x, plat.y + (laneDeck ? halfDepth : 0));
    if (plat.tilt && Math.abs(plat.tilt) > 0.0005) {
      ctx.rotate(plat.tilt);
    }

    const isDestructible =
      plat.destructible === true ||
      plat.kind === 'breakable_floor' ||
      plat.kind === 'breakable_wall' ||
      plat.kind === 'crumbling';

    if (plat.state === 'broken') {
      if (isDestructible && !isPlatformSwallowedByCollapse(plat, collapseBounds)) {
        drawBrokenPlatformGhost(ctx, plat, theme, time);
      }
      ctx.restore();
      continue;
    }

    const material = resolvePlatformMaterial(plat, theme);
    const damageRatio = computeDamageRatio(plat.state, plat.hp, plat.maxHp);
    const isCracked = plat.state === 'cracked';

    if (isCracked || (isDestructible && damageRatio > 0.35)) {
      const amp = isCracked ? 2.6 : 1.1 * damageRatio;
      ctx.translate(Math.sin(time * 62 + plat.x) * amp, Math.cos(time * 71 + plat.y) * amp * 0.65);
      if (isCracked) {
        ctx.rotate(Math.sin(time * 43 + plat.x * 0.1) * 0.018);
      }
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
          drawBeltPlatformGrounding(ctx, plat, theme, beltPlane);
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

    if (laneDeck) drawBeltCatwalkSurface(ctx, plat, halfDepth, pixelScale, maxSpriteScale);

    // Overlay deep fracture cracks & tumbling spalls on any cracked platform (and damaged destructibles)
    if (plat.kind !== 'crumbling' && (isCracked || (isDestructible && damageRatio > 0.02))) {
      drawFractureCracks(
        ctx,
        plat.w,
        plat.h,
        isCracked ? Math.max(damageRatio, 0.78) : Math.max(damageRatio, 0.25),
        material === 'glass' || material === 'crystal',
      );
      if (isCracked) {
        drawCrackedPlatformSpalls(
          ctx,
          plat.w,
          plat.h,
          time,
          plat.x,
          material === 'wood' ? theme.passthroughDeck : theme.solidBodyStops[0],
        );
      }
      if (
        isDestructible &&
        plat.hp !== undefined &&
        plat.maxHp !== undefined &&
        plat.hp < plat.maxHp
      ) {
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
