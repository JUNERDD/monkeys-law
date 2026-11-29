import { DT, getEffectiveAwakeningModifiers, getFighterDef } from '@monkeys-law/shared';
import { applyCombatHit } from '../combat/hitResolution.js';
import {
  pushCoalescedShake,
  spawnEngineProjectile,
  type TickPhysicsEvents,
} from '../combat/combatTypes.js';
import {
  ENGINE_OWNER_MOD_ID,
  areHostileCombatants,
  isPveSquadHero,
  recomputePlayerModifiers,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { BELT_AOE_Z_TOLERANCE, isWithinZLane } from './beltScroll.js';
import { castChallengerHeroMagic } from './magicChallengers.js';
import { castSupportHeroMagic } from './magicSupportHeroes.js';
import { getTownBuffManaRegenMult } from './pveTownBuffsAndBounties.js';
import {
  computeHeroMagDamageMult,
  computeHeroManaRegenPerSec,
  getHeroEffectiveBuild,
} from './rpgStats.js';

export type HeroMagicSlot = 'special' | 'down_special' | 'air_special';

const MAGIC_COST_BY_SLOT: Readonly<Record<HeroMagicSlot, number>> = {
  special: 20,
  down_special: 25,
  air_special: 20,
};

export function stepHeroManaAndTitan(world: WorldState): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || !isPveSquadHero(p) || p.lifecycle !== 'ALIVE') {
      continue;
    }
    const build = getHeroEffectiveBuild(world, p);
    if (p.maxMana > 0 && p.mana < p.maxMana) {
      const baseRegen = computeHeroManaRegenPerSec(build.stats, build.companionId);
      p.mana = Math.min(
        p.maxMana,
        p.mana + baseRegen * getTownBuffManaRegenMult(pve.activeTownBuff) * DT,
      );
    }
    if (p.titanTicks > 0) {
      p.titanTicks -= 1;
      if (p.titanTicks === 0) {
        recomputePlayerModifiers(world, p);
      }
    }
  }
}

export function grantManaOnMeleeHit(world: WorldState, attacker: PlayerState): void {
  if (!world.pve || !isPveSquadHero(attacker) || attacker.maxMana <= 0) {
    return;
  }
  attacker.mana = Math.min(attacker.maxMana, attacker.mana + 7);
}

/**
 * Casts a hero-signature elemental magic burst when a PvE hero uses
 * Special / Down-Skill / Air-Special with sufficient mana.
 * Emits `'magic_cast'` SFX and `'magic_cast_burst'` particle FX scaled by `MAG`.
 */
export function triggerPveHeroMagic(
  world: WorldState,
  player: PlayerState,
  slot: HeroMagicSlot,
  events: TickPhysicsEvents,
): boolean {
  const pve = world.pve;
  if (!pve || !isPveSquadHero(player) || player.maxMana <= 0) {
    return false;
  }
  const awakenMods = getEffectiveAwakeningModifiers(player.fighterId, {
    matchMode: world.matchMode,
    awakenedTier: player.awakenedTier,
  });
  const cost = Math.max(1, Math.round(MAGIC_COST_BY_SLOT[slot] * awakenMods.inkCostMult));
  if (player.mana < cost) {
    return false;
  }

  player.mana = Math.max(0, player.mana - cost);
  const build = getHeroEffectiveBuild(world, player);
  const magMult = computeHeroMagDamageMult(build.stats);
  const def = getFighterDef(player.fighterId);
  const py = player.y + (world.arena.beltPlane ? player.z : 0);

  world.events.push(
    { k: 'sfx', id: 'magic_cast', x: player.x, y: py, vol: 0.42 },
    {
      k: 'fx',
      preset: 'magic_cast_burst',
      x: player.x,
      y: py,
      color: def.secondaryColor,
      count: 6,
    },
  );

  switch (player.fighterId) {
    case 'bramble': {
      spawnEngineProjectile(world, {
        id: `pve_mag_fire_${world.nextEngineEntitySeq++}`,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'magic_bolt',
        projectileKind: 'magic_bolt',
        ownerPlayerId: player.id,
        ownerTeam: player.team,
        x: player.x + player.facing * (player.radius + 18),
        y: player.y - 4,
        z: player.z,
        vx: player.facing * 560,
        vy: slot === 'air_special' ? 180 : 0,
        radius: 20,
        solid: false,
        bounciness: 0,
        color: '#F97316',
        emoji: '🔥',
        ttl: 1.1,
        tag: 'magic_thorn_fire',
        damage: Math.round(16 * magMult),
        baseKb: 220,
        kbScaling: 140,
        angleDeg: -28,
        gravityScale: 0,
      });
      world.events.push({
        k: 'fx',
        preset: 'flame',
        x: player.x + player.facing * 32,
        y: py,
        color: '#F97316',
        count: 6,
      });
      return true;
    }

    case 'voltbean': {
      const targets = world.players
        .filter(
          (other) =>
            other.lifecycle === 'ALIVE' &&
            areHostileCombatants(player, other) &&
            isWithinZLane(world, player.z, other.z, BELT_AOE_Z_TOLERANCE) &&
            Math.hypot(other.x - player.x, other.y - player.y) <= 320,
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y),
        )
        .slice(0, 3);
      for (const target of targets) {
        applyCombatHit(world, events, {
          attacker: player,
          victim: target,
          damage: Math.round(14 * magMult),
          baseKb: 180,
          kbScaling: 120,
          dirX: target.x >= player.x ? 1 : -1,
          dirY: -0.45,
          attackKind: 'magic_chain_lightning',
          isRemoteHazard: true,
        });
        world.events.push({
          k: 'fx',
          preset: 'lightning',
          x: target.x,
          y: target.y + (world.arena.beltPlane ? target.z : 0),
          color: '#38BDF8',
          count: 5,
        });
      }
      return true;
    }

    case 'aubergoliath': {
      const targets = world.players.slice();
      for (let i = 0; i < targets.length; i++) {
        const other = targets[i];
        if (
          !other ||
          other.lifecycle !== 'ALIVE' ||
          !areHostileCombatants(player, other) ||
          !isWithinZLane(world, player.z, other.z, BELT_AOE_Z_TOLERANCE)
        ) {
          continue;
        }
        const d = Math.hypot(other.x - player.x, other.y - player.y);
        if (d <= 190 + other.radius) {
          applyCombatHit(world, events, {
            attacker: player,
            victim: other,
            damage: Math.round(18 * magMult),
            baseKb: 260,
            kbScaling: 180,
            dirX: other.x >= player.x ? 0.65 : -0.65,
            dirY: -0.75,
            attackKind: 'magic_quake_slam',
            isRemoteHazard: true,
          });
        }
      }
      world.events.push({
        k: 'fx',
        preset: 'shockwave',
        x: player.x,
        y: py + player.radius * 0.4,
        color: '#A855F7',
        count: 2,
      });
      pushCoalescedShake(world, 0.35, 140);
      return true;
    }

    case 'peachy':
    case 'zestlock':
    case 'gilded':
      return castSupportHeroMagic(world, player, player.fighterId, slot, magMult, py);

    case 'aeris_playable':
    case 'glitch_playable':
    case 'solenne_playable':
    case 'vesper_playable':
      return castChallengerHeroMagic(world, player, player.fighterId, slot, magMult, py, events);
  }
}
