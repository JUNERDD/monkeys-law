import type { PackedPlayer } from '@monkeys-law/shared';
import {
  drawCombatSlashArc,
  drawHighDamageKnockbackTrail,
  drawMotionAfterimages,
  drawRespawnPlatform,
  drawSpecialBurstAura,
  drawUltimateReadyRim,
  drawUltimateSuperAura,
} from './mascotCombatOverlays.js';
import {
  drawBossCrown,
  drawBossEnrageAura,
  drawBossPhaseAura,
  drawDownedReviveRing,
  drawFloatingPveHpBar,
  drawTeamUnderRing,
} from './mascotPveOverlays.js';
import {
  drawDisconnectedBadge,
  drawDizzyStars,
  drawParryGoldRing,
  drawPlayerNameplate,
  drawShieldBubble,
  drawVectorLeaderCrown,
} from './mascotStatusOverlays.js';
import { isAttackAction } from './mascotTypes.js';
import { drawHeroMountAndTitanAura } from './pveCompanionAndLootDraw.js';

export function drawAliveActorBackOverlays(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
  zOff = 0,
  skipUnderRing = false,
): void {
  if (!skipUnderRing) {
    drawTeamUnderRing(ctx, p, visualR, time);
  }
  if (zOff !== 0) {
    ctx.save();
    ctx.translate(0, zOff);
  }
  if (p.downedReviveProgress !== undefined) drawDownedReviveRing(ctx, p, time);
  if (p.actionState === 'air_dodge' || p.dashing) drawMotionAfterimages(ctx, p, visualR);
  if (p.actionState === 'hitstun' && p.damagePct >= 75) {
    drawHighDamageKnockbackTrail(ctx, p, visualR, time);
  }
  if (p.actionState === 'respawn') drawRespawnPlatform(ctx, p, visualR, time);

  if (p.bossEnraged === true) {
    drawBossEnrageAura(ctx, p, visualR, time);
  } else if ((p.role === 'boss' || p.role === 'miniboss') && (p.bossPhase ?? 1) >= 2) {
    drawBossPhaseAura(ctx, p, visualR, time);
  }

  const isUltActive = p.actionState === 'ultimate' || (p.ultimateActiveTicks ?? 0) > 0;
  if (isUltActive) {
    drawUltimateSuperAura(ctx, p, visualR, time);
  } else if ((p.ultimateCharge ?? 0) >= 100) {
    drawUltimateReadyRim(ctx, p, visualR, time);
  }

  if (isAttackAction(p.actionState)) {
    drawCombatSlashArc(ctx, p, visualR);
  } else if (
    p.actionState === 'special' ||
    p.actionState === 'up_special' ||
    p.actionState === 'down_special'
  ) {
    drawSpecialBurstAura(ctx, p, visualR, time);
  }
  if (p.mountKind || (p.titanTicks ?? 0) > 0) {
    drawHeroMountAndTitanAura(ctx, p, visualR, time);
  }
  if (zOff !== 0) {
    ctx.restore();
  }
}

export function drawAliveActorFrontOverlays(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
  highestScore: number,
  pveActor: boolean,
  zOff = 0,
): void {
  if (zOff !== 0) {
    ctx.save();
    ctx.translate(0, zOff);
  }
  if (p.actionState === 'shield') drawShieldBubble(ctx, p, visualR);
  else if (p.actionState === 'parry') drawParryGoldRing(ctx, p, visualR, time);
  else if (p.actionState === 'dizzy') drawDizzyStars(ctx, p, visualR, time);

  const isLeader =
    !pveActor &&
    p.team !== 'enemies' &&
    p.team !== 'neutral' &&
    highestScore > 0 &&
    p.score === highestScore;
  const topY = p.y - visualR - 12;

  if (p.role === 'boss' && p.bossEnraged === true) {
    drawBossCrown(ctx, p.x, topY - 4, true, time);
  } else if (isLeader) {
    drawVectorLeaderCrown(ctx, p.x, topY - (p.badgeEmoji ? 16 : 2));
  }

  if (!pveActor && p.badgeEmoji) {
    ctx.save();
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(p.badgeEmoji, p.x, topY + 2);
    ctx.restore();
  }
  if (!p.connected && p.team !== 'enemies' && p.team !== 'neutral') {
    drawDisconnectedBadge(ctx, p.x + visualR * 0.85, p.y - visualR * 0.85, time);
  }
  if (!pveActor) {
    drawPlayerNameplate(ctx, p, visualR);
  }
  if (
    p.maxHp !== undefined &&
    p.maxHp > 0 &&
    p.hp !== undefined &&
    p.role !== 'boss' &&
    p.role !== 'hero' &&
    p.team !== 'heroes'
  ) {
    drawFloatingPveHpBar(ctx, p, visualR);
  }
  if (zOff !== 0) {
    ctx.restore();
  }
}
