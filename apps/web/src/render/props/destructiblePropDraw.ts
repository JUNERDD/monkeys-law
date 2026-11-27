import { clamp } from '@monkeys-law/shared';
import type { BlastZone, PackedProp } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CEL_SHADOW_COLOR } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { drawCompactHpBar } from './platformCommon.js';
import {
  drawArcadeResonanceRing,
  drawCorruptedPropAura,
  drawGoldenPawShrineAura,
  drawOracleMonolithRunes,
} from './propAuras.js';
import { drawBarrelProp, drawCrateProp } from './propCrateAndBarrel.js';
import { drawCrystalProp, drawPillarProp } from './propPillarAndCrystal.js';
import { drawCastleGateProp, drawCatapultProp, drawTreasureChestProp } from './propStructures.js';

function drawPropGroundShadow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const hw = w * 0.5;
  const baseY = h * 0.5 + 2;
  const ry = Math.max(4.5, Math.min(9.5, h * 0.14));

  ctx.save();
  ctx.fillStyle = CEL_SHADOW_COLOR;
  ctx.beginPath();
  ctx.ellipse(0, baseY, hw * 0.96, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws all interactive destructible stage props (`crate`, `barrel`, `pillar`, `crystal`,
 * `treasure_chest`, `castle_gate`, `catapult`) in pure 2D orthographic side-view hand-inked
 * vector-cel art backed by HiDPI OffscreenCanvas sprite caching.
 * HP bars stay hidden when `hp === maxHp`.
 */
export function drawPropsLayer(
  ctx: CanvasRenderingContext2D,
  props: readonly PackedProp[],
  theme: MapVisualTheme,
  nowMs: number,
  viewport?: WorldBounds,
  hasBeltPlane = false,
  maxSpriteScale?: number,
): void {
  if (props.length === 0) return;
  const time = nowMs * 0.001;

  for (const prop of props) {
    const zOff = hasBeltPlane && typeof prop.z === 'number' && Number.isFinite(prop.z) ? prop.z : 0;
    const renderY = prop.y + zOff;
    if (isOutsideViewport(viewport, prop.x, renderY, prop.w * 0.5 + 48, prop.h * 0.5 + 48)) {
      continue;
    }
    const damageRatio = clamp(1 - prop.hp / Math.max(1, prop.maxHp), 0, 1);
    ctx.save();
    ctx.translate(prop.x, renderY);

    if (prop.state === 'ignited') {
      const shakeX = Math.sin(time * 68 + prop.x) * 2.4;
      const shakeY = Math.cos(time * 74 + prop.y) * 1.6;
      ctx.translate(shakeX, shakeY);
    }

    drawPropGroundShadow(ctx, prop.w, prop.h);

    if (prop.corrupted === true) {
      drawCorruptedPropAura(ctx, prop.w, prop.h, time);
    }
    if (prop.anchorId === 'egg_golden_paw') {
      drawGoldenPawShrineAura(ctx, prop.w, prop.h, time);
    } else if (prop.anchorId === 'egg_oracle_monolith') {
      drawOracleMonolithRunes(ctx, prop.w, prop.h, time, false);
    } else if (prop.anchorId?.startsWith('egg_arcade_triad_')) {
      drawArcadeResonanceRing(ctx, prop.w, prop.h, time);
    }

    switch (prop.kind) {
      case 'crate':
        drawCrateProp(ctx, prop, damageRatio, time, maxSpriteScale);
        break;
      case 'barrel':
        drawBarrelProp(ctx, prop, damageRatio, time, maxSpriteScale);
        break;
      case 'pillar':
        drawPillarProp(ctx, prop, theme, damageRatio, time, maxSpriteScale);
        break;
      case 'crystal':
        drawCrystalProp(ctx, prop, damageRatio, time, maxSpriteScale);
        break;
      case 'treasure_chest':
        drawTreasureChestProp(ctx, prop, damageRatio, time, maxSpriteScale);
        break;
      case 'castle_gate':
        drawCastleGateProp(ctx, prop, damageRatio, maxSpriteScale);
        break;
      case 'catapult':
        drawCatapultProp(ctx, prop, damageRatio, time, maxSpriteScale);
        break;
    }

    if (prop.anchorId === 'egg_oracle_monolith') {
      drawOracleMonolithRunes(ctx, prop.w, prop.h, time, true);
    }

    if (prop.hp < prop.maxHp && prop.state !== 'ignited') {
      drawCompactHpBar(ctx, prop.w, prop.h, prop.hp / Math.max(1, prop.maxHp));
    }

    ctx.restore();
  }
}

interface CachedLavaGradients {
  lavaYKey: number;
  heatGrad: CanvasGradient;
  lavaGrad: CanvasGradient;
}

const lavaGradientCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedLavaGradients>();

function getCachedLavaGradients(ctx: CanvasRenderingContext2D, lavaY: number): CachedLavaGradients {
  const lavaYKey = Math.round(lavaY);
  const existing = lavaGradientCacheByCtx.get(ctx);
  if (existing && existing.lavaYKey === lavaYKey) {
    return existing;
  }
  const heatGrad = ctx.createLinearGradient(0, lavaYKey - 65, 0, lavaYKey + 12);
  heatGrad.addColorStop(0, 'rgba(255, 106, 26, 0)');
  heatGrad.addColorStop(1, 'rgba(255, 106, 26, 0.36)');

  const lavaGrad = ctx.createLinearGradient(0, lavaYKey, 0, lavaYKey + 180);
  lavaGrad.addColorStop(0, '#FFC233');
  lavaGrad.addColorStop(0.18, '#FF6A1A');
  lavaGrad.addColorStop(0.55, '#D43B18');
  lavaGrad.addColorStop(1, '#7A1E14');

  const entry: CachedLavaGradients = { lavaYKey, heatGrad, lavaGrad };
  lavaGradientCacheByCtx.set(ctx, entry);
  return entry;
}

/**
 * Draws the animated rising/falling molten lava wave across the bottom of Magma Foundry,
 * culling horizontal wave segments and blisters to the active camera viewport.
 */
export function drawLavaHazard(
  ctx: CanvasRenderingContext2D,
  lavaY: number,
  blastZone: BlastZone,
  nowMs: number,
  viewport?: WorldBounds,
): void {
  if (viewport && lavaY - 80 > viewport.bottom) {
    return;
  }

  const time = nowMs * 0.001;
  const step = 48;
  const rawLeft = blastZone.left - 180;
  const rawRight = blastZone.right + 180;
  const left = viewport
    ? Math.max(rawLeft, Math.floor((viewport.left - step) / step) * step)
    : rawLeft;
  const right = viewport
    ? Math.min(rawRight, Math.ceil((viewport.right + step) / step) * step)
    : rawRight;
  if (left >= right) {
    return;
  }
  const bottom = viewport
    ? Math.min(blastZone.bottom + 260, viewport.bottom + 120)
    : blastZone.bottom + 260;

  ctx.save();

  const { heatGrad, lavaGrad } = getCachedLavaGradients(ctx, lavaY);
  ctx.fillStyle = heatGrad;
  ctx.fillRect(left, lavaY - 65, right - left, 78);

  ctx.fillStyle = lavaGrad;
  ctx.beginPath();
  ctx.moveTo(left, bottom);
  ctx.lineTo(left, lavaY);
  for (let x = left; x <= right; x += step) {
    const wave = Math.sin(x * 0.015 + time * 4.2) * 7 + Math.cos(x * 0.032 - time * 2.8) * 3.5;
    ctx.lineTo(x, lavaY + wave);
  }
  ctx.lineTo(right, bottom);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#FFE066';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = left; x <= right; x += step) {
    const wave = Math.sin(x * 0.015 + time * 4.2) * 7 + Math.cos(x * 0.032 - time * 2.8) * 3.5;
    if (x === left) ctx.moveTo(x, lavaY + wave);
    else ctx.lineTo(x, lavaY + wave);
  }
  ctx.stroke();

  const spanW = Math.max(200, blastZone.right - blastZone.left - 280);
  const blisterCount = clamp(Math.round(spanW / 320), 10, 28);
  for (let i = 0; i < blisterCount; i++) {
    const bx = blastZone.left + 140 + ((i * 317) % spanW);
    if (bx + 16 < left || bx - 16 > right) {
      continue;
    }
    const phase = (time * 0.9 + i * 0.37) % 1;
    const br = 4 + Math.sin(phase * Math.PI) * 8;
    const by = lavaY + 14 - phase * 18;
    ctx.fillStyle = '#FFE066';
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.85;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
