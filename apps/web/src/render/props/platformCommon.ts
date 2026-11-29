import { clamp } from '@monkeys-law/shared';
import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';

// ---------------------------------------------------------------------------
// Material, Damage Ratio, Fracture & Ghost Helpers
// ---------------------------------------------------------------------------

/** The long collision floor on a belt stage is drawn as a depth-dependent road. */
export function isBeltCollisionFloor(plat: PackedPlatform, groundY: number): boolean {
  return plat.kind === 'solid' && Math.abs(plat.y - groundY) <= 48;
}

export function resolvePlatformMaterial(
  plat: PackedPlatform,
  theme: MapVisualTheme,
): PlatformMaterial {
  if (plat.material) {
    return plat.material;
  }
  switch (plat.styleTag) {
    case 'bridge':
    case 'balcony':
      return 'wood';
    case 'tower':
    case 'vault':
    case 'arch':
      return 'stone';
    case 'island':
      return 'earth';
    case 'catwalk':
      return 'steel';
    case 'billboard':
    case 'rail':
      return 'glass';
    default:
      break;
  }
  switch (theme.themeStyle) {
    case 'citadel':
      return plat.kind === 'solid' ? 'earth' : 'stone';
    case 'canopy':
      return plat.kind === 'solid' ? 'earth' : 'wood';
    case 'glacier':
      return plat.passThrough || plat.kind === 'breakable_floor' || plat.kind === 'breakable_wall'
        ? 'glass'
        : 'crystal';
    case 'abyss':
      return plat.kind === 'breakable_wall' || plat.kind === 'breakable_floor'
        ? 'crystal'
        : 'stone';
    case 'astral':
      return plat.passThrough ? 'crystal' : 'stone';
    case 'foundry':
      return 'steel';
    case 'arcade':
      return plat.passThrough || plat.kind === 'breakable_floor' || plat.kind === 'breakable_wall'
        ? 'glass'
        : 'steel';
    case 'keep':
    default:
      return plat.passThrough ? 'wood' : 'stone';
  }
}

export function computeDamageRatio(
  state: string,
  hp: number | undefined,
  maxHp: number | undefined,
): number {
  if (hp !== undefined && maxHp !== undefined && maxHp > 0) {
    return clamp(1 - hp / maxHp, 0, 1);
  }
  return state === 'cracked' ? 0.55 : 0;
}

export function drawSecretWallShimmer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pulse = 0.25 + Math.sin(time * 4.8) * 0.2;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.strokeStyle = '#EBD27F';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-hw * 0.35, -hh * 0.55);
  ctx.lineTo(hw * 0.12, -hh * 0.12);
  ctx.lineTo(-hw * 0.18, hh * 0.22);
  ctx.lineTo(hw * 0.28, hh * 0.58);
  ctx.stroke();

  ctx.globalAlpha = clamp(pulse + 0.16, 0, 0.65);
  ctx.fillStyle = '#9EDAE8';
  for (let i = 0; i < 3; i++) {
    const sy = -hh * 0.45 + ((time * 18 + i * 28) % Math.max(24, h * 0.85));
    const sx = Math.sin(time * 3.1 + i * 2.1) * Math.max(4, hw * 0.45);
    ctx.beginPath();
    ctx.moveTo(sx, sy - 3);
    ctx.lineTo(sx + 2.2, sy);
    ctx.lineTo(sx, sy + 3);
    ctx.lineTo(sx - 2.2, sy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws splintered anchor stubs at the edges of a broken bridge/wall instead of garish yellow
 * dashed lines spanning across open pits.
 */
export function drawBrokenPlatformGhost(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  _time: number,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(6, plat.h * 0.5);
  const stub = Math.min(20, hw * 0.26);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.fillStyle = plat.material === 'wood' ? '#7D5C3B' : theme.solidBodyStops[1];

  if (plat.w >= plat.h) {
    for (const sx of [-1, 1] as const) {
      const edgeX = sx * hw;
      const tipX = edgeX - sx * stub;
      ctx.beginPath();
      ctx.moveTo(edgeX, -hh);
      ctx.lineTo(tipX, -hh + 2);
      ctx.lineTo(tipX - sx * 5, -hh * 0.15);
      ctx.lineTo(tipX + sx * 3, hh * 0.35);
      ctx.lineTo(tipX - sx * 2, hh);
      ctx.lineTo(edgeX, hh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else {
    for (const sy of [-1, 1] as const) {
      const edgeY = sy * hh;
      const tipY = edgeY - sy * Math.min(18, hh * 0.28);
      ctx.beginPath();
      ctx.moveTo(-hw, edgeY);
      ctx.lineTo(-hw + 2, tipY);
      ctx.lineTo(0, tipY - sy * 5);
      ctx.lineTo(hw - 2, tipY + sy * 2);
      ctx.lineTo(hw, edgeY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draws organic branching multi-fork fracture cracks, secondary hairline splinters,
 * and chipped edge notches scaled to `damageRatio`.
 */
export function drawFractureCracks(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  damageRatio: number,
  glowing: boolean,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const ratio = clamp(damageRatio, 0, 1);
  const branches = ratio > 0.65 ? 3 : ratio > 0.3 ? 2 : 1;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Primary jagged fracture trunks
  ctx.strokeStyle = glowing ? '#E0F2FE' : CEL_INK;
  ctx.lineWidth = 2.0 + ratio * 1.4;
  ctx.beginPath();
  if (w >= h) {
    ctx.moveTo(-hw * 0.16, -hh + 1);
    ctx.lineTo(-hw * 0.05, -hh * 0.22);
    ctx.lineTo(-hw * 0.14, hh * 0.26);
    ctx.lineTo(hw * 0.05, hh - 1);

    if (branches >= 2) {
      ctx.moveTo(-hw * 0.54, -hh + 1);
      ctx.lineTo(-hw * 0.44, -hh * 0.08);
      ctx.lineTo(-hw * 0.52, hh * 0.42);
      ctx.lineTo(-hw * 0.46, hh - 1);
    }
    if (branches >= 3) {
      ctx.moveTo(hw * 0.46, -hh + 1);
      ctx.lineTo(hw * 0.36, hh * 0.1);
      ctx.lineTo(hw * 0.5, hh * 0.48);
      ctx.lineTo(hw * 0.42, hh - 1);
    }
  } else {
    ctx.moveTo(-hw + 1, -hh * 0.14);
    ctx.lineTo(-hw * 0.1, -hh * 0.04);
    ctx.lineTo(hw * 0.28, hh * 0.08);
    ctx.lineTo(hw - 1, hh * 0.16);

    if (branches >= 2) {
      ctx.moveTo(-hw + 1, -hh * 0.52);
      ctx.lineTo(hw * 0.08, -hh * 0.42);
      ctx.lineTo(hw - 1, -hh * 0.56);
    }
    if (branches >= 3) {
      ctx.moveTo(-hw + 1, hh * 0.46);
      ctx.lineTo(-hw * 0.12, hh * 0.36);
      ctx.lineTo(hw - 1, hh * 0.52);
    }
  }
  ctx.stroke();

  // Secondary branching hairline Y-forks
  ctx.strokeStyle = glowing ? '#7DD3FC' : 'rgba(24, 20, 18, 0.78)';
  ctx.lineWidth = 1.2 + ratio * 0.45;
  ctx.beginPath();
  if (w >= h) {
    ctx.moveTo(-hw * 0.05, -hh * 0.22);
    ctx.lineTo(hw * 0.14, -hh * 0.04);
    ctx.moveTo(-hw * 0.14, hh * 0.26);
    ctx.lineTo(-hw * 0.3, hh * 0.44);
    if (branches >= 2) {
      ctx.moveTo(-hw * 0.44, -hh * 0.08);
      ctx.lineTo(-hw * 0.28, -hh * 0.24);
      ctx.moveTo(-hw * 0.52, hh * 0.42);
      ctx.lineTo(-hw * 0.66, hh * 0.28);
    }
    if (branches >= 3) {
      ctx.moveTo(hw * 0.36, hh * 0.1);
      ctx.lineTo(hw * 0.18, hh * 0.28);
      ctx.moveTo(hw * 0.5, hh * 0.48);
      ctx.lineTo(hw * 0.68, hh * 0.32);
    }
  } else {
    ctx.moveTo(-hw * 0.1, -hh * 0.04);
    ctx.lineTo(hw * 0.06, -hh * 0.2);
    ctx.moveTo(hw * 0.28, hh * 0.08);
    ctx.lineTo(hw * 0.08, hh * 0.24);
    if (branches >= 2) {
      ctx.moveTo(hw * 0.08, -hh * 0.42);
      ctx.lineTo(hw * 0.3, -hh * 0.28);
    }
    if (branches >= 3) {
      ctx.moveTo(-hw * 0.12, hh * 0.36);
      ctx.lineTo(-hw * 0.32, hh * 0.22);
    }
  }
  ctx.stroke();

  // Chipped edge notches at high damage
  if (ratio >= 0.4) {
    ctx.fillStyle = glowing ? '#BAE6FD' : CEL_INK;
    ctx.beginPath();
    if (w >= h) {
      ctx.moveTo(-hw * 0.22, -hh);
      ctx.lineTo(-hw * 0.15, -hh + Math.min(7, hh * 0.42));
      ctx.lineTo(-hw * 0.09, -hh);
      if (branches >= 3) {
        ctx.moveTo(hw * 0.4, -hh);
        ctx.lineTo(hw * 0.46, -hh + Math.min(6, hh * 0.38));
        ctx.lineTo(hw * 0.52, -hh);
      }
    } else {
      ctx.moveTo(-hw, -hh * 0.18);
      ctx.lineTo(-hw + Math.min(6, hw * 0.45), -hh * 0.12);
      ctx.lineTo(-hw, -hh * 0.06);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawCompactHpBar(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  hpRatio: number,
): void {
  const ratio = clamp(hpRatio, 0, 1);
  const barW = clamp(w * 0.58, 30, 72);
  const barH = 6;
  const bx = -barW * 0.5;
  const by = -h * 0.5 - 12;

  ctx.save();
  ctx.fillStyle = '#26201D';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx - 1, by - 1, barW + 2, barH + 2, 3);
  ctx.fill();
  ctx.stroke();

  const fillW = Math.max(2, barW * ratio);
  ctx.fillStyle = ratio > 0.5 ? '#E5A93B' : '#D93B32';
  ctx.beginPath();
  ctx.roundRect(bx, by, fillW, barH, 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 250, 235, 0.35)';
  ctx.fillRect(bx + 1, by + 1, Math.max(0, fillW - 2), 1.8);
  ctx.restore();
}
