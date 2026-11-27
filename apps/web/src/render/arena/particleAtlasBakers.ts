import {
  CEL_DUST_INK,
  CEL_DUST_LIGHT,
  CEL_DUST_SLATE,
  CEL_DUST_TAN,
  CEL_INK,
} from '../mascot/celArtStyle.js';
import type { ParticleAtlasRegion, ParticleAtlasSpriteId } from './particleSpriteAtlas.js';

export type AtlasCtx2d = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function drawAtlasPoly(
  ctx: AtlasCtx2d,
  s: number,
  fill: string,
  lw: number,
  xy: readonly number[],
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < xy.length; i += 2) {
    if (i === 0) ctx.moveTo(xy[i]! * s, xy[i + 1]! * s);
    else ctx.lineTo(xy[i]! * s, xy[i + 1]! * s);
  }
  ctx.closePath();
  ctx.fill();
  if (lw > 0) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function bakeDustCloud(
  ctx: AtlasCtx2d,
  r: number,
  baseFill: string,
  hiFill: string,
  shadeFill: string,
  lobes: readonly number[],
): void {
  ctx.strokeStyle = CEL_DUST_INK;
  ctx.lineWidth = 7.6;
  for (let i = 0; i < lobes.length; i += 3) {
    ctx.beginPath();
    ctx.arc(lobes[i]! * r, lobes[i + 1]! * r, lobes[i + 2]! * r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = baseFill;
  ctx.beginPath();
  for (let i = 0; i < lobes.length; i += 3) {
    const lx = lobes[i]! * r;
    const ly = lobes[i + 1]! * r;
    const lr = lobes[i + 2]! * r;
    ctx.moveTo(lx + lr, ly);
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = shadeFill;
  ctx.beginPath();
  ctx.ellipse(r * 0.08, r * 0.42, r * 0.88, r * 0.36, 0.06, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = hiFill;
  ctx.beginPath();
  ctx.arc(-r * 0.18, -r * 0.3, r * 0.44, 0, Math.PI * 2);
  ctx.fill();
}

export function bakeAsymSpark(
  ctx: AtlasCtx2d,
  r: number,
  pts: number,
  outer: string,
  core: string,
): void {
  const xy: number[] = [];
  const inner: number[] = [];
  for (let k = 0; k < pts * 2; k++) {
    const a = (k * Math.PI) / pts - 0.14;
    const major = k % 4 === 0 ? 1.48 : 1.18;
    const rad = k % 2 === 0 ? major : 0.3;
    const irad = k % 2 === 0 ? 0.68 : 0.18;
    const c = Math.cos(a);
    const s = Math.sin(a);
    xy.push(c * rad, s * rad);
    inner.push(c * irad, s * irad);
  }
  drawAtlasPoly(ctx, r, outer, 5.2, xy);
  drawAtlasPoly(ctx, r, core, 0, inner);
}

function bakeFlameTongue(
  ctx: AtlasCtx2d,
  r: number,
  curl: number,
  outer: string,
  mid: string,
): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.0;
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.moveTo(r * curl * 0.32, -r * 1.24);
  ctx.quadraticCurveTo(r * (0.98 + curl * 0.22), -r * 0.3, r * 0.84, r * 0.36);
  ctx.quadraticCurveTo(r * 0.45, r * 1.08, 0, r * 1.04);
  ctx.quadraticCurveTo(-r * 0.88, r * 0.98, -r * 0.82, r * 0.25);
  ctx.quadraticCurveTo(-r * (0.72 - curl * 0.28), -r * 0.48, r * curl * 0.32, -r * 1.24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawAtlasPoly(ctx, r, mid, 0, [curl * 0.18, -0.72, 0.52, 0.24, 0, 0.78, -0.48, 0.22]);
  drawAtlasPoly(ctx, r, '#FFFDF5', 0, [curl * 0.08, -0.25, 0.24, 0.34, 0, 0.56, -0.22, 0.32]);
}

function bakeFrostCrystal(ctx: AtlasCtx2d, r: number, mode: 'shard' | 'spike' | 'flake'): void {
  if (mode === 'spike') {
    drawAtlasPoly(
      ctx,
      r,
      '#38BDF8',
      5.4,
      [0, -1.32, 0.46, -0.15, 0.26, 1.06, -0.26, 1.06, -0.46, -0.15],
    );
    drawAtlasPoly(ctx, r, '#E0F2FE', 0, [0, -1.08, -0.3, -0.16, -0.12, 0.86, 0, 0.86]);
    return;
  }
  if (mode === 'shard') {
    drawAtlasPoly(
      ctx,
      r,
      '#38BDF8',
      5.6,
      [0, -1.16, 0.78, -0.42, 0.62, 0.76, -0.12, 1.12, -0.82, 0.34, -0.64, -0.62],
    );
    drawAtlasPoly(ctx, r, '#E0F2FE', 0, [0, -0.92, -0.46, -0.46, -0.58, 0.24, 0.06, 0.18]);
    drawAtlasPoly(ctx, r, '#FFFFFF', 0, [-0.04, -0.78, 0.28, -0.32, -0.02, -0.16]);
    return;
  }
  for (const stroke of [CEL_INK, '#38BDF8', '#E0F2FE'] as const) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = stroke === CEL_INK ? 9.8 : stroke === '#38BDF8' ? 5.6 : 2.6;
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
  }
  drawAtlasPoly(ctx, r, '#FFFFFF', 0, [0, -0.34, 0.34, 0, 0, 0.34, -0.34, 0]);
}

export function bakeDebris(
  ctx: AtlasCtx2d,
  r: number,
  fill: string,
  hi: string,
  shade: string,
  pts: readonly number[],
  hiPts: readonly number[],
): void {
  drawAtlasPoly(ctx, r, fill, 6.0, pts);
  drawAtlasPoly(ctx, r, hi, 0, hiPts);
  ctx.strokeStyle = shade;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.32, r * 0.24);
  ctx.lineTo(r * 0.38, r * 0.42);
  ctx.stroke();
}

export function bakeAtlasCell(
  ctx: AtlasCtx2d,
  regions: Readonly<Record<ParticleAtlasSpriteId, ParticleAtlasRegion>>,
  id: ParticleAtlasSpriteId,
  fn: (r: number) => void,
): void {
  const reg = regions[id];
  ctx.save();
  ctx.translate(reg.x + reg.w * 0.5, reg.y + reg.h * 0.5);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  fn(reg.refRadius);
  ctx.restore();
}

export function bakePrimaryAtlasRows(
  ctx: AtlasCtx2d,
  regions: Readonly<Record<ParticleAtlasSpriteId, ParticleAtlasRegion>>,
): void {
  const cell = (id: ParticleAtlasSpriteId, fn: (r: number) => void) =>
    bakeAtlasCell(ctx, regions, id, fn);

  cell('dust_tan', (r) =>
    bakeDustCloud(
      ctx,
      r,
      CEL_DUST_TAN,
      CEL_DUST_LIGHT,
      '#7D6D5B',
      [-0.54, 0.2, 0.7, 0.54, 0.18, 0.66, 0, -0.16, 0.86],
    ),
  );
  cell('dust_slate', (r) =>
    bakeDustCloud(
      ctx,
      r,
      CEL_DUST_SLATE,
      '#A29990',
      '#58504A',
      [-0.5, 0.24, 0.66, 0.58, 0.12, 0.68, -0.06, -0.18, 0.84],
    ),
  );
  cell('dust_warm', (r) =>
    bakeDustCloud(
      ctx,
      r,
      '#C6AE8C',
      '#E4D2B4',
      '#947D61',
      [-0.58, 0.14, 0.64, 0.48, 0.24, 0.72, 0.06, -0.2, 0.82],
    ),
  );
  cell('wind_chevron_white', (r) => {
    drawAtlasPoly(
      ctx,
      r,
      '#FFFFFF',
      5.4,
      [-0.95, -0.82, 0.28, -0.18, 1.15, 0, 0.28, 0.18, -0.95, 0.82, -0.32, 0],
    );
    drawAtlasPoly(ctx, r, '#BAE6FD', 0, [-0.45, -0.4, 0.78, 0, -0.45, 0.4, -0.06, 0]);
  });
  cell('wind_chevron_cyan', (r) => {
    drawAtlasPoly(
      ctx,
      r,
      '#38BDF8',
      5.4,
      [-0.95, -0.82, 0.28, -0.18, 1.15, 0, 0.28, 0.18, -0.95, 0.82, -0.32, 0],
    );
    drawAtlasPoly(ctx, r, '#FFFDF5', 0, [-0.45, -0.4, 0.78, 0, -0.45, 0.4, -0.06, 0]);
  });
  for (const [id, dir] of [
    ['dust_wave_left', -1],
    ['dust_wave_right', 1],
  ] as const) {
    cell(id, (r) => {
      if (dir < 0) ctx.scale(-1, 1);
      ctx.fillStyle = CEL_DUST_TAN;
      ctx.strokeStyle = CEL_DUST_INK;
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.moveTo(-r * 1.05, r * 0.56);
      ctx.quadraticCurveTo(-r * 0.15, -r * 0.88, r * 1.08, -r * 0.25);
      ctx.quadraticCurveTo(r * 0.36, r * 0.04, r * 0.22, r * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = CEL_DUST_LIGHT;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, r * 0.22);
      ctx.quadraticCurveTo(0, -r * 0.52, r * 0.78, -r * 0.2);
      ctx.quadraticCurveTo(r * 0.12, -r * 0.18, -r * 0.55, r * 0.22);
      ctx.closePath();
      ctx.fill();
    });
  }
  for (const [id, outer, core] of [
    ['speed_needle_white', '#FFFDF5', '#FFFFFF'],
    ['speed_needle_gold', '#FFE14D', '#FFFDF5'],
    ['speed_needle_cyan', '#38BDF8', '#E0F2FE'],
  ] as const) {
    cell(id, (r) => {
      drawAtlasPoly(ctx, r, outer, 4.8, [-1.35, 0, 0.18, -0.28, 1.38, 0, 0.18, 0.28]);
      drawAtlasPoly(ctx, r, core, 0, [-0.88, 0, 0.16, -0.13, 0.96, 0, 0.16, 0.13]);
    });
  }

  cell('spark_crimson', (r) => bakeAsymSpark(ctx, r, 6, '#FF595E', '#FFFDF5'));
  cell('spark_gold', (r) => bakeAsymSpark(ctx, r, 6, '#FFE14D', '#FFFFFF'));
  cell('spark_cyan', (r) => bakeAsymSpark(ctx, r, 6, '#38BDF8', '#FFFFFF'));
  cell('impact_spike_4_gold', (r) => bakeAsymSpark(ctx, r, 4, '#FFFFFF', '#FFE14D'));
  cell('impact_spike_4_crimson', (r) => bakeAsymSpark(ctx, r, 4, '#FF6B4A', '#FFFDF5'));
  cell('impact_spike_8_white', (r) => bakeAsymSpark(ctx, r, 8, '#FFFFFF', '#FFE14D'));

  cell('flame_tongue', (r) => bakeFlameTongue(ctx, r, -0.35, '#F97316', '#FFE14D'));
  cell('flame_curl_b', (r) => bakeFlameTongue(ctx, r, 0.45, '#EF4444', '#FDBA74'));
  cell('flame_ember', (r) => {
    drawAtlasPoly(ctx, r, '#F97316', 4.8, [0, -1.24, 0.48, 0.14, 0, 1.06, -0.48, 0.14]);
    drawAtlasPoly(ctx, r, '#FFFDF5', 0, [0, -0.62, 0.22, 0.12, 0, 0.56, -0.22, 0.12]);
  });
  cell('frost_shard', (r) => bakeFrostCrystal(ctx, r, 'shard'));
  cell('frost_spike', (r) => bakeFrostCrystal(ctx, r, 'spike'));
  cell('frost_flake', (r) => bakeFrostCrystal(ctx, r, 'flake'));
  cell('poison_glob_a', (r) => {
    drawAtlasPoly(
      ctx,
      r,
      '#84CC16',
      5.2,
      [-0.88, 0.12, -0.46, -0.82, 0.34, -0.94, 0.94, -0.12, 0.64, 0.84, -0.48, 0.88],
    );
    drawAtlasPoly(ctx, r, '#D9F99D', 0, [-0.48, -0.44, 0.18, -0.62, 0.28, -0.18, -0.34, -0.06]);
  });
  cell('poison_glob_b', (r) => {
    ctx.fillStyle = '#4ADE80';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.12);
    ctx.quadraticCurveTo(r * 0.88, r * 0.06, r * 0.56, r * 0.78);
    ctx.quadraticCurveTo(0, r * 1.12, -r * 0.56, r * 0.78);
    ctx.quadraticCurveTo(-r * 0.88, r * 0.06, 0, -r * 1.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawAtlasPoly(ctx, r, '#DCFCE7', 0, [-0.14, -0.58, -0.36, 0.18, -0.04, 0.26]);
  });
}
