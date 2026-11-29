import type { PackedEntity } from '@monkeys-law/shared';
import { drawImpactFlare } from '../arena/impactFlareDraw.js';
import { CEL_INK } from '../arenaTheme.js';
import { drawStageItemIcon } from '../weapons/weaponVectorDraw.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';
import type { EngineProjectileArt } from './eventVisualInference.js';

export function faceProjectileTravel(ctx: CanvasRenderingContext2D, ent: PackedEntity): void {
  const angle =
    ent.vx || ent.vy ? Math.atan2(ent.vy, ent.vx) : Math.atan2(ent.dirY ?? 0, ent.dirX ?? 1);
  ctx.rotate(angle);
}

// All small projectile contours use a 16-unit radius and point along local +x.
function setMaterial(ctx: CanvasRenderingContext2D, radius: number, color: string): void {
  ctx.scale(radius / 16, radius / 16);
  ctx.fillStyle = color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function finishContour(ctx: CanvasRenderingContext2D): void {
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

const drawFlame: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const lift = Math.sin(time * 17 + ent.x * 0.012) * 2.3;
  setMaterial(ctx, r, ent.color);
  ctx.beginPath();
  ctx.moveTo(15, 1);
  ctx.quadraticCurveTo(14, -9, 2, -9);
  ctx.quadraticCurveTo(-5, -9, -15, -15 + lift);
  ctx.quadraticCurveTo(-13, -7, -6, -3);
  ctx.quadraticCurveTo(-15, -4, -25, -8 - lift);
  ctx.quadraticCurveTo(-19, 0, -10, 3);
  ctx.lineTo(-17, 5 + lift);
  ctx.quadraticCurveTo(0, 14, 10, 7);
  ctx.quadraticCurveTo(15, 4, 15, 1);
  finishContour(ctx);
  ctx.fillStyle = '#FFE89D';
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.quadraticCurveTo(6, -5, -2, -4);
  ctx.lineTo(1, -1);
  ctx.quadraticCurveTo(-7, 0, -12, -3 + lift);
  ctx.quadraticCurveTo(1, 9, 10, 3);
  ctx.fill();
};

const drawGale: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const bend = Math.sin(time * 11 + ent.y * 0.02) * 2;
  setMaterial(ctx, r, ent.color);
  ctx.beginPath();
  ctx.moveTo(22, -4);
  ctx.quadraticCurveTo(10, 5, -1, 8);
  ctx.quadraticCurveTo(-14, 10, -20, 1 + bend);
  ctx.quadraticCurveTo(-5, 8, 4, -2);
  ctx.quadraticCurveTo(-4, -6, -15, -9 + bend);
  ctx.quadraticCurveTo(6, -10, 22, -4);
  finishContour(ctx);
  ctx.strokeStyle = '#E6FAE4';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-9, 5 + bend);
  ctx.quadraticCurveTo(-1, 6, 12, -2);
  ctx.stroke();
  ctx.strokeStyle = ent.color;
  ctx.beginPath();
  ctx.moveTo(-14, -2 + bend);
  ctx.quadraticCurveTo(-21, -2, -26, -6 + bend);
  ctx.stroke();
};

const drawSpiritInk: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const drag = Math.sin(time * 10 + ent.x * 0.01) * 2.5;
  setMaterial(ctx, r, ent.color);
  ctx.beginPath();
  ctx.moveTo(17, -5);
  ctx.quadraticCurveTo(11, -10, 3, -6);
  ctx.quadraticCurveTo(-5, 2, -20, -2 + drag);
  ctx.lineTo(-13, 2);
  ctx.lineTo(-25, 4 + drag);
  ctx.lineTo(-13, 6);
  ctx.lineTo(-20, 9 + drag);
  ctx.quadraticCurveTo(-4, 11, 5, 4);
  ctx.quadraticCurveTo(14, -2, 17, -5);
  finishContour(ctx);
  ctx.fillStyle = '#F1D9B4';
  ctx.beginPath();
  ctx.moveTo(10, -5);
  ctx.quadraticCurveTo(5, -6, 0, -1);
  ctx.quadraticCurveTo(5, -2, 10, -5);
  ctx.fill();
};

function drawGel(
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity,
  r: number,
  time: number,
  acid: boolean,
): void {
  const pull = Math.sin(time * 12 + ent.y * 0.02) * 2;
  const neck = acid ? -21 : -15;
  setMaterial(ctx, r, ent.color);
  ctx.beginPath();
  ctx.moveTo(14, 1);
  ctx.quadraticCurveTo(14, -9, 4, -10);
  ctx.quadraticCurveTo(-4, -10, -8, -4 + pull);
  ctx.quadraticCurveTo(-13, -2, neck, -5 + pull);
  ctx.quadraticCurveTo(neck + 3, 2, -7, 4);
  ctx.quadraticCurveTo(-1, 11, 8, 9);
  ctx.quadraticCurveTo(14, 7, 14, 1);
  finishContour(ctx);
  ctx.fillStyle = acid ? '#E8F88B' : '#D4F5B8';
  ctx.beginPath();
  ctx.moveTo(9, -3);
  ctx.quadraticCurveTo(7, -9, 2, -7);
  ctx.quadraticCurveTo(-1, -4, 4, -4);
  ctx.quadraticCurveTo(8, -2, 9, -3);
  ctx.fill();
  if (acid) {
    ctx.fillStyle = ent.color;
    ctx.beginPath();
    ctx.moveTo(-18, 3 + pull);
    ctx.quadraticCurveTo(-22, 2 + pull, -25, 5);
    ctx.quadraticCurveTo(-18, 9, -18, 3 + pull);
    ctx.fill();
  }
}

const drawWisp: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const curl = Math.sin(time * 13 + ent.x * 0.014) * 3;
  setMaterial(ctx, r, '#40304E');
  ctx.beginPath();
  ctx.moveTo(14, -2);
  ctx.quadraticCurveTo(8, -11, -2, -5);
  ctx.quadraticCurveTo(-12, 1, -21, -6 + curl);
  ctx.quadraticCurveTo(-19, 5 + curl, -9, 6);
  ctx.quadraticCurveTo(5, 14, 14, -2);
  finishContour(ctx);
  ctx.fillStyle = ent.color;
  ctx.beginPath();
  ctx.moveTo(10, -3);
  ctx.quadraticCurveTo(2, -6, -4, 0);
  ctx.quadraticCurveTo(-9, 2, -13, 1 + curl);
  ctx.quadraticCurveTo(-2, 9, 10, -3);
  ctx.fill();
};

const drawElectricDart: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  setMaterial(ctx, r, ent.color);
  const hop = Math.sin(time * 24 + ent.x * 0.015) * 2;
  ctx.beginPath();
  ctx.moveTo(19, -2);
  ctx.lineTo(0, 7);
  ctx.lineTo(2, 1);
  ctx.lineTo(-22, 4 + hop);
  ctx.lineTo(-3, -6);
  ctx.lineTo(-5, -1);
  finishContour(ctx);
  ctx.strokeStyle = '#FFF3C5';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-10, 1);
  ctx.lineTo(4, -2);
  ctx.lineTo(2, 2);
  ctx.lineTo(11, 0);
  ctx.stroke();
};

const drawEdict: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const fold = Math.sin(time * 11 + ent.x * 0.017) * 2;
  setMaterial(ctx, r, '#E3CDA6');
  ctx.beginPath();
  ctx.moveTo(16, -2);
  ctx.quadraticCurveTo(7, -7, 4, -7);
  ctx.lineTo(-8, -3);
  ctx.lineTo(-17, -7 + fold);
  ctx.lineTo(-11, 3 + fold);
  ctx.lineTo(-4, 7);
  ctx.lineTo(9, 4);
  finishContour(ctx);
  ctx.fillStyle = ent.color;
  ctx.beginPath();
  ctx.moveTo(7, -5);
  ctx.lineTo(12, -2);
  ctx.lineTo(7, 3);
  ctx.lineTo(3, 2);
  ctx.closePath();
  ctx.fill();
};

const drawCoin: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  setMaterial(ctx, r, ent.color);
  const edge = 3 + Math.abs(Math.sin(time * 13 + ent.x * 0.012)) * 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 12, edge, -0.28, 0, Math.PI * 2);
  finishContour(ctx);
  ctx.strokeStyle = '#FFF0BF';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-7, 2 - edge * 0.35);
  ctx.quadraticCurveTo(-2, -edge * 0.8, 6, -edge * 0.83);
  ctx.stroke();
};

export const ENGINE_PROJECTILE_DRAWERS = {
  thorn_flame: drawFlame,
  gale_blade: drawGale,
  spirit_ink: drawSpiritInk,
  acid_splash: (ctx, ent, r, time) => drawGel(ctx, ent, r, time, true),
  slime_glob: (ctx, ent, r, time) => drawGel(ctx, ent, r, time, false),
  electric_dart: drawElectricDart,
  dark_wisp: drawWisp,
  edict_scroll: drawEdict,
  flying_coin: drawCoin,
  steel_sliver: (ctx, ent, r) => drawImpactFlare(ctx, r * 1.25, ent.color, -0.45),
  rivet_bomb: (ctx, _ent, r, time, _alpha, maxScale) =>
    drawStageItemIcon(ctx, 'bomb', r * 1.45, time, maxScale),
} satisfies Record<EngineProjectileArt, EntitySilhouetteDrawer>;
