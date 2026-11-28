import type { BlastZone } from '@monkeys-law/shared';
import { CANVAS_GOLD } from '../arenaTheme.js';
import { resolveParticleAtlasMeta } from './particleAtlasResolve.js';
import type { PooledParticle } from './particleAtlasResolve.js';
import { computeBlastZoneInwardNormal, initKoAndArcadePreset } from './particlePresetsKo.js';
import type { ExtendedParticlePreset } from './types.js';

export { computeBlastZoneInwardNormal, resolveParticleAtlasMeta };
export type { PooledParticle };

const DEBRIS_PALETTES = {
  debris_stone: ['#94A3B8', '#64748B', '#CBD5E1', '#8C6239'],
  debris_wood: ['#B45309', '#D97706', '#92400E', '#F59E0B'],
  debris_metal: ['#64748B', '#94A3B8', '#334155', '#EAB308'],
  debris_glass: ['#67E8F9', '#E879F9', '#A5F3FC', '#FFFFFF'],
} as const;
const CONFETTI_COLORS = ['#FF595E', '#00BBF9', '#8AC926', '#FFCA3A', '#9B5DE5', '#FF8C42'];
const FROST_COLORS = ['#E0F2FE', '#38BDF8', '#BAE6FD', '#FFFFFF'];
const PETAL_COLORS = ['#FFB5C2', '#FB7185', '#FFE4E6', '#FDE047'];
const ULTIMATE_AURA_COLORS = ['#F4C430', '#FEF08A', '#D43B18', '#FF6E4A'];

export function createBlankParticle(): PooledParticle {
  return {
    preset: 'sparks',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 4,
    color: '#FFFFFF',
    emoji: '',
    age: 0,
    life: 0.25,
    rotation: 0,
    spin: 0,
    variant: 0,
    endX: 0,
    endY: 0,
    hasEnd: false,
    atlasSpriteId: null,
    atlasScale: 1,
    atlasNoRotate: false,
    resolvedPreset: undefined,
    resolvedColor: undefined,
    resolvedVariant: undefined,
  };
}

/**
 * Initializes a pre-allocated mutable `Particle` slot in place (zero object allocations)
 * and pre-resolves its 1024x1024 atlas sprite ID once at spawn time.
 */
export function initPresetParticle(
  out: PooledParticle,
  preset: ExtendedParticlePreset,
  x: number,
  y: number,
  index: number,
  count: number,
  angle: number,
  color?: string,
  emoji?: string,
  blastZone?: BlastZone | null,
  dirAngleOverride?: number,
): void {
  const baseColor = color ?? CONFETTI_COLORS[index % CONFETTI_COLORS.length] ?? '#FFFFFF';
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  out.preset = preset;
  out.x = x;
  out.y = y;
  out.vx = 0;
  out.vy = 0;
  out.size = 6;
  out.color = baseColor;
  out.emoji = emoji ?? '';
  out.age = 0;
  out.life = 0.25;
  out.rotation = 0;
  out.spin = 0;
  out.variant = index % 4;
  out.endX = 0;
  out.endY = 0;
  out.hasEnd = false;

  if (
    initKoAndArcadePreset(
      out,
      preset,
      x,
      y,
      index,
      count,
      angle,
      cosA,
      sinA,
      baseColor,
      color,
      blastZone,
      dirAngleOverride,
    )
  ) {
    resolveParticleAtlasMeta(out);
    return;
  }

  switch (preset) {
    case 'ring':
    case 'shockwave':
      out.size = preset === 'shockwave' ? (index === 0 ? 16 : 11) : 12;
      out.life = preset === 'shockwave' ? (index === 0 ? 0.24 : 0.19) : 0.2;
      out.rotation = dirAngleOverride ?? (index % 2 === 0 ? 0 : Math.PI);
      break;
    case 'slash':
      out.x = x + (Math.random() - 0.5) * 10;
      out.y = y + (Math.random() - 0.5) * 10;
      out.vx = cosA * 56;
      out.vy = sinA * 56;
      out.size = 24 + Math.random() * 14;
      out.life = 0.17;
      out.rotation = dirAngleOverride ?? angle;
      out.spin = 3.2;
      break;
    case 'star_burst': {
      const speed = 145 + Math.random() * 235;
      out.vx = cosA * speed;
      out.vy = sinA * speed;
      out.size = 8 + Math.random() * 5;
      out.color = index % 2 === 0 ? '#FFE14D' : baseColor;
      out.life = 0.28 + Math.random() * 0.08;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 11;
      break;
    }
    case 'flame': {
      const speed = 50 + Math.random() * 98;
      out.x = x + (Math.random() - 0.5) * 16;
      out.y = y + (Math.random() - 0.5) * 10;
      out.vx = cosA * speed * 0.6;
      out.vy = -Math.abs(sinA) * speed - 75;
      out.size = 9 + Math.random() * 7;
      out.color = index % 2 === 0 ? '#F97316' : '#FDE047';
      out.life = 0.3 + Math.random() * 0.14;
      break;
    }
    case 'lightning': {
      const dist = 42 + Math.random() * 56;
      out.size = 2.6;
      out.color = color ?? '#38BDF8';
      out.life = 0.18;
      out.endX = x + cosA * dist;
      out.endY = y + sinA * dist;
      out.hasEnd = true;
      break;
    }
    case 'smoke': {
      const speed = 22 + Math.random() * 62;
      out.vx = cosA * speed;
      out.vy = sinA * speed - 20;
      out.size = 7 + Math.random() * 6;
      out.color = color ?? '#CBD5E1';
      out.life = 0.34;
      break;
    }
    case 'confetti': {
      const speed = 90 + Math.random() * 200;
      out.vx = cosA * speed;
      out.vy = sinA * speed - 70;
      out.size = 6 + Math.random() * 4;
      out.color = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)] ?? baseColor;
      out.life = 0.64 + Math.random() * 0.25;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 14;
      break;
    }
    case 'emoji': {
      const speed = 70 + Math.random() * 130;
      out.vx = cosA * speed;
      out.vy = sinA * speed - 40;
      out.size = 15 + Math.random() * 6;
      out.emoji = emoji ?? '✨';
      out.life = 0.58 + Math.random() * 0.2;
      out.rotation = (Math.random() - 0.5) * 0.5;
      out.spin = (Math.random() - 0.5) * 3;
      break;
    }
    case 'debris_stone':
    case 'debris_wood':
    case 'debris_metal':
    case 'debris_glass': {
      const palette = DEBRIS_PALETTES[preset];
      const speed = 130 + Math.random() * 240;
      const baseSz = preset === 'debris_wood' ? 10 : preset === 'debris_glass' ? 7 : 8;
      out.x = x + (Math.random() - 0.5) * 18;
      out.y = y + (Math.random() - 0.5) * 14;
      out.vx = cosA * speed;
      out.vy = sinA * speed * 0.75 - (110 + Math.random() * 140);
      out.size = baseSz + Math.random() * 6;
      out.color = color ?? palette[index % palette.length] ?? '#CBD5E1';
      out.life = 0.56 + Math.random() * 0.28;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 18;
      break;
    }
    case 'frost': {
      const speed = 60 + Math.random() * 120;
      out.x = x + (Math.random() - 0.5) * 16;
      out.y = y + (Math.random() - 0.5) * 16;
      out.vx = cosA * speed;
      out.vy = sinA * speed - 20;
      out.size = 5.5 + Math.random() * 4.5;
      out.color = color ?? FROST_COLORS[index % FROST_COLORS.length] ?? '#38BDF8';
      out.life = 0.42 + Math.random() * 0.18;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 8;
      break;
    }
    case 'petals': {
      const speed = 55 + Math.random() * 115;
      out.x = x + (Math.random() - 0.5) * 20;
      out.y = y + (Math.random() - 0.5) * 18;
      out.vx = cosA * speed;
      out.vy = sinA * speed - 30;
      out.size = 6 + Math.random() * 4;
      out.color = color ?? PETAL_COLORS[index % PETAL_COLORS.length] ?? '#FFB5C2';
      out.life = 0.58 + Math.random() * 0.24;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 9;
      break;
    }
    case 'ultimate_aura': {
      const speed = 80 + Math.random() * 165;
      out.x = x + (Math.random() - 0.5) * 22;
      out.y = y + (Math.random() - 0.5) * 18;
      out.vx = cosA * speed * 0.72;
      out.vy = -Math.abs(sinA) * speed - 85;
      out.size = 8 + Math.random() * 6;
      out.color = ULTIMATE_AURA_COLORS[index % ULTIMATE_AURA_COLORS.length] ?? color ?? CANVAS_GOLD;
      out.life = 0.34 + Math.random() * 0.12;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 14;
      break;
    }
    case 'chalk_dust': {
      const speed = 34 + Math.random() * 92;
      out.x = x + (Math.random() - 0.5) * 18;
      out.y = y + (Math.random() - 0.5) * 14;
      out.vx = cosA * speed * 0.8;
      out.vy = sinA * speed * 0.65 - 26;
      out.size = 5 + Math.random() * 4.5;
      out.color = color ?? '#FFFDF5';
      out.life = 0.38 + Math.random() * 0.2;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 6;
      break;
    }
    default: {
      const isSpark = preset === 'sparks';
      const directional = dirAngleOverride !== undefined;
      const spreadA = directional ? dirAngleOverride + (Math.random() - 0.5) * 0.92 : angle;
      const speed = directional ? 280 + Math.random() * 460 : 125 + Math.random() * 215;
      out.vx = Math.cos(spreadA) * speed;
      out.vy = Math.sin(spreadA) * speed;
      out.size = isSpark
        ? directional
          ? 5.2 + Math.random() * 4
          : 4.2 + Math.random() * 3.5
        : 4.5 + Math.random() * 4;
      out.life = isSpark
        ? directional
          ? 0.26 + Math.random() * 0.14
          : 0.16 + Math.random() * 0.06
        : 0.28 + Math.random() * 0.14;
      out.rotation = spreadA;
      out.spin = isSpark ? 0 : (Math.random() - 0.5) * 10;
      break;
    }
  }
  resolveParticleAtlasMeta(out);
}
