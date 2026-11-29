import type { EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import type { RigRenderContext } from './bossRigCache.js';
import { drawBespokeBossRig, isBespokeBossEnemy } from './celBossRigRegistry.js';
import { drawEliteRig, isTier2Elite } from './celEliteRigs.js';
import { drawMinionRig, isTier1Minion } from './celMinionRigs.js';

function isStunnedOrDead(p: PackedPlayer, forceDeadEyes: boolean): boolean {
  return (
    forceDeadEyes ||
    p.lifecycle === 'FALLING' ||
    p.actionState === 'hitstun' ||
    p.actionState === 'dizzy'
  );
}

/**
 * 3-Tier Procedural Hand-Inked 2D Cel-Vector Enemy & Boss Rig Router:
 * - Tier 1 (`minion_compact`): compact silhouettes with articulated tools, foliage or cargo
 * - Tier 2 (`elite_asymmetric`): asymmetric armored, spectral and beast silhouettes
 * - Tier 3 (`boss_bespoke_rig`): 14 phase-aware multi-part boss rigs
 */
export function drawEnemyOrBossPuppetBody(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  enemyKind: EnemyArchetypeId,
  r: number,
  time: number,
  forceDeadEyes = false,
  renderCtx?: RigRenderContext,
): void {
  const deadEyes = isStunnedOrDead(p, forceDeadEyes);

  if (isBespokeBossEnemy(enemyKind)) {
    drawBespokeBossRig(ctx, p, enemyKind, r, time, deadEyes, renderCtx);
    return;
  }

  if (isTier2Elite(enemyKind)) {
    drawEliteRig(ctx, p, enemyKind, r, time, deadEyes, renderCtx?.maxSpriteScale);
    return;
  }

  if (isTier1Minion(enemyKind)) {
    drawMinionRig(ctx, p, enemyKind, r, time, deadEyes, renderCtx?.maxSpriteScale);
    return;
  }

  // Defensive fallback for any future unrecognized archetype
  drawMinionRig(ctx, p, 'ironpaw_raider', r, time, deadEyes, renderCtx?.maxSpriteScale);
}
