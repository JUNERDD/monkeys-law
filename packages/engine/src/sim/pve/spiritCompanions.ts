import { DT, getCompanionDef, type CompanionId } from '@monkeys-law/shared';
import { applyCombatHit } from '../combat/hitResolution.js';
import { spawnEngineProjectile, type TickPhysicsEvents } from '../combat/combatTypes.js';
import {
  ENGINE_OWNER_MOD_ID,
  areHostileCombatants,
  isPveSquadHero,
  recomputePlayerModifiers,
  setTimedMapPlayerMod,
  stageDistance,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { BELT_AOE_Z_TOLERANCE, isWithinZLane } from './beltScroll.js';
import { collectPveLootEntity, spawnPveLootEntity } from './lootAndMounts.js';
import { getHeroEffectiveBuild } from './rpgStats.js';

function findNearestEnemyForCompanion(
  world: WorldState,
  hero: PlayerState,
  maxRange: number,
  preferHitstun = false,
): PlayerState | null {
  let best: PlayerState | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let i = 0; i < world.players.length; i++) {
    const other = world.players[i];
    if (
      !other ||
      other.lifecycle !== 'ALIVE' ||
      other.team !== 'enemies' ||
      !areHostileCombatants(hero, other) ||
      !isWithinZLane(world, hero.z, other.z, BELT_AOE_Z_TOLERANCE)
    ) {
      continue;
    }
    const d = stageDistance(world, other, hero);
    if (d > maxRange) continue;
    const score = preferHitstun && other.hitstunTicks > 0 ? d * 0.5 : d;
    if (score < bestScore) {
      bestScore = score;
      best = other;
    }
  }
  return best;
}

/**
 * Deterministic 30Hz Spirit Companion assists for all 8 collectible Spirit Companions:
 * `pippin_jay`, `iron_badger`, `fang_moth`, `glint_fox`, `frost_lynx`, `truffle_pup`, `spark_owl`, `golden_paw`.
 */
export function stepSpiritCompanions(world: WorldState, events: TickPhysicsEvents): void {
  const pve = world.pve;
  if (!pve || world.phase !== 'ROUND_ACTIVE') {
    return;
  }

  const removedIds = new Set<string>();
  const actors = world.players.slice();
  for (let i = 0; i < actors.length; i++) {
    const hero = actors[i];
    if (!hero || hero.lifecycle !== 'ALIVE' || !isPveSquadHero(hero)) {
      continue;
    }
    const build = getHeroEffectiveBuild(world, hero);
    const companionId: CompanionId | null = build.companionId;
    if (!companionId) {
      continue;
    }

    hero.companionCooldownSec = Math.max(0, hero.companionCooldownSec - DT);
    if (hero.companionCooldownSec > 0) {
      continue;
    }

    const companionDef = getCompanionDef(companionId);
    hero.companionCooldownSec = companionDef.assistCooldownSec;
    const heroY = hero.y + (world.arena.beltPlane ? hero.z : 0);

    switch (companionId) {
      case 'pippin_jay': {
        // Fetch nearest dropped food straight to hero OR dive-peck a nearby foe
        const food = world.entities.find(
          (e) =>
            !removedIds.has(e.id) &&
            (e.lootKind === 'food_apple' ||
              e.lootKind === 'food_drumstick' ||
              e.lootKind === 'food_roast_feast') &&
            stageDistance(world, e, hero) <= 460,
        );
        if (food) {
          collectPveLootEntity(world, hero, food, removedIds);
        } else {
          const foe = findNearestEnemyForCompanion(world, hero, 300, true);
          if (foe) {
            applyCombatHit(world, events, {
              attacker: hero,
              victim: foe,
              damage: 11 + Math.round(build.stats.agi * 0.6),
              baseKb: 140,
              kbScaling: 80,
              dirX: foe.x >= hero.x ? 1 : -1,
              dirY: -0.45,
              attackKind: 'companion_pippin_jay',
              isRemoteHazard: true,
            });
            world.events.push({
              k: 'fx',
              preset: 'sparks',
              x: foe.x,
              y: foe.y + (world.arena.beltPlane ? foe.z : 0),
              color: companionDef.accentColor,
              count: 4,
            });
          }
        }
        break;
      }

      case 'fang_moth': {
        const foe = findNearestEnemyForCompanion(world, hero, 280);
        if (foe) {
          applyCombatHit(world, events, {
            attacker: hero,
            victim: foe,
            damage: 13 + Math.round(build.stats.str * 0.5),
            baseKb: 110,
            kbScaling: 60,
            dirX: foe.x >= hero.x ? 1 : -1,
            dirY: -0.3,
            attackKind: 'companion_fang_moth',
            isRemoteHazard: true,
          });
          foe.hitstunTicks = Math.max(foe.hitstunTicks, 14);
          if (hero.maxHp > 0) {
            hero.hp = Math.min(hero.maxHp, hero.hp + 6);
          }
          world.events.push({
            k: 'fx',
            preset: 'slash',
            x: foe.x,
            y: foe.y + (world.arena.beltPlane ? foe.z : 0),
            color: companionDef.accentColor,
            count: 4,
          });
        }
        break;
      }

      case 'frost_lynx': {
        const foe = findNearestEnemyForCompanion(world, hero, 360);
        if (foe) {
          const dir = foe.x >= hero.x ? 1 : -1;
          spawnEngineProjectile(world, {
            id: `pve_companion_frost_${world.nextEngineEntitySeq++}`,
            ownerModId: ENGINE_OWNER_MOD_ID,
            kind: 'frost_lance',
            projectileKind: 'frost_lance',
            visualKind: 'frost_lance',
            shape: 'circle',
            ownerPlayerId: hero.id,
            ownerTeam: hero.team,
            x: hero.x + dir * 24,
            y: hero.y - 16,
            z: hero.z,
            vx: dir * 560,
            vy: 0,
            radius: 12,
            solid: false,
            bounciness: 0,
            color: companionDef.accentColor,
            emoji: '❄️',
            ttl: 1.1,
            tag: 'companion_frost_bolt',
            damage: 10 + Math.round(build.stats.mag * 0.5),
            baseKb: 120,
            kbScaling: 80,
            angleDeg: -20,
            gravityScale: 0,
            chillDurationSec: 2.5,
          });
          world.events.push({ k: 'sfx', id: 'frost_cast', x: hero.x, y: heroY, vol: 0.65 });
        }
        break;
      }

      case 'iron_badger': {
        // Periodic STR battle roar aura
        setTimedMapPlayerMod(world, hero.id, 'damageDealtMult', 1.15, 2.5);
        recomputePlayerModifiers(world, hero);
        world.events.push({
          k: 'fx',
          preset: 'ring',
          x: hero.x,
          y: heroY,
          color: companionDef.accentColor,
          count: 2,
        });
        break;
      }

      case 'glint_fox': {
        // Reveal bonus coin near active combat
        if (world.players.some((p) => p.team === 'enemies' && p.lifecycle === 'ALIVE')) {
          spawnPveLootEntity(world, 'gold_coin', hero.x + hero.facing * 45, hero.y - 20, hero.z);
        }
        break;
      }

      case 'spark_owl': {
        if (hero.maxMana > 0) {
          hero.mana = Math.min(hero.maxMana, hero.mana + 12);
          world.events.push({
            k: 'fx',
            preset: 'lightning',
            x: hero.x,
            y: heroY - 18,
            color: companionDef.accentColor,
            count: 3,
          });
        }
        break;
      }

      case 'truffle_pup': {
        // Passive +50% food healing handled in lootAndMounts; gentle comfort regen if wounded
        if (hero.maxHp > 0 && hero.hp < hero.maxHp) {
          hero.hp = Math.min(hero.maxHp, hero.hp + 8);
          world.events.push({
            k: 'fx',
            preset: 'hearts',
            x: hero.x,
            y: heroY - 14,
            color: companionDef.primaryColor,
            count: 2,
          });
        }
        break;
      }

      case 'golden_paw': {
        if (world.players.some((p) => p.team === 'enemies' && p.lifecycle === 'ALIVE')) {
          pve.partyGold = Math.min(999999, pve.partyGold + 4);
          world.events.push({
            k: 'fx',
            preset: 'stars',
            x: hero.x,
            y: heroY - 20,
            color: companionDef.accentColor,
            count: 3,
          });
        }
        break;
      }
    }
  }

  if (removedIds.size > 0) {
    for (let i = world.entities.length - 1; i >= 0; i--) {
      if (removedIds.has(world.entities[i]!.id)) {
        world.entities.splice(i, 1);
      }
    }
  }
}

export function triggerScavengerOnEnemyKo(
  world: WorldState,
  killer: PlayerState | null,
  enemy: PlayerState,
): void {
  if (!killer || !isPveSquadHero(killer) || killer.companionId !== 'pippin_jay') {
    return;
  }
  if (world.pveRng() < 0.4) {
    spawnPveLootEntity(world, 'food_apple', enemy.x, enemy.y - 14, enemy.z);
  }
}
