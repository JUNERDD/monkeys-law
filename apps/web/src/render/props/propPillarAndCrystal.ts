import type { PackedProp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  drawCelFourPointStar,
  drawCelHighlightRim,
  drawCelInkHatching,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { drawFractureCracks } from './platformCommon.js';
import {
  drawOrCachePropSprite,
  quantizePropDamageBucket,
  resolvePropThemeKey,
} from './propSpriteCache.js';

interface PillarColors {
  readonly lit: string;
  readonly shade: string;
  readonly capLit: string;
  readonly capShade: string;
  readonly moss: string | null;
}

const PILLAR_PALETTES: Readonly<Record<string, PillarColors>> = {
  foundry: { lit: '#5C5863', shade: '#403D47', capLit: '#6E6870', capShade: '#4B4750', moss: null },
  glacier: { lit: '#BDD8E6', shade: '#88ADC2', capLit: '#D6E9F2', capShade: '#9CBFD4', moss: null },
  canopy: {
    lit: '#A89B86',
    shade: '#7E7261',
    capLit: '#B8AB94',
    capShade: '#8A7E6B',
    moss: '#4E6E44',
  },
  citadel: { lit: '#B5AEBF', shade: '#888096', capLit: '#C9C2D4', capShade: '#968DA6', moss: null },
  astral: { lit: '#B5AEBF', shade: '#888096', capLit: '#C9C2D4', capShade: '#968DA6', moss: null },
  abyss: {
    lit: '#9C8E79',
    shade: '#736756',
    capLit: '#B0A18A',
    capShade: '#807361',
    moss: '#4C8278',
  },
  default: {
    lit: '#C2B39B',
    shade: '#968770',
    capLit: '#D1C2AA',
    capShade: '#A6967E',
    moss: '#567347',
  },
};

function bakePillarBody(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  theme: MapVisualTheme,
  damageBucket: 0 | 1 | 2,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const capH = 14;
  const shaftW = prop.w * 0.74;
  const shaftHw = shaftW * 0.5;
  const shaftH = prop.h - capH * 2 + 4;
  const c = PILLAR_PALETTES[theme.themeStyle] ?? PILLAR_PALETTES.default!;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = c.lit;
  ctx.beginPath();
  ctx.roundRect(-shaftHw, -hh + capH - 2, shaftW, shaftH, 3);
  ctx.fill();
  ctx.fillStyle = c.shade;
  ctx.fillRect(shaftHw * 0.14, -hh + capH - 1, shaftHw * 0.86, shaftH - 2);
  drawCelInkHatching(
    ctx,
    shaftHw * 0.2,
    -hh + capH + 4,
    shaftHw * 0.76,
    shaftH - 10,
    6,
    0.85,
    'rgba(24,20,18,0.28)',
  );
  drawCelHighlightRim(
    ctx,
    -shaftHw + 2.5,
    -hh + capH + 3,
    3,
    shaftH - 8,
    1.5,
    'rgba(255,250,238,0.42)',
  );

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.45;
  for (const fx of [-shaftHw * 0.46, 0, shaftHw * 0.46]) {
    ctx.beginPath();
    ctx.moveTo(fx, -hh + capH + 5);
    ctx.lineTo(fx, hh - capH - 5);
    ctx.stroke();
  }
  const midY = -hh + capH + shaftH * 0.48;
  ctx.beginPath();
  ctx.moveTo(-shaftHw + 2, midY);
  ctx.lineTo(shaftHw - 2, midY);
  ctx.stroke();

  // Chipped edge notch on left stone shaft
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.moveTo(-shaftHw, midY - 4);
  ctx.lineTo(-shaftHw + 4.5, midY - 1);
  ctx.lineTo(-shaftHw, midY + 3);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.roundRect(-shaftHw, -hh + capH - 2, shaftW, shaftH, 3);
  strokeCelContour(ctx, 2.8);

  // Stepped 2-tier classical moldings for top capital & bottom pedestal base
  const collarW = prop.w * 0.88;
  for (const isTop of [true, false] as const) {
    ctx.fillStyle = c.capShade;
    ctx.beginPath();
    ctx.roundRect(-collarW * 0.5, isTop ? -hh + capH - 4 : hh - capH - 3, collarW, 7, 2.5);
    ctx.fill();
    strokeCelContour(ctx, 2.2);

    const py = isTop ? -hh : hh - capH + 2;
    const ch = capH - 2;
    ctx.fillStyle = c.capLit;
    ctx.beginPath();
    ctx.roundRect(-hw, py, prop.w, ch, 3.5);
    ctx.fill();
    ctx.fillStyle = c.capShade;
    ctx.fillRect(hw * 0.16, py + 1, hw * 0.82, ch - 2);
    drawCelHighlightRim(ctx, -hw + 4, py + 1.5, prop.w * 0.58, 2.2, 1, 'rgba(255,250,238,0.45)');
    ctx.beginPath();
    ctx.roundRect(-hw, py, prop.w, ch, 3.5);
    strokeCelContour(ctx, 2.8);
  }

  if (c.moss) {
    ctx.fillStyle = c.moss;
    ctx.beginPath();
    ctx.moveTo(-hw + 3, -hh + 1);
    ctx.lineTo(hw * 0.16, -hh + 1);
    ctx.quadraticCurveTo(-hw * 0.14, -hh + 13, -hw * 0.46, -hh + 9);
    ctx.quadraticCurveTo(-hw * 0.72, -hh + 16, -hw + 3, -hh + 10);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.0);
  }

  if (damageBucket > 0) {
    drawFractureCracks(
      ctx,
      shaftW,
      shaftH,
      damageBucket === 2 ? 0.78 : 0.42,
      theme.themeStyle === 'glacier',
    );
  }
}

export function drawPillarProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  theme: MapVisualTheme,
  damageRatio: number,
  _time: number,
  maxScale?: number,
): void {
  const damageBucket = quantizePropDamageBucket(prop, damageRatio);
  const cached = drawOrCachePropSprite(
    ctx,
    prop,
    { themeId: resolvePropThemeKey(theme), damageBucket, maxScale },
    (targetCtx) => bakePillarBody(targetCtx, prop, theme, damageBucket),
  );
  if (!cached) {
    ctx.save();
    bakePillarBody(ctx, prop, theme, damageBucket);
    ctx.restore();
  }
}

function drawCrystalSpire(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  tipX: number,
  tipY: number,
  halfW: number,
  litColor: string,
  shadeColor: string,
  specColor: string,
): void {
  const midX = (baseX + tipX) * 0.5;
  const midY = baseY + (tipY - baseY) * 0.64;
  const len = Math.max(1, Math.hypot(tipX - baseX, tipY - baseY));
  const nx = -(tipY - baseY) / len;
  const ny = (tipX - baseX) / len;

  ctx.fillStyle = litColor;
  ctx.beginPath();
  ctx.moveTo(baseX - nx * halfW * 0.85, baseY - ny * halfW * 0.85);
  ctx.lineTo(midX - nx * halfW, midY - ny * halfW);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(baseX, baseY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = shadeColor;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(midX + nx * halfW, midY + ny * halfW);
  ctx.lineTo(baseX + nx * halfW * 0.85, baseY + ny * halfW * 0.85);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = specColor;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(midX - nx * halfW * 0.62, midY - ny * halfW * 0.62);
  ctx.lineTo(midX - nx * halfW * 0.1, midY - ny * halfW * 0.1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.moveTo(midX - nx * halfW * 0.48, midY - ny * halfW * 0.48);
  ctx.lineTo(baseX - nx * halfW * 0.3, baseY - ny * halfW * 0.3);
  ctx.lineTo(baseX - nx * halfW * 0.08, baseY - ny * halfW * 0.08);
  ctx.lineTo(midX - nx * halfW * 0.14, midY - ny * halfW * 0.14);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(baseX - nx * halfW * 0.85, baseY - ny * halfW * 0.85);
  ctx.lineTo(midX - nx * halfW, midY - ny * halfW);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(midX + nx * halfW, midY + ny * halfW);
  ctx.lineTo(baseX + nx * halfW * 0.85, baseY + ny * halfW * 0.85);
  ctx.closePath();
  strokeCelContour(ctx, 2.7);
}

function bakeCrystalBody(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageBucket: 0 | 1 | 2,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const isCorrupted = prop.corrupted === true;
  const isGoldenPaw = prop.anchorId === 'egg_golden_paw';
  const lit = isCorrupted ? '#C975F5' : isGoldenPaw ? '#FAD452' : '#58D6EE';
  const shade = isCorrupted ? '#8234B8' : isGoldenPaw ? '#C98A1A' : '#2694B5';
  const spec = isCorrupted ? '#F2D6FF' : isGoldenPaw ? '#FFF7C4' : '#D4F7FF';

  drawCrystalSpire(ctx, hw * 0.14, hh * 0.58, hw * 0.48, -hh * 0.72, hw * 0.22, lit, shade, spec);
  drawCrystalSpire(ctx, -hw * 0.3, hh * 0.62, -hw * 0.94, -hh * 0.28, hw * 0.28, lit, shade, spec);
  drawCrystalSpire(ctx, hw * 0.32, hh * 0.62, hw * 0.9, -hh * 0.4, hw * 0.26, lit, shade, spec);
  drawCrystalSpire(ctx, -hw * 0.04, hh * 0.68, -hw * 0.02, -hh * 1.04, hw * 0.42, lit, shade, spec);

  const traceRock = (): void => {
    ctx.beginPath();
    ctx.moveTo(-hw * 0.94, hh);
    ctx.lineTo(-hw * 0.74, hh * 0.48);
    ctx.lineTo(-hw * 0.22, hh * 0.36);
    ctx.lineTo(hw * 0.28, hh * 0.44);
    ctx.lineTo(hw * 0.76, hh * 0.54);
    ctx.lineTo(hw * 0.94, hh);
    ctx.closePath();
  };
  ctx.fillStyle = '#63605D';
  traceRock();
  ctx.fill();
  ctx.fillStyle = '#43403F';
  ctx.beginPath();
  ctx.moveTo(0, hh * 0.4);
  ctx.lineTo(hw * 0.76, hh * 0.54);
  ctx.lineTo(hw * 0.94, hh);
  ctx.lineTo(0, hh);
  ctx.closePath();
  ctx.fill();
  traceRock();
  strokeCelContour(ctx, 2.8);

  ctx.fillStyle = '#78736E';
  ctx.beginPath();
  ctx.ellipse(-hw * 0.88, hh - 2, 5.2, 3.2, -0.2, 0, Math.PI * 2);
  ctx.ellipse(hw * 0.86, hh - 1.5, 4.4, 2.8, 0.2, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 1.9);

  if (damageBucket > 0) {
    drawFractureCracks(ctx, prop.w * 0.75, prop.h * 0.75, damageBucket === 2 ? 0.78 : 0.46, true);
  }
}

export function drawCrystalProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  time: number,
  maxScale?: number,
): void {
  const isCorrupted = prop.corrupted === true;
  const isGoldenPaw = prop.anchorId === 'egg_golden_paw';
  const variant = isCorrupted ? 'corrupt' : isGoldenPaw ? 'gold' : 'base';
  const damageBucket = quantizePropDamageBucket(prop, damageRatio);
  const cached = drawOrCachePropSprite(
    ctx,
    prop,
    { themeId: 'crystal', variant, damageBucket, padTop: 28, maxScale },
    (targetCtx) => bakeCrystalBody(targetCtx, prop, damageBucket),
  );
  if (!cached) {
    ctx.save();
    bakeCrystalBody(ctx, prop, damageBucket);
    ctx.restore();
  }
  const twinkle = 0.5 + Math.sin(time * (isCorrupted ? 9 : 6) + prop.x * 0.05) * 0.5;
  if (twinkle > 0.35) {
    drawCelFourPointStar(
      ctx,
      -prop.w * 0.01,
      -prop.h * 0.52,
      5.5 * twinkle,
      isCorrupted ? '#F2D6FF' : isGoldenPaw ? '#FFF7C4' : '#FFFFFF',
      1.2,
    );
  }
}
