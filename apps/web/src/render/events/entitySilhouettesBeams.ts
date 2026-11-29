import { WEAPON_BY_ID, clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { drawFlowStrands, fillEventMargins } from './eventFootprint.js';
import { drawStageItemIcon } from '../weapons/weaponVectorDraw.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';
import { isPickupKind } from './eventVisualInference.js';

function drawBeamWake(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  color: string,
  alpha: number,
): void {
  ctx.globalAlpha = alpha * 0.16;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-hw, -hh * 0.58);
  ctx.quadraticCurveTo(-hw * 0.46, -hh, hw * 0.17, -hh * 0.67);
  ctx.quadraticCurveTo(hw * 0.56, -hh * 0.48, hw, 0);
  ctx.quadraticCurveTo(hw * 0.45, hh * 0.34, hw * 0.15, hh * 0.73);
  ctx.quadraticCurveTo(-hw * 0.62, hh, -hw, hh * 0.44);
  ctx.quadraticCurveTo(-hw * 0.91, 0, -hw, -hh * 0.58);
  ctx.fill();
  ctx.globalAlpha = alpha * 0.62;
  fillEventMargins(ctx, hw, hh, true, 0.95);
}

export const drawRailBeamSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time, baseAlpha) => {
  if (ent.shape === 'beam' && ent.phase === 'telegraph') return;
  const hw = (ent.w ?? Math.max(240, r * 12)) * 0.5;
  const hh = (ent.h ?? Math.max(28, r * 1.5)) * 0.5;
  const gauge = Math.min(9, hh * 0.43);
  ctx.save();
  ctx.scale((ent.dirX ?? 1) < 0 ? -1 : 1, 1);
  ctx.lineJoin = 'round';
  drawBeamWake(ctx, hw, hh, '#6CAAAF', baseAlpha);

  ctx.globalAlpha = baseAlpha * 0.96;
  ctx.fillStyle = '#69CBD0';
  ctx.strokeStyle = '#394A52';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-hw, -gauge * 0.72);
  ctx.lineTo(-hw * 0.68, -gauge * 0.27);
  ctx.lineTo(-hw * 0.59, -gauge * 0.79);
  ctx.quadraticCurveTo(hw * 0.34, -gauge * 0.58, hw, 0);
  ctx.lineTo(hw * 0.4, gauge * 0.64);
  ctx.lineTo(hw * 0.5, gauge * 0.25);
  ctx.quadraticCurveTo(-hw * 0.4, gauge * 0.75, -hw, gauge * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#F1F5CF';
  ctx.beginPath();
  ctx.moveTo(-hw * 0.79, -gauge * 0.2);
  ctx.quadraticCurveTo(hw * 0.04, -gauge * 0.39, hw * 0.86, 0);
  ctx.quadraticCurveTo(hw * 0.15, gauge * 0.12, -hw * 0.79, -gauge * 0.2);
  ctx.fill();
  ctx.globalAlpha = baseAlpha * 0.66;
  drawFlowStrands(
    ctx,
    hw,
    hh,
    time * 1.45,
    4,
    ent.shape === 'beam' ? Math.sin(ent.rotation ?? 0) : 0,
  );
  ctx.restore();
};

export const drawSolarBeamSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time, baseAlpha) => {
  if (ent.shape === 'beam' && ent.phase === 'telegraph') return;
  const hw = (ent.w ?? Math.max(320, r * 14)) * 0.5;
  const hh = (ent.h ?? Math.max(56, r * 2.4)) * 0.5;
  const sway = Math.sin(time * 7) * hh * 0.12;
  ctx.save();
  ctx.scale((ent.dirX ?? 1) < 0 ? -1 : 1, 1);
  drawBeamWake(ctx, hw, hh, '#D9AA66', baseAlpha);
  ctx.globalAlpha = baseAlpha * 0.95;
  ctx.fillStyle = '#FFE0A0';
  ctx.strokeStyle = '#91623B';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-hw, -hh * 0.25);
  ctx.quadraticCurveTo(-hw * 0.53, -hh * 0.72 + sway, hw * 0.06, -hh * 0.16);
  ctx.quadraticCurveTo(hw * 0.48, hh * 0.21, hw, -hh * 0.1);
  ctx.quadraticCurveTo(hw * 0.52, hh * 0.37, hw * 0.1, hh * 0.13);
  ctx.quadraticCurveTo(-hw * 0.52, -hh * 0.24 + sway, -hw, hh * 0.27);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = baseAlpha * 0.68;
  ctx.fillStyle = '#E9A24B';
  ctx.beginPath();
  ctx.moveTo(-hw, hh * 0.2);
  ctx.bezierCurveTo(-hw * 0.45, hh * 0.86 - sway, hw * 0.32, -hh * 0.6, hw, 0);
  ctx.bezierCurveTo(hw * 0.26, -hh * 0.37, -hw * 0.4, hh * 0.94 - sway, -hw, hh * 0.2);
  ctx.fill();
  ctx.fillStyle = '#FFE4A7';
  drawFlowStrands(
    ctx,
    hw,
    hh,
    time * 0.72,
    3,
    ent.shape === 'beam' ? Math.sin(ent.rotation ?? 0) : 0,
  );
  ctx.restore();
};

export const drawBoomerangSilhouette: EntitySilhouetteDrawer = (ctx, _ent, r, time) => {
  const spin = time * 18;
  ctx.save();
  ctx.rotate(spin);

  // Swept tapered golden wind smear behind boomerang blade (no plain circle stroke)
  ctx.fillStyle = 'rgba(254, 240, 138, 0.58)';
  ctx.beginPath();
  ctx.moveTo(r * 1.06, -r * 0.48);
  ctx.quadraticCurveTo(r * 1.32, r * 0.45, -r * 0.12, r * 1.16);
  ctx.quadraticCurveTo(r * 0.72, r * 0.52, r * 0.78, -r * 0.24);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#F59E0B';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 1.02, -r * 0.52);
  ctx.quadraticCurveTo(0, -r * 0.82, r * 1.02, -r * 0.52);
  ctx.quadraticCurveTo(r * 0.25, 0, 0, r * 0.98);
  ctx.quadraticCurveTo(-r * 0.25, 0, -r * 1.02, -r * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, -r * 0.44);
  ctx.quadraticCurveTo(0, -r * 0.62, r * 0.72, -r * 0.44);
  ctx.stroke();
  ctx.restore();
};

export const drawFrostLanceSilhouette: EntitySilhouetteDrawer = (ctx, ent, r) => {
  const ang =
    Math.hypot(ent.vx, ent.vy) > 5
      ? Math.atan2(ent.vy, ent.vx)
      : Math.atan2(ent.dirY ?? 0, ent.dirX ?? 1);
  ctx.save();
  ctx.rotate(ang);

  ctx.fillStyle = '#72B3CB';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(r * 1.65, 0);
  ctx.lineTo(r * 0.25, -r * 0.56);
  ctx.lineTo(-r * 0.35, -r * 0.28);
  ctx.lineTo(-r * 1.25, -r * 0.68);
  ctx.lineTo(-r * 0.85, 0);
  ctx.lineTo(-r * 1.25, r * 0.68);
  ctx.lineTo(-r * 0.35, r * 0.28);
  ctx.lineTo(r * 0.25, r * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ACDDE3';
  ctx.beginPath();
  ctx.moveTo(-r * 0.94, -r * 0.45);
  ctx.lineTo(-r * 0.33, -r * 0.18);
  ctx.lineTo(r * 0.2, -r * 0.46);
  ctx.lineTo(r * 1.36, -r * 0.04);
  ctx.lineTo(-r * 0.67, r * 0.02);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.65, 0);
  ctx.lineTo(r * 1.35, 0);
  ctx.stroke();
  ctx.restore();
};

export const drawThrownWeaponSilhouette: EntitySilhouetteDrawer = (
  ctx,
  ent,
  r,
  time,
  baseAlpha,
  maxSpriteScale,
) => {
  const spin = time * (ent.vx >= 0 ? 16 : -16);
  const weaponKind = isPickupKind(ent.tag) ? ent.tag : null;
  const weaponDef = weaponKind ? WEAPON_BY_ID[weaponKind] : null;
  const accent = weaponDef?.color ?? ent.color ?? CANVAS_GOLD;

  ctx.save();
  ctx.rotate(spin);
  ctx.fillStyle = accent;
  ctx.globalAlpha = baseAlpha * 0.54;
  ctx.beginPath();
  ctx.moveTo(r * 1.1, -r * 0.35);
  ctx.quadraticCurveTo(r * 1.35, r * 0.48, -r * 0.45, r * 1.15);
  ctx.quadraticCurveTo(r * 1.08, r * 0.31, r * 1.1, -r * 0.35);
  ctx.fill();
  ctx.globalAlpha = baseAlpha;

  if (weaponKind) {
    drawStageItemIcon(ctx, weaponKind, r * 0.92, time, maxSpriteScale);
  } else {
    ctx.fillStyle = accent;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.1);
    ctx.lineTo(r * 0.55, -r * 0.1);
    ctx.lineTo(r * 0.25, r * 0.95);
    ctx.lineTo(-r * 0.25, r * 0.95);
    ctx.lineTo(-r * 0.55, -r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (ent.emoji) {
      ctx.font = `${Math.round(clamp(r * 0.95, 12, 32))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ent.emoji, 0, 1);
    }
  }
  ctx.restore();
};
