import type { PlatformState, PlayerInput, PlayerState, WorldState } from '../world.js';
import { findNearestSpring, findPlatformBelow, makeBotInput, type BotContext } from './helpers.js';

/** 0. Hitstun Survival Directional Influence (parameterized by difficulty.bot.diQuality) */
export function trySurvivalDi(bot: PlayerState, ctx: BotContext): PlayerInput | null {
  if (bot.hitstunTicks <= 0 || ctx.tuning.diQuality <= 0) {
    return null;
  }
  const speed = Math.hypot(bot.vx, bot.vy);
  if (speed <= 120) {
    return null;
  }
  // Steer perpendicular to the launch toward the playable stage.
  const lx = bot.vx / speed;
  const ly = bot.vy / speed;
  const toCenterX = (ctx.isBeltPlane ? (ctx.pb.left + ctx.pb.right) / 2 : 0) - bot.x;
  const toCenterY = 120 - bot.y;
  const px1 = -ly;
  const py1 = lx;
  const dot = px1 * toCenterX + py1 * toCenterY;
  const sign = dot >= 0 ? 1 : -1;
  let diX = px1 * sign * ctx.tuning.diQuality;
  let diY = py1 * sign * ctx.tuning.diQuality;
  if (bot.mods.invertControls) {
    diX = -diX;
    diY = -diY;
  }
  return makeBotInput(bot, { moveX: diX, moveY: diY });
}

/** 1. Ledge-hang recovery: immediately hop or climb back onto stage */
export function tryLedgeRecovery(bot: PlayerState, rng: () => number): PlayerInput | null {
  if (bot.actionState !== 'ledge_hang') {
    return null;
  }
  const inward = bot.ledgeSide ? -bot.ledgeSide : bot.x > 0 ? -1 : 1;
  const rawMoveX = bot.mods.invertControls ? -inward : inward;
  return makeBotInput(bot, {
    moveX: rawMoveX,
    jump: !bot.prevJump && rng() < 0.65,
    aimX: inward,
  });
}

/** 2. If currently charging a smash attack, hold briefly then release */
export function trySmashChargeHold(bot: PlayerState, rng: () => number): PlayerInput | null {
  if (bot.actionState !== 'smash_charge') {
    return null;
  }
  const holdLimit = 5 + Math.floor(rng() * 7);
  return makeBotInput(bot, { attack: bot.chargeTicks < holdLimit });
}

/** 3. Off-stage / Lava / Abyss Recovery (scaled to stage bounds & recoveryReliability) */
export function tryOffStageRecovery(
  world: WorldState,
  bot: PlayerState,
  ctx: BotContext,
  recoveryPlat: PlatformState | null,
  recoveryTopY: number,
  rng: () => number,
): PlayerInput | null {
  const dropCheckRange = Math.max(360, (ctx.pb.bottom - ctx.pb.top) * 0.35);
  const deepDeckThreshold = Math.max(420, ctx.pb.bottom - 120);
  const groundBelow = findPlatformBelow(world, bot.x, bot.y + bot.radius, dropCheckRange, bot.z);
  const nearLava = world.arena.lavaY !== null && bot.y + bot.radius > world.arena.lavaY - 125;
  const offStage =
    !bot.grounded &&
    (groundBelow === null ||
      (bot.y > recoveryTopY + 36 && groundBelow.y > deepDeckThreshold) ||
      nearLava);

  if (!offStage || !recoveryPlat) {
    return null;
  }

  const rescueSpring = findNearestSpring(world, bot.x, bot.y, nearLava ? 300 : 240);
  const maxAbove = nearLava ? 260 : 40;
  const targetX =
    rescueSpring && rescueSpring.y >= bot.y - maxAbove
      ? rescueSpring.x
      : ctx.isBeltPlane
        ? Math.max(ctx.pb.left + bot.radius, Math.min(ctx.pb.right - bot.radius, bot.x))
        : recoveryPlat.x;
  const toStageX = targetX - bot.x;
  let moveX = Math.abs(toStageX) > 12 ? (toStageX > 0 ? 1 : -1) : 0;
  let moveY = 0;
  let jump = false;
  let special = false;
  let shield = false;

  const belowSafeHeight = bot.y > recoveryTopY - 8 || nearLava;
  const fallingFast = bot.vy > 45;
  const reliable =
    ctx.isBoss || ctx.tuning.recoveryReliability >= 0.999 || rng() < ctx.tuning.recoveryReliability;

  if (reliable && (belowSafeHeight || fallingFast)) {
    if (bot.jumpsLeft > 0 && !bot.prevJump) {
      jump = true;
    } else if (
      !bot.upSpecialUsed &&
      bot.upSpecialCooldown <= 0 &&
      !bot.prevSpecial &&
      (bot.y > recoveryTopY + 18 || nearLava || bot.vy > 220)
    ) {
      moveY = -1;
      special = true;
    } else if (
      bot.dashCooldown <= 0 &&
      !bot.prevShield &&
      (bot.x < ctx.bz.left + 260 || bot.x > ctx.bz.right - 260 || bot.y > ctx.bz.bottom - 180)
    ) {
      moveY = -0.6;
      shield = true;
    }
  }

  if (bot.mods.invertControls) {
    moveX = -moveX;
    moveY = -moveY;
  }

  return makeBotInput(bot, {
    moveX,
    moveY,
    jump,
    special,
    shield,
    aimX: toStageX >= 0 ? 1 : -1,
    aimY: -0.5,
  });
}
