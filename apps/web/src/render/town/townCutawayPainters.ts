import type { TownCutawayZone } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import {
  drawCelInkHatching,
  drawCelLiquidBottle,
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { getFacadeFill } from './townArchitectureDetails.js';
import { drawLanternGlass } from './townLanternGlass.js';
import {
  drawChimneyWithSmoke,
  drawRecessedDoorway,
  drawShingledRoof,
  drawShutteredWindow,
} from './townBuildingPrimitives.js';
import { drawBracketLantern, drawHangingShopSign } from './townStreetDetails.js';

export function drawCutawayInterior(
  ctx: CanvasRenderingContext2D,
  zone: TownCutawayZone,
  groundY: number,
): void {
  const topY = groundY - zone.height;
  const isAstral = zone.facadeStyle === 'astral_refectory';
  const isBoiler = zone.facadeStyle === 'boiler_shop';

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Clip interior fills & hearth glow strictly inside the cutaway bounds so nothing bleeds below groundY
  ctx.save();
  ctx.beginPath();
  ctx.rect(zone.x, topY, zone.width, zone.height);
  ctx.clip();

  ctx.fillStyle = isAstral ? '#2D2740' : isBoiler ? '#3D3538' : '#4E3B2D';
  ctx.fillRect(zone.x, topY, zone.width, zone.height);
  ctx.fillStyle = isAstral ? '#221E33' : '#3A2B21';
  ctx.fillRect(zone.x, topY + zone.height * 0.58, zone.width, zone.height * 0.42);
  drawCelWoodGrain(ctx, zone.x + 8, topY + zone.height * 0.6, zone.width - 16, 40, 3);

  // Firelight catches the throat of the hearth and the bevel of the stone sill.
  const hx = zone.x + zone.width * 0.22;
  const hy = groundY - 46;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.fillStyle = '#57524E';
  ctx.fillRect(hx, hy, 46, 46);
  ctx.strokeRect(hx, hy, 46, 46);
  ctx.fillStyle = '#1E1A18';
  ctx.beginPath();
  ctx.roundRect(hx + 9, hy + 14, 28, 32, [10, 10, 0, 0]);
  ctx.fill();
  ctx.fillStyle = isBoiler ? '#BE6948' : '#C1834D';
  ctx.beginPath();
  ctx.moveTo(hx + 10, hy + 43);
  ctx.quadraticCurveTo(hx + 9, hy + 26, hx + 14, hy + 20);
  ctx.quadraticCurveTo(hx + 13, hy + 35, hx + 17, hy + 39);
  ctx.quadraticCurveTo(hx + 19, hy + 29, hx + 24, hy + 26);
  ctx.quadraticCurveTo(hx + 22, hy + 34, hx + 26, hy + 36);
  ctx.quadraticCurveTo(hx + 32, hy + 31, hx + 31, hy + 25);
  ctx.quadraticCurveTo(hx + 39, hy + 34, hx + 34, hy + 43);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#F2C984';
  ctx.beginPath();
  ctx.moveTo(hx + 15, hy + 43);
  ctx.quadraticCurveTo(hx + 21, hy + 39, hx + 22, hy + 34);
  ctx.quadraticCurveTo(hx + 23, hy + 42, hx + 32, hy + 39);
  ctx.lineTo(hx + 30, hy + 43);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#A47B58';
  ctx.beginPath();
  ctx.moveTo(hx + 5, hy + 43);
  ctx.lineTo(hx + 40, hy + 43);
  ctx.lineTo(hx + 31, hy + 45);
  ctx.lineTo(hx + 8, hy + 45);
  ctx.closePath();
  ctx.fill();

  // Stocked timber wall shelf + cel potion/tea bottles
  const shelfX = zone.x + zone.width * 0.48;
  const shelfY = topY + zone.height * 0.42;
  const shelfW = Math.min(180, zone.width * 0.42);
  ctx.fillStyle = '#6B4C32';
  ctx.fillRect(shelfX, shelfY, shelfW, 8);
  ctx.strokeRect(shelfX, shelfY, shelfW, 8);
  drawCelLiquidBottle(
    ctx,
    shelfX + 20,
    shelfY - 7,
    5,
    '#D95B5B',
    '#8F2D2D',
    '#F5B5B5',
    '#784824',
    1.4,
  );
  drawCelLiquidBottle(
    ctx,
    shelfX + 42,
    shelfY - 7,
    5,
    '#5E9C8E',
    '#3A6B60',
    '#B5E0D6',
    '#784824',
    1.4,
  );
  drawCelLiquidBottle(
    ctx,
    shelfX + 64,
    shelfY - 7,
    5,
    '#D9A34A',
    '#9E6E24',
    '#F5DCA8',
    '#784824',
    1.4,
  );

  for (const fx of [0.32, 0.68]) {
    const lx = zone.x + zone.width * fx;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(lx, topY);
    ctx.lineTo(lx, topY + 20);
    ctx.stroke();
    drawLanternGlass(ctx, lx - 5, topY + 20, 10, 12, 0.7);
  }
  ctx.restore();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(zone.x, topY, zone.width, zone.height);
  ctx.restore();
}

/**
 * Paints a cutaway building exterior facade in local coordinates `(0, 0) -> (zone.width, zone.height)`
 * designed to be pre-baked ONCE into an OffscreenCanvas sprite cache.
 */
export function paintCutawayFacadeBody(ctx: CanvasRenderingContext2D, zone: TownCutawayZone): void {
  const [wallCol, roofCol] = getFacadeFill(zone.facadeStyle);
  const w = zone.width;
  const h = zone.height;
  const isSnowy = zone.facadeStyle === 'stone_hall';
  const isAstral = zone.facadeStyle === 'astral_refectory';
  const isTeahouse = zone.facadeStyle === 'silk_teahouse';

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  drawChimneyWithSmoke(ctx, w * 0.77, -44, 24, 38, isAstral ? '#4A4461' : '#5F5B57');

  ctx.fillStyle = wallCol;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(24, 20, 18, 0.18)';
  ctx.fillRect(w - 34, 0, 34, h);
  drawCelInkHatching(ctx, w - 30, 18, 24, h - 42, 7, 0.75, 'rgba(24, 20, 18, 0.22)');

  ctx.fillStyle = isAstral ? '#2D2840' : '#57534E';
  ctx.fillRect(0, h - 22, w, 22);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(0, 0, w, h);
  ctx.lineWidth = 1.8;
  ctx.strokeRect(0, h - 22, w, 22);

  const beamCol = isAstral ? '#252136' : '#4A392D';
  ctx.fillStyle = beamCol;
  ctx.fillRect(6, 0, 11, h - 22);
  ctx.strokeRect(6, 0, 11, h - 22);
  ctx.fillRect(w - 17, 0, 11, h - 22);
  ctx.strokeRect(w - 17, 0, 11, h - 22);
  ctx.fillRect(0, h * 0.44, w, 10);
  ctx.strokeRect(0, h * 0.44, w, 10);
  drawCelRivetRow(ctx, 22, h * 0.44 + 5, w - 22, h * 0.44 + 5, 6, 1.4, '#B8A68A');

  const shutterCol = isAstral ? '#262236' : isTeahouse ? '#46615D' : '#594435';
  drawShutteredWindow(ctx, w * 0.14, 24, 40, 34, '#F5DE9E', shutterCol);
  drawShutteredWindow(ctx, w * 0.72, 24, 40, 34, '#F5DE9E', shutterCol);

  const doorX = w * 0.5 - 27;
  const doorH = Math.min(72, h - 30);
  const awX = doorX - 24;
  const awW = 102;
  const awY = h - doorH - 18;
  const awCols = isAstral ? ['#4E4668', '#D9D0C0'] : [roofCol, '#E4D8C1'];
  for (let i = 0; i < 6; i++) {
    const sx = awX + (awW / 6) * i;
    const sw = awW / 6;
    ctx.fillStyle = awCols[i % 2]!;
    ctx.fillRect(sx, awY, sw, 11);
    ctx.strokeRect(sx, awY, sw, 11);
    ctx.beginPath();
    ctx.arc(sx + sw * 0.5, awY + 11, sw * 0.5, 0, Math.PI);
    ctx.fill();
    strokeCelContour(ctx, 1.5);
  }

  drawRecessedDoorway(
    ctx,
    doorX,
    h,
    54,
    doorH,
    isAstral ? '#3E3654' : '#6B4C32',
    isAstral ? '#5A5273' : '#736C64',
    true,
  );
  drawBracketLantern(ctx, doorX - 8, h - doorH + 14, -1, 0.28);
  drawHangingShopSign(ctx, doorX + 62, h - doorH + 10, 1, isAstral ? '#4A4366' : '#785A3F');

  drawShingledRoof(
    ctx,
    0,
    0,
    w,
    40,
    roofCol,
    'rgba(24, 20, 18, 0.26)',
    isTeahouse ? 'hip' : 'gable',
    isSnowy,
  );
}
