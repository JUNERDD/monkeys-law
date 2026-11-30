import { clamp, type PveScrollBounds } from '@monkeys-law/shared';
import { isWithinZLane } from '../pve/beltScroll.js';
import {
  findPlayer,
  isOwnerHostileToVictim,
  stageDistance,
  type PlayerInput,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { findPlatformBelow, makeBotInput, type BotContext } from './helpers.js';

/** 3b. Wandering Peach Courier AI (`courier_flee`) — timid runner, never attacks */
export function tryCourierFlee(
  world: WorldState,
  bot: PlayerState,
  ctx: BotContext,
  rng: () => number,
): PlayerInput | null {
  if (ctx.aiStyle !== 'courier_flee') {
    return null;
  }
  let nearestHero: PlayerState | null = null;
  let nearestHeroDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < world.players.length; i++) {
    const other = world.players[i];
    if (!other || other.id === bot.id || other.lifecycle !== 'ALIVE' || other.team !== 'heroes') {
      continue;
    }
    const d = stageDistance(world, other, bot);
    if (d < nearestHeroDist) {
      nearestHeroDist = d;
      nearestHero = other;
    }
  }
  let moveX = 0;
  let jump = false;
  if (bot.team === 'neutral' && nearestHero) {
    const away = nearestHero.x >= bot.x ? -1 : 1;
    moveX = fleeDirection(bot.x, ctx, away, 0.65);
    if (bot.grounded && nearestHeroDist < 190 && !bot.prevJump && rng() < 0.35) {
      jump = true;
    }
  } else if (nearestHero && nearestHeroDist > 160) {
    moveX = nearestHero.x >= bot.x ? 1 : -1;
  }
  if (bot.grounded && moveX !== 0) {
    const ahead = findPlatformBelow(world, bot.x + moveX * 56, bot.y + bot.radius, 140, bot.z);
    if (!ahead) {
      moveX = -moveX;
    }
  }
  return makeBotInput(bot, {
    moveX,
    moveY:
      ctx.isBeltPlane &&
      bot.team === 'heroes' &&
      nearestHero &&
      Math.abs(nearestHero.z - bot.z) > 22
        ? Math.sign(nearestHero.z - bot.z)
        : 0,
    jump,
    aimX: moveX !== 0 ? (moveX > 0 ? 1 : -1) : bot.facing,
  });
}

function fleeDirection(
  x: number,
  ctx: BotContext,
  away: number,
  edgeRatio: number,
  encounter?: Pick<PveScrollBounds, 'minX' | 'maxX'> | null,
): number {
  const margin = ctx.isBeltPlane ? 90 : ctx.pbHalfW * (1 - edgeRatio);
  if (x <= (encounter?.minX ?? ctx.pb.left) + margin) return 1;
  if (x >= (encounter?.maxX ?? ctx.pb.right) - margin) return -1;
  return away;
}

/** 4b. Escaping Treasure Mimic AI (`mimic_flee`) */
export function tryMimicFlee(
  world: WorldState,
  bot: PlayerState,
  ctx: BotContext,
  nearest: PlayerState | null,
  nearestDist: number,
  rng: () => number,
): PlayerInput | null {
  if (ctx.aiStyle !== 'mimic_flee' || !nearest) {
    return null;
  }
  const away = nearest.x >= bot.x ? -1 : 1;
  const encounter = ctx.isBeltPlane && world.pve?.scrollZoneActive ? world.pve.scrollBounds : null;
  let moveX = fleeDirection(bot.x, ctx, away, 0.72, encounter);
  let jump = false;
  let attack = false;

  if (bot.grounded && moveX !== 0) {
    const ahead = findPlatformBelow(world, bot.x + moveX * 58, bot.y + bot.radius, 150, bot.z);
    if (!ahead) {
      const farther = findPlatformBelow(world, bot.x + moveX * 175, bot.y + bot.radius, 240, bot.z);
      if (farther && !bot.prevJump) {
        jump = true;
      } else {
        moveX = -moveX;
      }
    }
  }
  if (nearestDist < 220 && bot.grounded && !bot.prevJump && rng() < 0.32) {
    jump = true;
  }
  if (nearestDist < 76 && !bot.prevAttack && rng() < 0.35 * ctx.tuning.aggressionScale) {
    attack = true;
    moveX = nearest.x >= bot.x ? 1 : -1;
  }
  return makeBotInput(bot, {
    moveX,
    jump,
    attack,
    aimX: moveX !== 0 ? (moveX > 0 ? 1 : -1) : bot.facing,
  });
}

/** 5. Ignited Explosive Barrel reaction: bat it away or flee */
export function tryBarrelReaction(world: WorldState, bot: PlayerState): PlayerInput | null {
  for (let i = 0; i < world.arena.props.length; i++) {
    const prop = world.arena.props[i];
    if (!prop || prop.kind !== 'barrel' || prop.state !== 'ignited') {
      continue;
    }
    if (!isWithinZLane(world, prop.z, bot.z, 52)) {
      continue;
    }
    const dxB = prop.x - bot.x;
    const dyB = prop.y - bot.y;
    const dB = Math.hypot(dxB, dyB);
    if (dB < 155) {
      if (dB < 78 && !bot.prevAttack && prop.fuseTicks > 8) {
        const batSign = dxB >= 0 ? 1 : -1;
        return makeBotInput(bot, { moveX: batSign, attack: true, aimX: batSign });
      }
      const away = dxB >= 0 ? -1 : 1;
      return makeBotInput(bot, {
        moveX: bot.mods.invertControls ? -away : away,
        jump: bot.grounded && !bot.prevJump,
        aimX: away,
      });
    }
  }
  return null;
}

/** 6. Defensive shield / counter check against hostile melee or incoming projectiles */
export function tryDefensiveGuard(
  world: WorldState,
  bot: PlayerState,
  ctx: BotContext,
  nearest: PlayerState | null,
  nearestDist: number,
  rng: () => number,
): PlayerInput | null {
  const effectiveShieldChance = clamp(
    ctx.tuning.shieldChance *
      (ctx.aiStyle === 'boss_archon' || ctx.aiStyle === 'boss_glitch' ? 1.15 : 1),
    0.05,
    0.92,
  );
  if (!bot.grounded || bot.shieldHp <= 35 || rng() >= effectiveShieldChance) {
    return null;
  }

  let closeMeleeThreat = false;
  let incomingProjectile = false;
  if (
    nearest &&
    nearestDist < 95 &&
    isWithinZLane(world, nearest.z, bot.z, 52) &&
    (nearest.actionState === 'jab_1' ||
      nearest.actionState === 'jab_2' ||
      nearest.actionState === 'forward_tilt' ||
      nearest.actionState === 'side_smash' ||
      nearest.actionState === 'up_smash' ||
      nearest.actionState === 'jab_3' ||
      nearest.actionState === 'special' ||
      nearest.actionState === 'item_use' ||
      nearest.actionState === 'ultimate')
  ) {
    closeMeleeThreat = true;
  }
  if (!closeMeleeThreat) {
    for (let ei = 0; ei < world.entities.length; ei++) {
      const ent = world.entities[ei];
      if (!ent || !ent.projectileKind || ent.ownerPlayerId === bot.id) {
        continue;
      }
      if (!isWithinZLane(world, ent.z, bot.z, 52)) {
        continue;
      }
      const projOwner = ent.ownerPlayerId ? (findPlayer(world, ent.ownerPlayerId) ?? null) : null;
      if (!isOwnerHostileToVictim(projOwner, ent.ownerTeam, bot)) {
        continue;
      }
      const d = Math.hypot(ent.x - bot.x, ent.y - bot.y);
      const approaching = (bot.x - ent.x) * ent.vx + (bot.y - ent.y) * ent.vy > 0;
      if (d < 120 && approaching) {
        incomingProjectile = true;
        break;
      }
    }
  }

  if (!closeMeleeThreat && !incomingProjectile) {
    return null;
  }

  if (
    closeMeleeThreat &&
    bot.downSpecialCooldown <= 0 &&
    !bot.prevDownSkill &&
    (ctx.def.downSpecialKind === 'thorn_counter' ||
      ctx.def.downSpecialKind === 'unblinking_stance' ||
      ctx.def.downSpecialKind === 'iron_bulwark' ||
      ctx.def.downSpecialKind === 'petal_decoy') &&
    rng() < ctx.tuning.counterChance
  ) {
    return makeBotInput(bot, { downSkill: true });
  }
  return makeBotInput(bot, { shield: true });
}
