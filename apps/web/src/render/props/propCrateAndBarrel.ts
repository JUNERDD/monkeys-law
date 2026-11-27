import { PROP_STATS, clamp } from '@monkeys-law/shared';
import type { PackedProp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import {
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelMetalBevel,
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { drawFractureCracks } from './platformCommon.js';
import { drawBarrelIgniteOverlay } from './propAuras.js';
import { drawOrCachePropSprite, quantizePropDamageBucket } from './propSpriteCache.js';

function bakeCrateBody(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageBucket: 0 | 1 | 2,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const inset = 6.5;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Outer timber frame (2-tone warm oak cel)
  ctx.fillStyle = '#BC8046';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, prop.w, prop.h, 4);
  ctx.fill();

  ctx.fillStyle = '#925E2E';
  ctx.fillRect(-hw + 2, 0, prop.w - 4, hh - 1);
  drawCelHighlightRim(ctx, -hw + 5, -hh + 1.5, prop.w - 10, 2.4, 1.2, '#E0A86C');

  // Recessed center plank panel + wood grain + shadow ink hatching
  const panelW = prop.w - inset * 2;
  const panelH = prop.h - inset * 2;
  ctx.fillStyle = '#A8703C';
  ctx.fillRect(-hw + inset, -hh + inset, panelW, panelH);
  ctx.fillStyle = '#835126';
  ctx.fillRect(-hw + inset, hh * 0.08, panelW, hh - inset - hh * 0.08);
  drawCelWoodGrain(ctx, -hw + inset, -hh + inset, panelW, panelH * 0.52, 2, true);
  drawCelInkHatching(
    ctx,
    0,
    hh * 0.14,
    hw - inset - 1,
    hh - inset - hh * 0.16,
    5.5,
    0.85,
    'rgba(24, 20, 18, 0.28)',
  );

  // Horizontal plank seams (1.5px #181412)
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  for (const py of [-hh * 0.26, hh * 0.26]) {
    ctx.beginPath();
    ctx.moveTo(-hw + inset, py);
    ctx.lineTo(hw - inset, py);
    ctx.stroke();
  }

  // Diagonal reinforced brace plank with wood grain & bevel
  ctx.fillStyle = '#CC9054';
  ctx.beginPath();
  ctx.moveTo(-hw + inset, -hh + inset + 6.5);
  ctx.lineTo(-hw + inset + 6.5, -hh + inset);
  ctx.lineTo(hw - inset, hh - inset - 6.5);
  ctx.lineTo(hw - inset - 6.5, hh - inset);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.0);

  // Inner frame recess outline
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-hw + inset, -hh + inset, panelW, panelH);

  // Forged iron L-shaped corner brackets WITH riveted bolts
  const br = 9;
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      const bx = sx > 0 ? hw - br : -hw;
      const by = sy > 0 ? hh - br : -hh;
      ctx.fillStyle = '#4E525C';
      ctx.fillRect(bx, by, br, br);
      drawCelMetalBevel(ctx, bx, by, br, br, '#94A3B8', '#272A33', 1.8);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(bx, by, br, br);
      drawCelRivetRow(ctx, bx + br * 0.5, by + br * 0.5, bx + br * 0.5, by + br * 0.5, 1, 1.7);
    }
  }

  // Bold 2.8px #181412 outer contour
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, prop.w, prop.h, 4);
  strokeCelContour(ctx, 2.8);

  if (damageBucket > 0) {
    drawFractureCracks(ctx, prop.w * 0.9, prop.h * 0.9, damageBucket === 2 ? 0.78 : 0.45, false);
  }
}

/**
 * Pure 2D orthographic side-view hand-inked vector-cel wooden crate (pre-baked HiDPI cache).
 */
export function drawCrateProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  _time: number,
  maxSpriteScale?: number,
): void {
  const damageBucket = quantizePropDamageBucket(prop, damageRatio);
  const cached = drawOrCachePropSprite(
    ctx,
    prop,
    { themeId: 'wood', damageBucket, maxScale: maxSpriteScale },
    (targetCtx) => bakeCrateBody(targetCtx, prop, damageBucket),
  );
  if (!cached) {
    ctx.save();
    bakeCrateBody(ctx, prop, damageBucket);
    ctx.restore();
  }
}

function bakeBarrelBody(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageBucket: 0 | 1 | 2,
  flashHot: boolean,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const traceBarrel = (): void => {
    ctx.beginPath();
    ctx.moveTo(-hw * 0.78, -hh);
    ctx.lineTo(hw * 0.78, -hh);
    ctx.quadraticCurveTo(hw * 1.08, 0, hw * 0.78, hh);
    ctx.lineTo(-hw * 0.78, hh);
    ctx.quadraticCurveTo(-hw * 1.08, 0, -hw * 0.78, -hh);
    ctx.closePath();
  };

  ctx.save();
  traceBarrel();
  ctx.clip();

  // Flat 2-tone cel crimson powder-keg staves + shadow ink hatching
  ctx.fillStyle = flashHot ? '#FFF3D6' : '#CC3C2B';
  ctx.fillRect(-hw * 1.1, -hh, prop.w * 1.1, prop.h);
  ctx.fillStyle = flashHot ? '#F8C4B4' : '#96261B';
  ctx.fillRect(hw * 0.14, -hh, hw, prop.h);
  ctx.fillStyle = flashHot ? '#FFFFFF' : '#E36450';
  ctx.fillRect(-hw * 0.54, -hh + 2, hw * 0.28, prop.h - 4);
  drawCelInkHatching(
    ctx,
    hw * 0.2,
    -hh + 6,
    hw * 0.75,
    prop.h - 12,
    6,
    0.75,
    'rgba(24,20,18,0.26)',
  );

  // Stave top & bottom beveled rim lips
  ctx.fillStyle = flashHot ? '#FDE68A' : '#7F1D1D';
  ctx.fillRect(-hw, -hh, prop.w, 4.5);
  ctx.fillRect(-hw, hh - 4.5, prop.w, 4.5);

  // Curved stave joint lines (1.5px #181412)
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  for (const sx of [-hw * 0.34, 0, hw * 0.34]) {
    ctx.beginPath();
    ctx.moveTo(sx * 0.84, -hh);
    ctx.quadraticCurveTo(sx * 1.24, 0, sx * 0.84, hh);
    ctx.stroke();
  }

  // Twin riveted charcoal-iron barrel hoops with metal bevels
  for (const hy of [-hh + 7, hh - 14.5]) {
    ctx.fillStyle = '#4E525E';
    ctx.fillRect(-hw * 1.1, hy, prop.w * 1.1, 7.5);
    ctx.fillStyle = '#31343C';
    ctx.fillRect(hw * 0.14, hy, hw, 7.5);
    drawCelMetalBevel(ctx, -hw, hy, prop.w, 7.5, '#94A3B8', '#1E2028', 1.6);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(-hw * 1.1, hy, prop.w * 1.1, 7.5);
    drawCelRivetRow(ctx, -hw * 0.56, hy + 3.8, hw * 0.56, hy + 3.8, 3, 1.6, '#CBD5E1');
  }
  ctx.restore();

  // Top wood rim highlight + bold 2.8px #181412 outer contour
  drawCelHighlightRim(ctx, -hw * 0.62, -hh + 1.5, hw * 0.9, 2.2, 1, 'rgba(255,250,235,0.45)');
  traceBarrel();
  strokeCelContour(ctx, 2.8);

  // Classic flat cel hazard flame emblem on barrel center
  ctx.fillStyle = '#F5C43D';
  ctx.beginPath();
  ctx.moveTo(0, -8.5);
  ctx.quadraticCurveTo(8.5, 0, 5.2, 8.5);
  ctx.quadraticCurveTo(0, 11.5, -5.2, 8.5);
  ctx.quadraticCurveTo(-8.5, 0, 0, -8.5);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 1.8);

  ctx.fillStyle = '#FFFDF5';
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.quadraticCurveTo(3.5, 2, 0, 6.5);
  ctx.quadraticCurveTo(-3.5, 2, 0, -3);
  ctx.closePath();
  ctx.fill();

  if (damageBucket > 0 && !flashHot) {
    drawFractureCracks(ctx, prop.w * 0.85, prop.h * 0.85, damageBucket === 2 ? 0.75 : 0.45, false);
  }
}

/**
 * Pure 2D orthographic side-view hand-inked vector-cel explosive powder barrel.
 * Static barrel body (including clip!) is pre-baked into `propSpriteCache`; only ignited
 * warning chevrons & rising spark wisps render live.
 */
export function drawBarrelProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  time: number,
  maxSpriteScale?: number,
): void {
  const isIgnited = prop.state === 'ignited';
  const flash = isIgnited ? 0.5 + Math.sin(time * 28) * 0.5 : 0;
  const flashHot = isIgnited && flash > 0.68;
  const damageBucket = isIgnited ? 0 : quantizePropDamageBucket(prop, damageRatio);
  const variant = flashHot ? 'hot' : 'norm';

  const cached = drawOrCachePropSprite(
    ctx,
    prop,
    { themeId: 'barrel', variant, damageBucket, maxScale: maxSpriteScale },
    (targetCtx) => bakeBarrelBody(targetCtx, prop, damageBucket, flashHot),
  );
  if (!cached) {
    ctx.save();
    bakeBarrelBody(ctx, prop, damageBucket, flashHot);
    ctx.restore();
  }

  if (isIgnited) {
    const maxFuse = PROP_STATS.barrel.fuseTicks;
    const fuseRatio =
      prop.fuseTicks !== undefined ? clamp(prop.fuseTicks / Math.max(1, maxFuse), 0, 1) : 0.5;
    drawBarrelIgniteOverlay(ctx, prop.w, prop.h, fuseRatio, time);
  }
}
