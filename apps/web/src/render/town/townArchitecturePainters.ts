import type { TownCycleLayer, WalkableTownStageDef } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { drawCelInkHatching, drawCelRivetRow } from '../mascot/celDetailPrimitives.js';
import {
  MUTED_FESTIVE_PENNANTS,
  MUTED_REALM_PENNANTS,
  TOWN_PALETTES,
  getFacadeFill,
  paintTownSkyAndVista,
  type TownPalette,
} from './townArchitectureDetails.js';
import {
  drawChimneyWithSmoke,
  drawRecessedDoorway,
  drawShingledRoof,
  drawShutteredWindow,
} from './townBuildingPrimitives.js';
import { drawCutawayInterior, paintCutawayFacadeBody } from './townCutawayPainters.js';
import {
  drawBracketLantern,
  drawFestoonGarland,
  drawHangingShopSign,
  drawStreetFurniture,
  drawWallMountedPennant,
} from './townStreetDetails.js';
import { drawWayfarerVessel } from './townVesselPainter.js';

export {
  TOWN_PALETTES,
  drawCutawayInterior,
  drawWayfarerVessel,
  getFacadeFill,
  paintCutawayFacadeBody,
};
export type { TownPalette };

export const TOWN_CHUNK_W = 1024;
export const TOWN_BACKDROP_H = 320;

interface HouseSlot {
  readonly x: number;
  readonly w: number;
  readonly h: number;
  readonly roofMode: 'gable' | 'dome' | 'hip';
}

function buildHouseSlots(town: WalkableTownStageDef, chunkIdx: number): readonly HouseSlot[] {
  const isSunspire = town.townId === 'town_sunspire_oasis';
  const isCinder = town.townId === 'town_cinder_undercity';
  const heights = [126, 152, 114, 144] as const;
  const widths = [166, 180, 156, 174] as const;
  const xs = [26, 266, 526, 764] as const;
  return xs.map((x, i) => {
    const shift = (i + chunkIdx) % 4;
    const roofMode: 'gable' | 'dome' | 'hip' = isSunspire
      ? shift % 2 === 0
        ? 'dome'
        : 'hip'
      : isCinder
        ? 'hip'
        : 'gable';
    return {
      x,
      w: widths[shift]!,
      h: heights[shift]!,
      roofMode,
    };
  });
}

function drawBrassAstrolabeLandmark(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.strokeStyle = '#8C744A';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 68, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * 68, cy + Math.sin(a) * 68);
    ctx.stroke();
  }
  ctx.restore();
}

function paintFrontierHouse(
  ctx: CanvasRenderingContext2D,
  slot: HouseSlot,
  groundY: number,
  pal: TownPalette,
  town: WalkableTownStageDef,
  cycleLayer: TownCycleLayer,
  idx: number,
): void {
  const topY = groundY - slot.h;
  const isSnowy = town.townId === 'town_frosthearth';
  const isCloister = town.townId === 'town_starlight_cloister';
  const paneGlow = cycleLayer === 'cycle2_crisis' ? '#E8B86D' : '#F5DE9E';

  // Stone/brick chimney rising behind roof
  if (slot.roofMode !== 'dome') {
    const chX = idx % 2 === 0 ? slot.x + slot.w - 36 : slot.x + 18;
    drawChimneyWithSmoke(ctx, chX, topY - 40, 18, 34, pal.stone);
  }

  // Main exterior wall + 2-tone cel right shadow + ink hatching
  ctx.fillStyle = pal.wallFill;
  ctx.fillRect(slot.x, topY, slot.w, slot.h);
  ctx.fillStyle = pal.wallShade;
  ctx.fillRect(slot.x + slot.w * 0.72, topY, slot.w * 0.28, slot.h);
  drawCelInkHatching(ctx, slot.x + slot.w * 0.74, topY + 14, slot.w * 0.22, slot.h - 36, 7, 0.8);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(slot.x, topY, slot.w, slot.h);

  // Stone foundation plinth with masonry joints
  ctx.fillStyle = pal.stone;
  ctx.fillRect(slot.x, groundY - 20, slot.w, 20);
  ctx.strokeRect(slot.x, groundY - 20, slot.w, 20);
  ctx.lineWidth = 1.4;
  for (let mx = slot.x + 28; mx < slot.x + slot.w - 14; mx += 30) {
    ctx.beginPath();
    ctx.moveTo(mx, groundY - 20);
    ctx.lineTo(mx, groundY);
    ctx.stroke();
  }

  // Half-timber vertical pilasters & upper story cross-beam
  ctx.fillStyle = pal.timber;
  ctx.lineWidth = 1.8;
  ctx.fillRect(slot.x + 4, topY, 8, slot.h - 20);
  ctx.strokeRect(slot.x + 4, topY, 8, slot.h - 20);
  ctx.fillRect(slot.x + slot.w - 12, topY, 8, slot.h - 20);
  ctx.strokeRect(slot.x + slot.w - 12, topY, 8, slot.h - 20);
  if (slot.h >= 122) {
    const midY = topY + Math.round(slot.h * 0.45);
    ctx.fillRect(slot.x, midY, slot.w, 7);
    ctx.strokeRect(slot.x, midY, slot.w, 7);
  }

  // Pitched shingled/tiled roof with cast eave drop shadow
  drawShingledRoof(
    ctx,
    slot.x,
    topY,
    slot.w,
    slot.roofMode === 'dome' ? 32 : 28,
    pal.roofFill,
    pal.roofShade,
    slot.roofMode,
    isSnowy,
  );

  // Recessed arched/framed doorway with stone entry steps
  const doorOnLeft = idx % 2 === 0;
  const doorX = doorOnLeft ? slot.x + 26 : slot.x + slot.w - 60;
  drawRecessedDoorway(
    ctx,
    doorX,
    groundY,
    34,
    52,
    pal.timber,
    pal.stone,
    isCloister || slot.roofMode === 'dome' || idx % 2 === 0,
  );

  // Shuttered warm-glowing windows (varied layout per building)
  const lowerWinX = doorOnLeft ? slot.x + slot.w - 58 : slot.x + 28;
  drawShutteredWindow(ctx, lowerWinX, groundY - 62, 28, 28, paneGlow, pal.roofShade);
  if (slot.h >= 122) {
    drawShutteredWindow(ctx, slot.x + 28, topY + 18, 24, 24, paneGlow, pal.roofShade);
    drawShutteredWindow(ctx, slot.x + slot.w - 54, topY + 18, 24, 24, paneGlow, pal.roofShade);
  }

  // Wall-bracket-mounted wrought-iron lantern & optional hanging shop signboard
  drawBracketLantern(
    ctx,
    slot.x + slot.w,
    topY + 34,
    1,
    town.cycleVariants[cycleLayer].lanternBrightness * 0.22,
  );
  if (idx % 2 === 1) {
    drawHangingShopSign(ctx, slot.x, topY + 42, -1, pal.timber);
  }
}

export function paintTownBackdropChunk(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  cycleLayer: TownCycleLayer,
  chunkIdx: number,
): void {
  const pal = TOWN_PALETTES[town.townId];
  const variant = town.cycleVariants[cycleLayer];
  const h = TOWN_BACKDROP_H;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  paintTownSkyAndVista(ctx, town, pal, cycleLayer, chunkIdx, TOWN_CHUNK_W, h);

  if (town.townId === 'town_brass_anchorage') {
    drawBrassAstrolabeLandmark(ctx, 620, h - 142);
  }

  const slots = buildHouseSlots(town, chunkIdx);
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]!;
    paintFrontierHouse(ctx, slot, h, pal, town, cycleLayer, i);
    const next = slots[i + 1];
    if (next) {
      const gapStart = slot.x + slot.w;
      const gapW = next.x - gapStart;
      drawStreetFurniture(ctx, gapStart, gapW, h, pal, i + chunkIdx);
      // Warm eaves-hung festoon lantern/bunting garlands strictly anchored roof-to-roof
      const eaveY0 = h - slot.h + 4;
      const eaveY1 = h - next.h + 4;
      if (variant.bannerMood !== 'tense_evacuation') {
        drawFestoonGarland(
          ctx,
          slot.x + slot.w + 8,
          eaveY0,
          next.x - 8,
          eaveY1,
          4,
          variant.bannerMood === 'festive_veil',
        );
      }
    }
  }

  // Anchored cycle-mood heraldry or grounded barricades (ZERO floating unanchored banners!)
  if (variant.bannerMood === 'tense_evacuation') {
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]!;
      const bx = slot.x + slot.w + 10;
      if (bx + 54 > TOWN_CHUNK_W) continue;
      ctx.fillStyle = '#6B523B';
      ctx.fillRect(bx, h - 34, 52, 34);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(bx, h - 34, 52, 34);
      ctx.fillStyle = '#82534D';
      ctx.fillRect(bx + 10, h - 25, 32, 12);
      ctx.strokeRect(bx + 10, h - 25, 32, 12);
      drawCelRivetRow(ctx, bx + 6, h - 30, bx + 46, h - 30, 3, 1.3, '#B8A68A');
    }
  } else {
    const palette =
      variant.bannerMood === 'festive_veil' ? MUTED_FESTIVE_PENNANTS : MUTED_REALM_PENNANTS;
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]!;
      const wallMidX = slot.x + slot.w * 0.5;
      const mountY = h - slot.h + 18;
      drawWallMountedPennant(
        ctx,
        wallMidX,
        mountY,
        20,
        36,
        palette[(i + chunkIdx * 2) % palette.length]!,
      );
      if (variant.bannerMood === 'astral_dawn' && i < 2) {
        const extraX = slot.x + slot.w - 22;
        drawWallMountedPennant(ctx, extraX, mountY + 4, 16, 30, palette[(i + 4) % palette.length]!);
      }
    }
  }
}
