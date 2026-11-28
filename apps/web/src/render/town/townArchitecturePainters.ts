import type {
  ExpandedPveTownId,
  TownCutawayFacadeStyle,
  TownCutawayZone,
  TownCycleLayer,
  WalkableTownStageDef,
} from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';

export const TOWN_CHUNK_W = 1024;
export const TOWN_BACKDROP_H = 320;

export interface TownPalette {
  readonly skyTop: string;
  readonly skyBot: string;
  readonly farSilhouette: string;
  readonly wallFill: string;
  readonly roofFill: string;
  readonly accent: string;
  readonly vesselColor: string;
}

export const TOWN_PALETTES: Readonly<Record<ExpandedPveTownId, TownPalette>> = {
  town_oakhaven: {
    skyTop: '#6C847B',
    skyBot: '#C4BE9E',
    farSilhouette: '#556354',
    wallFill: '#8B775C',
    roofFill: '#5E3C2B',
    accent: '#22C55E',
    vesselColor: '#7C4D2B',
  },
  town_frosthearth: {
    skyTop: '#4A647B',
    skyBot: '#A4B9C6',
    farSilhouette: '#44596B',
    wallFill: '#6E8190',
    roofFill: '#DCEAF2',
    accent: '#38BDF8',
    vesselColor: '#475569',
  },
  town_sunspire_oasis: {
    skyTop: '#816B79',
    skyBot: '#E0B984',
    farSilhouette: '#896248',
    wallFill: '#B89267',
    roofFill: '#D97706',
    accent: '#F59E0B',
    vesselColor: '#C2410C',
  },
  town_cinder_undercity: {
    skyTop: '#2D2030',
    skyBot: '#6B3B28',
    farSilhouette: '#36273B',
    wallFill: '#453D4B',
    roofFill: '#292524',
    accent: '#F97316',
    vesselColor: '#57534E',
  },
  town_brass_anchorage: {
    skyTop: '#263545',
    skyBot: '#607685',
    farSilhouette: '#2E3D4D',
    wallFill: '#566472',
    roofFill: '#B45309',
    accent: '#14B8A6',
    vesselColor: '#92400E',
  },
  town_starlight_cloister: {
    skyTop: '#241D38',
    skyBot: '#564778',
    farSilhouette: '#31274A',
    wallFill: '#4B4363',
    roofFill: '#1E1B4B',
    accent: '#A855F7',
    vesselColor: '#4338CA',
  },
};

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

  ctx.fillStyle = pal.skyTop;
  ctx.fillRect(0, 0, TOWN_CHUNK_W, h * 0.56);
  ctx.fillStyle = pal.skyBot;
  ctx.fillRect(0, h * 0.56, TOWN_CHUNK_W, h * 0.44);
  ctx.save();
  ctx.globalAlpha = cycleLayer === 'cycle2_crisis' ? 0.24 : 0.14;
  ctx.fillStyle = variant.lightingTintHex;
  ctx.fillRect(0, 0, TOWN_CHUNK_W, h);
  ctx.restore();

  ctx.fillStyle = pal.farSilhouette;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) {
    const bx = i * 256 + 32;
    const bh = 90 + ((i + chunkIdx) % 3) * 34;
    if (town.townId === 'town_brass_anchorage' && i === 2) {
      ctx.beginPath();
      ctx.arc(bx + 90, h - 120, 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx + 90, h - 120, 48, 0, Math.PI * 2);
      ctx.stroke();
    } else if (town.townId === 'town_frosthearth' && cycleLayer !== 'cycle1_veiled' && i === 1) {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.28);
      ctx.quadraticCurveTo(TOWN_CHUNK_W * 0.5, h * 0.14, TOWN_CHUNK_W, h * 0.28);
      ctx.stroke();
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
    } else if (town.townId === 'town_sunspire_oasis') {
      ctx.beginPath();
      ctx.arc(bx + 70, h - bh, 52, Math.PI, 0);
      ctx.lineTo(bx + 122, h);
      ctx.lineTo(bx + 18, h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Rich cel-vector town street house: stone plinth, timber pilasters, pitched gable roof & warm windows
      const topY = h - bh;
      ctx.fillStyle = pal.farSilhouette;
      ctx.fillRect(bx, topY, 152, bh);
      ctx.fillStyle = 'rgba(24, 20, 18, 0.16)';
      ctx.fillRect(bx + 114, topY, 38, bh);
      ctx.strokeRect(bx, topY, 152, bh);
      // Stone plinth & timber frame beams
      ctx.fillStyle = '#3F3A36';
      ctx.fillRect(bx, h - 18, 152, 18);
      ctx.strokeRect(bx, h - 18, 152, 18);
      ctx.fillStyle = pal.roofFill;
      ctx.beginPath();
      ctx.moveTo(bx - 12, topY + 2);
      ctx.lineTo(bx + 76, topY - 26);
      ctx.lineTo(bx + 164, topY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Warm glowing multi-pane cel windows
      ctx.fillStyle = cycleLayer === 'cycle2_crisis' ? '#F59E0B' : '#FDE68A';
      for (const wx of [bx + 26, bx + 98]) {
        ctx.fillRect(wx, topY + 22, 26, 28);
        ctx.strokeRect(wx, topY + 22, 26, 28);
        ctx.beginPath();
        ctx.moveTo(wx + 13, topY + 22);
        ctx.lineTo(wx + 13, topY + 50);
        ctx.moveTo(wx, topY + 36);
        ctx.lineTo(wx + 26, topY + 36);
        ctx.stroke();
      }
      // Hanging street lantern bracket beside house
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(bx + 162, topY + 26, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.farSilhouette;
    }
  }

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  if (variant.bannerMood === 'festive_veil') {
    const colors = ['#EF4444', '#FACC15', '#38BDF8', '#22C55E'];
    for (let x = 24; x < TOWN_CHUNK_W; x += 64) {
      ctx.fillStyle = colors[(x / 64) % colors.length]!;
      ctx.beginPath();
      ctx.moveTo(x, h - 134);
      ctx.lineTo(x + 28, h - 134);
      ctx.lineTo(x + 14, h - 108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (variant.bannerMood === 'tense_evacuation') {
    for (let x = 80; x < TOWN_CHUNK_W; x += 256) {
      ctx.fillStyle = '#78350F';
      ctx.fillRect(x, h - 54, 68, 54);
      ctx.strokeRect(x, h - 54, 68, 54);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(x + 18, h - 42, 32, 22);
      ctx.strokeRect(x + 18, h - 42, 32, 22);
    }
  } else {
    const six = ['#22C55E', '#38BDF8', '#FACC15', '#F97316', '#14B8A6', '#A855F7'];
    for (let i = 0; i < 6; i++) {
      const bx = 64 + i * 160;
      ctx.fillStyle = six[i]!;
      ctx.beginPath();
      ctx.moveTo(bx, h - 156);
      ctx.lineTo(bx + 26, h - 156);
      ctx.lineTo(bx + 26, h - 88);
      ctx.lineTo(bx + 13, h - 74);
      ctx.lineTo(bx, h - 88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

export function drawCutawayInterior(
  ctx: CanvasRenderingContext2D,
  zone: TownCutawayZone,
  groundY: number,
): void {
  const topY = groundY - zone.height;
  ctx.save();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.fillStyle = zone.facadeStyle === 'astral_refectory' ? '#2E2646' : '#4A3628';
  ctx.fillRect(zone.x, topY, zone.width, zone.height);
  ctx.strokeRect(zone.x, topY, zone.width, zone.height);

  ctx.fillStyle = zone.facadeStyle === 'boiler_shop' ? '#F97316' : '#FDE047';
  ctx.globalAlpha = 0.24;
  ctx.fillRect(zone.x + 28, topY + 26, Math.max(36, zone.width - 56), zone.height - 40);
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#33241A';
  ctx.fillRect(zone.x + 12, topY + zone.height * 0.48, zone.width - 24, 10);
  ctx.strokeRect(zone.x + 12, topY + zone.height * 0.48, zone.width - 24, 10);
  ctx.restore();
}

export function getFacadeFill(style: TownCutawayFacadeStyle): readonly [string, string] {
  switch (style) {
    case 'timber_inn':
      return ['#8B5E3C', '#5C3A21'];
    case 'stone_hall':
      return ['#64748B', '#334155'];
    case 'silk_teahouse':
      return ['#B45309', '#0F766E'];
    case 'boiler_shop':
      return ['#44403C', '#9A3412'];
    case 'harbor_tavern':
      return ['#475569', '#0F766E'];
    case 'astral_refectory':
      return ['#4338CA', '#1E1B4B'];
  }
}

export function drawWayfarerVessel(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  pal: TownPalette,
): void {
  const x = town.caravanDockX;
  const y = town.groundY - 6;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.fillStyle = pal.vesselColor;
  ctx.beginPath();
  ctx.roundRect(-78, -56, 156, 48, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(0, -56, 66, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(78, -32, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
