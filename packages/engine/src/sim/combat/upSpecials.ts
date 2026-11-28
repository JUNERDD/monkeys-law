import {
  ATTACK_KIT,
  TERMINAL_SPEED,
  UP_SPECIAL_BOOST_VY,
  UP_SPECIAL_COOLDOWN_SEC,
  UP_SPECIAL_DRIFT_VX,
  clamp,
  clampVector2D,
  getFighterDef,
  normalize2D,
} from '@monkeys-law/shared';
import { clampToSafePlatform } from '../maps.js';
import {
  getOrCreatePlayerTelemetry,
  isPveSquadHero,
  isTelemetryTrackedActor,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import { specTotalTicks, type TickPhysicsEvents } from './combatTypes.js';

export function startPlayerUpSpecial(
  world: WorldState,
  player: PlayerState,
  mx: number,
  events: TickPhysicsEvents,
): boolean {
  if (player.upSpecialUsed || player.upSpecialCooldown > 0) {
    return false;
  }
  if (Math.abs(mx) > 0.2) {
    player.facing = mx > 0 ? 1 : -1;
  }
  const def = getFighterDef(player.fighterId);
  player.canHitCancel = false;
  player.activeWeaponKind = null;
  player.upSpecialUsed = true;
  const relicUpSpecialCdMult =
    world.pve && isPveSquadHero(player) ? world.pve.relicBonuses.upSpecialCooldownMult : 1;
  player.upSpecialCooldown =
    UP_SPECIAL_COOLDOWN_SEC *
    player.mods.dashCooldownMult *
    player.pveCooldownMult *
    relicUpSpecialCdMult;
  player.grounded = false;
  player.standingPlatformId = null;
  player.fastFalling = false;
  player.actionState = 'up_special';
  player.actionTick = 0;
  player.actionDurationTicks = specTotalTicks(ATTACK_KIT.upSpecial);
  player.attackDir = 'up';
  player.attackHitTargets.clear();
  player.dashTimer = 0.24;

  const jumpScale = clamp(player.mods.jumpMult * Math.sqrt(player.mods.dashPowerMult), 0.55, 1.8);
  const driftDir = Math.abs(mx) > 0.1 ? clamp(mx, -1, 1) : 0;

  let boostVy = UP_SPECIAL_BOOST_VY;
  let driftVx = UP_SPECIAL_DRIFT_VX;
  switch (def.upSpecialKind) {
    case 'rising_slash':
      boostVy = UP_SPECIAL_BOOST_VY * 1.02;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.1;
      break;
    case 'spark_blink':
      boostVy = UP_SPECIAL_BOOST_VY * 1.05;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.65;
      player.invulnTicks = Math.max(player.invulnTicks, 5);
      world.events.push({
        k: 'fx',
        preset: 'lightning',
        x: player.x,
        y: player.y,
        color: def.secondaryColor,
        count: 4,
      });
      break;
    case 'meteor_vault':
      boostVy = UP_SPECIAL_BOOST_VY * 0.96;
      driftVx = UP_SPECIAL_DRIFT_VX * 0.95;
      break;
    case 'peach_float_spin':
      boostVy = UP_SPECIAL_BOOST_VY * 1.12;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.25;
      world.events.push({
        k: 'fx',
        preset: 'hearts',
        x: player.x,
        y: player.y,
        color: def.secondaryColor,
        count: 3,
      });
      break;
    case 'citrus_jet':
      boostVy = UP_SPECIAL_BOOST_VY * 1.06;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.15;
      world.events.push({
        k: 'fx',
        preset: 'splash',
        x: player.x,
        y: player.y + player.radius,
        color: def.color,
        count: 4,
      });
      break;
    case 'golden_warp': {
      boostVy = UP_SPECIAL_BOOST_VY * 0.85;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.1;
      const warpTarget = clampToSafePlatform(
        world,
        player.x + driftDir * 80,
        player.y - 72,
        player.radius,
      );
      // Only warp upward/inward safely inside blast zones without snapping down
      player.x = clamp(
        player.x + driftDir * 72,
        world.arena.blastZone.left + player.radius + 16,
        world.arena.blastZone.right - player.radius - 16,
      );
      player.y = Math.min(
        warpTarget.y,
        Math.max(world.arena.blastZone.top + player.radius + 24, player.y - 68),
      );
      player.invulnTicks = Math.max(player.invulnTicks, 6);
      world.events.push({
        k: 'fx',
        preset: 'stars',
        x: player.x,
        y: player.y,
        color: def.color,
        count: 5,
      });
      break;
    }
    case 'tempest_ascend':
      boostVy = UP_SPECIAL_BOOST_VY * 1.18;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.45;
      world.events.push({
        k: 'fx',
        preset: 'lightning',
        x: player.x,
        y: player.y,
        color: def.secondaryColor,
        count: 5,
      });
      break;
    case 'rollback_blink': {
      boostVy = UP_SPECIAL_BOOST_VY * 0.92;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.35;
      const blinkTarget = clampToSafePlatform(
        world,
        player.x + driftDir * 82,
        player.y - 74,
        player.radius,
      );
      player.x = clamp(
        player.x + driftDir * 76,
        world.arena.blastZone.left + player.radius + 16,
        world.arena.blastZone.right - player.radius - 16,
      );
      player.y = Math.min(
        blinkTarget.y,
        Math.max(world.arena.blastZone.top + player.radius + 24, player.y - 72),
      );
      player.invulnTicks = Math.max(player.invulnTicks, 6);
      world.events.push({
        k: 'fx',
        preset: 'lightning',
        x: player.x,
        y: player.y,
        color: def.secondaryColor,
        count: 5,
      });
      break;
    }
    case 'chain_vault_cleave':
      boostVy = UP_SPECIAL_BOOST_VY * 1.04;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.12;
      world.events.push({
        k: 'fx',
        preset: 'slash',
        x: player.x,
        y: player.y,
        color: def.secondaryColor,
        count: 4,
      });
      break;
    case 'ink_ledge_brush':
      boostVy = UP_SPECIAL_BOOST_VY * 1.12;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.25;
      player.invulnTicks = Math.max(player.invulnTicks, 4);
      world.events.push({
        k: 'fx',
        preset: 'chalk_dust',
        x: player.x,
        y: player.y + player.radius,
        color: def.secondaryColor,
        count: 5,
      });
      break;
  }

  const nextVel = clampVector2D(
    driftDir * driftVx * player.mods.speedMult,
    -boostVy * jumpScale,
    TERMINAL_SPEED,
  );
  player.vx = nextVel.x;
  player.vy = nextVel.y;

  if (isTelemetryTrackedActor(player)) {
    getOrCreatePlayerTelemetry(world.telemetry, player.id).dashes += 1;
  }
  world.events.push(
    { k: 'sfx', id: 'jump_whoosh', x: player.x, y: player.y, pitch: 1.25 },
    { k: 'fx', preset: 'ring', x: player.x, y: player.y, color: def.color, count: 1 },
  );
  emitCharacterVocalSfx(world, player, 'char_hop', { pitchScale: 1.08 });

  const dirNorm = normalize2D(nextVel.x, nextVel.y);
  events.dashEvents.push({
    playerId: player.id,
    x: player.x,
    y: player.y,
    dirX: dirNorm.length > 0 ? dirNorm.x : 0,
    dirY: dirNorm.length > 0 ? dirNorm.y : -1,
  });
  return true;
}
