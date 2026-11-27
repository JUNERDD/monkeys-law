import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';

function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Legacy raster ledge-tile hook kept as a no-op so stages never mix raster
 * bitmaps with pure 2D side-view hand-inked vector-cel platforms.
 */
export function drawTiledLedgeTexture(
  _ctx: CanvasRenderingContext2D,
  _plat: PackedPlatform,
  _material: PlatformMaterial,
  _theme: MapVisualTheme,
  _isPassthrough: boolean,
): boolean {
  return false;
}

/**
 * Draws a chunky 2D side-view hand-inked overhanging cel grass / snow / moss lip
 * with crisp underside drop-shadow band, layered sunlit beads, and bold `#181412` contour.
 */
export function drawOrganicMossyOverhang(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  w: number,
  turfH: number,
  rimColor: string,
  highlightColor: string,
): void {
  const step = Math.max(20, Math.min(32, w / Math.max(3, Math.round(w / 26))));

  // Crisp cast drop-shadow lip beneath scalloped overhang
  ctx.fillStyle = 'rgba(24, 20, 18, 0.28)';
  ctx.beginPath();
  ctx.moveTo(-hw, -hh + turfH * 0.56);
  for (let x = -hw; x <= hw; x += step) {
    const seed = Math.round(x + hw);
    const droop = turfH * (0.72 + hash01(seed * 0.19) * 0.58) + 4.5;
    const nextX = Math.min(hw, x + step);
    ctx.quadraticCurveTo((x + nextX) * 0.5, -hh + droop + 4, nextX, -hh + turfH * 0.68);
  }
  ctx.lineTo(hw, -hh + turfH * 0.3);
  ctx.lineTo(-hw, -hh + turfH * 0.3);
  ctx.closePath();
  ctx.fill();

  // Main scalloped turf/snow mass
  ctx.fillStyle = rimColor;
  ctx.beginPath();
  ctx.moveTo(-hw - 2, -hh - 1);
  ctx.lineTo(hw + 2, -hh - 1);
  ctx.lineTo(hw + 2, -hh + turfH * 0.65);
  for (let x = hw; x >= -hw; x -= step) {
    const seed = Math.round(x + hw);
    const droop = turfH * (0.68 + hash01(seed * 0.19) * 0.58);
    const midX = Math.max(-hw, x - step * 0.5);
    ctx.quadraticCurveTo(midX, -hh + droop + 4, Math.max(-hw, x - step), -hh + turfH * 0.62);
  }
  ctx.closePath();
  ctx.fill();

  // Lower cel shadow fold on overhang lobes
  ctx.fillStyle = 'rgba(24, 20, 18, 0.22)';
  ctx.beginPath();
  ctx.moveTo(-hw, -hh + turfH * 0.54);
  for (let x = -hw; x <= hw; x += step) {
    const seed = Math.round(x + hw);
    const droop = turfH * (0.66 + hash01(seed * 0.19) * 0.54);
    const nextX = Math.min(hw, x + step);
    ctx.quadraticCurveTo((x + nextX) * 0.5, -hh + droop + 3.5, nextX, -hh + turfH * 0.54);
  }
  ctx.lineTo(hw, -hh + turfH * 0.34);
  ctx.lineTo(-hw, -hh + turfH * 0.34);
  ctx.closePath();
  ctx.fill();

  // Sunlit top beads + crisp leaf/snow highlight flecks
  ctx.fillStyle = highlightColor;
  for (let x = -hw + 7; x < hw - 12; x += step * 0.9) {
    const bw = 10 + hash01(x * 0.31) * 11;
    ctx.beginPath();
    ctx.roundRect(x, -hh + 1.5, Math.min(bw, hw - x - 4), 3.4, 2);
    ctx.fill();
  }

  // Bold warm-ink scalloped lower edge contour
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let x = -hw; x < hw - 2; x += step) {
    const nextX = Math.min(hw, x + step);
    const seed = Math.round(nextX + hw);
    const droop = turfH * (0.68 + hash01(seed * 0.19) * 0.58);
    ctx.moveTo(x, -hh + turfH * 0.62);
    ctx.quadraticCurveTo((x + nextX) * 0.5, -hh + droop + 4, nextX, -hh + turfH * 0.62);
  }
  ctx.stroke();
}

/**
 * Draws chunky 2D side-view hand-inked chipped beveled stone masonry with recessed mortar
 * seams, chipped block corner notches, diagonal shadow ink cross-hatching, and mossy overhang.
 */
export function drawOrganicStoneMasonryBody(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  w: number,
  h: number,
  theme: MapVisualTheme,
): void {
  ctx.fillStyle = theme.solidBodyStops[0];
  ctx.fillRect(-hw, -hh, w, h);

  // Stepped irregular lower cel shadow plane
  const shadowY = -hh + h * 0.56;
  ctx.fillStyle = theme.solidBodyStops[1];
  ctx.beginPath();
  ctx.moveTo(-hw, shadowY);
  const segW = Math.max(42, w / Math.max(3, Math.round(w / 58)));
  for (let x = -hw; x <= hw; x += segW) {
    const jag = (hash01((x + 400) * 0.21) - 0.5) * 6;
    ctx.lineTo(x, shadowY + jag);
  }
  ctx.lineTo(hw, hh);
  ctx.lineTo(-hw, hh);
  ctx.closePath();
  ctx.fill();

  // Diagonal warm-ink cross-hatching along the lower shadow masonry band
  drawCelInkHatching(
    ctx,
    -hw + 4,
    shadowY + 2,
    w - 8,
    hh - shadowY - 3,
    7.5,
    0.85,
    'rgba(24,20,18,0.22)',
  );

  // Staggered chipped & beveled stone masonry courses
  const baseBlockW = Math.max(40, w / Math.max(3, Math.round(w / 56)));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let row = 0; row < 2; row++) {
    const ry = row === 0 ? -hh + 10 : shadowY + 2;
    const rh = Math.max(7, (row === 0 ? shadowY - ry : hh - ry) - 2);
    const stagger = row === 1 ? baseBlockW * 0.46 : 0;
    let x = -hw - stagger;
    let col = 0;
    while (x < hw) {
      const seed = row * 53 + col * 19 + Math.round(w * 0.1);
      const jitterW = baseBlockW * (0.82 + hash01(seed * 0.37) * 0.36);
      const bx = x + 2.5;
      const bw = Math.max(18, jitterW - 5);
      const tone = hash01(seed * 0.67);

      if (tone > 0.6) {
        ctx.fillStyle = 'rgba(255, 248, 232, 0.15)';
        ctx.beginPath();
        ctx.roundRect(bx, ry, bw, rh, 3.5);
        ctx.fill();
      } else if (tone < 0.35) {
        ctx.fillStyle = 'rgba(24, 20, 18, 0.14)';
        ctx.beginPath();
        ctx.roundRect(bx, ry, bw, rh, 3.5);
        ctx.fill();
      }

      // Top block bevel highlight + recessed mortar joint seam
      if (row === 0 && rh >= 8) {
        drawCelHighlightRim(
          ctx,
          bx + 2,
          ry + 1,
          Math.max(4, bw - 8),
          1.8,
          1,
          'rgba(255,250,235,0.22)',
        );
      }

      // Recessed dark mortar vertical seam with chipped corner notch
      ctx.strokeStyle = 'rgba(24, 20, 18, 0.56)';
      ctx.lineWidth = 1.6;
      const seamX = bx + bw;
      ctx.beginPath();
      ctx.moveTo(seamX, ry + 1);
      ctx.lineTo(seamX - 2, ry + rh - 1);
      ctx.stroke();

      if (hash01(seed * 1.13) > 0.66 && rh >= 8) {
        ctx.fillStyle = 'rgba(24, 20, 18, 0.55)';
        ctx.beginPath();
        ctx.moveTo(seamX - 3.5, ry);
        ctx.lineTo(seamX + 2.5, ry);
        ctx.lineTo(seamX - 0.5, ry + 4.5);
        ctx.closePath();
        ctx.fill();
      }

      x += jitterW;
      col += 1;
    }
  }

  // Mortar horizontal course crease
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-hw + 3, shadowY);
  for (let x = -hw + segW; x < hw - 3; x += segW) {
    ctx.lineTo(x, shadowY + (hash01((x + 400) * 0.21) - 0.5) * 6);
  }
  ctx.lineTo(hw - 3, shadowY);
  ctx.stroke();

  const rimH = Math.min(14, Math.max(9, h * 0.34));
  drawOrganicMossyOverhang(ctx, hw, hh, w, rimH, theme.solidTopRim, theme.solidTopHighlight);
}

export function drawNeonGlassCornerLeds(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isCrystal: boolean,
  theme: MapVisualTheme,
  time: number,
): void {
  if (h < 22) return;
  const hw = w * 0.5;
  const hh = h * 0.5;
  const secondary =
    theme.themeStyle === 'glacier'
      ? '#6FA3BD'
      : theme.themeStyle === 'astral'
        ? '#9B7DC4'
        : isCrystal
          ? '#5BA1B5'
          : '#8D6DB5';
  const bright = 0.65 + Math.sin(time * 7) * 0.35 > 0.75;
  ctx.fillStyle = bright ? '#FFFFFF' : secondary;
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      const lx = sx * Math.max(2, hw - 9);
      const ly = sy * Math.max(2, hh - 6);
      ctx.beginPath();
      ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 1.4);
    }
  }
}

export function drawNeonGlassFill(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isCrystal: boolean,
  theme: MapVisualTheme,
  time: number,
  includeLeds = true,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const s = theme.themeStyle;
  ctx.fillStyle =
    s === 'glacier'
      ? '#C7E2EE'
      : s === 'astral'
        ? '#CFC2E6'
        : s === 'abyss'
          ? '#8BC4BF'
          : isCrystal
            ? '#93CFE0'
            : '#9EB3D9';
  ctx.fillRect(-hw, -hh, w, h);

  ctx.fillStyle =
    s === 'glacier'
      ? '#8CB4C9'
      : s === 'astral'
        ? '#9682BA'
        : s === 'abyss'
          ? '#558F8E'
          : isCrystal
            ? '#599BB0'
            : '#6D7AA6';
  ctx.fillRect(-hw, -hh + h * 0.52, w, h * 0.48);

  // Multi-facet crystalline refraction stripes (primary + crisp narrow secondary prism bands)
  const glareStep = Math.max(44, w * 0.24);
  for (let x = -hw - 12; x < hw + 12; x += glareStep) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.beginPath();
    ctx.moveTo(x, -hh);
    ctx.lineTo(x + 13, -hh);
    ctx.lineTo(x - 4, hh);
    ctx.lineTo(x - 17, hh);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.beginPath();
    ctx.moveTo(x + 17, -hh);
    ctx.lineTo(x + 21, -hh);
    ctx.lineTo(x + 4, hh);
    ctx.lineTo(x, hh);
    ctx.closePath();
    ctx.fill();

    if (isCrystal) {
      // Faceted chevron ridge crease inside crystal decks
      ctx.strokeStyle = 'rgba(24, 20, 18, 0.28)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x + 6, -hh + 2);
      ctx.lineTo(x + 14, 0);
      ctx.lineTo(x + 2, hh - 2);
      ctx.stroke();
    }
  }

  // Top luminous crystal edge rim + inner bevel frame
  drawCelHighlightRim(ctx, -hw + 3, -hh + 1.5, w - 6, 3, 1.5, 'rgba(255, 255, 255, 0.65)');
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.48)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-hw + 3, -hh + 3, Math.max(2, w - 6), Math.max(2, h - 6));
  if (includeLeds) drawNeonGlassCornerLeds(ctx, w, h, isCrystal, theme, time);
}
