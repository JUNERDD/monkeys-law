import { CEL_DUST_LIGHT, CEL_DUST_TAN } from '../mascot/celArtStyle.js';
import {
  bakeAsymSpark,
  bakeAtlasCell,
  bakeDebris,
  bakeDustCloud,
  bakePrimaryAtlasRows,
  drawAtlasPoly,
} from './particleAtlasBakers.js';
import type { AtlasCtx2d } from './particleAtlasBakers.js';
import {
  bakeConfettiRibbon,
  bakeHeart,
  bakeMiniLoot,
  bakePetal,
  bakeShockArc,
  bakeSoulBody,
  bakeSoulWing,
} from './particleAtlasBakersShapes.js';
import type { ParticleAtlasRegion, ParticleAtlasSpriteId } from './particleSpriteAtlas.js';

const HEAL_CROSS_XY = [
  -0.28, -0.96, 0.28, -0.96, 0.28, -0.28, 0.96, -0.28, 0.96, 0.28, 0.28, 0.28, 0.28, 0.96, -0.28,
  0.96, -0.28, 0.28, -0.96, 0.28, -0.96, -0.28, -0.28, -0.28,
];
const CHEV_OUTER_XY = [0, -1.04, 0.94, 0.22, 0.44, 0.44, 0, -0.2, -0.44, 0.44, -0.94, 0.22];
const CHEV_INNER_XY = [0, -0.72, 0.44, -0.02, 0, -0.34, -0.44, -0.02];
const DIAMOND_OUTER_XY = [
  0, -1.38, 0.48, -0.22, 0.94, 0, 0.48, 0.22, 0, 1.38, -0.48, 0.22, -0.94, 0, -0.48, -0.22,
];
const DIAMOND_INNER_XY = [0, -0.78, 0.26, 0, 0, 0.78, -0.26, 0];
const BOLT_OUTER_XY = [
  -1.18, -0.28, -0.18, -0.52, -0.34, -0.02, 0.42, -0.22, 1.24, 0.28, 0.18, 0.5, 0.34, 0.04, -0.44,
  0.24,
];
const BOLT_INNER_XY = [-0.88, -0.16, -0.12, -0.3, -0.22, 0.04, 0.88, 0.16, 0.12, 0.28, 0.22, -0.04];
const CROSS_OUTER_XY = [
  -1.24, -1.04, 0, -0.2, 1.24, -1.04, 0.2, 0, 1.24, 1.04, 0, 0.2, -1.24, 1.04, -0.2, 0,
];
const CROSS_INNER_XY = [
  -0.72, -0.62, 0, -0.12, 0.72, -0.62, 0.12, 0, 0.72, 0.62, 0, 0.12, -0.72, 0.62, -0.12, 0,
];
const GLOW_STAR_XY = [
  0, -0.62, 0.12, -0.12, 0.62, 0, 0.12, 0.12, 0, 0.62, -0.12, 0.12, -0.62, 0, -0.12, -0.12,
];

const DEBRIS_SPECS: ReadonlyArray<
  readonly [ParticleAtlasSpriteId, string, string, string, readonly number[], readonly number[]]
> = [
  [
    'rock_debris_a',
    '#94A3B8',
    '#CBD5E1',
    '#475569',
    [-1, -0.35, -0.2, -0.92, 0.88, -0.45, 0.72, 0.78, -0.68, 0.65],
    [-0.62, -0.22, -0.16, -0.66, 0.48, -0.32, -0.08, -0.04],
  ],
  [
    'rock_debris_b',
    '#64748B',
    '#94A3B8',
    '#334155',
    [-0.88, -0.2, -0.18, -1.1, 0.76, -0.55, 0.86, 0.64, -0.54, 0.82],
    [-0.52, -0.18, -0.12, -0.82, 0.44, -0.4, -0.02, 0.02],
  ],
  [
    'rock_debris_c',
    '#8C6239',
    '#C69C6D',
    '#5C3A21',
    [-0.94, 0.08, -0.42, -0.86, 0.56, -0.72, 0.96, 0.22, 0.34, 0.88, -0.66, 0.72],
    [-0.56, -0.08, -0.28, -0.64, 0.34, -0.52, 0.02, 0.02],
  ],
  [
    'wood_splinter',
    '#D97706',
    '#FBBF24',
    '#78350F',
    [-1.14, -0.28, 0.78, -0.32, 1.24, 0, 0.62, 0.32, -1.14, 0.26],
    [-0.92, -0.16, 0.64, -0.18, 0.86, -0.02, -0.92, -0.02],
  ],
  [
    'wood_splinter_b',
    '#92400E',
    '#D97706',
    '#451A03',
    [-1.06, -0.36, 0.88, -0.22, 1.18, 0.14, 0.48, 0.36, -0.98, 0.22],
    [-0.78, -0.22, 0.62, -0.1, 0.48, 0.04, -0.78, 0],
  ],
  [
    'metal_shard',
    '#94A3B8',
    '#F8FAFC',
    '#334155',
    [-1, -0.58, 0.92, -0.34, 0.64, 0.76, -0.76, 0.52],
    [-0.74, -0.36, 0.68, -0.2, 0.52, -0.02, -0.68, -0.14],
  ],
  [
    'armor_plate_gold',
    '#EAB308',
    '#FEF08A',
    '#854D0E',
    [-0.92, -0.64, 0.84, -0.48, 0.96, 0.44, 0.18, 0.86, -0.82, 0.52],
    [-0.66, -0.44, 0.6, -0.3, 0.38, -0.06, -0.58, -0.12],
  ],
  [
    'glass_shard_cyan',
    '#67E8F9',
    '#FFFFFF',
    '#0284C7',
    [0, -1.18, 0.78, 0.68, -0.64, 0.46],
    [-0.04, -0.88, 0.28, 0.24, -0.34, 0.18],
  ],
  [
    'glass_shard_violet',
    '#E879F9',
    '#FAE8FF',
    '#7E22CE',
    [-0.14, -1.16, 0.82, 0.32, 0.26, 0.92, -0.74, 0.42],
    [-0.12, -0.84, 0.36, 0.12, -0.34, 0.16],
  ],
];

export function bakeParticleAtlasCells(
  ctx: AtlasCtx2d,
  regions: Readonly<Record<ParticleAtlasSpriteId, ParticleAtlasRegion>>,
): void {
  bakePrimaryAtlasRows(ctx, regions);
  const cell = (id: ParticleAtlasSpriteId, fn: (r: number) => void) =>
    bakeAtlasCell(ctx, regions, id, fn);

  for (const [id, fill, hi, shade, pts, hiPts] of DEBRIS_SPECS) {
    cell(id, (r) => bakeDebris(ctx, r, fill, hi, shade, pts, hiPts));
  }

  cell('comic_blast_tan', (r) =>
    bakeDustCloud(
      ctx,
      r,
      CEL_DUST_TAN,
      CEL_DUST_LIGHT,
      '#6E5F4E',
      [-0.46, 0.18, 0.62, 0.46, 0.14, 0.58, 0, -0.26, 0.76, -0.38, -0.36, 0.46],
    ),
  );
  cell('comic_blast_fire', (r) =>
    bakeDustCloud(
      ctx,
      r,
      '#FB923C',
      '#FFFDF5',
      '#C2410C',
      [-0.44, 0.2, 0.62, 0.48, 0.14, 0.6, 0, -0.24, 0.76, 0.34, -0.34, 0.44],
    ),
  );
  cell('comic_blast_gold', (r) =>
    bakeDustCloud(
      ctx,
      r,
      '#FFE14D',
      '#FFFFFF',
      '#D97706',
      [-0.46, 0.18, 0.6, 0.46, 0.16, 0.58, 0, -0.26, 0.78],
    ),
  );
  cell('shock_arc_white', (r) => bakeShockArc(ctx, r, '#FFFFFF', '#BAE6FD'));
  cell('shock_arc_gold', (r) => bakeShockArc(ctx, r, '#FFE14D', '#FFFDF5'));
  cell('shock_arc_cyan', (r) => bakeShockArc(ctx, r, '#38BDF8', '#E0F2FE'));
  cell('glow_orb', (r) => {
    const grad = ctx.createRadialGradient(0, 0, r * 0.04, 0, 0, r * 0.72);
    grad.addColorStop(0, 'rgba(255, 253, 245, 0.92)');
    grad.addColorStop(0.42, 'rgba(255, 240, 178, 0.32)');
    grad.addColorStop(1, 'rgba(255, 240, 178, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    drawAtlasPoly(ctx, r, '#FFFFFF', 0, GLOW_STAR_XY);
  });

  cell('soul_body', (r) => bakeSoulBody(ctx, r));
  cell('soul_wing_left', (r) => bakeSoulWing(ctx, r, -1));
  cell('soul_wing_right', (r) => bakeSoulWing(ctx, r, 1));
  cell('heart_crimson', (r) => bakeHeart(ctx, r, '#FB7185', '#FFE4E6'));
  cell('heart_gold', (r) => bakeHeart(ctx, r, '#FACC15', '#FEF9C3'));
  cell('heal_cross_mint', (r) => {
    drawAtlasPoly(ctx, r, '#34D399', 5.2, HEAL_CROSS_XY);
    drawAtlasPoly(ctx, r, '#ECFDF5', 0, [-0.14, -0.72, 0.14, -0.72, 0.14, 0.14, -0.14, 0.14]);
  });
  for (const [id, fill, hi] of [
    ['buff_chevron_cyan', '#38BDF8', '#E0F2FE'],
    ['buff_chevron_gold', '#FFE14D', '#FFFDF5'],
  ] as const) {
    cell(id, (r) => {
      drawAtlasPoly(ctx, r, fill, 5.0, CHEV_OUTER_XY);
      drawAtlasPoly(ctx, r, hi, 0, CHEV_INNER_XY);
    });
  }

  cell('petal_pink', (r) => bakePetal(ctx, r, '#FFB5C2', '#FB7185'));
  cell('petal_gold', (r) => bakePetal(ctx, r, '#FDE047', '#F59E0B'));
  for (const [id, outer, inner] of [
    ['diamond_gold', '#F4C430', '#FFFDF5'],
    ['diamond_cyan', '#38BDF8', '#E0F2FE'],
    ['diamond_violet', '#A855F7', '#F3E8FF'],
  ] as const) {
    cell(id, (r) => {
      drawAtlasPoly(ctx, r, outer, 5.4, DIAMOND_OUTER_XY);
      drawAtlasPoly(ctx, r, inner, 0, DIAMOND_INNER_XY);
    });
  }
  cell('confetti_crimson', (r) => bakeConfettiRibbon(ctx, r, '#FF595E', '#DC2626'));
  cell('confetti_cyan', (r) => bakeConfettiRibbon(ctx, r, '#00BBF9', '#0284C7'));
  cell('confetti_gold', (r) => bakeConfettiRibbon(ctx, r, '#FFCA3A', '#D97706'));
  cell('confetti_emerald', (r) => bakeConfettiRibbon(ctx, r, '#8AC926', '#4D7C0F'));
  cell('loot_coin', (r) => bakeMiniLoot(ctx, r, 'coin'));
  cell('loot_drumstick', (r) => bakeMiniLoot(ctx, r, 'drumstick'));
  cell('loot_potion', (r) => bakeMiniLoot(ctx, r, 'potion'));
  for (const [id, color] of [
    ['bolt_zig_cyan', '#38BDF8'],
    ['bolt_zig_gold', '#FFE14D'],
  ] as const) {
    cell(id, (r) => {
      drawAtlasPoly(ctx, r, color, 5.0, BOLT_OUTER_XY);
      drawAtlasPoly(ctx, r, '#FFFDF5', 0, BOLT_INNER_XY);
    });
  }
  cell('slash_spark_white', (r) => bakeAsymSpark(ctx, r, 4, '#FFFFFF', '#BAE6FD'));
  cell('cross_slash_flash', (r) => {
    drawAtlasPoly(ctx, r, '#FFFFFF', 4.6, CROSS_OUTER_XY);
    drawAtlasPoly(ctx, r, '#FFE14D', 0, CROSS_INNER_XY);
  });
}
