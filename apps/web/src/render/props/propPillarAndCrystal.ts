import type { PackedProp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { drawFractureCracks } from './platformCommon.js';

interface PillarColors {
  readonly lit: string;
  readonly shade: string;
  readonly capLit: string;
  readonly capShade: string;
  readonly moss: string | null;
}

function resolvePillarColors(theme: MapVisualTheme): PillarColors {
  switch (theme.themeStyle) {
    case 'foundry':
      return {
        lit: '#5C5863',
        shade: '#403D47',
        capLit: '#6E6870',
        capShade: '#4B4750',
        moss: null,
      };
    case 'glacier':
      return {
        lit: '#BDD8E6',
        shade: '#88ADC2',
        capLit: '#D6E9F2',
        capShade: '#9CBFD4',
        moss: null,
      };
    case 'canopy':
      return {
        lit: '#A89B86',
        shade: '#7E7261',
        capLit: '#B8AB94',
        capShade: '#8A7E6B',
        moss: '#4E6E44',
      };
    case 'citadel':
    case 'astral':
      return {
        lit: '#B5AEBF',
        shade: '#888096',
        capLit: '#C9C2D4',
        capShade: '#968DA6',
        moss: null,
      };
    case 'abyss':
      return {
        lit: '#9C8E79',
        shade: '#736756',
        capLit: '#B0A18A',
        capShade: '#807361',
        moss: '#4C8278',
      };
    default:
      return {
        lit: '#C2B39B',
        shade: '#968770',
        capLit: '#D1C2AA',
        capShade: '#A6967E',
        moss: '#567347',
      };
  }
}

/**
 * Pure 2D orthographic side-view hand-inked vector-cel stone ruin pillar (ZERO 3D raster pillar!).
 */
export function drawPillarProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  theme: MapVisualTheme,
  damageRatio: number,
  _time: number,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const capH = 14;
  const shaftW = prop.w * 0.76;
  const shaftHw = shaftW * 0.5;
  const shaftH = prop.h - capH * 2 + 4;
  const c = resolvePillarColors(theme);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Fluted stone shaft (flat 2-tone cel)
  ctx.fillStyle = c.lit;
  ctx.beginPath();
  ctx.roundRect(-shaftHw, -hh + capH - 2, shaftW, shaftH, 3);
  ctx.fill();

  ctx.fillStyle = c.shade;
  ctx.fillRect(shaftHw * 0.14, -hh + capH - 1, shaftHw * 0.86, shaftH - 2);

  // Horizontal block course seams + crisp vertical fluting lines (1.5px #181412)
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  for (const fx of [-shaftHw * 0.44, 0, shaftHw * 0.44]) {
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

  // Bold 2.8px #181412 outer contour for shaft
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-shaftHw, -hh + capH - 2, shaftW, shaftH, 3);
  ctx.stroke();

  // Stepped classical top capital & bottom pedestal base
  for (const py of [-hh, hh - capH]) {
    ctx.fillStyle = c.capLit;
    ctx.beginPath();
    ctx.roundRect(-hw, py, prop.w, capH, 4);
    ctx.fill();
    ctx.fillStyle = c.capShade;
    ctx.fillRect(hw * 0.18, py + 1, hw * 0.8, capH - 2);
    ctx.beginPath();
    ctx.roundRect(-hw, py, prop.w, capH, 4);
    ctx.stroke();
  }

  // Optional hand-inked moss tuft draped over top corner
  if (c.moss) {
    ctx.fillStyle = c.moss;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 3, -hh + 1);
    ctx.lineTo(hw * 0.12, -hh + 1);
    ctx.quadraticCurveTo(-hw * 0.15, -hh + 12, -hw * 0.48, -hh + 8);
    ctx.quadraticCurveTo(-hw * 0.72, -hh + 15, -hw + 3, -hh + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (prop.state === 'cracked' || damageRatio > 0.1) {
    drawFractureCracks(
      ctx,
      shaftW,
      shaftH,
      Math.max(0.35, damageRatio),
      theme.themeStyle === 'glacier',
    );
  }
  ctx.restore();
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
  const midY = baseY + (tipY - baseY) * 0.65;
  const dx = tipX - baseX;
  const dy = tipY - baseY;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  // Lit left half
  ctx.fillStyle = litColor;
  ctx.beginPath();
  ctx.moveTo(baseX - nx * halfW * 0.85, baseY - ny * halfW * 0.85);
  ctx.lineTo(midX - nx * halfW, midY - ny * halfW);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(baseX, baseY);
  ctx.closePath();
  ctx.fill();

  // Shadow right half
  ctx.fillStyle = shadeColor;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(midX + nx * halfW, midY + ny * halfW);
  ctx.lineTo(baseX + nx * halfW * 0.85, baseY + ny * halfW * 0.85);
  ctx.closePath();
  ctx.fill();

  // Crisp flat specular facet glint
  ctx.fillStyle = specColor;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(midX - nx * halfW * 0.55, midY - ny * halfW * 0.55);
  ctx.lineTo(midX - nx * halfW * 0.12, midY - ny * halfW * 0.12);
  ctx.closePath();
  ctx.fill();

  // Inner ridge + 2.8px #181412 outer ink contour
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();

  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(baseX - nx * halfW * 0.85, baseY - ny * halfW * 0.85);
  ctx.lineTo(midX - nx * halfW, midY - ny * halfW);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(midX + nx * halfW, midY + ny * halfW);
  ctx.lineTo(baseX + nx * halfW * 0.85, baseY + ny * halfW * 0.85);
  ctx.closePath();
  ctx.stroke();
}

/**
 * Pure 2D orthographic side-view hand-inked vector-cel crystal cluster on a hand-inked rock base.
 */
export function drawCrystalProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  time: number,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const isCorrupted = prop.corrupted === true;
  const isGoldenPaw = prop.anchorId === 'egg_golden_paw';
  const pulse = 0.6 + Math.sin(time * (isCorrupted ? 9 : 6) + prop.x * 0.05) * 0.4;

  const lit = isCorrupted ? '#C975F5' : isGoldenPaw ? '#FAD452' : '#58D6EE';
  const shade = isCorrupted ? '#8234B8' : isGoldenPaw ? '#C98A1A' : '#2694B5';
  const spec = isCorrupted ? '#F2D6FF' : isGoldenPaw ? '#FFF7C4' : '#D4F7FF';

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Subtle flat glow halo behind spires
  ctx.save();
  ctx.globalAlpha = 0.11 + pulse * 0.08;
  ctx.fillStyle = lit;
  ctx.beginPath();
  ctx.ellipse(0, -hh * 0.08, hw * 1.18, hh * 0.96, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Three side-view polygonal crystal spires
  drawCrystalSpire(ctx, -hw * 0.3, hh * 0.62, -hw * 0.92, -hh * 0.32, hw * 0.28, lit, shade, spec);
  drawCrystalSpire(ctx, hw * 0.3, hh * 0.62, hw * 0.9, -hh * 0.42, hw * 0.28, lit, shade, spec);
  drawCrystalSpire(ctx, 0, hh * 0.68, 0, -hh * 1.02, hw * 0.42, lit, shade, spec);

  // Chunky flat hand-inked rock base anchoring the crystal cluster
  ctx.fillStyle = '#5E5B59';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.92, hh);
  ctx.lineTo(-hw * 0.72, hh * 0.48);
  ctx.lineTo(-hw * 0.2, hh * 0.36);
  ctx.lineTo(hw * 0.3, hh * 0.44);
  ctx.lineTo(hw * 0.76, hh * 0.54);
  ctx.lineTo(hw * 0.92, hh);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#43403F';
  ctx.beginPath();
  ctx.moveTo(0, hh * 0.4);
  ctx.lineTo(hw * 0.76, hh * 0.54);
  ctx.lineTo(hw * 0.92, hh);
  ctx.lineTo(0, hh);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-hw * 0.92, hh);
  ctx.lineTo(-hw * 0.72, hh * 0.48);
  ctx.lineTo(-hw * 0.2, hh * 0.36);
  ctx.lineTo(hw * 0.3, hh * 0.44);
  ctx.lineTo(hw * 0.76, hh * 0.54);
  ctx.lineTo(hw * 0.92, hh);
  ctx.closePath();
  ctx.stroke();

  if (prop.state === 'cracked' || damageRatio > 0.2) {
    drawFractureCracks(ctx, prop.w * 0.75, prop.h * 0.75, Math.max(0.45, damageRatio), true);
  }
  ctx.restore();
}
