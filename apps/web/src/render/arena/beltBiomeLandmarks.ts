import { CEL_INK, CEL_SHADOW_COLOR } from '../arenaTheme.js';
import { paintExpansionLandmarkBody } from './beltBiomeLandmarksExpansion.js';
import {
  createOffscreen2d,
  fillStrokeClosed,
  quantizeBeltBakeScale,
  releaseOffscreenSurface,
  type BeltBiomeSpec,
  type BeltLandmarkKind,
} from './beltBiomePalettes.js';
import { coalBowl, fixtureLine, lampGlass, stoneFoot } from './beltLandmarkFixtures.js';
import { drawLandmarkLight } from './beltLandmarkLight.js';
import { BELT_WALL_STRIP_W } from './beltMidWallsOutdoor.js';
import { registerPanoramaCacheCleaner } from './beltScrollRoadCache.js';
import type { ResolvedGraphicsProfile } from './types.js';

const STAMP_W = 84;
const STAMP_H = 92;
const ANCHOR_X = 42;
const ANCHOR_Y = 78;
const WALL_PAIR_WIDTH = 2 * BELT_WALL_STRIP_W;
// World positions over the same two wall strips. Gate piers are paired; isolated outcrops are sparse.
const STATIONS: Record<BeltLandmarkKind, readonly number[]> = {
  brazier: [415, 661, 1417, 1862],
  lantern_post: [172, 726, 960, 1655],
  spore_shroom: [246, 377, 1128, 1660, 1818],
  frost_obelisk: [210, 970, 1623],
  forge_cauldron: [253, 857, 1109, 1760],
  holo_pylon: [372, 694, 1395, 1728],
  abyss_lantern: [307, 1049, 1448],
  astral_brazier: [181, 730, 1298, 1554],
  bazaar_brazier: [122, 471, 1192, 1571],
  shrine_lantern: [295, 521, 1246, 1717],
  harbor_beacon: [218, 1025, 1622],
  decree_obelisk: [367, 889, 1653],
};

interface CachedLandmarkStamp {
  readonly biome: BeltBiomeSpec;
  readonly scale: number;
  readonly surface: CanvasImageSource;
}

const landmarkStampCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedLandmarkStamp>();

export function clearBeltLandmarkCache(ctx: CanvasRenderingContext2D): void {
  const existing = landmarkStampCacheByCtx.get(ctx);
  if (!existing) return;
  releaseOffscreenSurface(existing.surface);
  landmarkStampCacheByCtx.delete(ctx);
}

registerPanoramaCacheCleaner(clearBeltLandmarkCache);

function courtyardBrazier(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  stoneFoot(ctx, 14, b);
  // Three forged straps gather at a bronze pin and splay onto the cool paving.
  ctx.beginPath();
  ctx.moveTo(-11, -6);
  ctx.quadraticCurveTo(-4, -12, -6, -20);
  ctx.lineTo(-10, -24);
  ctx.lineTo(-7, -25);
  ctx.quadraticCurveTo(-1, -19, 0, -13);
  ctx.quadraticCurveTo(2, -22, 8, -25);
  ctx.lineTo(11, -24);
  ctx.quadraticCurveTo(4, -15, 10, -7);
  ctx.lineTo(7, -6);
  ctx.lineTo(1, -13);
  ctx.lineTo(-2, -7);
  ctx.lineTo(-4, -7);
  ctx.lineTo(-2, -14);
  ctx.lineTo(-8, -6);
  fillStrokeClosed(ctx, '#565C57', CEL_INK, 1.8);
  fixtureLine(ctx, '#A29571', 1.5, -6.7, -21.5, -4.5, -17.5);
  fixtureLine(ctx, '#A48152', 2.2, -3.5, -15.7, 3.6, -16);
  coalBowl(ctx, -30, 16.5, 9, '#585C55', '#A29476');
}

function riverLamp(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  stoneFoot(ctx, 11, b);
  ctx.beginPath();
  ctx.moveTo(-6, -7);
  ctx.lineTo(-5, -57);
  ctx.lineTo(1, -61);
  ctx.lineTo(4, -8);
  fillStrokeClosed(ctx, b.wood[0], CEL_INK, 2.4);
  fixtureLine(ctx, b.wood[1], 2, 0.5, -48, 1.4, -12);
  fixtureLine(ctx, CEL_INK, 4.5, 1, -43, 13.5, -55);
  fixtureLine(ctx, b.wood[0], 2.1, 1, -43, 13.5, -55);
  fixtureLine(ctx, CEL_INK, 5.5, -5, -56, 22, -57);
  fixtureLine(ctx, '#9C8161', 2.4, -5, -56.5, 22, -57.5);
  fixtureLine(ctx, '#755A3F', 2.1, 17, -56, 17, -49);
  lampGlass(ctx, 17, -33, 7.5, 12.5, '#A0784F', '#715B47', '#64584C');
  ctx.beginPath();
  ctx.moveTo(7, -45);
  ctx.lineTo(13, -48);
  ctx.lineTo(16, -51);
  ctx.lineTo(20, -49);
  ctx.lineTo(26, -45);
  fillStrokeClosed(ctx, '#53615B', CEL_INK, 1.9);
  fixtureLine(ctx, '#B59A68', 1.2, 9.8, -45.5, 16.5, -46.5);
}

function fungalCluster(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.quadraticCurveTo(-14, -5, -10, -6);
  ctx.quadraticCurveTo(-4, -15, -8, -31);
  ctx.lineTo(-2, -32);
  ctx.quadraticCurveTo(5, -17, -3, -6);
  ctx.quadraticCurveTo(7, -1, 9, -9);
  ctx.quadraticCurveTo(11, -17, 8, -24);
  ctx.lineTo(13, -24);
  ctx.quadraticCurveTo(17, -11, 12, -5);
  ctx.lineTo(19, -1);
  ctx.quadraticCurveTo(3, 3, -20, 0);
  fillStrokeClosed(ctx, '#ACAA87', CEL_INK, 2.1);
  fixtureLine(ctx, '#7A805F', 1.8, -4, -28, -2.5, -14);
  ctx.beginPath();
  ctx.moveTo(-23, -33);
  ctx.bezierCurveTo(-17, -38, -17, -47, -8, -47);
  ctx.bezierCurveTo(2, -48, 5, -38, 12, -35);
  ctx.quadraticCurveTo(-1, -27, -23, -33);
  fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.2);
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.quadraticCurveTo(4, -34, 10, -34);
  ctx.quadraticCurveTo(16, -34, 21, -26);
  ctx.quadraticCurveTo(13, -20, 0, -24);
  fillStrokeClosed(ctx, b.accent[0], CEL_INK, 2.0);
  ctx.beginPath();
  ctx.moveTo(-16.5, -33.8);
  ctx.quadraticCurveTo(-11, -31, -7, -31.5);
  ctx.moveTo(-12, -34.2);
  ctx.lineTo(-7, -32);
  ctx.moveTo(-1, -33.4);
  ctx.lineTo(-4, -31.6);
  ctx.strokeStyle = '#A0B087';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  fixtureLine(ctx, '#BAC595', 1.7, -13, -42, -10, -43.5);
  fixtureLine(ctx, b.wall[2], 2, -15, -1.5, -9, -4.2);
}

function frostStone(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  stoneFoot(ctx, 16, b);
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.lineTo(-14, -29);
  ctx.lineTo(-11, -27);
  ctx.lineTo(-11, -42);
  ctx.lineTo(-2, -64);
  ctx.lineTo(7, -48);
  ctx.lineTo(8, -28);
  ctx.lineTo(15, -38);
  ctx.lineTo(12, -11);
  ctx.lineTo(6, -6);
  fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.5);
  ctx.beginPath();
  ctx.moveTo(-2, -61);
  ctx.lineTo(6, -47);
  ctx.lineTo(7, -22);
  ctx.lineTo(1, -8);
  ctx.lineTo(-4.7, -52);
  fillStrokeClosed(ctx, b.wall[0]);
  ctx.beginPath();
  ctx.moveTo(13, -34);
  ctx.lineTo(10, -12);
  ctx.lineTo(4, -8);
  fillStrokeClosed(ctx, b.curb[1]);
  fixtureLine(ctx, b.accent[0], 1.25, -10.5, -27, -7, -15);
}

function foundryCrucible(ctx: CanvasRenderingContext2D): void {
  fixtureLine(ctx, CEL_INK, 5, -8, -10, -15, -1);
  fixtureLine(ctx, CEL_INK, 5, 9, -11, 14, -1);
  ctx.beginPath();
  ctx.moveTo(-17, -26);
  ctx.bezierCurveTo(-22, -1, 20, 3, 18, -26);
  fillStrokeClosed(ctx, '#484845', CEL_INK, 2.7);
  ctx.beginPath();
  ctx.moveTo(-16, -22);
  ctx.quadraticCurveTo(-14, -10, -4, -8);
  ctx.lineTo(-1, -8);
  ctx.quadraticCurveTo(-9, -14, -9, -22);
  fillStrokeClosed(ctx, '#78624E');
  fixtureLine(ctx, '#B3673E', 2, -9.5, -17, -7.5, -13);
  fixtureLine(ctx, '#B3673E', 2, -4.2, -15.4, -2, -11.5);
  fixtureLine(ctx, CEL_INK, 4, -21, -26, -19, -21);
  fixtureLine(ctx, CEL_INK, 4, 21, -27, 20, -22);
  coalBowl(ctx, -29, 19.5, 5, '#474545', '#AC8059');
}

function conduit(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(-10, -25);
  ctx.lineTo(-8, -29);
  ctx.lineTo(8, -29);
  ctx.lineTo(11, -25);
  ctx.lineTo(14, 0);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.5);
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(3, -27, 4.5, 23);
  lampGlass(ctx, 0, -33, 8, 12, '#485C6B', '#334453', b.accent[0]);
  fixtureLine(ctx, CEL_INK, 5.4, -8, -29, -10, -48);
  fixtureLine(ctx, CEL_INK, 5.4, 8, -29, 10, -48);
  fixtureLine(ctx, '#768289', 1.8, -9.2, -33, -10.7, -46);
  fixtureLine(ctx, b.wall[2], 3.2, -8.8, -47, 8.8, -47);
  fixtureLine(ctx, b.accent[0], 1.3, -6, -20, 1.8, -20);
}

function deepLamp(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  stoneFoot(ctx, 13, b);
  ctx.beginPath();
  ctx.moveTo(-10, -6);
  ctx.quadraticCurveTo(-5, -20, -10, -34);
  ctx.lineTo(10, -34);
  ctx.quadraticCurveTo(6, -22, 11, -6);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.4);
  fixtureLine(ctx, b.wall[1], 2.8, 3, -29, 4.8, -9);
  lampGlass(ctx, 0, -39, 9, 14, '#396C69', '#345454', '#798578');
  ctx.beginPath();
  ctx.moveTo(-13, -53);
  ctx.quadraticCurveTo(-8, -53, -7, -57);
  ctx.quadraticCurveTo(-3, -55, 0, -61);
  ctx.quadraticCurveTo(3, -56, 9, -58);
  ctx.lineTo(12, -53);
  fillStrokeClosed(ctx, b.curb[1], CEL_INK, 2.1);
  fixtureLine(ctx, '#99896A', 1.5, -7.4, -33, 3, -33.5);
}

function paintLandmarkStaticBody(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  ctx.save();
  ctx.translate(ANCHOR_X, ANCHOR_Y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = CEL_SHADOW_COLOR;
  ctx.beginPath();
  ctx.ellipse(1, 1.5, 17, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  switch (b.landmarkKind) {
    case 'brazier':
      courtyardBrazier(ctx, b);
      break;
    case 'lantern_post':
      riverLamp(ctx, b);
      break;
    case 'spore_shroom':
      fungalCluster(ctx, b);
      break;
    case 'frost_obelisk':
      frostStone(ctx, b);
      break;
    case 'forge_cauldron':
      foundryCrucible(ctx);
      break;
    case 'holo_pylon':
      conduit(ctx, b);
      break;
    case 'abyss_lantern':
      deepLamp(ctx, b);
      break;
    default:
      paintExpansionLandmarkBody(ctx, b);
  }
  ctx.restore();
}

function getOrBakeLandmarkStamp(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  scale: number,
): CachedLandmarkStamp | null {
  const existing = landmarkStampCacheByCtx.get(ctx);
  if (existing?.biome === b && existing.scale === scale) return existing;
  const off = createOffscreen2d(STAMP_W * scale, STAMP_H * scale);
  if (!off) return null;
  off.ctx.save();
  if (scale !== 1) off.ctx.scale(scale, scale);
  paintLandmarkStaticBody(off.ctx, b);
  off.ctx.restore();
  releaseOffscreenSurface(existing?.surface);
  const stamp = { biome: b, scale, surface: off.surface };
  landmarkStampCacheByCtx.set(ctx, stamp);
  return stamp;
}

export function drawBeltHorizonLandmarks(
  ctx: CanvasRenderingContext2D,
  left: number,
  right: number,
  baseY: number,
  b: BeltBiomeSpec,
  time: number,
  dpr = 1,
  profile?: ResolvedGraphicsProfile,
): void {
  const stamp = getOrBakeLandmarkStamp(ctx, b, quantizeBeltBakeScale(dpr, profile));
  const stations = STATIONS[b.landmarkKind];
  const start = Math.floor((left - ANCHOR_X) / WALL_PAIR_WIDTH) * WALL_PAIR_WIDTH;
  for (let section = start; section <= right + ANCHOR_X; section += WALL_PAIR_WIDTH) {
    for (let i = 0; i < stations.length; i++) {
      const bx = section + stations[i]!;
      if (bx < left - ANCHOR_X || bx > right + ANCHOR_X) continue;
      if (stamp && typeof ctx.drawImage === 'function') {
        ctx.drawImage(stamp.surface, bx - ANCHOR_X, baseY - ANCHOR_Y, STAMP_W, STAMP_H);
      } else {
        ctx.save();
        ctx.translate(bx - ANCHOR_X, baseY - ANCHOR_Y);
        paintLandmarkStaticBody(ctx, b);
        ctx.restore();
      }
      drawLandmarkLight(ctx, bx, baseY, b, time);
    }
  }
}
