import {
  ATTACK_KIT,
  SPECIAL_COOLDOWN_SEC,
  TERMINAL_SPEED,
  clampVector2D,
  getFighterDef,
} from '@monkeys-law/shared';
import { triggerCrumblingPlatform } from '../maps.js';
import { triggerPveHeroMagic } from '../pve/magicSystem.js';
import {
  ENGINE_OWNER_MOD_ID,
  findPlayer,
  isOwnerHostileToVictim,
  isPveSquadHero,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import { executeChallengerSpecial } from './challengerSkills.js';
import {
  isReflectableProjectileEntity,
  pushCoalescedShake,
  reflectProjectileEntity,
  spawnEngineProjectile,
  specTotalTicks,
  type TickPhysicsEvents,
} from './combatTypes.js';
import { startPlayerDownSpecial } from './downSpecials.js';
import { applyRadialSpecialBurst } from './radialBurst.js';
import { startPlayerUpSpecial } from './upSpecials.js';
import { triggerHeldItem } from './weapons.js';

export function startPlayerSpecial(
  world: WorldState,
  player: PlayerState,
  mx: number,
  my: number,
  events: TickPhysicsEvents,
): boolean {
  // Throwing a held bomb is also allowed via Special button
  if (player.heldItem === 'bomb' && player.heldItemUses > 0) {
    return triggerHeldItem(world, player, mx, my);
  }

  // In 2.5D belt-scroll stages, W/S (`moveY`) steers z-depth and must not hijack Neutral Special / PvE Magic
  if (!world.arena.beltPlane) {
    // DOWN-SPECIAL TACTICAL SKILL (my > 0.45 via Special button)
    if (my > 0.45) {
      return startPlayerDownSpecial(world, player, mx, events);
    }

    // UP-SPECIAL RECOVERY (my < -0.45)
    if (my < -0.45) {
      return startPlayerUpSpecial(world, player, mx, events);
    }
  }

  // NEUTRAL / SIDE SIGNATURE SPECIAL
  if (player.abilityCooldown > 0) {
    return false;
  }

  if (Math.abs(mx) > 0.2) {
    player.facing = mx > 0 ? 1 : -1;
  }

  const def = getFighterDef(player.fighterId);
  player.abilityCooldown =
    SPECIAL_COOLDOWN_SEC * player.mods.dashCooldownMult * player.pveCooldownMult;
  player.actionState = 'special';
  player.actionTick = 0;
  player.actionDurationTicks = specTotalTicks(ATTACK_KIT.special);
  player.attackDir = 'forward';
  player.attackHitTargets.clear();
  player.canHitCancel = false;
  player.activeWeaponKind = null;

  const hitPlayerIds: string[] = [];

  switch (def.specialKind) {
    case 'thornblade_dash': {
      // Bramble: Thornblade Dash Slash — forward lunge + blade hitbox in resolveActiveAttackHitboxes
      const lungeSpeed = 640 * player.mods.dashPowerMult;
      const clampedVel = clampVector2D(
        player.facing * lungeSpeed,
        Math.min(player.vy, -55),
        TERMINAL_SPEED,
      );
      player.vx = clampedVel.x;
      player.vy = clampedVel.y;
      player.dashTimer = 0.22;
      world.events.push(
        { k: 'sfx', id: 'dash_whoosh', x: player.x, y: player.y },
        {
          k: 'fx',
          preset: 'slash',
          x: player.x + player.facing * 24,
          y: player.y,
          color: def.color,
          count: 4,
        },
      );
      break;
    }

    case 'jitter_bolt': {
      // Volt Bean: Jitter Bolt fast electric projectile
      const id = `eng_bolt_${world.nextEngineEntitySeq++}`;
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'volt_bolt',
        projectileKind: 'volt_bolt',
        ownerPlayerId: player.id,
        x: player.x + player.facing * (player.radius + 16),
        y: player.y - 2,
        vx: player.facing * 740,
        vy: 0,
        radius: 12,
        solid: false,
        bounciness: 0,
        color: def.secondaryColor,
        emoji: '⚡',
        ttl: 1.35,
        tag: 'volt_bolt',
        damage: 10,
        baseKb: 230,
        kbScaling: 290,
        angleDeg: -26,
        gravityScale: 0,
      });
      world.events.push(
        { k: 'sfx', id: 'zap', x: player.x, y: player.y },
        {
          k: 'fx',
          preset: 'lightning',
          x: player.x + player.facing * 24,
          y: player.y,
          color: def.secondaryColor,
          count: 3,
        },
      );
      break;
    }

    case 'quake_slam': {
      // Aubergoliath: Quake Slam shockwave (airborne dive + massive radial stomp!)
      if (!player.grounded) {
        player.vy = Math.max(player.vy, 520);
      }
      const slamRadius = 112 + player.radius;
      applyRadialSpecialBurst(world, player, events, hitPlayerIds, {
        radius: slamRadius,
        damage: 16,
        baseKb: 360,
        kbScaling: 440,
        dirY: -0.76,
        fixedSignDirX: 0.65,
        attackKind: 'quake_slam',
      });
      // Quake Slam also blasts nearby destructible platforms & props
      events.blastPulses.push({
        x: player.x,
        y: player.y + player.radius * 0.35,
        radius: slamRadius,
        damage: 28,
        kb: 420,
        attackerId: player.id,
        attackerTeam: player.team,
      });
      for (let pi = 0; pi < world.arena.platforms.length; pi++) {
        const plat = world.arena.platforms[pi];
        if (
          plat &&
          plat.kind === 'crumbling' &&
          Math.hypot(plat.x - player.x, plat.y - player.y) <= slamRadius + plat.w * 0.5
        ) {
          triggerCrumblingPlatform(world, plat);
        }
      }
      world.events.push(
        { k: 'sfx', id: 'knockback_heavy', x: player.x, y: player.y },
        {
          k: 'fx',
          preset: 'shockwave',
          x: player.x,
          y: player.y + player.radius * 0.5,
          color: def.color,
          count: 1,
        },
      );
      pushCoalescedShake(world, 0.32, 135);
      break;
    }

    case 'cyclone_spin': {
      // Peachy: Peach Ribbon Arc multi-hit + brief float
      player.vy = Math.min(player.vy, -160);
      player.actionDurationTicks = 18;
      world.events.push(
        { k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 1.35 },
        {
          k: 'fx',
          preset: 'hearts',
          x: player.x,
          y: player.y,
          color: def.secondaryColor,
          count: 4,
        },
      );
      break;
    }

    case 'acid_lob': {
      // Zestlock: Bouncy Acid Bomb arcing projectile
      const id = `eng_acid_${world.nextEngineEntitySeq++}`;
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'acid_lob',
        projectileKind: 'acid_lob',
        visualKind: 'acid_flask',
        ownerPlayerId: player.id,
        x: player.x + player.facing * (player.radius + 14),
        y: player.y - 8,
        vx: player.facing * 430,
        vy: -380,
        radius: 14,
        solid: false,
        bounciness: 0.78,
        color: def.color,
        emoji: '🍋',
        ttl: 2.6,
        tag: 'acid_lob',
        damage: 13,
        baseKb: 310,
        kbScaling: 360,
        angleDeg: -38,
        gravityScale: 0.9,
        bouncesLeft: 3,
      });
      world.events.push(
        { k: 'sfx', id: 'pop', x: player.x, y: player.y },
        {
          k: 'fx',
          preset: 'splash',
          x: player.x + player.facing * 20,
          y: player.y,
          color: def.color,
          count: 3,
        },
      );
      break;
    }

    case 'vault_reflect': {
      // Gilded: Vault Reflect Burst counter/reflect field!
      const reflectRadius = 86 + player.radius;
      let reflectedAny = false;
      for (let ei = 0; ei < world.entities.length; ei++) {
        const ent = world.entities[ei];
        if (!ent || !isReflectableProjectileEntity(ent) || ent.ownerPlayerId === player.id) {
          continue;
        }
        const projOwner = ent.ownerPlayerId ? (findPlayer(world, ent.ownerPlayerId) ?? null) : null;
        if (!isOwnerHostileToVictim(projOwner, ent.ownerTeam, player)) {
          continue;
        }
        if (Math.hypot(ent.x - player.x, ent.y - player.y) <= reflectRadius + ent.radius) {
          reflectProjectileEntity(ent, player, 1.4, 0.65, 1.5);
          reflectedAny = true;
        }
      }
      applyRadialSpecialBurst(world, player, events, hitPlayerIds, {
        radius: reflectRadius,
        damage: 11,
        baseKb: 320,
        kbScaling: 360,
        dirY: -0.58,
        attackKind: 'vault_reflect',
      });
      world.events.push(
        { k: 'sfx', id: 'parry_clang', x: player.x, y: player.y, pitch: reflectedAny ? 1.3 : 1.0 },
        { k: 'fx', preset: 'ring', x: player.x, y: player.y, color: def.color, count: 1 },
        { k: 'fx', preset: 'stars', x: player.x, y: player.y, color: def.color, count: 4 },
      );
      break;
    }

    case 'gale_lance_thrust':
    case 'syntax_dart':
    case 'sever_decree':
    case 'calligraphy_lash':
      executeChallengerSpecial(world, player, def, events, hitPlayerIds);
      break;
  }

  emitCharacterVocalSfx(world, player, 'char_effort');

  if (world.pve && isPveSquadHero(player)) {
    triggerPveHeroMagic(world, player, player.grounded ? 'special' : 'air_special', events);
  }

  events.abilityEvents.push({
    playerId: player.id,
    x: player.x,
    y: player.y,
    aimX: player.aimX,
    aimY: player.aimY,
    hitPlayerIds,
  });
  return true;
}
