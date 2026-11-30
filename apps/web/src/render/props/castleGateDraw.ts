import { BELT_MELEE_Z_TOLERANCE, PROP_STATS } from '@monkeys-law/shared';
import { resolveBeltBiome } from '../arena/beltBiomePalettes.js';
import type { BeltBiomeSpec } from '../arena/beltBiomePalettes.js';
import {
  drawArchRing,
  drawCourtyardStandard,
  drawStoneCap,
} from '../arena/beltCourtyardMasonry.js';
import { CEL_INK } from '../arenaTheme.js';
import { paintCastleGateClosedReturn, paintCastleGateReturn } from './castleGateReturn.js';

const GATE = PROP_STATS.castle_gate;
export const CASTLE_GATE_LATCH_HEIGHTS = [0.72, 0.49, 0.26] as const;
const SURFACE = 'rgba(37,35,31,0.53)';

function face(
  ctx: CanvasRenderingContext2D,
  points: readonly number[],
  color: string,
  outline = 0,
): void {
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = outline;
    ctx.stroke();
  }
}

function mortar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  rows: number,
): void {
  ctx.strokeStyle = SURFACE;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  for (let i = 0; i < rows; i++) {
    const top = y + i * 16;
    const jointX = x + width * (i % 2 ? 0.25 : 0.69);
    ctx.moveTo(x + 1, top);
    ctx.lineTo(x + width - 1, top + 1);
    ctx.moveTo(jointX, top + 1);
    ctx.lineTo(jointX - 1.2, top + 15);
  }
  ctx.stroke();
}

function gateScale(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.scale(w / GATE.w, h / GATE.h);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

/** The covered return ties into the rear curb. Both cart ruts stay level through the opening. */
export function paintCastleGateApproach(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  biome: string,
  rearDepth: number,
  closed = false,
): void {
  const b = resolveBeltBiome('keep', biome);
  ctx.save();
  gateScale(ctx, w, h);
  const dock = (rearDepth * GATE.h) / h;
  if (closed) paintCastleGateClosedReturn(ctx, b, rearDepth, h);
  else paintCastleGateReturn(ctx, b, dock);
  ctx.fillStyle = 'rgba(35,33,29,0.24)';
  ctx.beginPath();
  ctx.ellipse(57, (BELT_MELEE_Z_TOLERANCE * GATE.h) / h + 1.1, 25, 4.2, -0.04, 0, Math.PI * 2);
  ctx.fill();
  face(
    ctx,
    [-71, -30, 23, -37, 75, 18, 74, 36, 37, 36, 15, 23, -77, 17, -92, 5],
    'rgba(29,30,28,0.19)',
  );
  face(ctx, [-80, -17, -48, -28, 35, -27, 60, -15, 44, -8, -47, -10], b.curb[0]);
  face(ctx, [-66, 1, -44, -5, 39, -2, 61, 10, 39, 13, -50, 7], b.ground[0]);
  ctx.strokeStyle = 'rgba(61,58,50,0.48)';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-102, -7);
  ctx.quadraticCurveTo(-45, -13, 14, -10);
  ctx.lineTo(64, -6);
  ctx.moveTo(-77, 7);
  ctx.lineTo(-35, 5);
  ctx.moveTo(7, 6);
  ctx.quadraticCurveTo(45, 7, 96, 16);
  ctx.stroke();
  ctx.restore();
}

/** Hollow voussoir arch and shadowed reveal. The street remains visible through the bore. */
export function paintCastleGateMasonry(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  biome = 'keep',
): void {
  const b = resolveBeltBiome('keep', biome);
  ctx.save();
  gateScale(ctx, w, h);
  const far = (-BELT_MELEE_Z_TOLERANCE * GATE.h) / h;
  face(
    ctx,
    [-68, far, -73, -144, -67, -174, -55, -177, -53, -159, -47, -154, -47, -34],
    b.wall[1],
    2.8,
  );
  face(ctx, [-72, -142, -62, -146, -60, -50, -68, far], b.wall[0], 1.4);
  mortar(ctx, -70, -135, 13, 5);
  // Sidewalls and soffit describe the tunnel's length without filling its mouth.
  face(
    ctx,
    [-53, -14, -53, -127, -45, -159, -24, -176, -6, -171, -22, -148, -36, -126, -36, -1],
    b.wall[1],
    2.4,
  );
  face(
    ctx,
    [33, -1, 32, -125, 22, -149, 5, -166, 14, -177, 42, -162, 52, -139, 55, -13],
    b.fg[0],
    2,
  );
  ctx.beginPath();
  ctx.moveTo(-49, -132);
  ctx.bezierCurveTo(-47, -171, -16, -191, 3, -189);
  ctx.bezierCurveTo(29, -189, 47, -164, 52, -133);
  ctx.lineTo(33, -119);
  ctx.bezierCurveTo(25, -158, 12, -168, -4, -166);
  ctx.bezierCurveTo(-26, -164, -34, -147, -37, -120);
  ctx.closePath();
  ctx.fillStyle = b.wall[1];
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawArchRing(ctx, -4, -128, 44, 46, 0, 12, b);
  face(ctx, [-53, -126, -45, -124, -45, -1, -55, 0], b.wall[0], 1.7);
  mortar(ctx, -54, -110, 9, 6);
  face(ctx, [-68, -17, -54, -16, -45, -9, -45, 1, -69, 3, -73, -3], b.wall[0], 2.1);
  face(ctx, [-71, -8, -45, -10, -45, -6, -69, -3], b.wall[2]);
  face(
    ctx,
    [
      -57, -146, -62, -157, -55, -178, -21, -198, 6, -200, 37, -190, 59, -167, 62, -145, 53, -135,
      47, -146, 28, -170, 2, -183, -21, -179, -42, -164, -49, -146,
    ],
    b.wall[0],
    2.5,
  );
  face(
    ctx,
    [
      -62, -158, -56, -178, -22, -200, 6, -203, 39, -190, 60, -168, 59, -162, 34, -183, 4, -193,
      -22, -191, -50, -174,
    ],
    b.wall[2],
    1.7,
  );
  face(ctx, [-16, -185, -19, -199, -9, -202, -6, -187], b.wall[2], 1.3);
  ctx.strokeStyle = 'rgba(65,61,53,0.64)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-48, -174);
  ctx.lineTo(-44, -170);
  ctx.moveTo(-34, -183);
  ctx.lineTo(-31, -177);
  ctx.moveTo(18, -187);
  ctx.lineTo(16, -179);
  ctx.moveTo(44, -172);
  ctx.lineTo(40, -166);
  ctx.stroke();
  drawCourtyardStandard(ctx, -56, -143, b);
  ctx.restore();
}

function hinge(ctx: CanvasRenderingContext2D, y: number, dir: number, bent: number): void {
  ctx.save();
  ctx.scale(dir, 1);
  face(
    ctx,
    [32, y - 4, 14, y - 3, 4, y + bent - 1, 2, y + bent + 2, 13, y + 4, 32, y + 5],
    '#43514E',
    1.7,
  );
  ctx.fillStyle = '#A79D77';
  for (const x of [14, 28]) {
    ctx.beginPath();
    ctx.arc(x, y + 0.5, 1.45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function paintCastleGateLeaves(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  damageBucket: 0 | 1 | 2 = 0,
): void {
  ctx.save();
  gateScale(ctx, w, h);
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.scale(dir, 1);
    const loose = dir === 1 ? damageBucket * 2 : 0;
    ctx.beginPath();
    ctx.moveTo(1 + loose, -161 + loose);
    ctx.quadraticCurveTo(23, -159 + loose, 33, -127);
    ctx.lineTo(33, -1);
    ctx.lineTo(2 + loose, -1);
    if (damageBucket && dir === 1) {
      ctx.lineTo(4, -38);
      ctx.lineTo(10, -57);
      ctx.lineTo(4, -78);
    }
    ctx.closePath();
    ctx.fillStyle = dir < 0 ? '#896544' : '#64503F';
    ctx.fill();
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    face(ctx, [26, -139, 32, -126, 32, -2, 26, -3], dir < 0 ? '#6B513C' : '#503F34');
    ctx.strokeStyle = '#47392D';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(12, -154 + loose);
    ctx.lineTo(13, -99);
    ctx.lineTo(12, -4);
    ctx.moveTo(23, -143);
    ctx.lineTo(24, -57);
    ctx.moveTo(22, -36);
    ctx.lineTo(22, -3);
    ctx.stroke();
    face(
      ctx,
      [4, -98 + loose, 28, -70, 28, -60, 4, -86 + loose],
      dir < 0 ? '#AA8155' : '#795E46',
      1.4,
    );
    face(ctx, [4, -35, 27, -57, 27, -49, 4, -25], dir < 0 ? '#A57D51' : '#796047', 1.4);
    if (damageBucket) {
      ctx.beginPath();
      ctx.moveTo(11, -136);
      ctx.lineTo(14, -116);
      ctx.lineTo(8, -109);
      ctx.lineTo(10, -91);
      if (damageBucket === 2) {
        ctx.moveTo(26, -72);
        ctx.lineTo(18, -50);
        ctx.lineTo(21, -41);
        ctx.lineTo(15, -18);
      }
      ctx.strokeStyle = '#D5AC77';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
    for (const level of CASTLE_GATE_LATCH_HEIGHTS)
      hinge(ctx, -GATE.h * level, dir, dir === 1 ? damageBucket * 2 : 0);
  }
  face(ctx, [-8, -89, 0, -94, 9, -88, 8, -74, -7, -74], '#A5804C', 2);
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.arc(0, -84, 2.1, 0, Math.PI * 2);
  ctx.rect(-1.3, -84, 2.6, 6.8);
  ctx.fill();
  ctx.restore();
}

function buttress(ctx: CanvasRenderingContext2D, y: number, b: BeltBiomeSpec): void {
  face(
    ctx,
    [40, -135, 55, -145, 68, -137, 66, -63, 72, -46, 74, y - 12, 62, y - 5, 42, y - 9],
    b.wall[0],
    2.8,
  );
  face(
    ctx,
    [56, -141, 67, -136, 66, -63, 72, -46, 74, y - 12, 62, y - 5, 61, -46, 56, -58],
    b.wall[1],
    1.5,
  );
  mortar(ctx, 41, -126, 14, 5);
  face(ctx, [39, -63, 56, -65, 62, -50, 73, -48, 63, -41, 37, -46], b.wall[2], 1.8);
  face(ctx, [38, -45, 61, -40, 62, y - 8, 36, y - 14], b.wall[0], 2);
  mortar(ctx, 39, -31, 19, 3);
  face(ctx, [34, y - 15, 59, y - 11, 75, y - 20, 78, y - 7, 59, y, 32, y - 5], b.wall[1], 2);
  face(
    ctx,
    [34, y - 16, 57, y - 13, 74, y - 21, 77, y - 16, 59, y - 7, 32, y - 11],
    b.wall[2],
    1.5,
  );
}

export function paintCastleGateNearPier(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  biome = 'keep',
): void {
  const b = resolveBeltBiome('keep', biome);
  ctx.save();
  gateScale(ctx, w, h);
  buttress(ctx, (BELT_MELEE_Z_TOLERANCE * GATE.h) / h, b);
  drawStoneCap(ctx, 38, -143, 28, 8, b);
  // An iron pintle remains in the stone on both sides of the breach.
  ctx.strokeStyle = '#383D38';
  ctx.lineWidth = 3.1;
  ctx.beginPath();
  ctx.moveTo(39, -122);
  ctx.lineTo(34, -122);
  ctx.lineTo(34, -129);
  ctx.moveTo(39, -46);
  ctx.lineTo(35, -46);
  ctx.lineTo(35, -50);
  ctx.stroke();
  ctx.restore();
}

/** Torn hinge stubs and fallen rails frame the passage after the authoritative prop disappears. */
export function paintCastleGateSplinters(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  ctx.save();
  gateScale(ctx, w, h);
  face(ctx, [-45, -8, -38, -42, -37, -21, -32, -28, -35, -4], '#704F37', 1.7);
  face(ctx, [31, -3, 31, -24, 35, -20, 38, -33, 37, -2], '#79593F', 1.7);
  face(ctx, [-39, -4, -52, 2, -72, 4, -67, 1, -70, 0, -48, -5], '#876346', 1.4);
  face(ctx, [-69, 2, -49, -3, -54, 0], '#C29864');
  face(ctx, [18, 5, 35, 2, 44, 4, 42, 7, 29, 8, 34, 6], '#8D694B', 1.4);
  face(ctx, [17, -1, 28, -4, 38, -4, 34, -1, 22, 1], '#53605B', 1.3);
  ctx.restore();
}
