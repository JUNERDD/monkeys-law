import { clamp } from '@monkeys-law/shared';
import type { BlastZone } from '@monkeys-law/shared';
import { CANVAS_GOLD } from '../arenaTheme.js';
import type { ExtendedParticlePreset, Particle } from './types.js';

const ARMOR_COLORS = ['#DCE6F2', '#94A3B8', '#F4C430', '#64748B'];
const MAGIC_COLORS = ['#38BDF8', '#A855F7', '#FDE047', '#22D3EE'];

/**
 * Computes the exact inward normal angle from the nearest blast-zone edge toward the stage.
 * Prevents the old `atan2(-y, -x)` aiming bug where side/corner KOs fired crooked beams.
 */
export function computeBlastZoneInwardNormal(x: number, y: number, bz?: BlastZone | null): number {
  if (bz) {
    const dLeft = Math.abs(x - bz.left);
    const dRight = Math.abs(bz.right - x);
    const dTop = Math.abs(y - bz.top);
    const dBottom = Math.abs(bz.bottom - y);
    const midX = (bz.left + bz.right) * 0.5;
    const midY = (bz.top + bz.bottom) * 0.5;
    const halfW = Math.max(400, (bz.right - bz.left) * 0.5);
    const halfH = Math.max(300, (bz.bottom - bz.top) * 0.5);

    const minDist = Math.min(dLeft, dRight, dTop, dBottom);
    if (minDist === dLeft) return clamp(((midY - y) / halfH) * 0.18, -0.18, 0.18);
    if (minDist === dRight) return Math.PI - clamp(((midY - y) / halfH) * 0.18, -0.18, 0.18);
    if (minDist === dTop) return Math.PI * 0.5 - clamp(((midX - x) / halfW) * 0.18, -0.18, 0.18);
    return -Math.PI * 0.5 + clamp(((midX - x) / halfW) * 0.18, -0.18, 0.18);
  }
  if (Math.abs(x) >= Math.abs(y) * 1.15) return x <= 0 ? 0 : Math.PI;
  return y <= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
}

/**
 * Initializes KO-blast, explosion, rising-soul, armor-shatter, loot, magic, and level-up presets
 * in place on a pre-allocated `Particle` slot. Returns `true` if handled.
 */
export function initKoAndArcadePreset(
  out: Particle,
  preset: ExtendedParticlePreset,
  x: number,
  y: number,
  index: number,
  count: number,
  angle: number,
  cosA: number,
  sinA: number,
  baseColor: string,
  color: string | undefined,
  blastZone?: BlastZone | null,
  dirAngleOverride?: number,
): boolean {
  switch (preset) {
    case 'ko_beam':
    case 'ko_blast_cannon': {
      const baseNormal =
        dirAngleOverride !== undefined
          ? dirAngleOverride
          : computeBlastZoneInwardNormal(x, y, blastZone);
      const fanOffset = count > 1 ? (index - (count - 1) * 0.5) * 0.32 : 0;
      out.size = (preset === 'ko_blast_cannon' ? 68 : 58) + Math.random() * 18;
      out.life = preset === 'ko_blast_cannon' ? 0.52 : 0.46;
      out.rotation = baseNormal + fanOffset;
      out.variant =
        (((Math.imul(Math.round(x), 31) ^ Math.imul(Math.round(y), 17)) >>> 0) % 13) + index;
      return true;
    }
    case 'enemy_death_burst':
    case 'boss_explosion_chain': {
      const isBoss = preset === 'boss_explosion_chain';
      const spread = isBoss ? 48 : 22;
      const speed = isBoss ? 90 + Math.random() * 210 : 70 + Math.random() * 165;
      out.x = x + (Math.random() - 0.5) * spread;
      out.y = y + (Math.random() - 0.5) * spread;
      out.vx = cosA * speed;
      out.vy = sinA * speed - (isBoss ? 50 : 35);
      out.size = (isBoss ? 36 : 24) + Math.random() * (isBoss ? 22 : 14);
      out.color = index % 3 === 0 ? '#FEF08A' : index % 3 === 1 ? '#FB923C' : baseColor;
      out.life = (isBoss ? 0.48 : 0.36) + Math.random() * 0.12;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 5;
      return true;
    }
    case 'soul_ascend': {
      out.x = x + (Math.random() - 0.5) * 14;
      out.y = y - 6;
      out.vx = (Math.random() - 0.5) * 20;
      out.vy = -(78 + Math.random() * 36);
      out.size = 26 + Math.random() * 10;
      out.color = color ?? '#E0F2FE';
      out.life = 1.05 + Math.random() * 0.25;
      return true;
    }
    case 'armor_shatter': {
      const speed = 170 + Math.random() * 270;
      out.x = x + (Math.random() - 0.5) * 20;
      out.y = y + (Math.random() - 0.5) * 18;
      out.vx = cosA * speed;
      out.vy = sinA * speed * 0.7 - (140 + Math.random() * 160);
      out.size = 11 + Math.random() * 8;
      out.color = color ?? ARMOR_COLORS[index % ARMOR_COLORS.length] ?? '#CBD5E1';
      out.life = 0.62 + Math.random() * 0.26;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 20;
      return true;
    }
    case 'loot_fountain': {
      const spreadA = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.35;
      const speed = 180 + Math.random() * 240;
      out.vx = Math.cos(spreadA) * speed;
      out.vy = Math.sin(spreadA) * speed - 60;
      out.size = 14 + Math.random() * 6;
      out.color = index % 2 === 0 ? '#FACC15' : '#FEF08A';
      out.life = 0.78 + Math.random() * 0.28;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 14;
      return true;
    }
    case 'magic_cast_burst': {
      const speed = 110 + Math.random() * 210;
      out.vx = cosA * speed;
      out.vy = sinA * speed;
      out.size = 10 + Math.random() * 7;
      out.color = color ?? MAGIC_COLORS[index % MAGIC_COLORS.length] ?? '#38BDF8';
      out.life = 0.34 + Math.random() * 0.14;
      out.rotation = angle;
      out.spin = (Math.random() - 0.5) * 12;
      return true;
    }
    case 'level_up_pillar': {
      out.x = x + (Math.random() - 0.5) * 34;
      out.y = y + 18 - Math.random() * 24;
      out.vx = (Math.random() - 0.5) * 28;
      out.vy = -(160 + Math.random() * 160);
      out.size = 12 + Math.random() * 8;
      out.color = index % 2 === 0 ? CANVAS_GOLD : '#FEF08A';
      out.life = 0.62 + Math.random() * 0.2;
      out.rotation = Math.random() * Math.PI * 2;
      out.spin = (Math.random() - 0.5) * 10;
      return true;
    }
    default:
      return false;
  }
}
