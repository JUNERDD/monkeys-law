import { MAX_ACTIVE_COMBATANTS, clamp } from '@monkeys-law/shared';
import { spawnEngineProjectile } from '../combat/combatTypes.js';
import { spawnSingleZoneMinion } from '../pve/scrollZones.js';
import {
  ENGINE_OWNER_MOD_ID,
  type PlayerInput,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { makeBotInput, type BotContext } from './helpers.js';
import { commitEnemyAttack } from './pveAttackPacing.js';
import { computeExpansionEnemyInput } from './pveEnemyExpansionBrain.js';

function computeZFlankMoveY(
  world: WorldState,
  bot: PlayerState,
  target: PlayerState,
  slotSpread = 0,
): number {
  const bp = world.arena.beltPlane;
  if (!bp) {
    return 0;
  }
  const desiredZ = clamp(target.z + slotSpread, bp.minZ + 14, bp.maxZ - 14);
  const dz = desiredZ - bot.z;
  if (Math.abs(dz) <= 18) {
    return 0;
  }
  return dz > 0 ? 0.85 : -0.85;
}

function lobGoblinBomb(world: WorldState, bot: PlayerState, target: PlayerState): void {
  commitEnemyAttack(world, bot, target);
  const dir = target.x >= bot.x ? 1 : -1;
  bot.facing = dir;
  spawnEngineProjectile(world, {
    id: `pve_goblin_bomb_${world.nextEngineEntitySeq++}`,
    ownerModId: ENGINE_OWNER_MOD_ID,
    kind: 'goblin_bomb',
    projectileKind: 'goblin_bomb',
    ownerPlayerId: bot.id,
    ownerTeam: bot.team,
    x: bot.x + dir * (bot.radius + 12),
    y: bot.y - 10,
    z: bot.z,
    vx: dir * clamp(Math.abs(target.x - bot.x) * 1.15, 220, 460),
    vy: -360,
    radius: 14,
    solid: false,
    bounciness: 0.45,
    color: '#EF4444',
    emoji: '💣',
    ttl: 1.5,
    tag: 'goblin_bomb',
    damage: 13,
    baseKb: 240,
    kbScaling: 180,
    blastRadius: 88,
    gravityScale: 0.92,
  });
  const zOff = world.arena.beltPlane ? bot.z : 0;
  world.events.push({ k: 'sfx', id: 'whoosh', x: bot.x, y: bot.y + zOff, pitch: 1.2 });
}

function fireNecroDarkBolt(world: WorldState, bot: PlayerState, target: PlayerState): void {
  commitEnemyAttack(world, bot, target);
  const dir = target.x >= bot.x ? 1 : -1;
  bot.facing = dir;
  spawnEngineProjectile(world, {
    id: `pve_dark_bolt_${world.nextEngineEntitySeq++}`,
    ownerModId: ENGINE_OWNER_MOD_ID,
    kind: 'dark_bolt',
    projectileKind: 'dark_bolt',
    ownerPlayerId: bot.id,
    ownerTeam: bot.team,
    x: bot.x + dir * (bot.radius + 14),
    y: bot.y - 4,
    z: bot.z,
    vx: dir * 480,
    vy: 0,
    radius: 13,
    solid: false,
    bounciness: 0,
    color: '#A855F7',
    emoji: '💀',
    ttl: 1.8,
    tag: 'dark_bolt',
    damage: 12,
    baseKb: 210,
    kbScaling: 140,
    angleDeg: -22,
    gravityScale: 0,
  });
  const zOff = world.arena.beltPlane ? bot.z : 0;
  world.events.push({ k: 'sfx', id: 'skill_cast', x: bot.x, y: bot.y + zOff, pitch: 0.75 });
}

/**
 * Bespoke 2.5D belt-scroll enemy AI brain for specialist archetypes (`bastion_knight`,
 * `bomb_goblin`, `necromancer_adept`, `siege_brute`) plus 2.5D `z`-lane flanking.
 * Returns a concrete `PlayerInput` if a specialist behavior takes control, or `null`
 * to fall through to generic fighter AI (with `z`-lane alignment still applied).
 */
export function computePveEnemySpecialistInput(
  world: WorldState,
  bot: PlayerState,
  ctx: BotContext,
  nearest: PlayerState | null,
  nearestDist: number,
  rng: () => number,
  canCast = true,
): PlayerInput | null {
  if (!world.pve || bot.team !== 'enemies' || !nearest || !bot.enemyKind) {
    return null;
  }

  const dx = nearest.x - bot.x;
  const absDx = Math.abs(dx);
  const faceSign = dx >= 0 ? 1 : -1;
  const retreatRoom =
    !ctx.isBeltPlane ||
    (faceSign > 0 ? bot.x - ctx.pb.left : ctx.pb.right - bot.x) > bot.radius + 130;
  const zSpread = ((bot.joinedOrder % 3) - 1) * 24;
  const moveY = computeZFlankMoveY(world, bot, nearest, absDx > 110 ? zSpread : 0);
  const zAligned = !world.arena.beltPlane || Math.abs(nearest.z - bot.z) <= 42;

  switch (bot.enemyKind) {
    case 'bastion_knight': {
      // Frontal tower-shield guard when hero is in front & attacking or approaching
      const heroAttacking =
        nearest.actionState !== 'idle' &&
        nearest.actionState !== 'run' &&
        nearest.actionState !== 'jump' &&
        nearest.actionState !== 'fall';
      const facingHero = bot.facing === faceSign;
      if (
        bot.grounded &&
        bot.shieldHp > 30 &&
        facingHero &&
        absDx < 185 &&
        zAligned &&
        (heroAttacking || rng() < 0.32)
      ) {
        return makeBotInput(bot, {
          moveX: 0,
          moveY: 0,
          shield: true,
          aimX: faceSign,
        });
      }
      if (absDx < 82 && zAligned && !bot.prevAttack) {
        return makeBotInput(bot, {
          moveX: faceSign,
          moveY,
          attack: true,
          aimX: faceSign,
        });
      }
      return makeBotInput(bot, {
        moveX: absDx > 48 ? faceSign * 0.85 : 0,
        moveY,
        aimX: faceSign,
      });
    }

    case 'bomb_goblin': {
      // Hop back if rushed; otherwise kite at 180..360px and lob arcing goblin bombs!
      if (absDx < 125 && retreatRoom) {
        return makeBotInput(bot, {
          moveX: -faceSign,
          moveY,
          jump: bot.grounded && !bot.prevJump && rng() < 0.55,
          aimX: faceSign,
        });
      }
      if (canCast && absDx <= 390 && zAligned && bot.abilityCooldown <= 0) {
        bot.abilityCooldown = 2.1 * bot.pveCooldownMult;
        lobGoblinBomb(world, bot, nearest);
        return makeBotInput(bot, {
          moveX: 0,
          moveY,
          aimX: faceSign,
        });
      }
      return makeBotInput(bot, {
        moveX: absDx > 340 ? faceSign * 0.85 : 0,
        moveY,
        aimX: faceSign,
      });
    }

    case 'necromancer_adept': {
      // Periodically summon an undead minion if under combatant cap
      const activeEnemies = world.players.filter((p) => p.team === 'enemies').length;
      if (
        canCast &&
        bot.necroSummonCooldownSec <= 0 &&
        activeEnemies < 8 &&
        world.players.length < MAX_ACTIVE_COMBATANTS - 1 &&
        rng() < 0.35
      ) {
        commitEnemyAttack(world, bot, nearest);
        bot.necroSummonCooldownSec = 9.0 * bot.pveCooldownMult;
        const summonKind = world.pveRng() < 0.5 ? 'ironpaw_raider' : 'abyss_shade';
        spawnSingleZoneMinion(world, summonKind, bot.x + faceSign * 65, bot.z);
        const zOff = world.arena.beltPlane ? bot.z : 0;
        world.events.push(
          { k: 'sfx', id: 'magic_cast', x: bot.x, y: bot.y + zOff, pitch: 0.7 },
          {
            k: 'fx',
            preset: 'magic_cast_burst',
            x: bot.x,
            y: bot.y + zOff,
            color: '#A855F7',
            count: 5,
          },
        );
        return makeBotInput(bot, { moveY, aimX: faceSign });
      }
      if (absDx < 155 && retreatRoom) {
        return makeBotInput(bot, {
          moveX: -faceSign * 0.85,
          moveY,
          aimX: faceSign,
        });
      }
      if (canCast && absDx <= 430 && zAligned && bot.abilityCooldown <= 0) {
        bot.abilityCooldown = 2.2 * bot.pveCooldownMult;
        fireNecroDarkBolt(world, bot, nearest);
        return makeBotInput(bot, {
          moveX: 0,
          moveY,
          aimX: faceSign,
        });
      }
      return makeBotInput(bot, {
        moveX: absDx > 380 ? faceSign * 0.7 : 0,
        moveY,
        aimX: faceSign,
      });
    }

    case 'siege_brute': {
      // Heavy juggernaut: lumber across z-lane and unleash telegraphed ground slam
      if (nearestDist < 135 && zAligned && bot.downSpecialCooldown <= 0 && !bot.prevDownSkill) {
        return makeBotInput(bot, {
          moveX: faceSign,
          moveY: 0,
          downSkill: true,
          aimX: faceSign,
        });
      }
      if (absDx < 96 && zAligned && !bot.prevAttack) {
        return makeBotInput(bot, {
          moveX: faceSign,
          moveY: 0,
          attack: true,
          aimX: faceSign,
        });
      }
      return makeBotInput(bot, {
        moveX: absDx > 52 ? faceSign : 0,
        moveY,
        aimX: faceSign,
      });
    }

    default: {
      const expansionInput = computeExpansionEnemyInput(
        world,
        bot,
        nearest,
        nearestDist,
        faceSign,
        absDx,
        moveY,
        zAligned,
        retreatRoom,
        rng,
        canCast,
      );
      if (expansionInput) {
        return expansionInput;
      }
      // For belt-scroll generic enemies (raiders, stalkers, sentinels, shades), align z-lane cleanly
      if (world.arena.beltPlane && !zAligned && absDx < 220) {
        return makeBotInput(bot, {
          moveX: absDx > 75 ? faceSign * 0.65 : 0,
          moveY,
          aimX: faceSign,
        });
      }
      return null;
    }
  }
}
