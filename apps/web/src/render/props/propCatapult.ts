import type { PackedProp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import {
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { drawFractureCracks } from './platformCommon.js';
import { drawOrCachePropSprite, quantizePropDamageBucket } from './propSpriteCache.js';

function bakeCatapultChassis(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageBucket: 0 | 1 | 2,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Upright wooden A-frame
  ctx.fillStyle = '#75502F';
  ctx.beginPath();
  ctx.moveTo(-hw * 0.36, hh * 0.3);
  ctx.lineTo(-hw * 0.1, -hh * 0.6);
  ctx.lineTo(hw * 0.16, -hh * 0.6);
  ctx.lineTo(hw * 0.34, hh * 0.3);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.8);

  // Twisted hemp torsion rope coil at pivot axle
  ctx.fillStyle = '#C8A878';
  ctx.beginPath();
  ctx.roundRect(-hw * 0.12, hh * 0.02, hw * 0.38, 12, 5);
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    const rx = -hw * 0.06 + i * (hw * 0.085);
    ctx.beginPath();
    ctx.moveTo(rx, hh * 0.02);
    ctx.lineTo(rx + 3, hh * 0.02 + 12);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(-hw * 0.12, hh * 0.02, hw * 0.38, 12, 5);
  strokeCelContour(ctx, 2.0);

  // Horizontal heavy oak chassis beam with grain & riveted iron plates
  ctx.fillStyle = '#92643B';
  ctx.beginPath();
  ctx.roundRect(-hw, hh * 0.1, prop.w, hh * 0.44, 4);
  ctx.fill();
  ctx.fillStyle = '#664325';
  ctx.fillRect(-hw + 2, hh * 0.32, prop.w - 4, hh * 0.2);
  drawCelWoodGrain(ctx, -hw + 6, hh * 0.12, prop.w - 12, hh * 0.2, 2, false);
  ctx.beginPath();
  ctx.roundRect(-hw, hh * 0.1, prop.w, hh * 0.44, 4);
  strokeCelContour(ctx, 2.8);
  drawCelRivetRow(ctx, -hw * 0.78, hh * 0.3, hw * 0.78, hh * 0.3, 4, 1.6, '#CBD5E1');

  // Side-view iron-rimmed spoked siege wheels
  for (const wx of [-hw * 0.56, hw * 0.56]) {
    const wy = hh * 0.58;
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(wx, wy, 13, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.6);

    ctx.fillStyle = '#6B482B';
    ctx.beginPath();
    ctx.arc(wx, wy, 9.5, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.8);

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(wx - 9, wy);
    ctx.lineTo(wx + 9, wy);
    ctx.moveTo(wx, wy - 9);
    ctx.lineTo(wx, wy + 9);
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(wx, wy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.8);
  }

  if (damageBucket > 0) {
    drawFractureCracks(ctx, prop.w * 0.8, prop.h * 0.6, damageBucket === 2 ? 0.78 : 0.44, false);
  }
}

/**
 * Pure 2D orthographic side-view wooden siege catapult mangonel.
 * Chassis/frame/wheels are pre-baked into `propSpriteCache`; throwing arm & faceted boulder swing live.
 */
export function drawCatapultProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  time: number,
  maxScale?: number,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const armAngle = -0.68 + Math.sin(time * 2.2 + prop.x) * 0.12;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.translate(hw * 0.12, hh * 0.18);
  ctx.rotate(armAngle);

  ctx.fillStyle = '#9A6B3E';
  ctx.beginPath();
  ctx.roundRect(-6, -hh * 1.24, 12, hh * 1.24, 3);
  ctx.fill();
  strokeCelContour(ctx, 2.6);

  const by = -hh * 1.28;
  const traceBoulder = (): void => {
    ctx.beginPath();
    ctx.moveTo(-9.5, by + 2);
    ctx.lineTo(-7.5, by - 7.5);
    ctx.lineTo(1.5, by - 10.5);
    ctx.lineTo(9.5, by - 4.5);
    ctx.lineTo(8.5, by + 6.5);
    ctx.lineTo(-2.5, by + 9.5);
    ctx.closePath();
  };
  ctx.fillStyle = '#78736E';
  traceBoulder();
  ctx.fill();
  ctx.fillStyle = '#524E4B';
  ctx.beginPath();
  ctx.moveTo(1.5, by - 10.5);
  ctx.lineTo(9.5, by - 4.5);
  ctx.lineTo(8.5, by + 6.5);
  ctx.lineTo(-2.5, by + 9.5);
  ctx.lineTo(0, by);
  ctx.closePath();
  ctx.fill();
  traceBoulder();
  strokeCelContour(ctx, 2.4);
  ctx.restore();

  const damageBucket = quantizePropDamageBucket(prop, damageRatio);
  const cached = drawOrCachePropSprite(
    ctx,
    prop,
    { themeId: 'catapult', damageBucket, padBottom: 22, maxScale },
    (targetCtx) => bakeCatapultChassis(targetCtx, prop, damageBucket),
  );
  if (!cached) {
    ctx.save();
    bakeCatapultChassis(ctx, prop, damageBucket);
    ctx.restore();
  }
}
