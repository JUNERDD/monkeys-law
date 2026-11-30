import { spawnEngineProjectile } from '../combat/combatTypes.js';
import {
  ENGINE_OWNER_MOD_ID,
  type PlayerInput,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { makeBotInput } from './helpers.js';
import { commitEnemyAttack } from './pveAttackPacing.js';

function fireExpansionBolt(
  world: WorldState,
  bot: PlayerState,
  target: PlayerState,
  faceSign: 1 | -1,
  opts: {
    readonly idPrefix: string;
    readonly speed: number;
    readonly color: string;
    readonly emoji: string;
    readonly damage: number;
    readonly tag: string;
    readonly pitch: number;
  },
): void {
  commitEnemyAttack(world, bot, target);
  bot.facing = faceSign;
  spawnEngineProjectile(world, {
    id: `${opts.idPrefix}_${world.nextEngineEntitySeq++}`,
    ownerModId: ENGINE_OWNER_MOD_ID,
    kind: 'dark_bolt',
    projectileKind: 'dark_bolt',
    ownerPlayerId: bot.id,
    ownerTeam: bot.team,
    x: bot.x + faceSign * (bot.radius + 14),
    y: bot.y - 4,
    z: bot.z,
    vx: faceSign * opts.speed,
    vy: 0,
    radius: 13,
    solid: false,
    bounciness: 0,
    color: opts.color,
    emoji: opts.emoji,
    ttl: 1.5,
    tag: opts.tag,
    damage: opts.damage,
    baseKb: 205,
    kbScaling: 135,
    angleDeg: -24,
    gravityScale: 0,
  });
  const zOff = world.arena.beltPlane ? bot.z : 0;
  world.events.push({ k: 'sfx', id: 'skill_cast', x: bot.x, y: bot.y + zOff, pitch: opts.pitch });
}

/**
 * Specialist combat AI for the 6 expansion Tier-1 minions and Tier-2 elites:
 * `crypt_thrall`, `foundry_riveter`, `pixel_drone`, `cinder_boiler_guard`,
 * `sky_relay_interceptor`, and `chancellery_bailiff`.
 */
export function computeExpansionEnemyInput(
  world: WorldState,
  bot: PlayerState,
  nearest: PlayerState,
  nearestDist: number,
  faceSign: 1 | -1,
  absDx: number,
  moveY: number,
  zAligned: boolean,
  retreatRoom: boolean,
  rng: () => number,
  canCast: boolean,
): PlayerInput | null {
  switch (bot.enemyKind) {
    case 'crypt_thrall': {
      // Relentless debt-bound halberd marcher
      if (absDx < 96 && zAligned && !bot.prevAttack) {
        return makeBotInput(bot, { moveX: faceSign, moveY, attack: true, aimX: faceSign });
      }
      return makeBotInput(bot, {
        moveX: absDx > 52 ? faceSign * 0.88 : 0,
        moveY,
        aimX: faceSign,
      });
    }

    case 'foundry_riveter': {
      // Steam-box riveter: closes in and fires hot-rivet tongs lunge
      if (absDx < 125 && zAligned && bot.abilityCooldown <= 0 && !bot.prevSpecial && rng() < 0.4) {
        return makeBotInput(bot, { moveX: faceSign, moveY: 0, special: true, aimX: faceSign });
      }
      if (absDx < 82 && zAligned && !bot.prevAttack) {
        return makeBotInput(bot, { moveX: faceSign, moveY, attack: true, aimX: faceSign });
      }
      return makeBotInput(bot, {
        moveX: absDx > 48 ? faceSign * 0.9 : 0,
        moveY,
        aimX: faceSign,
      });
    }

    case 'pixel_drone': {
      // 20-Tick glitch sprite: nimble zigzag kiter firing cyan cursor lances
      if (absDx < 120 && retreatRoom) {
        return makeBotInput(bot, {
          moveX: -faceSign,
          moveY,
          jump: bot.grounded && !bot.prevJump && rng() < 0.6,
          aimX: faceSign,
        });
      }
      if (canCast && absDx <= 390 && zAligned && bot.abilityCooldown <= 0) {
        bot.abilityCooldown = 1.85 * bot.pveCooldownMult;
        fireExpansionBolt(world, bot, nearest, faceSign, {
          idPrefix: 'pve_pixel_dart',
          speed: 560,
          color: '#22D3EE',
          emoji: '⚡',
          damage: 10,
          tag: 'pixel_cursor_lance',
          pitch: 1.4,
        });
        return makeBotInput(bot, { moveX: 0, moveY, aimX: faceSign });
      }
      return makeBotInput(bot, {
        moveX: absDx > 330 ? faceSign * 0.9 : 0,
        moveY,
        jump: bot.grounded && !bot.prevJump && rng() < 0.14,
        aimX: faceSign,
      });
    }

    case 'cinder_boiler_guard': {
      // Heavy flame-guard elite: boiler slam up close, flame lance volley at mid-range
      if (nearestDist < 120 && zAligned && bot.downSpecialCooldown <= 0 && !bot.prevDownSkill) {
        return makeBotInput(bot, { moveX: faceSign, moveY: 0, downSkill: true, aimX: faceSign });
      }
      if (canCast && absDx >= 115 && absDx <= 290 && zAligned && bot.abilityCooldown <= 0) {
        bot.abilityCooldown = 2.3 * bot.pveCooldownMult;
        fireExpansionBolt(world, bot, nearest, faceSign, {
          idPrefix: 'pve_boiler_flame',
          speed: 450,
          color: '#F97316',
          emoji: '🔥',
          damage: 13,
          tag: 'boiler_flame_lance',
          pitch: 0.85,
        });
        return makeBotInput(bot, { moveX: 0, moveY, aimX: faceSign });
      }
      if (absDx < 96 && zAligned && !bot.prevAttack) {
        return makeBotInput(bot, { moveX: faceSign, moveY: 0, attack: true, aimX: faceSign });
      }
      return makeBotInput(bot, { moveX: absDx > 56 ? faceSign * 0.82 : 0, moveY, aimX: faceSign });
    }

    case 'sky_relay_interceptor': {
      // Wingframe scout: hops into air, swoops with lightning bolts or dive melee
      if (canCast && absDx >= 145 && absDx <= 380 && zAligned && bot.abilityCooldown <= 0) {
        bot.abilityCooldown = 2.0 * bot.pveCooldownMult;
        fireExpansionBolt(world, bot, nearest, faceSign, {
          idPrefix: 'pve_sky_lance',
          speed: 620,
          color: '#FDE047',
          emoji: '⚡',
          damage: 11,
          tag: 'sky_relay_bolt',
          pitch: 1.3,
        });
        return makeBotInput(bot, {
          moveX: faceSign * 0.5,
          moveY,
          jump: bot.grounded && !bot.prevJump && rng() < 0.45,
          aimX: faceSign,
        });
      }
      if (absDx < 90 && zAligned && !bot.prevAttack) {
        return makeBotInput(bot, { moveX: faceSign, moveY, attack: true, aimX: faceSign });
      }
      return makeBotInput(bot, {
        moveX: faceSign,
        moveY,
        jump: bot.grounded && !bot.prevJump && rng() < 0.25,
        aimX: faceSign,
      });
    }

    case 'chancellery_bailiff': {
      // Obsidian statute enforcer: shield guard, red-ink seal cast, heavy halberd punish
      const heroAttacking =
        nearest.actionState !== 'idle' &&
        nearest.actionState !== 'run' &&
        nearest.actionState !== 'jump' &&
        nearest.actionState !== 'fall';
      if (
        bot.grounded &&
        bot.shieldHp > 28 &&
        bot.facing === faceSign &&
        absDx < 175 &&
        zAligned &&
        (heroAttacking || rng() < 0.3)
      ) {
        return makeBotInput(bot, { moveX: 0, moveY: 0, shield: true, aimX: faceSign });
      }
      if (canCast && absDx >= 165 && absDx <= 330 && zAligned && bot.abilityCooldown <= 0) {
        bot.abilityCooldown = 2.4 * bot.pveCooldownMult;
        fireExpansionBolt(world, bot, nearest, faceSign, {
          idPrefix: 'pve_edict_seal',
          speed: 500,
          color: '#DC2626',
          emoji: '📜',
          damage: 13,
          tag: 'bailiff_edict_seal',
          pitch: 0.9,
        });
        return makeBotInput(bot, { moveX: 0, moveY, aimX: faceSign });
      }
      if (absDx < 96 && zAligned && !bot.prevAttack) {
        return makeBotInput(bot, { moveX: faceSign, moveY, attack: true, aimX: faceSign });
      }
      return makeBotInput(bot, { moveX: absDx > 52 ? faceSign * 0.85 : 0, moveY, aimX: faceSign });
    }

    default:
      return null;
  }
}
