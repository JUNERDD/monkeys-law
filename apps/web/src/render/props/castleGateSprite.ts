import { BELT_MELEE_Z_TOLERANCE, PROP_STATS, type PackedProp } from '@monkeys-law/shared';
import { resolveBeltBiome } from '../arena/beltBiomePalettes.js';
import {
  paintCastleGateApproach,
  paintCastleGateLeaves,
  paintCastleGateMasonry,
  paintCastleGateNearPier,
  paintCastleGateSplinters,
} from './castleGateDraw.js';
import { paintCastleGateFrontWall } from './castleGateReturn.js';
import { drawOrCachePropSprite, quantizePropDamageBucket } from './propSpriteCache.js';

export type GatePart =
  | 'approach'
  | 'closed_approach'
  | 'masonry'
  | 'leaves'
  | 'splinters'
  | 'near'
  | 'front_wall'
  | 'whole';
export type GateSize = Pick<PackedProp, 'kind' | 'w' | 'h'>;
export const CASTLE_GATE_SIDE_REACH = 2.74;
export const AUTHORED_GATE_SIZE: GateSize = {
  kind: 'castle_gate',
  w: PROP_STATS.castle_gate.w,
  h: PROP_STATS.castle_gate.h,
};

// Padding is measured from the packed leaf bounds. Keep the mostly empty lane out of small surfaces.
const padding = {
  approach: { x: CASTLE_GATE_SIDE_REACH - 0.5, above: 0, below: 0.23 },
  closed_approach: { x: CASTLE_GATE_SIDE_REACH - 0.5, above: 0, below: 0.23 },
  masonry: { x: 0.61, above: 0.25, below: 0.03 },
  leaves: { x: 0.02, above: 0.01, below: 0.01 },
  splinters: { x: 0.59, above: 0, below: 0.06 },
  near: { x: 0.67, above: 0.01, below: 0 },
  front_wall: { x: 0.75, above: 0, below: 0 },
  whole: { x: CASTLE_GATE_SIDE_REACH - 0.5, above: 0.25, below: 0 },
} as const;

const bake = {
  part: 'whole' as GatePart,
  size: AUTHORED_GATE_SIZE,
  biome: 'keep',
  rearDepth: 0,
};
const cacheSpec = {
  themeId: 'keep',
  variant: 'whole',
  damageBucket: 0 as 0 | 1 | 2,
  maxScale: undefined as number | undefined,
  padX: 0,
  padTop: 0,
  padBottom: 0,
};
const depthVariants = {
  approach: new Map<number, string>(),
  closed_approach: new Map<number, string>(),
  front_wall: new Map<number, string>(),
};

function paint(target: CanvasRenderingContext2D): void {
  const {
    part,
    size: { w, h },
    biome,
    rearDepth,
  } = bake;
  target.save();
  target.translate(0, h * 0.5);
  if (part === 'whole' || part === 'approach' || part === 'closed_approach') {
    paintCastleGateApproach(target, w, h, biome, rearDepth, part === 'closed_approach');
  }
  if (part === 'whole' || part === 'masonry') paintCastleGateMasonry(target, w, h, biome);
  if (part === 'whole' || part === 'leaves')
    paintCastleGateLeaves(target, w, h, cacheSpec.damageBucket);
  if (part === 'splinters') paintCastleGateSplinters(target, w, h);
  if (part === 'whole' || part === 'near') paintCastleGateNearPier(target, w, h, biome);
  if (part === 'front_wall') {
    target.scale(w / PROP_STATS.castle_gate.w, h / PROP_STATS.castle_gate.h);
    paintCastleGateFrontWall(
      target,
      resolveBeltBiome('keep', biome),
      (rearDepth * PROP_STATS.castle_gate.h) / h,
    );
  }
  target.restore();
}

/** Called at the packed prop center. One cached surface per independently occluded plane. */
export function drawCastleGatePart(
  ctx: CanvasRenderingContext2D,
  part: GatePart,
  size: GateSize,
  biome: string,
  rearDepth: number,
  damage: 0 | 1 | 2,
  maxScale?: number,
): void {
  bake.part = part;
  bake.size = size;
  bake.biome = biome;
  bake.rearDepth = rearDepth;
  cacheSpec.themeId = biome;
  const isApproach = part === 'approach' || part === 'closed_approach';
  if (isApproach || part === 'front_wall') {
    const variants = depthVariants[part];
    let variant = variants.get(rearDepth);
    if (variant === undefined) {
      variant = `${part}@${rearDepth}`;
      variants.set(rearDepth, variant);
    }
    cacheSpec.variant = variant;
  } else cacheSpec.variant = part;
  cacheSpec.damageBucket = damage;
  cacheSpec.maxScale = maxScale;
  const box = padding[part];
  cacheSpec.padX = Math.ceil(size.w * box.x) + 3;
  cacheSpec.padTop =
    Math.ceil(
      Math.max(size.h * box.above, isApproach || part === 'whole' ? -rearDepth - size.h * 0.5 : 0),
    ) + 3;
  cacheSpec.padBottom =
    part === 'front_wall'
      ? Math.ceil(rearDepth + 19)
      : Math.max(
          Math.ceil(size.h * box.below),
          part === 'near' || part === 'whole' || isApproach ? BELT_MELEE_Z_TOLERANCE + 4 : 0,
        ) + 3;
  if (!drawOrCachePropSprite(ctx, size, cacheSpec, paint)) paint(ctx);
}

export function drawCastleGateProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  maxScale?: number,
  biome = 'keep',
): void {
  drawCastleGatePart(
    ctx,
    'whole',
    prop,
    biome,
    -BELT_MELEE_Z_TOLERANCE,
    quantizePropDamageBucket(prop, damageRatio),
    maxScale,
  );
}
