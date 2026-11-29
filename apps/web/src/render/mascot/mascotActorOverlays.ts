import type { PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_FONT_NAMEPLATE, CANVAS_MINT } from '../arenaTheme.js';
import { measureCachedTextWidth } from '../canvasRenderUtils.js';
import { CEL_INK } from './celArtStyle.js';
import { drawAwakeningBackOverlay, drawAwakeningFrontOverlay } from './mascotAwakeningOverlays.js';
import {
  drawCombatSlashArc,
  drawHighDamageKnockbackTrail,
  drawMotionAfterimages,
  drawRespawnPlatform,
  drawSmashChargeAura,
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
  drawShieldBubble,
  drawVectorLeaderCrown,
} from './mascotStatusOverlays.js';
import { isAttackAction, type HandPose } from './mascotTypes.js';
import { drawHeroMount, drawTitanWake } from './pveCompanionAndLootDraw.js';

const NAMEPLATE_PILL_HEIGHT = 20;
const NAMEPLATE_BASE_GAP = 32;
const MAX_TRACKED_NAMEPLATES = 24;
const NAMEPLATE_PAD_X = 4;
const NAMEPLATE_PAD_Y = 3;
const NAMEPLATE_STAGGER_STEP = NAMEPLATE_PILL_HEIGHT + 4;
const MAX_STAGGER_TIERS = 4;

const placedLeft = new Float32Array(MAX_TRACKED_NAMEPLATES);
const placedRight = new Float32Array(MAX_TRACKED_NAMEPLATES);
const placedTop = new Float32Array(MAX_TRACKED_NAMEPLATES);
const placedBottom = new Float32Array(MAX_TRACKED_NAMEPLATES);
let placedCount = 0;
let lastFrameTime = Number.NaN;
let lastFrameCtx: CanvasRenderingContext2D | null = null;

function measureNameplatePillWidth(ctx: CanvasRenderingContext2D, p: PackedPlayer): number {
  const textWidth = measureCachedTextWidth(ctx, CANVAS_FONT_NAMEPLATE, p.name);
  const botMarkerW = p.isBot && p.team !== 'enemies' && p.team !== 'neutral' ? 10 : 0;
  return textWidth + 16 + botMarkerW;
}

/** Resets zero-alloc per-frame nameplate collision-avoidance scratch buffers. */
export function resetNameplateStaggerCache(): void {
  placedCount = 0;
  lastFrameTime = Number.NaN;
  lastFrameCtx = null;
}

/**
 * Computes a collision-avoidant vertical `yOffset` (`<= 0`) for a PvP player nameplate
 * using pre-allocated typed scratch arrays (zero per-frame allocations) so adjacent
 * fighters never stack unreadably on top of each other.
 */
export function resolveNameplateStaggerY(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
  zOff = 0,
): number {
  if (time !== lastFrameTime || ctx !== lastFrameCtx) {
    placedCount = 0;
    lastFrameTime = time;
    lastFrameCtx = ctx;
  }

  const pillW = measureNameplatePillWidth(ctx, p);
  const left = p.x - pillW * 0.5 - NAMEPLATE_PAD_X;
  const right = p.x + pillW * 0.5 + NAMEPLATE_PAD_X;
  const baseTop = p.y + zOff - visualR - NAMEPLATE_BASE_GAP;
  let yOffset = 0;

  for (let tier = 0; tier < MAX_STAGGER_TIERS; tier++) {
    const top = baseTop + yOffset - NAMEPLATE_PAD_Y;
    const bottom = baseTop + yOffset + NAMEPLATE_PILL_HEIGHT + NAMEPLATE_PAD_Y;
    let collides = false;
    for (let i = 0; i < placedCount; i++) {
      if (
        left < placedRight[i]! &&
        right > placedLeft[i]! &&
        top < placedBottom[i]! &&
        bottom > placedTop[i]!
      ) {
        collides = true;
        break;
      }
    }
    if (!collides) break;
    yOffset -= NAMEPLATE_STAGGER_STEP;
  }

  if (placedCount < MAX_TRACKED_NAMEPLATES) {
    placedLeft[placedCount] = left;
    placedRight[placedCount] = right;
    placedTop[placedCount] = baseTop + yOffset - NAMEPLATE_PAD_Y;
    placedBottom[placedCount] = baseTop + yOffset + NAMEPLATE_PILL_HEIGHT + NAMEPLATE_PAD_Y;
    placedCount += 1;
  }
  return yOffset;
}

/**
 * Compact PvP nameplate pill with optional vertical collision-avoidance stagger `yOffset`
 * (never rendered in PvE / belt-scroll mode where hero names live in the top HUD).
 */
export function drawPlayerNameplate(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  yOffset = 0,
): void {
  ctx.save();
  ctx.font = CANVAS_FONT_NAMEPLATE;
  const botMarkerW = p.isBot && p.team !== 'enemies' && p.team !== 'neutral' ? 10 : 0;
  const padX = 8;
  const pillW = measureNameplatePillWidth(ctx, p);
  const pillH = NAMEPLATE_PILL_HEIGHT;
  const pillX = p.x - pillW * 0.5;
  const basePillY = p.y - visualR - NAMEPLATE_BASE_GAP;
  const pillY = basePillY + yOffset;

  if (yOffset < -6) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(p.x, pillY + pillH);
    ctx.lineTo(p.x, basePillY + pillH * 0.72);
    ctx.stroke();
    ctx.strokeStyle = p.color || '#FFFDF5';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(24, 20, 18, 0.88)';
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 6);
  ctx.fill();
  ctx.strokeStyle = p.color || CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  if (botMarkerW > 0) {
    const mx = pillX + padX + 3;
    const my = pillY + pillH * 0.5;
    ctx.fillStyle = CANVAS_MINT;
    ctx.beginPath();
    ctx.moveTo(mx, my - 3.2);
    ctx.lineTo(mx + 3.2, my);
    ctx.lineTo(mx, my + 3.2);
    ctx.lineTo(mx - 3.2, my);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#FFFDF5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.name, p.x + botMarkerW * 0.5, pillY + pillH * 0.5 + 0.5);
  ctx.restore();
}

export function drawAliveActorBackOverlays(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
  zOff = 0,
  skipUnderRing = false,
): void {
  if (!skipUnderRing) drawTeamUnderRing(ctx, p, visualR, time);
  if (zOff !== 0) {
    ctx.save();
    ctx.translate(0, zOff);
  }
  if (p.downedReviveProgress !== undefined) drawDownedReviveRing(ctx, p, time);
  if (p.actionState === 'respawn') drawRespawnPlatform(ctx, p, visualR, time);
  if (p.mountKind) drawHeroMount(ctx, p, visualR, time);
  if (zOff !== 0) ctx.restore();
}

/** Actor origin and lane scale are applied, with velocity and attack directions still world-aligned. */
export function drawActorMotionTrails(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  reducedMotion: boolean,
): void {
  if (!reducedMotion) {
    if (p.actionState === 'air_dodge' || p.dashing) drawMotionAfterimages(ctx, p, r);
    if (p.actionState === 'hitstun' && p.damagePct >= 75)
      drawHighDamageKnockbackTrail(ctx, p, r, time);
  }
  if (isAttackAction(p.actionState)) drawCombatSlashArc(ctx, p, r);
}

function hasActiveUltimate(p: PackedPlayer): boolean {
  return p.actionState === 'ultimate' || (p.ultimateActiveTicks ?? 0) > 0;
}

/** The following two passes share the turn, squash and hand pose of their owner's puppet. */
export function drawActorPowerBack(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  hand?: HandPose,
  reducedMotion = false,
): void {
  if ((p.titanTicks ?? 0) > 0) drawTitanWake(ctx, p, r, time);
  if ((p.awakenedTier ?? 0) > 0 || (p.sealAuraMask ?? 0) > 0)
    drawAwakeningBackOverlay(ctx, p, r, time, reducedMotion);
  if (p.bossEnraged === true) drawBossEnrageAura(ctx, p, r, time);
  if (hasActiveUltimate(p)) drawUltimateSuperAura(ctx, p, r, time);
  const state = p.actionState;
  if (state === 'smash_charge') drawSmashChargeAura(ctx, p, r, time, hand);
  else if (state === 'special' || state === 'up_special' || state === 'down_special')
    drawSpecialBurstAura(ctx, p, r, time, hand);
}

export function drawActorPowerFront(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  hand?: HandPose,
  reducedMotion = false,
): void {
  if (p.actionState === 'shield') drawShieldBubble(ctx, p, r);
  else if (p.actionState === 'parry') drawParryGoldRing(ctx, p, r, time);
  if ((p.role === 'boss' || p.role === 'miniboss') && (p.bossPhase ?? 1) >= 2) {
    drawBossPhaseAura(ctx, p, r, time);
  }
  if ((p.ultimateCharge ?? 0) >= 100 || hasActiveUltimate(p))
    drawUltimateReadyRim(ctx, p, r, time, hand);
  if (
    (p.awakenedTier ?? 0) > 0 ||
    (p.sealAuraMask ?? 0) > 0 ||
    (p.cutscenePose ?? 0) > 0 ||
    (p.veilGlitchPct ?? 0) > 0.01
  ) {
    drawAwakeningFrontOverlay(ctx, p, r, time, hand, reducedMotion);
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
  if (p.actionState === 'dizzy') drawDizzyStars(ctx, p, visualR, time);

  const isLeader =
    !pveActor &&
    p.team !== 'enemies' &&
    p.team !== 'neutral' &&
    highestScore > 0 &&
    p.score === highestScore;
  const nameplateYOffset = !pveActor ? resolveNameplateStaggerY(ctx, p, visualR, time, zOff) : 0;
  const topY = p.y - visualR - 12 + nameplateYOffset;

  if (p.role === 'boss' && p.bossEnraged === true) {
    drawBossCrown(ctx, p.x, p.y - visualR - 16, true, time);
  } else if (isLeader) {
    drawVectorLeaderCrown(ctx, p.x, topY - (p.badgeEmoji ? 36 : 22));
  }

  if (!pveActor && p.badgeEmoji) {
    ctx.save();
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(p.badgeEmoji, p.x, topY - 18);
    ctx.restore();
  }
  if (!p.connected && p.team !== 'enemies' && p.team !== 'neutral') {
    drawDisconnectedBadge(ctx, p.x + visualR * 0.85, p.y - visualR * 0.85, time);
  }
  if (!pveActor) drawPlayerNameplate(ctx, p, visualR, nameplateYOffset);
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
  if (zOff !== 0) ctx.restore();
}
