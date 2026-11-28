import { DAMAGE_PCT_MIN, clamp } from '@monkeys-law/shared';
import { spawnEngineProjectile } from '../combat/combatTypes.js';
import {
  ENGINE_OWNER_MOD_ID,
  getWorldClampBounds,
  type PlayerState,
  type WorldState,
} from '../world.js';
import type { HeroMagicSlot } from './magicSystem.js';

/**
 * Casts PvE elemental magic bursts for Peachy, Zestlock, and Gilded.
 */
export function castSupportHeroMagic(
  world: WorldState,
  player: PlayerState,
  fighterId: 'peachy' | 'zestlock' | 'gilded',
  slot: HeroMagicSlot,
  magMult: number,
  py: number,
): boolean {
  const pve = world.pve;
  if (!pve) {
    return false;
  }

  switch (fighterId) {
    case 'peachy': {
      const healPct = Math.round(14 * magMult * pve.relicBonuses.healingMult);
      for (let i = 0; i < world.players.length; i++) {
        const ally = world.players[i];
        if (!ally || ally.lifecycle !== 'ALIVE' || ally.team !== 'heroes') {
          continue;
        }
        if (Math.hypot(ally.x - player.x, ally.y - player.y) <= 280) {
          if (ally.maxHp > 0) {
            ally.hp = Math.min(ally.maxHp, ally.hp + Math.round((ally.maxHp * healPct) / 100));
          }
          ally.damagePct = Math.max(DAMAGE_PCT_MIN, ally.damagePct - healPct);
          world.events.push({
            k: 'fx',
            preset: 'hearts',
            x: ally.x,
            y: ally.y + (world.arena.beltPlane ? ally.z : 0),
            color: '#FB7185',
            count: 4,
          });
        }
      }
      world.events.push({
        k: 'fx',
        preset: 'petals',
        x: player.x,
        y: py,
        color: '#FDA4AF',
        count: 7,
      });
      return true;
    }

    case 'zestlock': {
      world.events.push({
        k: 'fx',
        preset: 'splash',
        x: player.x + player.facing * 26,
        y: py,
        color: '#84CC16',
        count: 6,
      });
      if (slot !== 'down_special') {
        spawnEngineProjectile(world, {
          id: `pve_mag_acid_${world.nextEngineEntitySeq++}`,
          ownerModId: ENGINE_OWNER_MOD_ID,
          kind: 'magic_bolt',
          projectileKind: 'magic_bolt',
          ownerPlayerId: player.id,
          ownerTeam: player.team,
          x: player.x + player.facing * (player.radius + 16),
          y: player.y - 10,
          z: player.z,
          vx: player.facing * 420,
          vy: -260,
          radius: 16,
          solid: false,
          bounciness: 0.65,
          color: '#84CC16',
          emoji: '🧪',
          ttl: 1.6,
          tag: 'magic_acid_splash',
          damage: Math.round(14 * magMult),
          baseKb: 180,
          kbScaling: 120,
          angleDeg: -35,
          gravityScale: 0.75,
        });
      }
      return true;
    }

    case 'gilded': {
      const bounds = getWorldClampBounds(world);
      const beamW = 340;
      const beamX = clamp(
        player.x + player.facing * (beamW * 0.5 + player.radius),
        bounds.left,
        bounds.right,
      );
      spawnEngineProjectile(world, {
        id: `pve_mag_light_${world.nextEngineEntitySeq++}`,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'solar_beam',
        projectileKind: 'solar_beam',
        visualKind: 'solar_beam',
        shape: 'beam',
        w: beamW,
        h: 58,
        ownerPlayerId: player.id,
        ownerTeam: player.team,
        x: beamX,
        y: player.y,
        z: player.z,
        vx: 0,
        vy: 0,
        radius: 28,
        solid: false,
        static: true,
        bounciness: 0,
        color: '#FACC15',
        emoji: '✨',
        ttl: 0.32,
        tag: 'magic_royal_light',
        phase: 'active',
        dirX: player.facing,
        dirY: 0,
        damage: Math.round(17 * magMult),
        baseKb: 240,
        kbScaling: 160,
        angleDeg: -22,
        hitTargetIds: new Set<string>(),
      });
      world.events.push({
        k: 'fx',
        preset: 'star_burst',
        x: beamX,
        y: py,
        color: '#FACC15',
        count: 6,
      });
      return true;
    }
  }
}
