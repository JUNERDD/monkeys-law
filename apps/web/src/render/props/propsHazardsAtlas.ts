import { arenaAssets } from '../arenaAssets.js';

export const PROPS_HAZARDS_ATLAS_PATH = '/art/props/props-hazards-atlas.png';
export const PROPS_HAZARDS_ATLAS_CELL_SIZE = 256;

export const PROPS_HAZARDS_CELLS = {
  tesla_coil: [0, 0],
  turret: [1, 0],
  portal: [2, 0],
  sawblade: [3, 0],
  meteor: [0, 1],
  storm_cloud: [1, 1],
  black_hole: [2, 1],
  tornado: [3, 1],
  crate: [0, 2],
  barrel: [1, 2],
  pillar: [2, 2],
  crystal: [3, 2],
  castle_gate: [0, 3],
  catapult: [1, 3],
  treasure_chest: [2, 3],
  brazier: [3, 3],
} as const;

export type PropsHazardsCellName = keyof typeof PROPS_HAZARDS_CELLS;

/**
 * Stamps a single 256x256 cell from `/art/props/props-hazards-atlas.png` centered at `(0, offsetY)`
 * in the current canvas transform. Returns `false` when the atlas is not yet decoded or in
 * headless Vitest so callers fall back seamlessly to hand-inked painterly Canvas shapes.
 */
export function drawPropsHazardCellLocal(
  ctx: CanvasRenderingContext2D,
  cell: PropsHazardsCellName,
  drawWidth: number,
  drawHeight = drawWidth,
  offsetY = 0,
): boolean {
  const atlas = arenaAssets.getPropsHazardsAtlas();
  if (!atlas || typeof ctx.drawImage !== 'function') {
    return false;
  }
  const [col, row] = PROPS_HAZARDS_CELLS[cell];
  ctx.drawImage(
    atlas,
    col * PROPS_HAZARDS_ATLAS_CELL_SIZE,
    row * PROPS_HAZARDS_ATLAS_CELL_SIZE,
    PROPS_HAZARDS_ATLAS_CELL_SIZE,
    PROPS_HAZARDS_ATLAS_CELL_SIZE,
    -drawWidth * 0.5,
    -drawHeight * 0.5 + offsetY,
    drawWidth,
    drawHeight,
  );
  return true;
}

/**
 * Stamps a single props/hazards atlas cell at world `(x, y)` with optional rotation and alpha.
 */
export function drawPropsHazardCell(
  ctx: CanvasRenderingContext2D,
  cell: PropsHazardsCellName,
  x: number,
  y: number,
  drawWidth: number,
  drawHeight = drawWidth,
  rotation = 0,
  alpha?: number,
): boolean {
  const atlas = arenaAssets.getPropsHazardsAtlas();
  if (!atlas || typeof ctx.drawImage !== 'function') {
    return false;
  }
  const [col, row] = PROPS_HAZARDS_CELLS[cell];
  const sx = col * PROPS_HAZARDS_ATLAS_CELL_SIZE;
  const sy = row * PROPS_HAZARDS_ATLAS_CELL_SIZE;
  if (rotation === 0 && alpha === undefined) {
    ctx.drawImage(
      atlas,
      sx,
      sy,
      PROPS_HAZARDS_ATLAS_CELL_SIZE,
      PROPS_HAZARDS_ATLAS_CELL_SIZE,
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
    PROPS_HAZARDS_ATLAS_CELL_SIZE,
    PROPS_HAZARDS_ATLAS_CELL_SIZE,
    -drawWidth * 0.5,
    -drawHeight * 0.5,
    drawWidth,
    drawHeight,
  );
  ctx.restore();
  return true;
}
