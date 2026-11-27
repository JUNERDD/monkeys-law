import { CEL_INK } from '../arenaTheme.js';
import {
  BEAM_TOP_FADE_SPAN,
  BEAM_VIEWPORT_PAD,
  createTopEdgeTaperStyle,
} from './entitySilhouettesBeams.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';

const BOLT_MAX_NODES = 16;
const scratchBoltX = new Float32Array(BOLT_MAX_NODES);
const scratchBoltY = new Float32Array(BOLT_MAX_NODES);
const STORM_CLOUD_PUFFS: readonly (readonly [number, number, number])[] = [
  [-0.35, 2, 0.22],
  [0.34, 3, 0.21],
  [-0.14, -10, 0.28],
  [0.15, -7, 0.25],
  [0, 4, 0.24],
];

function boltHashSigned(seed: number, idx: number): number {
  const v = Math.sin(seed * 91.7 + idx * 43.3) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

/**
 * Pure 2D orthographic hand-inked vector-cel thundercloud (ZERO raster storm_cloud stamp!).
 */
function drawVectorStormCloud(
  ctx: CanvasRenderingContext2D,
  hw: number,
  topY: number,
  baseAlpha: number,
): void {
  const cw = Math.max(hw * 2.25, 84);

  ctx.save();
  try {
    ctx.globalAlpha = baseAlpha;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Crisp outer ink outline around entire cloud puff cluster
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 6;
    for (let i = 0; i < STORM_CLOUD_PUFFS.length; i++) {
      const puff = STORM_CLOUD_PUFFS[i]!;
      ctx.beginPath();
      ctx.arc(cw * puff[0], topY + puff[1], cw * puff[2], 0, Math.PI * 2);
      ctx.stroke();
    }

    // Flat 2-tone matte slate thundercloud fill
    ctx.fillStyle = '#4E5566';
    for (let i = 0; i < STORM_CLOUD_PUFFS.length; i++) {
      const puff = STORM_CLOUD_PUFFS[i]!;
      ctx.beginPath();
      ctx.arc(cw * puff[0], topY + puff[1], cw * puff[2], 0, Math.PI * 2);
      ctx.fill();
    }

    // Lower cel shadow belly
    ctx.fillStyle = '#333845';
    ctx.beginPath();
    ctx.ellipse(0, topY + 6, cw * 0.44, cw * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Top-left cel highlight rim
    ctx.fillStyle = '#6A7387';
    ctx.beginPath();
    ctx.arc(-cw * 0.16, topY - 14, cw * 0.13, Math.PI * 1.05, Math.PI * 1.9);
    ctx.fill();

    // Electric cyan discharge glow along cloud underbelly
    ctx.globalAlpha = baseAlpha * 0.65;
    ctx.fillStyle = '#5CCFF8';
    ctx.beginPath();
    ctx.ellipse(0, topY + 12, cw * 0.32, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }
}

function traceForkedLightningBolt(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  spread: number,
  segments: number,
  seed: number,
  glowWidth: number,
  coreWidth: number,
  baseAlpha: number,
  branchCount: number,
  inkStroke: string | CanvasGradient = CEL_INK,
  glowStroke: string | CanvasGradient = '#38BDF8',
  coreStroke: string | CanvasGradient = '#FFFDF5',
): void {
  const count = Math.min(BOLT_MAX_NODES - 1, Math.max(6, segments));
  scratchBoltX[0] = startX;
  scratchBoltY[0] = startY;
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const envelope = Math.sin(t * Math.PI);
    const base = startX + (endX - startX) * t;
    const jitter = boltHashSigned(seed, i * 3 + 1) * spread * (0.4 + 0.6 * envelope);
    scratchBoltX[i] = base + jitter;
    scratchBoltY[i] = startY + (endY - startY) * t + boltHashSigned(seed, i * 3 + 2) * 5;
  }
  scratchBoltX[count] = endX;
  scratchBoltY[count] = endY;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(scratchBoltX[0]!, scratchBoltY[0]!);
  for (let i = 1; i <= count; i++) {
    ctx.lineTo(scratchBoltX[i]!, scratchBoltY[i]!);
  }
  // Bold #181412 outer cel ink silhouette around bright cyan-white core
  ctx.globalAlpha = baseAlpha * 0.94;
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = glowWidth + 3.4;
  ctx.stroke();

  ctx.globalAlpha = baseAlpha * 0.96;
  ctx.strokeStyle = glowStroke;
  ctx.lineWidth = glowWidth * 0.72;
  ctx.stroke();

  ctx.globalAlpha = baseAlpha * 0.98;
  ctx.strokeStyle = coreStroke;
  ctx.lineWidth = coreWidth;
  ctx.stroke();

  for (let b = 0; b < branchCount; b++) {
    const nodeIdx = Math.max(
      2,
      Math.min(count - 2, Math.floor(((b + 1) / (branchCount + 1)) * count)),
    );
    const ox = scratchBoltX[nodeIdx]!;
    const oy = scratchBoltY[nodeIdx]!;
    const side = boltHashSigned(seed + 19, b * 5 + 1) >= 0 ? 1 : -1;
    const reachX = side * (16 + Math.abs(boltHashSigned(seed + 31, b)) * spread * 0.92);
    const reachY = 24 + Math.abs(boltHashSigned(seed + 47, b)) * 32;
    const mx = ox + reachX * 0.52 + boltHashSigned(seed + 7, b) * 7;
    const my = oy + reachY * 0.48;

    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(mx, my);
    ctx.lineTo(ox + reachX, oy + reachY);

    ctx.globalAlpha = baseAlpha * 0.92;
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = Math.max(5.0, glowWidth * 0.62);
    ctx.stroke();

    ctx.globalAlpha = baseAlpha * 0.95;
    ctx.strokeStyle = glowStroke;
    ctx.lineWidth = Math.max(2.8, glowWidth * 0.36);
    ctx.stroke();

    ctx.globalAlpha = baseAlpha * 0.98;
    ctx.strokeStyle = coreStroke;
    ctx.lineWidth = Math.max(1.4, coreWidth * 0.58);
    ctx.stroke();
  }
}

export const drawLightningBoltSilhouette: EntitySilhouetteDrawer = (
  ctx,
  ent,
  r,
  time,
  baseAlpha,
  _maxSpriteScale,
  viewport,
  renderY,
) => {
  const w = ent.w ?? Math.max(48, r * 2.2);
  const h = ent.h ?? Math.max(240, r * 8);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const seed = Math.floor(time * 20) + Math.round(ent.x * 0.13);
  const visibleTopLocal =
    viewport !== undefined && renderY !== undefined
      ? viewport.top + BEAM_VIEWPORT_PAD - renderY
      : -Infinity;
  const taperTop = -hh < visibleTopLocal + BEAM_TOP_FADE_SPAN;
  const fadeStartY = taperTop ? Math.max(-hh, visibleTopLocal) : -hh;
  const fadeEndY = Math.min(hh, fadeStartY + BEAM_TOP_FADE_SPAN);
  const boltStartY = taperTop ? Math.max(-hh + 12, fadeStartY + 12) : -hh + 12;

  ctx.save();
  try {
    const spread = Math.max(18, hw * 0.65);
    const inkStroke = taperTop
      ? createTopEdgeTaperStyle(ctx, fadeStartY, fadeEndY, CEL_INK)
      : CEL_INK;
    const glowStroke = taperTop
      ? createTopEdgeTaperStyle(ctx, fadeStartY, fadeEndY, '#38BDF8')
      : '#38BDF8';
    const coreStroke = taperTop
      ? createTopEdgeTaperStyle(ctx, fadeStartY, fadeEndY, '#FFFDF5')
      : '#FFFDF5';

    traceForkedLightningBolt(
      ctx,
      0,
      boltStartY,
      0,
      hh - 4,
      spread,
      13,
      seed,
      8.8,
      2.8,
      baseAlpha,
      3,
      inkStroke,
      glowStroke,
      coreStroke,
    );
    traceForkedLightningBolt(
      ctx,
      boltHashSigned(seed, 91) * hw * 0.24,
      boltStartY + 4,
      boltHashSigned(seed, 92) * hw * 0.18,
      hh - 6,
      spread * 0.82,
      10,
      seed + 37,
      5.2,
      1.6,
      baseAlpha * 0.84,
      0,
      inkStroke,
      glowStroke,
      coreStroke,
    );

    if (taperTop) {
      // Soft storm-cloud haze emerging gently below the top HUD rail
      ctx.globalAlpha = baseAlpha * 0.38;
      ctx.fillStyle = createTopEdgeTaperStyle(ctx, fadeStartY, fadeEndY, '#334155');
      ctx.beginPath();
      ctx.ellipse(0, fadeEndY - 22, Math.max(hw * 1.15, 42), 24, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawVectorStormCloud(ctx, hw, -hh + 4, baseAlpha);
    }

    // Crisp cel ground scorch ring at impact point
    const flarePulse = 0.86 + Math.sin(time * 42) * 0.14;
    ctx.globalAlpha = baseAlpha * 0.34;
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.ellipse(0, hh - 2, hw * 1.1 * flarePulse, 12 * flarePulse, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = baseAlpha * 0.84;
    ctx.fillStyle = '#E0F2FE';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, hh - 2, hw * 0.62 * flarePulse, 7 * flarePulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.globalAlpha = baseAlpha * 0.96;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, hh - 3, hw * 0.32, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }
};
