import type {
  ExpandedPveTownId,
  TownCutawayFacadeStyle,
  TownCycleLayer,
  WalkableTownStageDef,
} from '@monkeys-law/shared';

export interface TownPalette {
  readonly skyTop: string;
  readonly skyMid: string;
  readonly skyBot: string;
  readonly cloudFill: string;
  readonly cloudShade: string;
  readonly farSilhouette: string;
  readonly wallFill: string;
  readonly wallShade: string;
  readonly roofFill: string;
  readonly roofShade: string;
  readonly timber: string;
  readonly stone: string;
  readonly accent: string;
  readonly vesselColor: string;
  readonly canopyColor: string;
  readonly isNight?: boolean;
}

/**
 * Low-saturation matte storybook town palettes (`HSL Saturation <= 28%`) so vivid actors,
 * warm lanterns, and interactive props pop cleanly against calm architectural backdrops.
 */
export const TOWN_PALETTES: Readonly<Record<ExpandedPveTownId, TownPalette>> = {
  town_oakhaven: {
    skyTop: '#738580',
    skyMid: '#96A496',
    skyBot: '#C9C3AE',
    cloudFill: '#E4DFD1',
    cloudShade: '#C5BFB0',
    farSilhouette: '#5D685E',
    wallFill: '#9A8D7B',
    wallShade: '#7C7060',
    roofFill: '#6E5347',
    roofShade: '#513C33',
    timber: '#544438',
    stone: '#6A6760',
    accent: '#637C5F',
    vesselColor: '#6D5643',
    canopyColor: '#5F7462',
  },
  town_frosthearth: {
    skyTop: '#5A6D7E',
    skyMid: '#7E93A3',
    skyBot: '#B6C3CC',
    cloudFill: '#DEE5EA',
    cloudShade: '#B8C5CE',
    farSilhouette: '#4E5E6B',
    wallFill: '#7B8892',
    wallShade: '#5E6B75',
    roofFill: '#53626E',
    roofShade: '#3D4953',
    timber: '#4F4741',
    stone: '#6D767E',
    accent: '#5D7B8E',
    vesselColor: '#56626D',
    canopyColor: '#687F8E',
  },
  town_sunspire_oasis: {
    skyTop: '#7A6D76',
    skyMid: '#A89588',
    skyBot: '#CFC2AC',
    cloudFill: '#E2DBD0',
    cloudShade: '#C9BFAF',
    farSilhouette: '#7D695A',
    wallFill: '#B39C82',
    wallShade: '#8E7A64',
    roofFill: '#866852',
    roofShade: '#664F3F',
    timber: '#5C483B',
    stone: '#8A7E70',
    accent: '#5A7A76',
    vesselColor: '#7F614C',
    canopyColor: '#5E7B76',
  },
  town_cinder_undercity: {
    skyTop: '#322B34',
    skyMid: '#493B3F',
    skyBot: '#694F44',
    cloudFill: '#6E5C5A',
    cloudShade: '#504243',
    farSilhouette: '#3A323D',
    wallFill: '#534B56',
    wallShade: '#3E3741',
    roofFill: '#433A39',
    roofShade: '#312B2B',
    timber: '#483E3A',
    stone: '#4D484C',
    accent: '#85614C',
    vesselColor: '#574D4B',
    canopyColor: '#7D5B49',
    isNight: true,
  },
  town_brass_anchorage: {
    skyTop: '#333F4B',
    skyMid: '#4E5E6B',
    skyBot: '#768691',
    cloudFill: '#B3BFC6',
    cloudShade: '#8F9EA8',
    farSilhouette: '#38444E',
    wallFill: '#65707A',
    wallShade: '#4D5760',
    roofFill: '#755C4B',
    roofShade: '#59463A',
    timber: '#4E433B',
    stone: '#5E666D',
    accent: '#507370',
    vesselColor: '#6E5644',
    canopyColor: '#51706D',
    isNight: true,
  },
  town_starlight_cloister: {
    skyTop: '#292538',
    skyMid: '#3D3752',
    skyBot: '#5B5470',
    cloudFill: '#7A738E',
    cloudShade: '#5D5770',
    farSilhouette: '#342E46',
    wallFill: '#4E4863',
    wallShade: '#3A354C',
    roofFill: '#2D2840',
    roofShade: '#211D30',
    timber: '#3B3447',
    stone: '#544F66',
    accent: '#6D6288',
    vesselColor: '#48415E',
    canopyColor: '#655B80',
    isNight: true,
  },
};

export const MUTED_FESTIVE_PENNANTS = ['#8E5B56', '#9B8960', '#5E7582', '#5F7963'] as const;
export const MUTED_REALM_PENNANTS = [
  '#5E7862',
  '#5C7484',
  '#9A8B63',
  '#8E6A54',
  '#557572',
  '#6D6282',
] as const;

export function getFacadeFill(style: TownCutawayFacadeStyle): readonly [string, string] {
  switch (style) {
    case 'timber_inn':
      return ['#8B7660', '#634A3C'];
    case 'stone_hall':
      return ['#6F7982', '#47535E'];
    case 'silk_teahouse':
      return ['#997B5E', '#4F6C68'];
    case 'boiler_shop':
      return ['#565054', '#6B4D41'];
    case 'harbor_tavern':
      return ['#5D6873', '#496663'];
    case 'astral_refectory':
      return ['#36314A', '#262236'];
  }
}

export function drawTownSkyCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  fill: string,
  shade: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(-48, 10);
    ctx.quadraticCurveTo(-50, -4, -30, -5);
    ctx.quadraticCurveTo(-22, -20, -4, -16);
    ctx.quadraticCurveTo(12, -24, 28, -9);
    ctx.quadraticCurveTo(46, -9, 48, 10);
    ctx.closePath();
  };
  ctx.fillStyle = fill;
  trace();
  ctx.fill();
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(-46, 10);
  ctx.quadraticCurveTo(-10, 2, 22, 4);
  ctx.lineTo(46, 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.34)';
  ctx.lineWidth = 1.5 / Math.max(0.6, scale);
  trace();
  ctx.stroke();
  ctx.restore();
}

export function paintTownSkyAndVista(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  pal: TownPalette,
  cycleLayer: TownCycleLayer,
  chunkIdx: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = pal.skyTop;
  ctx.fillRect(0, 0, w, h * 0.34);
  ctx.fillStyle = pal.skyMid;
  ctx.fillRect(0, h * 0.34, w, h * 0.3);
  ctx.fillStyle = pal.skyBot;
  ctx.fillRect(0, h * 0.64, w, h * 0.36);

  if (pal.isNight) {
    ctx.fillStyle = '#E6E0D0';
    for (let i = 0; i < 16; i++) {
      const sx = ((i * 73 + chunkIdx * 41) % (w - 30)) + 15;
      const sy = 14 + ((i * 37) % Math.floor(h * 0.38));
      ctx.globalAlpha = 0.25 + (i % 3) * 0.16;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 4 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const clouds: readonly [number, number, number][] = [
    [120 + (chunkIdx % 2) * 36, 48, 0.92],
    [410 - (chunkIdx % 2) * 24, 34, 1.08],
    [710 + (chunkIdx % 2) * 18, 56, 0.86],
    [930, 40, 0.95],
  ];
  for (const [cx, cy, sc] of clouds) {
    drawTownSkyCloud(ctx, cx, cy, sc, pal.cloudFill, pal.cloudShade);
  }

  if (town.townId === 'town_frosthearth' && cycleLayer !== 'cycle1_veiled') {
    ctx.save();
    ctx.strokeStyle = '#C9A85C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.34);
    ctx.quadraticCurveTo(w * 0.5, h * 0.16, w, h * 0.34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = pal.farSilhouette;
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.38)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 64) {
    const idx = Math.floor(x / 64) + chunkIdx * 5;
    const ridge =
      town.townId === 'town_frosthearth'
        ? 112 + (idx % 2 === 0 ? 46 : 12) + ((idx * 17) % 18)
        : 92 + ((idx * 23) % 34) + (idx % 3 === 0 ? 22 : 0);
    ctx.lineTo(x, h - ridge);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  for (let i = 0; i < 3; i++) {
    const lx = 190 + i * 330 + (chunkIdx % 2) * 32;
    const lh = 148 + (i % 2) * 28;
    ctx.fillStyle = pal.farSilhouette;
    if (town.townId === 'town_starlight_cloister') {
      ctx.beginPath();
      ctx.moveTo(lx - 14, h);
      ctx.lineTo(lx - 11, h - lh);
      ctx.lineTo(lx, h - lh - 30);
      ctx.lineTo(lx + 11, h - lh);
      ctx.lineTo(lx + 14, h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (town.townId === 'town_brass_anchorage') {
      ctx.fillRect(lx - 4, h - lh - 12, 8, lh + 12);
      ctx.strokeRect(lx - 4, h - lh - 12, 8, lh + 12);
      ctx.beginPath();
      ctx.moveTo(lx - 26, h - lh + 10);
      ctx.lineTo(lx + 26, h - lh + 10);
      ctx.stroke();
    } else if (town.townId === 'town_sunspire_oasis') {
      ctx.beginPath();
      ctx.arc(lx, h - lh + 26, 22, Math.PI, 0);
      ctx.lineTo(lx + 22, h);
      ctx.lineTo(lx - 22, h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(lx - 14, h - lh, 28, lh);
      ctx.strokeRect(lx - 14, h - lh, 28, lh);
      ctx.beginPath();
      ctx.moveTo(lx - 18, h - lh);
      ctx.lineTo(lx, h - lh - 22);
      ctx.lineTo(lx + 18, h - lh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();

  const variant = town.cycleVariants[cycleLayer];
  ctx.save();
  ctx.globalAlpha = cycleLayer === 'cycle2_crisis' ? 0.16 : 0.09;
  ctx.fillStyle = variant.lightingTintHex;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
