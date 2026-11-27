import { ENTITY_RADIUS_MAX, ENTITY_RADIUS_MIN, clamp, getWeaponDef } from '@monkeys-law/shared';
import type { MapPickupKind, PackedEntity } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_CARD_WHITE, CEL_SHADOW_COLOR } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { drawEventOrModEntity } from '../eventDraw.js';
import {
  drawCelFourPointStar,
  drawCelHighlightRim,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { drawPveLootEntity } from '../mascot/pveCompanionAndLootDraw.js';
import { sampleStarOrbPalette } from '../weapons/throwableAndConsumableWeapons.js';
import { drawStageItemIcon } from '../weapons/weaponVectorDraw.js';

function drawDiamondStarGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fill: string,
): void {
  drawCelFourPointStar(ctx, x, y, size, fill, 1.3);
}

/**
 * Draws a Layer 4 dynamic stage item pickup in unified hand-inked 2D vector-cel art
 * (beveled stone-and-brass plinth + vertical tapered rarity light-beam wisps + rising
 * angled rune chevrons + 4-point diamond star glints; zero circular aura rings!) or
 * delegates Arena Event / Mod entities to `drawEventOrModEntity`.
 */
export function drawPropOrEntity(
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity,
  nowMs: number,
  locale: 'en' | 'zh-CN' = 'en',
  viewport?: WorldBounds,
  hasBeltPlane = false,
  maxSpriteScale?: number,
): void {
  const r = clamp(ent.radius, ENTITY_RADIUS_MIN, ENTITY_RADIUS_MAX);
  const time = nowMs * 0.001;

  const zOff = hasBeltPlane && typeof ent.z === 'number' && Number.isFinite(ent.z) ? ent.z : 0;
  const renderY = ent.y + zOff;

  if (ent.pickupKind) {
    if (isOutsideViewport(viewport, ent.x, renderY, r * 1.8 + 32)) {
      return;
    }
    ctx.save();
    ctx.translate(ent.x, renderY);
    drawStageItemPickup(ctx, r, ent.pickupKind, time, ent.x, maxSpriteScale);
    ctx.restore();
    return;
  }

  if (ent.lootKind) {
    if (isOutsideViewport(viewport, ent.x, renderY, r * 1.8 + 32)) {
      return;
    }
    drawPveLootEntity(ctx, ent, r, time, zOff, maxSpriteScale);
    return;
  }

  drawEventOrModEntity(ctx, ent, nowMs, locale, viewport, hasBeltPlane, maxSpriteScale);
}

function drawBeveledPickupPlinth(
  ctx: CanvasRenderingContext2D,
  auraR: number,
  baseY: number,
  rarityColor: string,
  isEpic: boolean,
): void {
  const pw = auraR * 1.36;
  const ph = 9.5;
  const topW = pw * 0.84;

  // Ground contact shadow
  ctx.fillStyle = CEL_SHADOW_COLOR;
  ctx.beginPath();
  ctx.ellipse(0, baseY + 3.5, pw * 0.62, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stepped trapezoidal stone-and-brass plinth body
  ctx.fillStyle = isEpic ? '#6B5535' : '#57534E';
  ctx.beginPath();
  ctx.moveTo(-topW * 0.5, baseY - ph * 0.55);
  ctx.lineTo(topW * 0.5, baseY - ph * 0.55);
  ctx.lineTo(pw * 0.5, baseY + ph * 0.45);
  ctx.lineTo(-pw * 0.5, baseY + ph * 0.45);
  ctx.closePath();
  ctx.fill();

  // Right bevel shadow plane
  ctx.fillStyle = isEpic ? '#4A3820' : '#3C3835';
  ctx.beginPath();
  ctx.moveTo(topW * 0.08, baseY - ph * 0.55);
  ctx.lineTo(topW * 0.5, baseY - ph * 0.55);
  ctx.lineTo(pw * 0.5, baseY + ph * 0.45);
  ctx.lineTo(topW * 0.14, baseY + ph * 0.45);
  ctx.closePath();
  ctx.fill();

  // Crisp metallic brass top plate + rarity rune inlay bar
  ctx.fillStyle = isEpic ? '#E8B838' : '#94A3B8';
  ctx.fillRect(-topW * 0.46, baseY - ph * 0.52, topW * 0.92, 2.8);
  ctx.fillStyle = rarityColor;
  ctx.fillRect(-topW * 0.28, baseY - 0.5, topW * 0.56, 2.6);

  ctx.beginPath();
  ctx.moveTo(-topW * 0.5, baseY - ph * 0.55);
  ctx.lineTo(topW * 0.5, baseY - ph * 0.55);
  ctx.lineTo(pw * 0.5, baseY + ph * 0.45);
  ctx.lineTo(-pw * 0.5, baseY + ph * 0.45);
  ctx.closePath();
  strokeCelContour(ctx, 2.2);
  drawCelHighlightRim(ctx, -topW * 0.4, baseY - ph * 0.46, topW * 0.36, 1.5, 1, '#FFFBEB');
}

function drawStageItemPickup(
  ctx: CanvasRenderingContext2D,
  r: number,
  pickupKind: MapPickupKind,
  time: number,
  xSeed: number,
  maxSpriteScale?: number,
): void {
  const hoverY = Math.sin(time * 5.2 + xSeed * 0.03) * 4.5;
  const pulse = 0.5 + Math.sin(time * 6.8 + xSeed * 0.02) * 0.5;
  const tilt = Math.sin(time * 3.1 + xSeed * 0.02) * 0.08;
  const weapon = getWeaponDef(pickupKind);
  const isEpic = weapon.rarity === 'epic';
  const isRare = weapon.rarity === 'rare';
  const rarityPrimary =
    pickupKind === 'star_orb'
      ? sampleStarOrbPalette(time)
      : isEpic
        ? '#E8B838'
        : isRare
          ? '#55B4D9'
          : '#5EA86E';
  const auraR = Math.max(18, r * 1.18);
  const baseY = auraR + 6;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1) Beveled stone-and-brass pedestal plinth
  drawBeveledPickupPlinth(ctx, auraR, baseY, rarityPrimary, isEpic);

  // 2) Vertical tapered rarity light-beam wisps rising behind item (non-circular!)
  ctx.save();
  const beamH = auraR * (2.15 + pulse * 0.25);
  ctx.globalAlpha = (isEpic ? 0.24 : 0.16) + pulse * 0.07;
  ctx.fillStyle = rarityPrimary;
  ctx.beginPath();
  ctx.moveTo(-auraR * 0.54, baseY - 5);
  ctx.lineTo(-auraR * 0.24, baseY - 5 - beamH);
  ctx.lineTo(auraR * 0.24, baseY - 5 - beamH);
  ctx.lineTo(auraR * 0.54, baseY - 5);
  ctx.closePath();
  ctx.fill();

  // Inner bright wisp ribbon
  ctx.globalAlpha = 0.26 + pulse * 0.12;
  ctx.fillStyle = CANVAS_CARD_WHITE;
  ctx.beginPath();
  ctx.moveTo(-auraR * 0.18, baseY - 5);
  ctx.lineTo(-auraR * 0.06, baseY - 5 - beamH * 0.88);
  ctx.lineTo(auraR * 0.06, baseY - 5 - beamH * 0.88);
  ctx.lineTo(auraR * 0.18, baseY - 5);
  ctx.closePath();
  ctx.fill();

  // Rising angled rarity rune chevrons (^) flanking the beam
  const chevronCount = isEpic ? 3 : 2;
  ctx.strokeStyle = rarityPrimary;
  ctx.lineWidth = isEpic ? 2.2 : 1.8;
  for (let i = 0; i < chevronCount; i++) {
    const phase = (time * 0.85 + i / chevronCount) % 1;
    const cy = baseY - 10 - phase * (auraR * 1.9);
    const halfSpan = auraR * (0.58 - phase * 0.2);
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.78;
    ctx.beginPath();
    ctx.moveTo(-halfSpan, cy + 4);
    ctx.lineTo(0, cy - 3);
    ctx.lineTo(halfSpan, cy + 4);
    ctx.stroke();
  }
  ctx.restore();

  ctx.translate(0, hoverY);

  // 3) Pure 2D vector-cel weapon art (cached via OffscreenCanvas sprite cache)
  ctx.save();
  ctx.rotate(tilt);
  drawStageItemIcon(ctx, pickupKind, auraR * 0.88, time, maxSpriteScale);
  ctx.restore();

  // 4) Floating 4-point diamond star glints (sharp cel stars, zero circles!)
  const glintCount = isEpic ? 3 : isRare ? 2 : 1;
  for (let i = 0; i < glintCount; i++) {
    const a = time * (isEpic ? 3.2 : 2.2) + (i * Math.PI * 2) / glintCount;
    const gx = Math.cos(a) * (auraR * 0.96);
    const gy = Math.sin(a) * (auraR * 0.56) - 2;
    const gSize = (isEpic ? 5.2 : 4.2) * (0.75 + Math.sin(time * 9 + i * 2.1) * 0.25);
    drawDiamondStarGlint(ctx, gx, gy, gSize, i % 2 === 0 ? rarityPrimary : CANVAS_CARD_WHITE);
  }

  ctx.restore();
}
