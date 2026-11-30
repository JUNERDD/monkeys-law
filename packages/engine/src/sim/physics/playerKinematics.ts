import {
  DT,
  JUMP_BUFFER_TICKS,
  RESPAWN_INVULN_TICKS,
  SMASH_CHARGE_COMMIT_TICKS,
  STAGE_ITEM_STATS,
  TERMINAL_SPEED,
  ULTIMATE_PASSIVE_CHARGE_PER_SEC,
  applyStandingPlatformCarry,
  clamp,
  clampBeltGateX,
  clampVector2D,
  findBeltPillarSupport,
  getFighterDef,
  isWithinBeltPlatformDepth,
  resolveEffectiveMoveAxes,
  stepPlayerKinematicsBody,
  type BeltRoadPoint,
} from '@monkeys-law/shared';
import { addPlayerUltimateCharge, type TickPhysicsEvents } from '../combat.js';
import { triggerCrumblingPlatform } from '../maps.js';
import {
  findPlatform,
  getWorldClampBounds,
  isPveSquadHero,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { finalizePlayerInputTick } from './inputBuffer.js';
import { stepLedgeHang, tryLedgeGrab } from './ledgeGrab.js';
import { resolvePlayerPlatforms } from './platformCollision.js';
import { isActionBusy, stepPlayerActionState } from './playerActions.js';
import { computeZoneInfluenceForPlayer } from './zoneStepping.js';

function applyBumpBorderBounce(world: WorldState, p: PlayerState, zoneBounceMult: number): void {
  const bz = world.arena.blastZone;
  const bounce = clamp(0.85 * p.mods.bounciness * zoneBounceMult, 0.5, 1.8);
  let bouncedSpeed = 0;

  if (p.x - p.radius < bz.left) {
    p.x = bz.left + p.radius;
    if (p.vx < 0) {
      bouncedSpeed = Math.max(bouncedSpeed, -p.vx);
      p.vx = -p.vx * bounce;
    }
  } else if (p.x + p.radius > bz.right) {
    p.x = bz.right - p.radius;
    if (p.vx > 0) {
      bouncedSpeed = Math.max(bouncedSpeed, p.vx);
      p.vx = -p.vx * bounce;
    }
  }

  if (p.y - p.radius < bz.top) {
    p.y = bz.top + p.radius;
    if (p.vy < 0) {
      bouncedSpeed = Math.max(bouncedSpeed, -p.vy);
      p.vy = -p.vy * bounce;
    }
  } else if (p.y + p.radius > bz.bottom) {
    p.y = bz.bottom - p.radius;
    if (p.vy > 0) {
      bouncedSpeed = Math.max(bouncedSpeed, p.vy);
      p.vy = -Math.max(480, p.vy * bounce);
    }
  }

  if (bouncedSpeed > 0) {
    const postVel = clampVector2D(p.vx, p.vy, TERMINAL_SPEED);
    p.vx = postVel.x;
    p.vy = postVel.y;
    if (bouncedSpeed > 60) {
      const zOff = world.arena.beltPlane ? p.z : 0;
      world.events.push(
        { k: 'sfx', id: 'boing', x: p.x, y: p.y + zOff },
        { k: 'fx', preset: 'ring', x: p.x, y: p.y + zOff, color: '#38BDF8', count: 1 },
      );
    }
  }
}

export function stepAlivePlayers(
  world: WorldState,
  events: TickPhysicsEvents,
  gateStarts?: ReadonlyMap<string, BeltRoadPoint>,
): Map<string, number> {
  const bounds = getWorldClampBounds(world);
  const playerBounceMult = new Map<string, number>();

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || p.lifecycle !== 'ALIVE') {
      continue;
    }

    const def = getFighterDef(p.fighterId);

    // Cooldowns & timers
    p.dashTimer = Math.max(0, p.dashTimer - DT);
    p.dashCooldown = Math.max(0, p.dashCooldown - DT);
    p.abilityCooldown = Math.max(0, p.abilityCooldown - DT);
    p.necroSummonCooldownSec = Math.max(0, p.necroSummonCooldownSec - DT);
    p.upSpecialCooldown = Math.max(0, p.upSpecialCooldown - DT);
    p.downSpecialCooldown = Math.max(0, p.downSpecialCooldown - DT);
    p.itemFireCooldown = Math.max(0, p.itemFireCooldown - DT);
    p.starArmorTimer = Math.max(0, p.starArmorTimer - DT);
    p.impulseImmuneTimer = Math.max(0, p.impulseImmuneTimer - DT);

    if (p.invulnTicks > 0) p.invulnTicks -= 1;
    if (p.coyoteTicks > 0) p.coyoteTicks -= 1;
    if (p.jumpBufferTicks > 0) p.jumpBufferTicks -= 1;
    if (p.dropThroughTicks > 0) p.dropThroughTicks -= 1;
    if (p.ledgeGrabCooldownTicks > 0) p.ledgeGrabCooldownTicks -= 1;
    if (p.jabComboTimerTicks > 0) p.jabComboTimerTicks -= 1;
    if (p.counterStanceTicks > 0) p.counterStanceTicks -= 1;
    if (p.ultimateActiveTicks > 0) p.ultimateActiveTicks -= 1;

    if (p.comboTimerTicks > 0) {
      p.comboTimerTicks -= 1;
      if (p.comboTimerTicks <= 0) {
        p.comboCount = 0;
        p.comboDamage = 0;
        p.comboTargetId = null;
      }
    }
    if (p.hitstunTicks === 0 && p.victimComboResetTicks > 0) {
      p.victimComboResetTicks -= 1;
      if (p.victimComboResetTicks <= 0) {
        p.victimComboHitsTaken = 0;
      }
    }

    // Passive Ultimate charge during active combat (never while actively executing an Ultimate)
    if (p.ultimateActiveTicks <= 0 && p.actionState !== 'ultimate') {
      addPlayerUltimateCharge(world, p, ULTIMATE_PASSIVE_CHARGE_PER_SEC * DT);
    }

    const zoneInf = computeZoneInfluenceForPlayer(world, p);
    playerBounceMult.set(p.id, zoneInf.bounceMult);

    const { mx, my } = resolveEffectiveMoveAxes(
      p.input.moveX,
      p.input.moveY,
      p.tickLatchedMoveX,
      p.tickLatchedMoveY,
      p.mods.invertControls,
    );

    if (p.pendingJump) {
      p.jumpBufferTicks = JUMP_BUFFER_TICKS;
    }

    // Carry fighter with standing moving / conveyor platform
    if (p.grounded && p.standingPlatformId) {
      const standingPlat = findPlatform(world, p.standingPlatformId);
      if (
        standingPlat &&
        standingPlat.state !== 'broken' &&
        isWithinBeltPlatformDepth(standingPlat, world.arena.beltPlane ? p.z : undefined)
      ) {
        applyStandingPlatformCarry(p, standingPlat);
        if (standingPlat.kind === 'crumbling') {
          triggerCrumblingPlatform(world, standingPlat);
        }
      } else if (
        !world.arena.beltPlane ||
        findBeltPillarSupport(p, p.y, world.arena.props)?.id !== p.standingPlatformId
      ) {
        p.grounded = false;
        p.standingPlatformId = null;
      }
    }

    // Ledge-hang state handling: only finalize latches early when remaining on ledge so
    // newly pressed actions on a ledge-exit tick flow cleanly into stepPlayerActionState!
    if (p.actionState === 'ledge_hang') {
      const stillHanging = stepLedgeHang(world, p, mx, my);
      if (stillHanging) {
        finalizePlayerInputTick(p);
        continue;
      }
    }

    // State timers: dizzy, hitstun, smash_charge, active actions, free actionable inputs & shield regen
    stepPlayerActionState(world, p, mx, my, events);
    finalizePlayerInputTick(p);

    // Horizontal accel/friction, 2.5D belt-scroll Z, gravity, fast-fall & bounds clamp (shared kernel)
    const starSpeedMult = p.starArmorTimer > 0 ? STAGE_ITEM_STATS.star_orb.speedMult : 1;
    const effectiveSpeedMult = p.mods.speedMult * zoneInf.speedMult * starSpeedMult;

    const isCommittedSmashCharge =
      p.actionState === 'smash_charge' && p.chargeTicks >= SMASH_CHARGE_COMMIT_TICKS;
    const canSteer =
      p.dizzyTicks === 0 &&
      p.actionState !== 'shield' &&
      !isCommittedSmashCharge &&
      p.actionState !== 'parry';

    const beltPlane = world.arena.beltPlane;
    const prevX = p.x;
    const prevY = p.y;
    stepPlayerKinematicsBody(p, {
      mx,
      my,
      fighterDef: def,
      actionState: p.actionState,
      actionBusy: isActionBusy(p.actionState),
      canSteer,
      effectiveSpeedMult,
      gravityMult: p.mods.gravityMult,
      slippery: p.mods.slippery,
      dashing: p.dashTimer > 0,
      arena: {
        frictionMult: world.arena.frictionMult,
        gravityX: world.arena.gravityX,
        gravityY: world.arena.gravityY,
        beltPlane,
        worldBounds: bounds,
        ...(world.pve?.stageStyle === 'belt_scroll' && isPveSquadHero(p)
          ? { beltRoadBounds: world.arena.playableBounds }
          : {}),
      },
      zone: zoneInf,
    });
    const gateStart = gateStarts?.get(p.id);
    if (gateStart && beltPlane)
      clampBeltGateX(p, gateStart.x, gateStart.z ?? 0, beltPlane.minZ, world.arena.props);

    // Resolve collisions against stage platforms (using swept prevX/prevY for solid floors/ceilings)
    resolvePlayerPlatforms(world, p, prevX, prevY, zoneInf.bounceMult);

    // Attempt ledge grab when airborne near solid platform corners
    tryLedgeGrab(world, p, my);

    // Locomotion action state updates when not busy/hitstunned/shielding/hanging
    if (
      p.hitstunTicks === 0 &&
      p.dizzyTicks === 0 &&
      p.actionState !== 'shield' &&
      p.actionState !== 'ledge_hang' &&
      !isActionBusy(p.actionState)
    ) {
      const keepRespawnPose =
        p.actionState === 'respawn' &&
        !p.grounded &&
        Math.abs(mx) < 0.15 &&
        p.invulnTicks > RESPAWN_INVULN_TICKS - 18;
      if (!keepRespawnPose) {
        if (p.grounded) {
          p.actionState =
            Math.abs(p.vx) > 22 || (beltPlane && Math.abs(p.vz) > 22) ? 'run' : 'idle';
        } else {
          p.actionState = p.vy < 0 ? 'jump' : 'fall';
        }
      }
      p.actionTick += 1;
    }

    // Cage-match bumpBorder: bounce fighters off blast-zone walls back into the arena!
    if (world.arena.bumpBorder) {
      applyBumpBorderBounce(world, p, zoneInf.bounceMult);
    }
  }

  return playerBounceMult;
}
