import { clamp } from '@monkeys-law/shared';
import type { MapId, PackedArena, PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { resolveActorHandPalette } from './celArtStyle.js';
import {
  drawActorMotionTrails,
  drawActorPowerBack,
  drawActorPowerFront,
  drawAliveActorBackOverlays,
  drawAliveActorFrontOverlays,
} from './mascotActorOverlays.js';
import { drawFighterMascotBody } from './mascotBodiesSpecial.js';
import { drawFighterWearableArmor } from './mascotArmorDraw.js';
import { applyAttackPose, drawActorContact } from './mascotCombatPose.js';
import { computeHandRig } from './mascotHandRigUnarmed.js';
import {
  drawCartoonHand,
  drawDefaultFighterAccessory,
  drawHeldWeaponInHand,
  drawVictimHitFlashOverlay,
} from './mascotHandsAndAccessory.js';
import { drawRescueSignal, drawTeamUnderRing } from './mascotPveOverlays.js';
import { getActorVisualOffset, isPlayerInEdgePanic } from './mascotSprings.js';
import type { MascotSpringStore } from './mascotSprings.js';
import { sortBackToFront } from '../depthOrder.js';
import { drawStatusRings } from './mascotStatusOverlays.js';
import { drawHeroCompanion, drawHeroMount } from './pveCompanionAndLootDraw.js';
import { drawEquippedArmoryWeapon, resolveArmoryArt } from '../weapons/armoryWeaponDraw.js';
import { drawHeldSketchWeapon } from '../sketch/sketchSpriteCache.js';

function getEffectiveVisualRadius(p: PackedPlayer): number {
  return Math.max(12, p.radius);
}

function isPveCombatant(p: PackedPlayer, arena: PackedArena): boolean {
  return (
    arena.beltPlane !== undefined ||
    p.team !== undefined ||
    p.role !== undefined ||
    p.maxHp !== undefined
  );
}

const scratchOffset = { offsetX: 0, offsetY: 0 };
const scratchFalling: PackedPlayer[] = [];
const scratchStandard: PackedPlayer[] = [];
const scratchBosses: PackedPlayer[] = [];
const scratchPlayerBuckets = [scratchFalling, scratchStandard, scratchBosses] as const;
const scratchRigCtx: { mapId?: MapId; isCycle2?: boolean; maxSpriteScale?: number } = {};

/**
 * Draws Layer 5: Unified hand-inked 2D vector-cel puppet rigs for all
 * 10 Heroes (6 core + 4 challengers), 3-tier PvE Enemies (minions, elites, 14 bespoke bosses),
 * Spirit Companions, Sovereign Awakening overlays, and Battle Mounts,
 * depth-sorted back-to-front by `(z, y)` with clean ground shadows.
 */
export function drawPlayersLayer(
  ctx: CanvasRenderingContext2D,
  players: readonly PackedPlayer[],
  arena: PackedArena,
  springs: MascotSpringStore,
  nowMs: number,
  localActionOverride?: PackedPlayer | null,
  viewport?: WorldBounds,
  theme?: MapVisualTheme,
  maxSpriteScale?: number,
  isCycle2 = false,
  reducedMotion = false,
  campaign?: PackedPveState,
  drawSceneryThroughDepth?: (z: number) => void,
): void {
  const time = nowMs * 0.001;
  let highestScore = 0;
  let hasDepthVariance = false;
  scratchFalling.length = 0;
  scratchStandard.length = 0;
  scratchBosses.length = 0;
  scratchRigCtx.mapId = arena.mapId;
  scratchRigCtx.isCycle2 = isCycle2;
  scratchRigCtx.maxSpriteScale = maxSpriteScale;

  try {
    for (let i = 0; i < players.length; i++) {
      const raw = players[i]!;
      const p =
        localActionOverride && raw.id === localActionOverride.id ? localActionOverride : raw;
      if (p.team !== 'enemies' && p.team !== 'neutral' && p.score > highestScore) {
        highestScore = p.score;
      }
      const zVal = (p as unknown as { readonly z?: number }).z;
      if (typeof zVal === 'number' && zVal !== 0) {
        hasDepthVariance = true;
      }
      if (p.lifecycle === 'FALLING') {
        scratchFalling.push(p);
      } else if (p.role === 'boss' && !arena.beltPlane) {
        scratchBosses.push(p);
      } else {
        scratchStandard.push(p);
      }
    }

    if (hasDepthVariance || scratchStandard.length > 1) {
      sortBackToFront(scratchStandard);
    }
    if (scratchBosses.length > 1) {
      sortBackToFront(scratchBosses);
    }

    const beltPlane = arena.beltPlane;

    for (let b = 0; b < scratchPlayerBuckets.length; b++) {
      const bucket = scratchPlayerBuckets[b]!;
      for (let i = 0; i < bucket.length; i++) {
        const p = bucket[i]!;
        if (p.lifecycle === 'SPECTATOR_QUEUED') continue;

        const zOff = beltPlane ? (p.z ?? 0) : 0;
        if (bucket === scratchStandard) drawSceneryThroughDepth?.(zOff);
        const renderY = p.y + zOff;

        if (p.lifecycle === 'ELIMINATED') {
          if (
            p.downedReviveProgress !== undefined &&
            !isOutsideViewport(viewport, p.x, renderY, 120)
          ) {
            const r = getEffectiveVisualRadius(p);
            const restTime = reducedMotion ? 0 : time;
            ctx.save();
            ctx.translate(p.x, renderY + r * 0.34);
            ctx.rotate(-p.facing * 1.08);
            ctx.scale(p.facing * 0.9, 0.8);
            drawFighterMascotBody(ctx, p, r, false, restTime, true, scratchRigCtx);
            ctx.restore();
            drawRescueSignal(ctx, p, restTime, zOff, arena);
          }
          continue;
        }

        const visualR = getEffectiveVisualRadius(p);
        const cullX = p.enemyKind ? visualR * 3.8 + 140 : visualR * 3 + 96;
        const cullY = p.enemyKind ? visualR * 3.8 + 150 : visualR * 3 + 112;
        if (isOutsideViewport(viewport, p.x, renderY, cullX, cullY)) {
          continue;
        }
        const spring = springs.get(p.id);
        const edgePanic = p.lifecycle === 'ALIVE' && isPlayerInEdgePanic(p, arena);
        const { offsetX, offsetY } = getActorVisualOffset(
          p,
          spring,
          nowMs,
          reducedMotion,
          scratchOffset,
        );
        const pveActor = isPveCombatant(p, arena);
        const depthScale = beltPlane ? clamp(1 + zOff * 0.00045, 0.88, 1.12) : 1;

        let riderY = 0;
        if (p.lifecycle === 'ALIVE') {
          drawTeamUnderRing(ctx, p, visualR, time, beltPlane);
          if (p.mountKind) {
            riderY = drawHeroMount(ctx, p, visualR, time, zOff, depthScale, reducedMotion);
          }
        }

        ctx.save();
        if (offsetX !== 0 || offsetY !== 0) {
          ctx.translate(offsetX, offsetY);
        }

        if (p.lifecycle === 'ALIVE') {
          drawAliveActorBackOverlays(ctx, p, visualR, time, zOff, true);
        }
        ctx.save();
        ctx.translate(p.x, renderY + riderY);
        if (depthScale !== 1) {
          ctx.scale(depthScale, depthScale);
        }

        if (p.lifecycle === 'ALIVE') drawActorMotionTrails(ctx, p, visualR, time, reducedMotion);

        if (
          p.lifecycle === 'ALIVE' &&
          p.invulnTicks > 0 &&
          (reducedMotion || Math.floor(nowMs / 65) % 2 === 0)
        ) {
          ctx.globalAlpha = 0.62;
        }

        if (p.lifecycle === 'ALIVE' && p.actionState === 'smash_charge') {
          const vib = 1.5 + p.chargeRatio * 3.5;
          if (!reducedMotion)
            ctx.translate(Math.sin(nowMs * 0.14) * vib, Math.cos(nowMs * 0.17) * vib * 0.6);
        }

        if (p.lifecycle === 'FALLING') {
          const isStar = p.koType === 'star';
          const shrink = clamp(
            1 - p.fallProgress * (isStar ? 0.92 : 0.72),
            isStar ? 0.08 : 0.22,
            1,
          );
          ctx.globalAlpha = clamp(
            1 - p.fallProgress * (isStar ? 0.85 : 0.8),
            isStar ? 0.12 : 0.15,
            1,
          );
          if (!reducedMotion) ctx.rotate(p.fallProgress * Math.PI * (isStar ? 8.5 : 4 * p.facing));
          ctx.scale(shrink, shrink);
        } else {
          const launchSpeed = Math.hypot(p.vx, p.vy);
          if (spring.impactSquashMs > 0 || (p.actionState === 'hitstun' && launchSpeed > 180)) {
            const dirAngle = launchSpeed > 80 ? Math.atan2(p.vy, p.vx) : spring.impactAngle;
            const isInitialSquash = spring.impactSquashMs > 48;
            const deform = isInitialSquash
              ? 0.16 * clamp((spring.impactSquashMs - 48) / 42, 0.2, 1)
              : clamp(launchSpeed / 1900, 0, 0.18);
            const sx = isInitialSquash ? 1 - deform : 1 + deform;
            const sy = isInitialSquash ? 1 + deform * 0.9 : 1 - deform * 0.65;
            ctx.rotate(dirAngle);
            ctx.scale(sx, sy);
            ctx.rotate(-dirAngle);
          }

          if (p.actionState === 'hitstun') {
            const launchX = launchSpeed > 60 ? p.vx / launchSpeed : 0;
            ctx.rotate(launchX * (reducedMotion ? 0.12 : 0.32));
          } else if (p.actionState === 'run') {
            ctx.rotate(p.facing * clamp(Math.abs(p.vx) / 4200 + 0.06, 0.06, 0.14));
          } else if (p.actionState === 'neutral_air' && !reducedMotion) {
            ctx.rotate(p.actionTick * 0.52 * p.facing);
          } else if (p.actionState === 'ledge_hang') {
            ctx.rotate(-p.facing * 0.14);
          } else if (p.actionState === 'air_dodge') {
            ctx.globalAlpha *= 0.52;
          } else {
            applyAttackPose(ctx, p, visualR);
          }
          ctx.scale(spring.scaleX * p.facing, spring.scaleY);
        }

        const isEnemyRig = p.enemyKind !== undefined;
        const visibleWeapon =
          p.lifecycle === 'ALIVE'
            ? p.actionState === 'item_use'
              ? (p.activeWeaponKind ?? p.heldItem)
              : p.heldItem
            : null;
        const handPalette = isEnemyRig ? undefined : resolveActorHandPalette(p);
        const equippedId = p.pveWeaponId ?? campaign?.heroProgress?.[p.id]?.equippedWeaponId;
        const armory =
          visibleWeapon || isEnemyRig ? null : resolveArmoryArt(equippedId, campaign?.forgedGear);
        const handRig =
          !isEnemyRig || visibleWeapon
            ? computeHandRig(
                p,
                visualR,
                visibleWeapon,
                reducedMotion && p.actionState === 'smash_charge' ? 0 : time,
                armory !== null,
              )
            : undefined;

        const powerTime = reducedMotion ? 0 : time;
        if (p.lifecycle === 'ALIVE')
          drawActorPowerBack(ctx, p, visualR, powerTime, handRig?.front, reducedMotion);
        if (!isEnemyRig && handRig && handPalette) {
          drawCartoonHand(ctx, handRig.back, visualR, handPalette, 'back');
        }
        drawFighterMascotBody(ctx, p, visualR, edgePanic, time, false, scratchRigCtx);
        if (
          !isEnemyRig &&
          !pveActor &&
          !campaign &&
          p.lifecycle === 'ALIVE' &&
          (p.maxArmorHp ?? 0) > 0
        ) {
          drawFighterWearableArmor(ctx, p, visualR, powerTime, reducedMotion);
        }

        if (p.lifecycle === 'ALIVE' && visibleWeapon && handRig) {
          if (
            !p.heldSketchId ||
            !drawHeldSketchWeapon(ctx, p.heldSketchId, visualR, handRig, time, maxSpriteScale)
          ) {
            drawHeldWeaponInHand(ctx, visualR, visibleWeapon, handRig, time, maxSpriteScale);
          }
        } else if (p.lifecycle === 'ALIVE' && !isEnemyRig && handRig) {
          if (armory) drawEquippedArmoryWeapon(ctx, armory, handRig.front, visualR, maxSpriteScale);
          else drawDefaultFighterAccessory(ctx, p, visualR, handRig, time);
        }

        if (!isEnemyRig && handRig && handPalette) {
          drawCartoonHand(
            ctx,
            handRig.front,
            visualR,
            handPalette,
            'front',
            theme?.solidLedgeGlow,
            p.titanTicks,
          );
        }
        if (p.lifecycle === 'ALIVE')
          drawActorPowerFront(ctx, p, visualR, powerTime, handRig?.front, reducedMotion);
        if (p.lifecycle === 'ALIVE' && spring.hitFlashMs > 0 && !reducedMotion) {
          drawVictimHitFlashOverlay(
            ctx,
            p,
            visualR,
            spring.hitFlashMs,
            time,
            handRig,
            handPalette,
            edgePanic,
            scratchRigCtx,
          );
        }

        drawStatusRings(ctx, p, visualR, time);
        ctx.restore();
        if (p.lifecycle === 'ALIVE' && p.companionId) {
          if (zOff !== 0) {
            ctx.save();
            ctx.translate(0, zOff);
            drawHeroCompanion(ctx, p, visualR, time);
            ctx.restore();
          } else {
            drawHeroCompanion(ctx, p, visualR, time);
          }
        }
        if (p.lifecycle === 'ALIVE') {
          drawAliveActorFrontOverlays(ctx, p, visualR, time, highestScore, pveActor, zOff + riderY);
        }

        ctx.restore();
        if (p.lifecycle === 'ALIVE') drawActorContact(ctx, spring, visualR, reducedMotion);
      }
    }
  } finally {
    scratchFalling.length = 0;
    scratchStandard.length = 0;
    scratchBosses.length = 0;
  }
}
