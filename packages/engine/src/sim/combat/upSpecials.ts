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
  type FighterUpSpecialKind,
  type ParticlePreset,
  type SfxId,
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

interface RecoveryCue {
  readonly sound: SfxId;
  readonly pitch: number;
  readonly burst?: {
    readonly preset: ParticlePreset;
    readonly count: number;
    readonly primaryColor?: boolean;
    readonly atFeet?: boolean;
  };
}

const RECOVERY_CUES: Record<FighterUpSpecialKind, RecoveryCue> = {
  rising_slash: { sound: 'katana_slash', pitch: 1.22 },
  spark_blink: { sound: 'zap', pitch: 1.2, burst: { preset: 'lightning', count: 4 } },
  meteor_vault: { sound: 'dash_whoosh', pitch: 0.78 },
  peach_float_spin: { sound: 'whoosh', pitch: 1.34, burst: { preset: 'hearts', count: 3 } },
  citrus_jet: {
    sound: 'pop',
    pitch: 1.18,
    burst: { preset: 'splash', count: 4, primaryColor: true, atFeet: true },
  },
  golden_warp: {
    sound: 'magic_cast',
    pitch: 1.08,
    burst: { preset: 'stars', count: 5, primaryColor: true },
  },
  tempest_ascend: { sound: 'dash_whoosh', pitch: 1.28, burst: { preset: 'lightning', count: 5 } },
  rollback_blink: { sound: 'zap', pitch: 0.85, burst: { preset: 'lightning', count: 5 } },
  chain_vault_cleave: { sound: 'katana_slash', pitch: 0.8, burst: { preset: 'slash', count: 4 } },
  ink_ledge_brush: {
    sound: 'chalk_peel',
    pitch: 1.12,
    burst: { preset: 'chalk_dust', count: 5, atFeet: true },
  },
};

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
      break;
    case 'meteor_vault':
      boostVy = UP_SPECIAL_BOOST_VY * 0.96;
      driftVx = UP_SPECIAL_DRIFT_VX * 0.95;
      break;
    case 'peach_float_spin':
      boostVy = UP_SPECIAL_BOOST_VY * 1.12;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.25;
      break;
    case 'citrus_jet':
      boostVy = UP_SPECIAL_BOOST_VY * 1.06;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.15;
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
      break;
    }
    case 'tempest_ascend':
      boostVy = UP_SPECIAL_BOOST_VY * 1.18;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.45;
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
      break;
    }
    case 'chain_vault_cleave':
      boostVy = UP_SPECIAL_BOOST_VY * 1.04;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.12;
      break;
    case 'ink_ledge_brush':
      boostVy = UP_SPECIAL_BOOST_VY * 1.12;
      driftVx = UP_SPECIAL_DRIFT_VX * 1.25;
      player.invulnTicks = Math.max(player.invulnTicks, 4);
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
  const { sound, pitch, burst } = RECOVERY_CUES[def.upSpecialKind];
  const x = player.x;
  const y = player.y + (world.arena.beltPlane ? player.z : 0);
  if (burst) {
    world.events.push({
      k: 'fx',
      preset: burst.preset,
      count: burst.count,
      x,
      y: burst.atFeet ? y + player.radius : y,
      color: burst.primaryColor ? def.color : def.secondaryColor,
    });
  }
  world.events.push(
    { k: 'sfx', id: sound, pitch, x, y },
    { k: 'fx', preset: 'ring', x, y, color: def.color, count: 1 },
  );
  emitCharacterVocalSfx(world, player, 'char_hop', { x, y, pitchScale: 1.08 });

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
