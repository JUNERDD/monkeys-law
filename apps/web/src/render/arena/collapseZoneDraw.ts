import { clamp } from '@monkeys-law/shared';
import type { PackedArena, PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  resolveCataclysmPalette,
  resolveHazardHex,
  traceBillowPath,
} from './collapseCataclysmTheme.js';
import type { CataclysmPalette } from './collapseCataclysmTheme.js';
import type { WorldBounds } from './types.js';

function drawCataclysmFrontSide(
  ctx: CanvasRenderingContext2D,
  vertical: boolean,
  outerCoord: number,
  edgeCoord: number,
  start: number,
  end: number,
  inwardSign: 1 | -1,
  time: number,
  progress: number,
  palette: CataclysmPalette,
  hazardHex: string,
): void {
  const backAmp = 24 + progress * 14;
  const foreAmp = 15 + progress * 10;

  // Back billowing cloud/squall bank (deep cel shadow)
  traceBillowPath(
    ctx,
    vertical,
    outerCoord,
    edgeCoord - inwardSign * 6,
    start,
    end,
    inwardSign,
    time * 0.72,
    backAmp,
    88,
    palette.jagged,
    0.9,
  );
  ctx.fillStyle = palette.deepFill;
  ctx.globalAlpha = 0.54 + progress * 0.18;
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.globalAlpha = 0.85;
  ctx.stroke();

  // Mid hazard wash matching stage collapseProfile.hazardHex + rolling foreground cel bank
  traceBillowPath(
    ctx,
    vertical,
    outerCoord,
    edgeCoord - inwardSign * 14,
    start,
    end,
    inwardSign,
    time * 1.05,
    foreAmp,
    66,
    palette.jagged,
    2.4,
  );
  ctx.fillStyle = hazardHex;
  ctx.globalAlpha = 0.34 + progress * 0.16;
  ctx.fill();
  ctx.fillStyle = palette.midFill;
  ctx.globalAlpha = 0.48 + progress * 0.18;
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.4;
  ctx.globalAlpha = 0.92;
  ctx.stroke();

  // Rim highlight puffs tucked inside the foreground front
  ctx.strokeStyle = palette.rimHighlight;
  ctx.lineWidth = 2.0;
  ctx.globalAlpha = 0.52 + progress * 0.22;
  const span = end - start;
  const count = Math.max(2, Math.floor(span / 120));
  const step = span / count;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const mid = start + (i + 0.5) * step;
    const w = Math.sin(mid * 0.025 + time * 3.1 + 2.4) * 5;
    const c = edgeCoord + inwardSign * (foreAmp * 0.35 + w);
    if (vertical) {
      ctx.moveTo(c - inwardSign * 5, mid - 14);
      ctx.quadraticCurveTo(c + inwardSign * 4, mid, c - inwardSign * 5, mid + 14);
    } else {
      ctx.moveTo(mid - 14, c - inwardSign * 5);
      ctx.quadraticCurveTo(mid, c + inwardSign * 4, mid + 14, c - inwardSign * 5);
    }
  }
  ctx.stroke();

  // Deterministic drifting embers / spores / frost shards / ink wisps
  ctx.fillStyle = palette.moteColor;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.86;
  const moteCount = Math.min(8, Math.max(3, Math.floor(span / 160)));
  for (let i = 0; i < moteCount; i++) {
    const seed = i * 47.3 + (vertical ? 11.7 : 29.1);
    const frac = (((seed * 0.017 + time * 0.13) % 1) + 1) % 1;
    const along = start + frac * span;
    const drift = ((seed * 0.31 + time * 26) % 44) - 10;
    const across = edgeCoord + inwardSign * drift;
    const sz = 4.2 + (i % 3) * 1.4;
    const mx = vertical ? across : along;
    const my = vertical ? along : across;
    ctx.beginPath();
    if (palette.jagged) {
      ctx.moveTo(mx, my - sz * 1.3);
      ctx.lineTo(mx + sz * 0.75, my);
      ctx.lineTo(mx, my + sz * 1.3);
      ctx.lineTo(mx - sz * 0.75, my);
    } else {
      ctx.moveTo(mx - sz, my);
      ctx.quadraticCurveTo(mx, my - sz * 1.15, mx + sz, my - sz * 0.25);
      ctx.quadraticCurveTo(mx + sz * 0.2, my + sz * 0.95, mx - sz, my);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * Draws theme-matched multi-layered 2D cel-vector environmental cataclysm fronts rolling
 * inward across the collapsed regions outside `arena.collapseBounds`. Zero per-frame gradients,
 * canvases, or heap allocations; zero geometric circle/ring/dashed-box UI.
 */
export function drawCollapseMiasmaCurtain(
  ctx: CanvasRenderingContext2D,
  arena: PackedArena,
  theme: MapVisualTheme,
  nowMs: number,
  viewport?: WorldBounds,
  reducedMotion = false,
): void {
  const cb = arena.collapseBounds;
  if (!cb) return;
  const bz = arena.blastZone;
  const safeL = clamp(cb.left, bz.left, bz.right);
  const safeR = clamp(cb.right, safeL, bz.right);
  const safeT = clamp(cb.top, bz.top, bz.bottom);
  const safeB = clamp(cb.bottom, safeT, bz.bottom);

  const outerL = viewport ? Math.min(bz.left, viewport.left - 96) : bz.left;
  const outerR = viewport ? Math.max(bz.right, viewport.right + 96) : bz.right;
  const outerT = viewport ? Math.min(bz.top, viewport.top - 96) : bz.top;
  const outerB = viewport ? Math.max(bz.bottom, viewport.bottom + 96) : bz.bottom;

  const hasL = safeL > outerL + 1;
  const hasR = outerR > safeR + 1;
  const hasT = safeT > outerT + 1;
  const hasB = outerB > safeB + 1;
  const progress = clamp(arena.collapseProgress ?? 0, 0, 1);
  if (!hasL && !hasR && !hasT && !hasB && progress <= 0) return;

  const palette = resolveCataclysmPalette(theme.themeStyle);
  const hazardHex = resolveHazardHex(arena);
  const time = reducedMotion ? 0 : nowMs * 0.001;

  const visT = viewport ? clamp(viewport.top - 96, outerT, outerB) : outerT;
  const visB = viewport ? clamp(viewport.bottom + 96, visT, outerB) : outerB;
  const visL = viewport ? clamp(viewport.left - 96, outerL, outerR) : outerL;
  const visR = viewport ? clamp(viewport.right + 96, visL, outerR) : outerR;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (hasL)
    drawCataclysmFrontSide(
      ctx,
      true,
      outerL,
      safeL,
      visT,
      visB,
      1,
      time,
      progress,
      palette,
      hazardHex,
    );
  if (hasR)
    drawCataclysmFrontSide(
      ctx,
      true,
      outerR,
      safeR,
      visT,
      visB,
      -1,
      time,
      progress,
      palette,
      hazardHex,
    );
  if (hasT)
    drawCataclysmFrontSide(
      ctx,
      false,
      outerT,
      safeT,
      visL,
      visR,
      1,
      time,
      progress,
      palette,
      hazardHex,
    );
  if (hasB)
    drawCataclysmFrontSide(
      ctx,
      false,
      outerB,
      safeB,
      visL,
      visR,
      -1,
      time,
      progress,
      palette,
      hazardHex,
    );
  ctx.restore();
}

/**
 * Renders clinging cel-shaded corrosion fumes & drifting cinders/spores on any `ALIVE` fighter
 * caught outside `arena.collapseBounds`.
 */
export function drawFighterCataclysmCorrosion(
  ctx: CanvasRenderingContext2D,
  arena: PackedArena,
  players: readonly PackedPlayer[],
  theme: MapVisualTheme,
  nowMs: number,
  reducedMotion = false,
): void {
  const cb = arena.collapseBounds;
  if (!cb) return;
  const palette = resolveCataclysmPalette(theme.themeStyle);
  const time = reducedMotion ? 0 : nowMs * 0.001;

  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.lifecycle !== 'ALIVE') continue;
    if (p.x >= cb.left && p.x <= cb.right && p.y >= cb.top && p.y <= cb.bottom) continue;
    const r = Math.max(12, p.radius);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let w = 0; w < 3; w++) {
      const phase = (((time * 1.45 + w * 0.34 + i * 0.19) % 1) + 1) % 1;
      const wx = (w - 1) * r * 0.52 + Math.sin(phase * 6.2 + w * 2) * r * 0.18;
      const wy = r * 0.45 - phase * r * 1.75;
      const puff = (5 + (1 - phase) * 5.5) * (r / 22);
      ctx.globalAlpha = (1 - phase) * 0.85;
      ctx.fillStyle = w === 1 ? palette.moteColor : palette.midFill;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(wx - puff, wy);
      ctx.quadraticCurveTo(wx - puff * 0.25, wy - puff * 1.25, wx + puff * 0.9, wy - puff * 0.3);
      ctx.quadraticCurveTo(wx + puff * 0.3, wy + puff * 0.85, wx - puff, wy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawMinimapCollapseBand(
  ctx: CanvasRenderingContext2D,
  vertical: boolean,
  outer: number,
  edge: number,
  start: number,
  end: number,
  sign: 1 | -1,
): void {
  traceBillowPath(ctx, vertical, outer, edge, start, end, sign, 0, 3.2, 11, false, 0);
  ctx.globalAlpha = 0.38;
  ctx.fill();
  ctx.globalAlpha = 0.72;
  ctx.stroke();
}

/**
 * Renders organic cel-tinted miasma shroud bands for collapsed regions on the minimap plaque
 * (no wireframe dashed rectangle).
 */
export function drawMinimapCollapseSafeZone(
  ctx: CanvasRenderingContext2D,
  arena: PackedArena,
  x0: number,
  y0: number,
  mapW: number,
  mapH: number,
  pad: number,
  invBzW: number,
  invBzH: number,
): void {
  const cb = arena.collapseBounds;
  if (!cb) return;
  const bz = arena.blastZone;
  const innerW = mapW - pad * 2;
  const innerH = mapH - pad * 2;
  const sx1 = x0 + pad + clamp((cb.left - bz.left) * invBzW, 0, 1) * innerW;
  const sx2 = x0 + pad + clamp((cb.right - bz.left) * invBzW, 0, 1) * innerW;
  const sy1 = y0 + pad + clamp((cb.top - bz.top) * invBzH, 0, 1) * innerH;
  const sy2 = y0 + pad + clamp((cb.bottom - bz.top) * invBzH, 0, 1) * innerH;
  const clipL = x0 + 3;
  const clipR = x0 + mapW - 3;
  const clipT = y0 + 3;
  const clipB = y0 + mapH - 3;
  const hazardHex = resolveHazardHex(arena);

  ctx.save();
  ctx.fillStyle = hazardHex;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  if (sx1 > clipL + 1) drawMinimapCollapseBand(ctx, true, clipL, sx1, clipT, clipB, 1);
  if (clipR > sx2 + 1) drawMinimapCollapseBand(ctx, true, clipR, sx2, clipT, clipB, -1);
  if (sy1 > clipT + 1) drawMinimapCollapseBand(ctx, false, clipT, sy1, clipL, clipR, 1);
  if (clipB > sy2 + 1) drawMinimapCollapseBand(ctx, false, clipB, sy2, clipL, clipR, -1);
  ctx.restore();
}
