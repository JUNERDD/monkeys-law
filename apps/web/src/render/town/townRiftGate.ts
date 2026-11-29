import type { ExpandedPveTownId, TownCycleLayer } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { CelSpriteLruCache } from '../celSpriteCacheUtils.js';
import { strokeCelContour } from '../mascot/celDetailPrimitives.js';
import { type TownPalette, TOWN_PALETTES } from './townArchitectureDetails.js';
import { drawShingledRoof } from './townBuildingPrimitives.js';
import { drawBracketLantern } from './townStreetDetails.js';

const frames = new CelSpriteLruCache(9, 'town-rift-gatehouse');
const EAST_RETURN = [39, -49, 66, -43, 70, -36, 90, -34, 88, -2, 36, 0];
const WEST_RETURN = [-94, -31, -77, -32, -73, -43, -42, -48, -36, 0, -92, 1];
const WEST_CAP = [-97, -32, -78, -36, -73, -45, -41, -52, -38, -46, -69, -40, -74, -30, -93, -26];
const EAST_CAP = [38, -52, 68, -47, 73, -39, 93, -36, 91, -31, 69, -34, 63, -41, 37, -45];
const STEP = [-55, -2, 43, -3, 56, 3, 53, 8, -66, 7, -62, 2];
const ARCH_FACE = [-45, 0, -45, -70, -39, -83, -17, -96, 16, -96, 41, -83, 48, -68, 48, 1];
const WEST_REVEAL = [-27, -2, -27, -58, -20, -71, -12, -75, -18, -57, -18, -6];
const KEYSTONE = [-7, -93, 8, -93, 6, -77, -4, -76];
const CLOISTER_CROWN = [
  -42, -91, -28, -92, -23, -109, -14, -101, 1, -122, 16, -103, 24, -110, 30, -95, 42, -91, 38, -87,
  -39, -87,
];
const FOUNDRY_CROWN = [
  -48, -87, -48, -96, -28, -98, -23, -104, 28, -102, 31, -96, 48, -94, 46, -86,
];
const HARBOR_BEAM = [-55, -93, -49, -100, -24, -98, 39, -101, 55, -97, 49, -91, -29, -90];
const OASIS_SHADE = [
  -51, -90, -31, -102, 8, -105, 49, -90, 43, -82, 29, -86, 19, -81, 9, -85, -5, -81, -18, -87, -36,
  -82,
];

function piece(
  ctx: CanvasRenderingContext2D,
  points: readonly number[],
  color: string,
  ink = 2.5,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.closePath();
  ctx.fill();
  if (ink > 0) strokeCelContour(ctx, ink);
}

function traceDoorway(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.lineTo(-28, -54);
  ctx.bezierCurveTo(-28, -80, 3, -91, 21, -70);
  ctx.quadraticCurveTo(30, -63, 30, -48);
  ctx.lineTo(30, 0);
  ctx.closePath();
}

function drawPassage(ctx: CanvasRenderingContext2D, p: TownPalette): void {
  ctx.save();
  traceDoorway(ctx);
  ctx.clip();
  ctx.fillStyle = p.skyMid;
  ctx.fillRect(-29, -89, 60, 90);
  ctx.fillStyle = p.farSilhouette;
  ctx.beginPath();
  ctx.moveTo(-30, -48);
  ctx.quadraticCurveTo(-17, -58, -8, -45);
  ctx.quadraticCurveTo(3, -51, 15, -45);
  ctx.quadraticCurveTo(21, -54, 33, -50);
  ctx.lineTo(33, 1);
  ctx.lineTo(-30, 1);
  ctx.fill();
  ctx.fillStyle = p.wallFill;
  ctx.beginPath();
  ctx.moveTo(9, -42);
  ctx.bezierCurveTo(-1, -34, 16, -33, 4, -25);
  ctx.quadraticCurveTo(-6, -17, -26, 1);
  ctx.lineTo(36, 1);
  ctx.quadraticCurveTo(4, -16, 12, -26);
  ctx.bezierCurveTo(18, -36, 7, -36, 13, -42);
  ctx.closePath();
  ctx.fill();
  piece(ctx, WEST_REVEAL, p.roofShade, 1.6);
  ctx.restore();
  traceDoorway(ctx);
  strokeCelContour(ctx, 2.7);
}

function drawMasonry(ctx: CanvasRenderingContext2D, p: TownPalette): void {
  piece(ctx, WEST_RETURN, p.wallShade);
  piece(ctx, EAST_RETURN, p.wallShade);
  piece(ctx, WEST_CAP, p.stone);
  piece(ctx, EAST_CAP, p.stone);
  piece(ctx, ARCH_FACE, p.wallFill, 3);
  ctx.strokeStyle = p.wallShade;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const y = -16 - i * 15;
    ctx.moveTo(-44, y + 2);
    ctx.lineTo(-27, y);
    ctx.moveTo(30, y - 1);
    ctx.lineTo(46, y + 1);
  }
  ctx.moveTo(-62, -31);
  ctx.lineTo(-63, -20);
  ctx.lineTo(-85, -19);
  ctx.moveTo(78, -29);
  ctx.lineTo(77, -17);
  ctx.lineTo(87, -16);
  ctx.moveTo(-40, -72);
  ctx.lineTo(-26, -66);
  ctx.moveTo(-27, -87);
  ctx.lineTo(-18, -74);
  ctx.moveTo(25, -88);
  ctx.lineTo(17, -73);
  ctx.moveTo(42, -72);
  ctx.lineTo(29, -65);
  ctx.stroke();
  drawPassage(ctx, p);
  piece(ctx, KEYSTONE, p.stone, 1.7);
  piece(ctx, STEP, p.stone, 2.3);
  ctx.strokeStyle = p.wallFill;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-59, 3);
  ctx.quadraticCurveTo(-31, 3, -18, 2);
  ctx.moveTo(9, 2);
  ctx.lineTo(47, 2);
  ctx.stroke();
}

function drawTownCrown(
  ctx: CanvasRenderingContext2D,
  town: ExpandedPveTownId,
  p: TownPalette,
): void {
  switch (town) {
    case 'town_oakhaven':
    case 'town_frosthearth':
      drawShingledRoof(
        ctx,
        -42,
        -90,
        86,
        town === 'town_oakhaven' ? 19 : 28,
        p.roofFill,
        p.roofShade,
        town === 'town_oakhaven' ? 'hip' : 'gable',
        town === 'town_frosthearth',
      );
      break;
    case 'town_sunspire_oasis':
      piece(ctx, OASIS_SHADE, p.canopyColor);
      ctx.strokeStyle = p.cloudShade;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-33, -88);
      ctx.quadraticCurveTo(-16, -98, 6, -101);
      ctx.stroke();
      break;
    case 'town_cinder_undercity':
      piece(ctx, FOUNDRY_CROWN, p.accent);
      ctx.fillStyle = p.wallFill;
      for (let x = -38; x < 45; x += 19) {
        ctx.beginPath();
        ctx.arc(x, -92, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'town_brass_anchorage':
      piece(ctx, HARBOR_BEAM, p.timber);
      ctx.strokeStyle = '#B2996B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-44, -97);
      ctx.bezierCurveTo(-38, -76, -21, -88, -15, -96);
      ctx.moveTo(17, -97);
      ctx.bezierCurveTo(24, -84, 34, -85, 42, -98);
      ctx.stroke();
      break;
    case 'town_starlight_cloister':
      piece(ctx, CLOISTER_CROWN, p.accent);
      ctx.strokeStyle = p.cloudShade;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(1, -117);
      ctx.lineTo(1, -101);
      ctx.lineTo(8, -95);
      ctx.stroke();
      break;
  }
}

function paintGatehouse(ctx: CanvasRenderingContext2D, town: ExpandedPveTownId): void {
  const p = TOWN_PALETTES[town];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = CEL_INK;
  drawMasonry(ctx, p);
  drawTownCrown(ctx, town, p);
  drawBracketLantern(ctx, -40, -64, -1, p.isNight ? 0.34 : 0.21);
}

const GATE_FRAMES = Object.fromEntries(
  (Object.keys(TOWN_PALETTES) as ExpandedPveTownId[]).map((town) => [
    town,
    [1, 1.5, 2].map((rasterScale) => ({
      key: town + '-' + rasterScale,
      spec: {
        width: 208,
        height: 141,
        originX: 104,
        originY: 128,
        rasterScale,
        requireFullCanvas2d: true,
      },
      paint: (ctx: CanvasRenderingContext2D) => paintGatehouse(ctx, town),
    })),
  ]),
);

/** Only the masonry and the view down the lane are cached. The crossing moves inside the opening. */
export function drawTownRiftGate(
  ctx: CanvasRenderingContext2D,
  town: ExpandedPveTownId,
  cycle: TownCycleLayer,
  time: number,
  focused: boolean,
  maxScale: number,
): void {
  const entry = GATE_FRAMES[town]![maxScale >= 2 ? 2 : maxScale >= 1.5 ? 1 : 0]!;
  if (!frames.drawOrBake(ctx, entry.key, entry.spec, entry.paint)) entry.paint(ctx);
  const active = cycle === 'act5_convergence';
  ctx.save();
  ctx.fillStyle = active ? '#F5D38C' : '#A4CDC4';
  const amount = focused ? 0.79 : 0.49;
  for (let i = 0; i < (focused ? 4 : 2); i++) {
    const f = (time * 0.36 + i * 0.371 + 0.15) % 1;
    const x = Math.sin(f * 4 + i * 1.72) * (15 - f * 10) + f * 6;
    const y = -6 - f * 36;
    const w = (2.2 - f * 1.4) * (0.75 + (i % 2) * 0.25);
    ctx.globalAlpha = Math.sin(f * Math.PI) * amount;
    ctx.beginPath();
    ctx.moveTo(x - w * 2, y + w);
    ctx.quadraticCurveTo(x, y - w, x + w, y - w * 0.7);
    ctx.quadraticCurveTo(x + w, y + w, x - w * 2, y + w);
    ctx.fill();
  }
  ctx.globalAlpha = amount * (0.76 + 0.14 * Math.sin(time * 1.8));
  ctx.beginPath();
  ctx.moveTo(-24, -1);
  ctx.quadraticCurveTo(-8, -2, 13, -1);
  ctx.quadraticCurveTo(5, 1, -25, 1);
  ctx.fill();
  ctx.restore();
}

export function clearTownRiftGateCache(ctx?: CanvasRenderingContext2D): void {
  frames.clear(ctx);
}
