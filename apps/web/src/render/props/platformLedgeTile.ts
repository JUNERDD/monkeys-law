import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';

function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Legacy raster ledge-tile hook kept as a no-op so Wave-7 stages never mix blurry/3D raster
 * `ledge-*.png` bitmaps with pure 2D side-view hand-inked vector-cel platforms.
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
 * Draws a chunky 2D side-view hand-inked overhanging cel grass / snow / trim lip
 * with 2-tone matte cel fills, sunlit top beads, and bold `#181412` scalloped contour.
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
  const step = Math.max(22, Math.min(34, w / Math.max(3, Math.round(w / 28))));

  ctx.fillStyle = rimColor;
  ctx.beginPath();
  ctx.moveTo(-hw - 2, -hh - 1);
  ctx.lineTo(hw + 2, -hh - 1);
  ctx.lineTo(hw + 2, -hh + turfH * 0.65);
  for (let x = hw; x >= -hw; x -= step) {
    const seed = Math.round(x + hw);
    const droop = turfH * (0.68 + hash01(seed * 0.19) * 0.56);
    const midX = Math.max(-hw, x - step * 0.5);
    ctx.quadraticCurveTo(midX, -hh + droop + 4, Math.max(-hw, x - step), -hh + turfH * 0.62);
  }
  ctx.closePath();
  ctx.fill();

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

  ctx.fillStyle = highlightColor;
  for (let x = -hw + 8; x < hw - 14; x += step * 0.95) {
    const bw = 11 + hash01(x * 0.31) * 10;
    ctx.beginPath();
    ctx.roundRect(x, -hh + 1.5, Math.min(bw, hw - x - 4), 3.4, 2);
    ctx.fill();
  }

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let x = -hw; x < hw - 2; x += step) {
    const nextX = Math.min(hw, x + step);
    const seed = Math.round(nextX + hw);
    const droop = turfH * (0.68 + hash01(seed * 0.19) * 0.56);
    ctx.moveTo(x, -hh + turfH * 0.62);
    ctx.quadraticCurveTo((x + nextX) * 0.5, -hh + droop + 4, nextX, -hh + turfH * 0.62);
  }
  ctx.stroke();
}

/**
 * Draws a chunky 2D side-view hand-inked faceted sandstone / stone cliff body
 * with flat 2-tone cel blocks, crisp `1.5px #181412` rock seams, and overhanging turf lip.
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

  const shadowY = -hh + h * 0.58;
  ctx.fillStyle = theme.solidBodyStops[1];
  ctx.beginPath();
  ctx.moveTo(-hw, shadowY);
  const segW = Math.max(44, w / Math.max(3, Math.round(w / 64)));
  for (let x = -hw; x <= hw; x += segW) {
    const jag = (hash01((x + 400) * 0.21) - 0.5) * 6;
    ctx.lineTo(x, shadowY + jag);
  }
  ctx.lineTo(hw, hh);
  ctx.lineTo(-hw, hh);
  ctx.closePath();
  ctx.fill();

  const blockW = Math.max(46, w / Math.max(3, Math.round(w / 62)));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let row = 0; row < 2; row++) {
    const ry = row === 0 ? -hh + 10 : shadowY + 2;
    const rh = Math.max(8, (row === 0 ? shadowY - ry : hh - ry) - 2);
    const stagger = row === 1 ? blockW * 0.45 : 0;
    for (let x = -hw - stagger; x < hw; x += blockW) {
      const seed = row * 37 + Math.round(x + 500);
      const tone = hash01(seed * 0.67);
      const bx = x + 3;
      const bw = Math.max(20, blockW - 6);
      if (tone > 0.62) {
        ctx.fillStyle = 'rgba(255, 248, 232, 0.14)';
        ctx.beginPath();
        ctx.roundRect(bx, ry, bw, rh, 4);
        ctx.fill();
      } else if (tone < 0.34) {
        ctx.fillStyle = 'rgba(24, 20, 18, 0.12)';
        ctx.beginPath();
        ctx.roundRect(bx, ry, bw, rh, 4);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(24, 20, 18, 0.52)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx + bw, ry + 1);
      ctx.lineTo(bx + bw - 2, ry + rh - 1);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = 'rgba(24, 20, 18, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-hw + 4, shadowY);
  for (let x = -hw + segW; x < hw - 4; x += segW) {
    ctx.lineTo(x, shadowY + (hash01((x + 400) * 0.21) - 0.5) * 6);
  }
  ctx.lineTo(hw - 4, shadowY);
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
  ctx.fillStyle = 0.65 + Math.sin(time * 7) * 0.35 > 0.75 ? '#FFFFFF' : secondary;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      ctx.beginPath();
      ctx.arc(sx * Math.max(2, hw - 9), sy * Math.max(2, hh - 6), 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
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

  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  const glareStep = Math.max(46, w * 0.25);
  for (let x = -hw - 10; x < hw + 10; x += glareStep) {
    ctx.beginPath();
    ctx.moveTo(x, -hh);
    ctx.lineTo(x + 13, -hh);
    ctx.lineTo(x - 4, hh);
    ctx.lineTo(x - 17, hh);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-hw + 3, -hh + 3, Math.max(2, w - 6), Math.max(2, h - 6));
  if (includeLeds) drawNeonGlassCornerLeds(ctx, w, h, isCrystal, theme, time);
}
