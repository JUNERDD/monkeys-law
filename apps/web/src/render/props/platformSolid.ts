import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { drawOrganicMossyOverhang, drawOrganicStoneMasonryBody } from './platformLedgeTile.js';
import { drawOrCacheStaticPlatformSprite } from './platformSpriteCache.js';
import {
  drawFloatingIslandUnderside,
  drawFloatingIslandVines,
  drawNeonGlassCornerLeds,
  drawNeonGlassFill,
  drawSteelGirderUnderside,
  drawSteelVentPulse,
  drawStoneFortressUnderside,
  drawWoodTrussUnderside,
} from './platformUndersides.js';

function drawStaticSolidBody(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  time: number,
  forSpriteCache = false,
  omitLivePulse = false,
): void {
  const hw = plat.w * 0.5;
  const hh = plat.h * 0.5;
  const cr = Math.min(10, hh * 0.55);
  const tag = plat.styleTag;

  // 1) Pure 2D side-view chunky cliff / truss underside (cached in OffscreenCanvas!)
  if (material === 'earth' || tag === 'island') {
    drawFloatingIslandUnderside(ctx, plat.w, plat.h, theme, time, !forSpriteCache);
  } else if (material === 'wood' || tag === 'bridge' || tag === 'balcony') {
    drawWoodTrussUnderside(ctx, plat.w, plat.h);
  } else if (material === 'steel' || tag === 'catwalk') {
    drawSteelGirderUnderside(ctx, plat.w, plat.h, theme);
  } else if (material === 'glass' || material === 'crystal' || tag === 'billboard') {
    drawStoneFortressUnderside(ctx, plat.w, plat.h, theme, 'vault');
  } else {
    drawStoneFortressUnderside(ctx, plat.w, plat.h, theme, tag);
  }

  // 2) Pure 2D side-view flat 2-tone cel platform deck body (ZERO raster ledge-*.png!)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, plat.h, cr);
  ctx.clip();

  if (material === 'earth' || tag === 'island') {
    ctx.fillStyle = theme.solidBodyStops[0];
    ctx.fillRect(-hw, -hh, plat.w, plat.h);
    ctx.fillStyle = theme.solidBodyStops[1];
    ctx.fillRect(-hw, -hh + plat.h * 0.56, plat.w, plat.h * 0.44);

    // Flat cel embedded rock chunks
    ctx.fillStyle = 'rgba(24, 20, 18, 0.14)';
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.45)';
    ctx.lineWidth = 1.5;
    for (let x = -hw + 20; x < hw - 24; x += 56) {
      ctx.beginPath();
      ctx.roundRect(x, -hh + 15, 24, Math.max(8, plat.h * 0.26), 5);
      ctx.fill();
      ctx.stroke();
    }

    const turfH = Math.min(15, Math.max(10, plat.h * 0.36));
    drawOrganicMossyOverhang(
      ctx,
      hw,
      hh,
      plat.w,
      turfH,
      theme.solidTopRim,
      theme.solidTopHighlight,
    );
  } else if (material === 'wood') {
    const isCanopy = theme.themeStyle === 'canopy';
    ctx.fillStyle = '#8A6845';
    ctx.fillRect(-hw, -hh, plat.w, plat.h);
    ctx.fillStyle = '#684B2F';
    ctx.fillRect(-hw, -hh + plat.h * 0.56, plat.w, plat.h * 0.44);
    ctx.fillStyle = '#A68158';
    ctx.fillRect(-hw + 4, -hh + 2, plat.w - 8, 4);

    ctx.strokeStyle = 'rgba(24, 20, 18, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.lineTo(hw, 0);
    ctx.stroke();
    for (let x = -hw + 38; x < hw - 18; x += 50) {
      ctx.beginPath();
      ctx.moveTo(x, -hh);
      ctx.lineTo(x, hh);
      ctx.stroke();
      ctx.fillStyle = '#3E414A';
      ctx.beginPath();
      ctx.arc(x - 6, -hh + 8, 2.2, 0, Math.PI * 2);
      ctx.arc(x + 6, hh - 8, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isCanopy) {
      const mossH = Math.min(12, Math.max(7, plat.h * 0.3));
      drawOrganicMossyOverhang(
        ctx,
        hw,
        hh,
        plat.w,
        mossH,
        theme.solidTopRim,
        theme.solidTopHighlight,
      );
    }
  } else if (material === 'steel') {
    const isDarkIron = theme.themeStyle === 'foundry' || theme.themeStyle === 'arcade';
    ctx.fillStyle = isDarkIron ? '#585C66' : '#6A707A';
    ctx.fillRect(-hw, -hh, plat.w, plat.h);
    ctx.fillStyle = isDarkIron ? '#3E414A' : '#4D525C';
    ctx.fillRect(-hw, -hh + plat.h * 0.55, plat.w, plat.h * 0.45);

    if (!omitLivePulse) {
      drawSteelVentPulse(ctx, plat.w, plat.h, theme, time);
    }

    ctx.strokeStyle = 'rgba(24, 20, 18, 0.55)';
    ctx.lineWidth = 1.5;
    for (let x = -hw + 48; x < hw - 24; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, -hh + 4);
      ctx.lineTo(x, hh - 4);
      ctx.stroke();
    }
    ctx.fillStyle = '#8F96A3';
    for (let x = -hw + 14; x < hw - 10; x += 28) {
      ctx.beginPath();
      ctx.arc(x, hh - 7, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = theme.solidTopRim;
    ctx.fillRect(-hw + 3, -hh, plat.w - 6, 5.5);
    ctx.fillStyle = theme.solidTopHighlight;
    ctx.fillRect(-hw + 5, -hh + 1.5, plat.w - 10, 2.2);
  } else if (material === 'glass' || material === 'crystal') {
    drawNeonGlassFill(ctx, plat.w, plat.h, material === 'crystal', theme, time, !omitLivePulse);
  } else {
    drawOrganicStoneMasonryBody(ctx, hw, hh, plat.w, plat.h, theme);
  }
  ctx.restore();

  if (tag === 'tower' && material === 'stone' && plat.w >= 120) {
    ctx.fillStyle = theme.solidBodyStops[0];
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    for (const side of [-1, 1] as const) {
      const cx = side * (hw - 16);
      ctx.beginPath();
      ctx.roundRect(cx - 10, -hh - 6, 20, 8, 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // 3) Bold 2.8px #181412 master outer ink contour (ZERO yellow corner dots!)
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, plat.h, cr);
  ctx.stroke();
}

export function drawSolidArchitecturalPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  time: number,
  pixelScale?: number,
  maxSpriteScale?: number,
  enableLiveOverlays = true,
): void {
  const hasPulseOverlay = material === 'steel' || material === 'glass' || material === 'crystal';
  const omitCachedPulse = enableLiveOverlays && hasPulseOverlay;
  const drewCached = drawOrCacheStaticPlatformSprite(
    ctx,
    plat,
    material,
    theme,
    (targetCtx) => {
      drawStaticSolidBody(targetCtx, plat, material, theme, 0, true, omitCachedPulse);
    },
    pixelScale,
    {
      maxScale: maxSpriteScale,
      allowAnimatedStyleTag: true,
      ...(hasPulseOverlay && !enableLiveOverlays ? { cacheVariant: 'static' } : {}),
    },
  );
  if (drewCached) {
    if (material === 'earth' || plat.styleTag === 'island') {
      drawFloatingIslandVines(ctx, plat.w, plat.h, time);
    } else if (enableLiveOverlays && material === 'steel') {
      drawSteelVentPulse(ctx, plat.w, plat.h, theme, time);
    } else if (enableLiveOverlays && (material === 'glass' || material === 'crystal')) {
      drawNeonGlassCornerLeds(ctx, plat.w, plat.h, material === 'crystal', theme, time);
    }
  } else {
    drawStaticSolidBody(ctx, plat, material, theme, time, false, false);
  }
}
