import { MAP_BY_ID } from '@monkeys-law/shared';
import type { MapThemeStyle, PackedArena } from '@monkeys-law/shared';

export type CataclysmKind = 'spores' | 'embers' | 'ice' | 'ink' | 'void';

export interface CataclysmPalette {
  readonly kind: CataclysmKind;
  readonly deepFill: string;
  readonly midFill: string;
  readonly rimHighlight: string;
  readonly moteColor: string;
  readonly jagged: boolean;
}

const PALETTE_SPORES: CataclysmPalette = {
  kind: 'spores',
  deepFill: '#1B2E22',
  midFill: '#2E6F4E',
  rimHighlight: '#A7F3D0',
  moteColor: '#BEF264',
  jagged: false,
};
const PALETTE_EMBERS: CataclysmPalette = {
  kind: 'embers',
  deepFill: '#291512',
  midFill: '#7C2D12',
  rimHighlight: '#FDBA74',
  moteColor: '#FDE047',
  jagged: false,
};
const PALETTE_ICE: CataclysmPalette = {
  kind: 'ice',
  deepFill: '#13273A',
  midFill: '#1E5B84',
  rimHighlight: '#E0F2FE',
  moteColor: '#BAE6FD',
  jagged: true,
};
const PALETTE_INK: CataclysmPalette = {
  kind: 'ink',
  deepFill: '#191124',
  midFill: '#4C1D7A',
  rimHighlight: '#DDD6FE',
  moteColor: '#E9D5FF',
  jagged: false,
};
const PALETTE_VOID: CataclysmPalette = {
  kind: 'void',
  deepFill: '#18102B',
  midFill: '#5B21B6',
  rimHighlight: '#C4B5FD',
  moteColor: '#67E8F9',
  jagged: true,
};

export function resolveCataclysmPalette(themeStyle: MapThemeStyle): CataclysmPalette {
  switch (themeStyle) {
    case 'canopy':
    case 'citadel':
      return PALETTE_SPORES;
    case 'foundry':
      return PALETTE_EMBERS;
    case 'glacier':
      return PALETTE_ICE;
    case 'astral':
    case 'arcade':
      return PALETTE_VOID;
    case 'abyss':
    case 'keep':
    default:
      return PALETTE_INK;
  }
}

export function resolveHazardHex(arena: PackedArena): string {
  return MAP_BY_ID[arena.mapId]?.collapseProfile.hazardHex ?? '#9333EA';
}

export function traceBillowPath(
  ctx: CanvasRenderingContext2D,
  vertical: boolean,
  outerCoord: number,
  edgeCoord: number,
  start: number,
  end: number,
  inwardSign: 1 | -1,
  time: number,
  amp: number,
  stepPx: number,
  jagged: boolean,
  phaseShift: number,
): void {
  const span = end - start;
  if (span <= 2) return;
  const count = Math.max(3, Math.ceil(span / stepPx));
  const step = span / count;

  ctx.beginPath();
  if (vertical) {
    ctx.moveTo(outerCoord, start);
    ctx.lineTo(edgeCoord, start);
  } else {
    ctx.moveTo(start, outerCoord);
    ctx.lineTo(start, edgeCoord);
  }

  for (let i = 0; i < count; i++) {
    const p0 = start + i * step;
    const p1 = p0 + step;
    const mid = p0 + step * 0.5;
    const wave = Math.sin(mid * 0.022 + time * 3.1 + phaseShift);
    const puff = amp * (0.76 + wave * 0.34);
    const crest = edgeCoord + inwardSign * puff;
    if (jagged) {
      const tip = p0 + step * (0.42 + wave * 0.12);
      if (vertical) {
        ctx.lineTo(crest, tip);
        ctx.lineTo(edgeCoord + inwardSign * (amp * 0.12), p1);
      } else {
        ctx.lineTo(tip, crest);
        ctx.lineTo(p1, edgeCoord + inwardSign * (amp * 0.12));
      }
    } else if (vertical) {
      ctx.quadraticCurveTo(crest, mid, edgeCoord - inwardSign * 2, p1);
    } else {
      ctx.quadraticCurveTo(mid, crest, p1, edgeCoord - inwardSign * 2);
    }
  }

  if (vertical) ctx.lineTo(outerCoord, end);
  else ctx.lineTo(end, outerCoord);
  ctx.closePath();
}
