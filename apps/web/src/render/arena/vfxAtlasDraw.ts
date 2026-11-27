import { arenaAssets } from '../arenaAssets.js';

export const VFX_ATLAS_PATH = '/art/vfx/vfx-atlas.png';
export const VFX_ATLAS_CELL_SIZE = 128;

export const VFX_ATLAS_CELLS = {
  fireball: [0, 0],
  impactStar: [1, 0],
  angelSoul: [2, 0],
  skullSmoke: [3, 0],
  slashSmear: [0, 1],
  shockwaveRing: [1, 1],
  shatterChunk: [2, 1],
  scorchCrater: [3, 1],
  drumstick: [0, 2],
  redPotion: [1, 2],
  goldCoin: [2, 2],
  titanTonic: [3, 2],
  chestClosed: [0, 3],
  chestOpen: [1, 3],
  warBoar: [2, 3],
  monkeyPaw: [3, 3],
} as const;

export type VfxAtlasCellName = keyof typeof VFX_ATLAS_CELLS;

/**
 * Stamps a single 128x128 cell from `/art/vfx/vfx-atlas.png` centered at `(0, 0)`
 * in the current canvas transform. Returns `false` when the atlas is not yet decoded
 * or in headless Vitest so callers can fall back seamlessly to procedural Canvas shapes.
 */
export function drawVfxAtlasCellLocal(
  ctx: CanvasRenderingContext2D,
  cell: VfxAtlasCellName,
  drawWidth: number,
  drawHeight = drawWidth,
): boolean {
  const atlas = arenaAssets.getVfxAtlas();
  if (!atlas || typeof ctx.drawImage !== 'function') {
    return false;
  }
  const [col, row] = VFX_ATLAS_CELLS[cell];
  ctx.drawImage(
    atlas,
    col * VFX_ATLAS_CELL_SIZE,
    row * VFX_ATLAS_CELL_SIZE,
    VFX_ATLAS_CELL_SIZE,
    VFX_ATLAS_CELL_SIZE,
    -drawWidth * 0.5,
    -drawHeight * 0.5,
    drawWidth,
    drawHeight,
  );
  return true;
}

/**
 * Stamps a single VFX atlas cell at world `(x, y)` with optional rotation and alpha.
 */
export function drawVfxAtlasCell(
  ctx: CanvasRenderingContext2D,
  cell: VfxAtlasCellName,
  x: number,
  y: number,
  drawWidth: number,
  drawHeight = drawWidth,
  rotation = 0,
  alpha?: number,
): boolean {
  const atlas = arenaAssets.getVfxAtlas();
  if (!atlas || typeof ctx.drawImage !== 'function') {
    return false;
  }
  const [col, row] = VFX_ATLAS_CELLS[cell];
  const sx = col * VFX_ATLAS_CELL_SIZE;
  const sy = row * VFX_ATLAS_CELL_SIZE;
  if (rotation === 0 && alpha === undefined) {
    ctx.drawImage(
      atlas,
      sx,
      sy,
      VFX_ATLAS_CELL_SIZE,
      VFX_ATLAS_CELL_SIZE,
      x - drawWidth * 0.5,
      y - drawHeight * 0.5,
      drawWidth,
      drawHeight,
    );
    return true;
  }
  ctx.save();
  if (alpha !== undefined) {
    ctx.globalAlpha *= alpha;
  }
  ctx.translate(x, y);
  if (rotation !== 0) {
    ctx.rotate(rotation);
  }
  ctx.drawImage(
    atlas,
    sx,
    sy,
    VFX_ATLAS_CELL_SIZE,
    VFX_ATLAS_CELL_SIZE,
    -drawWidth * 0.5,
    -drawHeight * 0.5,
    drawWidth,
    drawHeight,
  );
  ctx.restore();
  return true;
}
