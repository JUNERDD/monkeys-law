import type { PackedPlayer } from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';
import { isAttackAction } from './mascotTypes.js';

/**
 * Selects the 4-frame action pose index (`0=Idle`, `1=Run`, `2=Attack`, `3=Hurt/Air`)
 * for a combatant. Moving actors alternate `0/1` at stride tempo for crisp arcade motion.
 */
export function selectCombatantStripFrame(p: PackedPlayer, time: number): 0 | 1 | 2 | 3 {
  if (
    p.lifecycle === 'FALLING' ||
    p.hitstunTicks > 0 ||
    p.actionState === 'hitstun' ||
    p.actionState === 'dizzy'
  ) {
    return 3;
  }
  if (
    isAttackAction(p.actionState) ||
    p.actionState === 'special' ||
    p.actionState === 'up_special' ||
    p.actionState === 'down_special' ||
    p.actionState === 'ultimate' ||
    p.actionState === 'item_use' ||
    p.actionState === 'smash_charge' ||
    p.attackDir !== null
  ) {
    return 2;
  }
  if (!p.grounded || p.actionState === 'jump' || p.actionState === 'fall') {
    return 3;
  }
  const vz = (p as unknown as { readonly vz?: number }).vz ?? 0;
  const isMoving = p.actionState === 'run' || p.dashing || Math.abs(p.vx) > 24 || Math.abs(vz) > 24;
  if (isMoving) {
    return Math.floor(time * 9) % 2 === 0 ? 1 : 0;
  }
  return 0;
}

/**
 * Unified hand-inked 2D vector-cel mode:
 * intentionally bypasses downscaled raster combatant PNGs (`strip-*.png` / `sprite-*.png`)
 * so every hero, enemy, and boss renders in razor-sharp 60fps `#181412`-inked cel vectors.
 */
export function drawCombatantSpriteBody(
  _ctx: CanvasRenderingContext2D,
  _p: PackedPlayer,
  _r: number,
  _time: number,
  _hitFlashMs: number,
  _theme?: MapVisualTheme,
): boolean {
  return false;
}

/**
 * Adds a restrained cel-shaded rim highlight over procedural vector puppets so characters pop
 * crisply against warm stone ramparts, lava, or dark crypts without neon halos.
 */
export function drawVectorCelRimAccent(
  ctx: CanvasRenderingContext2D,
  r: number,
  theme?: MapVisualTheme,
): void {
  if (!theme) return;
  ctx.save();
  ctx.globalAlpha *= 0.18;
  ctx.strokeStyle = theme.solidLedgeGlow;
  ctx.lineWidth = Math.max(1.5, r * 0.065);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, -r * 0.16, r * 0.68, -Math.PI * 0.72, -Math.PI * 0.22);
  ctx.stroke();
  ctx.restore();
}

function getActorDepthKey(p: PackedPlayer): number {
  const z = (p as unknown as { readonly z?: number }).z;
  return (typeof z === 'number' && Number.isFinite(z) ? z * 1000 : 0) + p.y;
}

/**
 * Zero-allocation in-place insertion sort by 2.5D `(z, y)` depth so belt-scroller lanes
 * sort cleanly back-to-front while keeping O(N) performance on small rosters.
 */
export function sortMascotBucketByDepth(bucket: PackedPlayer[]): void {
  for (let i = 1; i < bucket.length; i++) {
    const cur = bucket[i]!;
    const curKey = getActorDepthKey(cur);
    let j = i - 1;
    while (j >= 0 && getActorDepthKey(bucket[j]!) > curKey) {
      bucket[j + 1] = bucket[j]!;
      j -= 1;
    }
    bucket[j + 1] = cur;
  }
}
