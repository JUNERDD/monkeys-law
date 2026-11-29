import { clamp } from '@monkeys-law/shared';
import type { PackedProp } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CEL_SHADOW_COLOR } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { drawCompactHpBar } from './platformCommon.js';
import {
  drawArcadeCrystalResonance,
  drawCorruptionVeins,
  drawGoldenPawSeal,
  drawOracleMonolithRunes,
} from './propAuras.js';
import { drawBarrelProp, drawCrateProp } from './propCrateAndBarrel.js';
import { drawCrystalProp, drawPillarProp } from './propPillarAndCrystal.js';
import { drawCastleGateProp, drawCatapultProp, drawTreasureChestProp } from './propStructures.js';

export { drawLavaHazard } from './lavaSurfaceDraw.js';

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
  castleGatesInActorLayer = false,
): void {
  if (props.length === 0) return;
  const time = nowMs * 0.001;

  for (const prop of props) {
    if (castleGatesInActorLayer && prop.kind === 'castle_gate') continue;
    const zOff = hasBeltPlane && typeof prop.z === 'number' && Number.isFinite(prop.z) ? prop.z : 0;
    const renderY = prop.y + zOff;
    if (isOutsideViewport(viewport, prop.x, renderY, prop.w * 0.5 + 48, prop.h * 0.5 + 48)) {
      continue;
    }
    const damageRatio = clamp(1 - prop.hp / Math.max(1, prop.maxHp), 0, 1);
    ctx.save();
    ctx.translate(prop.x, renderY);
    if (prop.vy === 0) drawPropGroundShadow(ctx, prop.w, prop.h);

    if (prop.state === 'ignited') {
      const shakeX = Math.sin(time * 68 + prop.x) * 2.4;
      const shakeY = Math.cos(time * 74 + prop.y) * 1.6;
      ctx.translate(shakeX, shakeY);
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
        drawCastleGateProp(ctx, prop, damageRatio, maxSpriteScale, theme.themeStyle);
        break;
      case 'catapult':
        drawCatapultProp(ctx, prop, damageRatio, time, maxSpriteScale);
        break;
    }

    drawPropSurfaceDetails(ctx, prop, time);

    ctx.restore();
  }
}

export function drawPropSurfaceDetails(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  time: number,
  hpOffsetY = 0,
): void {
  if (prop.corrupted === true) drawCorruptionVeins(ctx, prop.w, prop.h, time);
  if (prop.anchorId === 'egg_golden_paw') {
    drawGoldenPawSeal(ctx, prop.w, prop.h, time);
  } else if (prop.anchorId === 'egg_oracle_monolith') {
    drawOracleMonolithRunes(ctx, prop.w, prop.h, time);
  } else if (prop.anchorId?.startsWith('egg_arcade_triad_')) {
    drawArcadeCrystalResonance(ctx, prop.w, prop.h, time);
  }

  if (prop.hp < prop.maxHp && prop.state !== 'ignited') {
    if (hpOffsetY) ctx.translate(0, hpOffsetY);
    drawCompactHpBar(ctx, prop.w, prop.h, prop.hp / Math.max(1, prop.maxHp));
    if (hpOffsetY) ctx.translate(0, -hpOffsetY);
  }
}
