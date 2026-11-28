import {
  DAMAGE_PCT_MIN,
  clamp,
  getFighterDef,
  type ChallengerFighterId,
} from '@monkeys-law/shared';
import {
  pushCoalescedShake,
  spawnEngineProjectile,
  type TickPhysicsEvents,
} from '../combat/combatTypes.js';
import { applyCombatHit } from '../combat/hitResolution.js';
import {
  ENGINE_OWNER_MOD_ID,
  areHostileCombatants,
  getWorldClampBounds,
  recomputePlayerModifiers,
  setTimedMapPlayerMod,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { BELT_AOE_Z_TOLERANCE, isWithinZLane } from './beltScroll.js';
import type { HeroMagicSlot } from './magicSystem.js';

/**
 * Casts PvE elemental magic bursts for the 4 unlockable Challenger fighters
 * (`aeris_playable`, `glitch_playable`, `solenne_playable`, `vesper_playable`).
 */
export function castChallengerHeroMagic(
  world: WorldState,
  player: PlayerState,
  fighterId: ChallengerFighterId,
  slot: HeroMagicSlot,
  magMult: number,
  py: number,
  events: TickPhysicsEvents,
): boolean {
  const def = getFighterDef(fighterId);

  switch (fighterId) {
    case 'aeris_playable': {
      // Gale Tempest Lance: piercing wind-lightning spear along lane + slight aerial lift
      if (!player.grounded && slot === 'air_special') {
        player.vy = Math.min(player.vy, -140);
      }
      spawnEngineProjectile(world, {
        id: `pve_mag_gale_${world.nextEngineEntitySeq++}`,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'magic_bolt',
        projectileKind: 'magic_bolt',
        ownerPlayerId: player.id,
        ownerTeam: player.team,
        x: player.x + player.facing * (player.radius + 18),
        y: player.y - 4,
        z: player.z,
        vx: player.facing * 680,
        vy: slot === 'air_special' ? 120 : 0,
        radius: 18,
        solid: false,
        bounciness: 0,
        color: def.color,
        emoji: '🌪️',
        ttl: 1.0,
        tag: 'magic_gale_lance',
        damage: Math.round(16 * magMult),
        baseKb: 220,
        kbScaling: 150,
        angleDeg: -34,
        gravityScale: 0,
      });
      world.events.push({
        k: 'fx',
        preset: 'lightning',
        x: player.x + player.facing * 28,
        y: py,
        color: def.secondaryColor,
        count: 6,
      });
      return true;
    }

    case 'glitch_playable': {
      // 20-Tick Syntax Audit: snaps up to 3 nearby foes with brief speed freeze + cyan damage
      const targets = world.players
        .filter(
          (other) =>
            other.lifecycle === 'ALIVE' &&
            areHostileCombatants(player, other) &&
            isWithinZLane(world, player.z, other.z, BELT_AOE_Z_TOLERANCE) &&
            Math.hypot(other.x - player.x, other.y - player.y) <= 300,
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y),
        )
        .slice(0, 3);
      for (const target of targets) {
        setTimedMapPlayerMod(world, target.id, 'speedMult', 0.55, 1.5);
        recomputePlayerModifiers(world, target);
        applyCombatHit(world, events, {
          attacker: player,
          victim: target,
          damage: Math.round(14 * magMult),
          baseKb: 165,
          kbScaling: 115,
          dirX: target.x >= player.x ? 1 : -1,
          dirY: -0.4,
          attackKind: 'magic_syntax_audit',
          isRemoteHazard: true,
        });
        world.events.push({
          k: 'fx',
          preset: 'ring',
          x: target.x,
          y: target.y + (world.arena.beltPlane ? target.z : 0),
          color: def.secondaryColor,
          count: 4,
        });
      }
      return true;
    }

    case 'solenne_playable': {
      // Unblinking Verdict Wave: high shield-break golden crescent slash
      const bounds = getWorldClampBounds(world);
      const waveX = clamp(player.x + player.facing * 96, bounds.left, bounds.right);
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
        if (Math.hypot(other.x - waveX, other.y - player.y) <= 140 + other.radius) {
          applyCombatHit(world, events, {
            attacker: player,
            victim: other,
            damage: Math.round(17 * magMult),
            baseKb: 240,
            kbScaling: 170,
            dirX: player.facing * 0.78,
            dirY: -0.62,
            attackKind: 'magic_verdict_wave',
            shieldBreakMult: 1.8,
            isRemoteHazard: true,
          });
        }
      }
      world.events.push({
        k: 'fx',
        preset: 'slash',
        x: waveX,
        y: py,
        color: def.secondaryColor,
        count: 6,
      });
      pushCoalescedShake(world, 0.28, 120);
      return true;
    }

    case 'vesper_playable': {
      // Lantern Ink-Script: piercing ink bolt + gentle self/nearby squad soothe
      spawnEngineProjectile(world, {
        id: `pve_mag_ink_${world.nextEngineEntitySeq++}`,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'magic_bolt',
        projectileKind: 'magic_bolt',
        ownerPlayerId: player.id,
        ownerTeam: player.team,
        x: player.x + player.facing * (player.radius + 16),
        y: player.y - 4,
        z: player.z,
        vx: player.facing * 520,
        vy: 0,
        radius: 18,
        solid: false,
        bounciness: 0,
        color: def.color,
        emoji: '🖌️',
        ttl: 1.25,
        tag: 'magic_lantern_script',
        damage: Math.round(15 * magMult),
        baseKb: 205,
        kbScaling: 135,
        angleDeg: -26,
        gravityScale: 0,
      });
      player.damagePct = Math.max(DAMAGE_PCT_MIN, player.damagePct - Math.round(6 * magMult));
      world.events.push({
        k: 'fx',
        preset: 'chalk_dust',
        x: player.x + player.facing * 24,
        y: py,
        color: def.secondaryColor,
        count: 6,
      });
      return true;
    }
  }
}
