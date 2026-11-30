import {
  ATTACK_KIT,
  SMASH_MAX_CHARGE_DAMAGE_MULT,
  SMASH_MAX_CHARGE_LAUNCH_MULT,
  clamp,
  getFighterDef,
  getWeaponDef,
  type AttackSpec,
} from '@monkeys-law/shared';
import { triggerCrumblingPlatform } from '../maps.js';
import { BELT_MELEE_Z_TOLERANCE, isBeltGateBetween, isWithinZLane } from '../pve/beltScroll.js';
import { areHostileCombatants, type PlayerState, type WorldState } from '../world.js';
import type { ResolvedHitbox, TickPhysicsEvents } from './combatTypes.js';
import { applyCombatHit } from './hitResolution.js';

export function getActiveAttackHitbox(player: PlayerState): ResolvedHitbox | null {
  const t = player.actionTick;
  const scale = player.mods.scale;

  const fromSpec = (
    spec: AttackSpec,
    attackKind: string,
    offsetX: number,
    offsetY: number,
    chargeRatio = 0,
    extra?: {
      readonly shieldBreakMult?: number;
      readonly isWeaponHit?: boolean;
      readonly breaksTerrain?: boolean;
    },
  ): ResolvedHitbox | null => {
    if (t < spec.startupTicks || t >= spec.startupTicks + spec.activeTicks) {
      return null;
    }
    return {
      cx: player.x + offsetX * scale,
      cy: player.y + offsetY * scale,
      radius: spec.radius * scale,
      damage: spec.damage,
      baseKb: spec.baseKb,
      kbScaling: spec.kbScaling,
      angleDeg: spec.angleDeg,
      attackKind,
      chargeLaunchMult: 1 + chargeRatio * (SMASH_MAX_CHARGE_LAUNCH_MULT - 1),
      chargeDamageMult: 1 + chargeRatio * (SMASH_MAX_CHARGE_DAMAGE_MULT - 1),
      isMeteor: spec.isMeteor === true,
      ...(extra?.shieldBreakMult !== undefined ? { shieldBreakMult: extra.shieldBreakMult } : {}),
      ...(extra?.isWeaponHit !== undefined ? { isWeaponHit: extra.isWeaponHit } : {}),
      ...(extra?.breaksTerrain !== undefined ? { breaksTerrain: extra.breaksTerrain } : {}),
    };
  };

  switch (player.actionState) {
    case 'jab_1':
      return fromSpec(ATTACK_KIT.jab1, 'jab_1', player.facing * (ATTACK_KIT.jab1.range * 0.65), 0);
    case 'jab_2':
      return fromSpec(ATTACK_KIT.jab2, 'jab_2', player.facing * (ATTACK_KIT.jab2.range * 0.68), 0);
    case 'jab_3':
      return fromSpec(ATTACK_KIT.jab3, 'jab_3', player.facing * (ATTACK_KIT.jab3.range * 0.72), -4);
    case 'forward_tilt':
      return fromSpec(
        ATTACK_KIT.forwardTilt,
        'forward_tilt',
        player.facing * (ATTACK_KIT.forwardTilt.range * 0.7),
        -2,
      );
    case 'up_tilt':
      return fromSpec(
        ATTACK_KIT.upTilt,
        'up_tilt',
        player.facing * 18,
        -(ATTACK_KIT.upTilt.range * 0.72),
      );
    case 'neutral_air':
      return fromSpec(ATTACK_KIT.neutralAir, 'neutral_air', player.facing * 8, 0);
    case 'forward_air':
      return fromSpec(
        ATTACK_KIT.forwardAir,
        'forward_air',
        player.facing * (ATTACK_KIT.forwardAir.range * 0.72),
        -2,
      );
    case 'up_air':
      return fromSpec(
        ATTACK_KIT.upAir,
        'up_air',
        player.facing * 10,
        -(ATTACK_KIT.upAir.range * 0.75),
      );
    case 'side_smash':
      return fromSpec(
        ATTACK_KIT.sideSmash,
        'side_smash',
        player.facing * (ATTACK_KIT.sideSmash.range * 0.72),
        -2,
        player.pendingSmashChargeRatio,
      );
    case 'up_smash':
      return fromSpec(
        ATTACK_KIT.upSmash,
        'up_smash',
        player.facing * 12,
        -(ATTACK_KIT.upSmash.range * 0.72),
        player.pendingSmashChargeRatio,
      );
    case 'down_air':
      return fromSpec(
        ATTACK_KIT.downAir,
        'down_air',
        player.facing * 8,
        ATTACK_KIT.downAir.range * 0.72,
      );
    case 'up_special':
      return fromSpec(
        ATTACK_KIT.upSpecial,
        'up_special',
        player.facing * 10,
        -(ATTACK_KIT.upSpecial.range * 0.5),
      );
    case 'item_use': {
      // Explicit data-driven melee weapon dispatch (replaces fragile actionDurationTicks === 18 check)
      const wKind = player.activeWeaponKind;
      if (!wKind) {
        return null;
      }
      const baseSpec = getWeaponDef(wKind).meleeSpec;
      if (!baseSpec) {
        return null;
      }
      const spec =
        (player.activeWeaponKind === wKind ? player.activeWeaponSketchMeleeSpec : null) ?? baseSpec;
      return fromSpec(spec, wKind, player.facing * (spec.range * 0.72), -4, 0, {
        ...(spec.shieldBreakMult !== undefined ? { shieldBreakMult: spec.shieldBreakMult } : {}),
        isWeaponHit: true,
        ...(spec.breaksTerrain !== undefined ? { breaksTerrain: spec.breaksTerrain } : {}),
      });
    }
    case 'special': {
      const def = getFighterDef(player.fighterId);
      if (def.specialKind === 'thornblade_dash') {
        if (t >= 2 && t <= 9) {
          return {
            cx: player.x + player.facing * 44 * scale,
            cy: player.y,
            radius: 34 * scale,
            damage: 13,
            baseKb: 310,
            kbScaling: 370,
            angleDeg: -30,
            attackKind: 'thornblade_dash',
            chargeLaunchMult: 1,
            chargeDamageMult: 1,
            isMeteor: false,
          };
        }
      } else if (def.specialKind === 'cyclone_spin') {
        // Multi-hit ribbon arc: clears hit targets halfway through so it lands 2 snappy hits!
        if (t === 10) {
          player.attackHitTargets.clear();
        }
        if (t >= 3 && t <= 15) {
          return {
            cx: player.x,
            cy: player.y,
            radius: 68 * scale,
            damage: 7,
            baseKb: 250,
            kbScaling: 300,
            angleDeg: -65,
            attackKind: 'cyclone_spin',
            chargeLaunchMult: 1,
            chargeDamageMult: 1,
            isMeteor: false,
          };
        }
      } else if (def.specialKind === 'gale_lance_thrust' && t >= 2 && t <= 10) {
        return {
          cx: player.x + player.facing * 50 * scale,
          cy: player.y,
          radius: 34 * scale,
          damage: 13,
          baseKb: 300,
          kbScaling: 360,
          angleDeg: -36,
          attackKind: 'gale_lance_thrust',
          chargeLaunchMult: 1,
          chargeDamageMult: 1,
          isMeteor: false,
        };
      } else if (def.specialKind === 'sever_decree' && t >= 3 && t <= 10) {
        return {
          cx: player.x + player.facing * 52 * scale,
          cy: player.y,
          radius: 38 * scale,
          damage: 15,
          baseKb: 340,
          kbScaling: 390,
          angleDeg: -28,
          attackKind: 'sever_decree',
          chargeLaunchMult: 1,
          chargeDamageMult: 1,
          isMeteor: false,
          shieldBreakMult: 1.8,
        };
      } else if (def.specialKind === 'calligraphy_lash' && t >= 2 && t <= 8) {
        return {
          cx: player.x + player.facing * 42 * scale,
          cy: player.y,
          radius: 36 * scale,
          damage: 10,
          baseKb: 240,
          kbScaling: 290,
          angleDeg: -35,
          attackKind: 'calligraphy_lash',
          chargeLaunchMult: 1,
          chargeDamageMult: 1,
          isMeteor: false,
        };
      }
      return null;
    }
    default:
      return null;
  }
}

const hitboxPlayerSnapBuf: PlayerState[] = [];

export function resolveActiveAttackHitboxes(world: WorldState, events: TickPhysicsEvents): void {
  const playerCount = world.players.length;
  if (playerCount === 0) {
    return;
  }
  hitboxPlayerSnapBuf.length = playerCount;
  for (let i = 0; i < playerCount; i++) {
    hitboxPlayerSnapBuf[i] = world.players[i]!;
  }
  try {
    for (let i = 0; i < playerCount; i++) {
      const attacker = hitboxPlayerSnapBuf[i];
      if (!attacker || attacker.lifecycle !== 'ALIVE') {
        continue;
      }

      const hitbox = getActiveAttackHitbox(attacker);
      if (!hitbox) {
        continue;
      }

      const rad = (hitbox.angleDeg * Math.PI) / 180;
      const baseDirX = attacker.facing * Math.cos(rad);
      const baseDirY = Math.sin(rad);

      // Check against hostile opposing fighters (zero friendly-fire in PvE!)
      for (let j = 0; j < playerCount; j++) {
        const victim = hitboxPlayerSnapBuf[j];
        if (
          !victim ||
          victim.id === attacker.id ||
          victim.lifecycle !== 'ALIVE' ||
          attacker.attackHitTargets.has(victim.id) ||
          !areHostileCombatants(attacker, victim) ||
          !isWithinZLane(world, attacker.z, victim.z, BELT_MELEE_Z_TOLERANCE)
        ) {
          continue;
        }

        const d = Math.hypot(victim.x - hitbox.cx, victim.y - hitbox.cy);
        if (d > hitbox.radius + victim.radius || isBeltGateBetween(world, attacker.x, victim.x)) {
          continue;
        }

        attacker.attackHitTargets.add(victim.id);
        applyCombatHit(world, events, {
          attacker,
          victim,
          damage: hitbox.damage,
          baseKb: hitbox.baseKb,
          kbScaling: hitbox.kbScaling,
          dirX: baseDirX,
          dirY: baseDirY,
          attackKind: hitbox.attackKind,
          chargeLaunchMult: hitbox.chargeLaunchMult,
          chargeDamageMult: hitbox.chargeDamageMult,
          isMeteor: hitbox.isMeteor,
          allowHitCancel: true,
          ...(hitbox.shieldBreakMult !== undefined
            ? { shieldBreakMult: hitbox.shieldBreakMult }
            : {}),
          ...(hitbox.isWeaponHit !== undefined ? { isWeaponHit: hitbox.isWeaponHit } : {}),
        });
      }

      // Heavy attacks & terrain-breaking weapons can also crack nearby crumbling ledges
      if (
        hitbox.breaksTerrain ||
        hitbox.attackKind === 'side_smash' ||
        hitbox.attackKind === 'down_air' ||
        hitbox.attackKind === 'hammer' ||
        hitbox.attackKind === 'greatsword'
      ) {
        for (let pi = 0; pi < world.arena.platforms.length; pi++) {
          const plat = world.arena.platforms[pi];
          if (!plat || plat.kind !== 'crumbling' || plat.state !== 'intact') {
            continue;
          }
          const closestX = clamp(hitbox.cx, plat.x - plat.w * 0.5, plat.x + plat.w * 0.5);
          const closestY = clamp(hitbox.cy, plat.y - plat.h * 0.5, plat.y + plat.h * 0.5);
          if (Math.hypot(hitbox.cx - closestX, hitbox.cy - closestY) <= hitbox.radius) {
            triggerCrumblingPlatform(world, plat);
          }
        }
      }
    }
  } finally {
    hitboxPlayerSnapBuf.length = 0;
  }
}
