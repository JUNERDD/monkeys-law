import { ENTITY_RADIUS_MAX, ENTITY_RADIUS_MIN, clamp, getWeaponDef } from '@monkeys-law/shared';
import type { MapPickupKind, PackedEntity } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_CARD_WHITE, CEL_INK, CEL_SHADOW_COLOR } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { drawEventOrModEntity } from '../eventDraw.js';
import { drawPveLootEntity } from '../mascot/pveCompanionAndLootDraw.js';
import { drawStageItemIcon } from '../weapons/weaponVectorDraw.js';

/**
 * Draws a Layer 4 dynamic stage item pickup in unified hand-inked 2D vector-cel art
 * (grounded with a soft oval shadow & clean inked rarity halo) or delegates Arena Event / Mod
 * entities to `drawEventOrModEntity`.
 */
export function drawPropOrEntity(
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity,
  nowMs: number,
  locale: 'en' | 'zh-CN' = 'en',
  viewport?: WorldBounds,
  hasBeltPlane = false,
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
    drawStageItemPickup(ctx, r, ent.pickupKind, time, ent.x);
    ctx.restore();
    return;
  }

  if (ent.lootKind) {
    if (isOutsideViewport(viewport, ent.x, renderY, r * 1.8 + 32)) {
      return;
    }
    drawPveLootEntity(ctx, ent, r, time, zOff);
    return;
  }

  drawEventOrModEntity(ctx, ent, nowMs, locale, viewport, hasBeltPlane);
}

function drawStageItemPickup(
  ctx: CanvasRenderingContext2D,
  r: number,
  pickupKind: MapPickupKind,
  time: number,
  xSeed: number,
): void {
  const hoverY = Math.sin(time * 5.2 + xSeed * 0.03) * 4.5;
  const pulse = 0.5 + Math.sin(time * 6.8 + xSeed * 0.02) * 0.5;
  const tilt = Math.sin(time * 3.1 + xSeed * 0.02) * 0.08;
  const weapon = getWeaponDef(pickupKind);
  const isEpic = weapon.rarity === 'epic';
  const isRare = weapon.rarity === 'rare';
  const rarityPrimary = isEpic ? '#E8B838' : isRare ? '#55B4D9' : '#5EA86E';
  const auraR = Math.max(18, r * 1.18);
  const baseY = auraR + 6;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1) Soft grounded oval contact shadow
  ctx.fillStyle = CEL_SHADOW_COLOR;
  ctx.beginPath();
  ctx.ellipse(0, baseY + 1, auraR * 0.78, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2) Clean inked stone-and-rarity ring pedestal disc
  ctx.fillStyle = '#4B4845';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, baseY - 1, auraR * 0.58, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.translate(0, hoverY);

  // 3) Soft flat cel rarity halo behind pure vector-cel weapon
  ctx.save();
  const haloColor =
    pickupKind === 'star_orb' ? `hsl(${Math.round((time * 200) % 360)}, 78%, 62%)` : rarityPrimary;
  ctx.globalAlpha = (isEpic ? 0.22 : 0.16) + pulse * 0.08;
  ctx.fillStyle = haloColor;
  ctx.beginPath();
  ctx.arc(0, 0, auraR * (0.94 + pulse * 0.07), 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.55 + pulse * 0.2;
  ctx.strokeStyle = haloColor;
  ctx.lineWidth = isEpic ? 2.4 : 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, auraR * 1.02, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 4) Crisp orbiting cel sparkle dots
  const sparkCount = isEpic ? 3 : isRare ? 2 : 1;
  for (let i = 0; i < sparkCount; i++) {
    const a = time * (isEpic ? 3.6 : 2.5) + (i * Math.PI * 2) / sparkCount;
    const sx = Math.cos(a) * (auraR + 3);
    const sy = Math.sin(a) * (auraR * 0.62);
    ctx.fillStyle = i % 2 === 0 ? rarityPrimary : CANVAS_CARD_WHITE;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(sx, sy, isEpic ? 2.6 : 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 5) Pure 2D vector-cel weapon art (unified with fighter hand weapons; zero raster PNG!)
  ctx.save();
  ctx.rotate(tilt);
  drawStageItemIcon(ctx, pickupKind, auraR * 0.88, time);
  ctx.restore();

  ctx.restore();
}
