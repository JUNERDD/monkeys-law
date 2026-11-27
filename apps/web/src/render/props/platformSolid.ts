import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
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

function earthHash(seed: number): number {
  const s = Math.sin(seed * 91.7 + 17.3) * 43758.5453;
  return s - Math.floor(s);
}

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

  // 2) Pure 2D side-view flat 2-tone cel platform deck body
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, plat.h, cr);
  ctx.clip();

  if (material === 'earth' || tag === 'island') {
    ctx.fillStyle = theme.solidBodyStops[0];
    ctx.fillRect(-hw, -hh, plat.w, plat.h);
    ctx.fillStyle = theme.solidBodyStops[1];
    ctx.fillRect(-hw, -hh + plat.h * 0.56, plat.w, plat.h * 0.44);
    drawCelInkHatching(
      ctx,
      -hw + 4,
      -hh + plat.h * 0.58,
      plat.w - 8,
      plat.h * 0.4,
      8,
      0.85,
      'rgba(24,20,18,0.22)',
    );

    // Varied organic faceted embedded rock chunks (non-uniform sizes & offsets)
    let x = -hw + 16;
    let idx = 0;
    while (x < hw - 22) {
      const h1 = earthHash(idx * 13 + plat.w);
      const h2 = earthHash(idx * 29 + 7);
      const rw = 16 + h1 * 18;
      const rh = Math.max(7, plat.h * (0.22 + h2 * 0.14));
      const ry = -hh + 13 + h2 * Math.max(3, plat.h * 0.24);

      ctx.fillStyle = h1 > 0.5 ? 'rgba(24, 20, 18, 0.16)' : 'rgba(255, 248, 232, 0.12)';
      ctx.beginPath();
      ctx.moveTo(x + 3, ry);
      ctx.lineTo(x + rw - 4, ry + 1);
      ctx.lineTo(x + rw, ry + rh * 0.65);
      ctx.lineTo(x + rw - 5, ry + rh);
      ctx.lineTo(x + 2, ry + rh - 1);
      ctx.lineTo(x, ry + rh * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(24, 20, 18, 0.5)';
      ctx.lineWidth = 1.45;
      ctx.stroke();

      x += 36 + h1 * 28;
      idx += 1;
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
    ctx.fillStyle = '#8C6A46';
    ctx.fillRect(-hw, -hh, plat.w, plat.h);
    ctx.fillStyle = '#684B2F';
    ctx.fillRect(-hw, -hh + plat.h * 0.56, plat.w, plat.h * 0.44);
    drawCelHighlightRim(ctx, -hw + 4, -hh + 2, plat.w - 8, 3.6, 1.5, '#B28B60');

    // Warm wood grain fibers & knots across timber courses
    drawCelWoodGrain(ctx, -hw + 6, -hh + 4, plat.w - 12, plat.h * 0.46, 2, true);
    drawCelWoodGrain(ctx, -hw + 6, 2, plat.w - 12, plat.h * 0.42, 2, false);

    ctx.strokeStyle = 'rgba(24, 20, 18, 0.58)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.lineTo(hw, 0);
    ctx.stroke();

    // Vertical plank joints with bolted iron straps & rivets
    for (let x = -hw + 38; x < hw - 18; x += 52) {
      ctx.beginPath();
      ctx.moveTo(x, -hh);
      ctx.lineTo(x, hh);
      ctx.stroke();
      drawCelRivetRow(ctx, x - 6, -hh + 7, x + 6, -hh + 7, 2, 1.8, '#64748B');
      drawCelRivetRow(ctx, x - 6, hh - 7, x + 6, hh - 7, 2, 1.8, '#64748B');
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

    // Diamond-plate industrial tread cross-hatching along upper steel deck
    drawCelInkHatching(
      ctx,
      -hw + 4,
      -hh + 6,
      plat.w - 8,
      plat.h * 0.44,
      10,
      0.9,
      'rgba(255,255,255,0.14)',
      1.2,
    );
    drawCelInkHatching(
      ctx,
      -hw + 4,
      -hh + 6,
      plat.w - 8,
      plat.h * 0.44,
      10,
      -0.9,
      'rgba(24,20,18,0.22)',
      1.2,
    );

    if (!omitLivePulse) {
      drawSteelVentPulse(ctx, plat.w, plat.h, theme, time);
    }

    // Bolted steel seam flanges with vertical rivets
    for (let x = -hw + 48; x < hw - 24; x += 56) {
      ctx.fillStyle = 'rgba(24, 20, 18, 0.22)';
      ctx.fillRect(x - 3, -hh + 5, 6, plat.h - 10);
      ctx.strokeStyle = 'rgba(24, 20, 18, 0.58)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, -hh + 4);
      ctx.lineTo(x, hh - 4);
      ctx.stroke();
    }
    const rivetCount = Math.max(3, Math.round(plat.w / 28));
    drawCelRivetRow(ctx, -hw + 14, hh - 6.5, hw - 14, hh - 6.5, rivetCount, 1.9, '#94A3B8');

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
    for (const side of [-1, 1] as const) {
      const cx = side * (hw - 16);
      ctx.beginPath();
      ctx.roundRect(cx - 10, -hh - 6, 20, 8, 2);
      ctx.fill();
      strokeCelContour(ctx, 2.6);
    }
  }

  // 3) Bold 2.8px #181412 master outer ink contour
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, plat.h, cr);
  strokeCelContour(ctx, 2.8);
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
