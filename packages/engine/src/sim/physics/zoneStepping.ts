import { DT, clamp, normalize2D } from '@monkeys-law/shared';
import {
  addPlayerUltimateCharge,
  applyCombatHit,
  applyPassiveCorrosionDamage,
  type TickPhysicsEvents,
} from '../combat.js';
import {
  findPlayer,
  isOwnerHostileToVictim,
  type PlayerState,
  type WorldState,
  type ZoneState,
} from '../world.js';

export interface PlayerZoneInfluence {
  frictionMult: number;
  speedMult: number;
  bounceMult: number;
  forceX: number;
  forceY: number;
}

export function isCircleOverlappingZone(
  x: number,
  y: number,
  radius: number,
  z: ZoneState,
): boolean {
  if (z.phase === 'telegraph') {
    return false;
  }
  if (
    (z.shape === 'rect' || z.shape === 'beam' || z.shape === 'column') &&
    z.w !== undefined &&
    z.h !== undefined
  ) {
    return Math.abs(x - z.x) <= z.w * 0.5 + radius && Math.abs(y - z.y) <= z.h * 0.5 + radius;
  }
  return Math.hypot(x - z.x, y - z.y) <= z.radius + radius * 0.25;
}

export function computeZoneInfluenceForPlayer(
  world: WorldState,
  player: PlayerState,
): PlayerZoneInfluence {
  let frictionMult = 1;
  let speedMult = 1;
  let bounceMult = 1;
  let forceX = 0;
  let forceY = 0;

  for (let i = 0; i < world.zones.length; i++) {
    const z = world.zones[i];
    if (!z || !isCircleOverlappingZone(player.x, player.y, player.radius, z)) {
      continue;
    }

    // Zestlock's acid_pool and Peachy's blossom_vortex don't penalize their caster or allies (even if caster left)
    if (z.visualKind === 'acid_pool' || z.visualKind === 'blossom_vortex') {
      if (z.ownerPlayerId === player.id) {
        continue;
      }
      const owner = z.ownerPlayerId ? (findPlayer(world, z.ownerPlayerId) ?? null) : null;
      if (!isOwnerHostileToVictim(owner, z.ownerTeam, player)) {
        continue;
      }
    }

    const dx = player.x - z.x;
    const dy = player.y - z.y;
    const d = Math.hypot(dx, dy);

    switch (z.effect) {
      case 'ice':
        frictionMult *= 0.12;
        break;
      case 'sticky':
        speedMult *= 0.45;
        frictionMult *= 2.4;
        break;
      case 'speed':
        speedMult *=
          z.visualKind === 'overdrive_beacon'
            ? 1.25
            : clamp(1 + Math.abs(z.strength) / 350, 1.3, 2.2);
        break;
      case 'bouncy': {
        bounceMult *= clamp(1 + Math.abs(z.strength) / 300, 1.4, 2.2);
        const nx = d > 1e-4 ? dx / d : 0;
        const ny = d > 1e-4 ? dy / d : -1;
        const radialVel = player.vx * nx + player.vy * ny;
        if (radialVel < -15) {
          const bounceGain = clamp(Math.abs(z.strength) / 220, 1.15, 1.9);
          const delta = -(1 + bounceGain) * radialVel;
          player.vx += nx * delta;
          player.vy += ny * delta;
          if (player.vy < -40) {
            player.grounded = false;
            player.standingPlatformId = null;
          }
        } else if (z.strength !== 0) {
          forceX += nx * Math.abs(z.strength) * 1.4;
          forceY += ny * Math.abs(z.strength) * 1.4;
        }
        break;
      }
      case 'gravity': {
        if (d > 4) {
          const nx = -dx / d;
          const ny = -dy / d;
          forceX += nx * z.strength * 2.5;
          forceY += ny * z.strength * 2.5;
        }
        break;
      }
      case 'repel': {
        if (z.visualKind === 'wind_tunnel' || z.dirX !== undefined || z.dirY !== undefined) {
          const wDir = normalize2D(z.dirX ?? 1, z.dirY ?? 0);
          const wx = wDir.length > 1e-4 ? wDir.x : 1;
          const wy = wDir.length > 1e-4 ? wDir.y : 0;
          forceX += wx * z.strength * 2.5;
          forceY += wy * z.strength * 2.5;
        } else {
          const nx = d > 1e-4 ? dx / d : 1;
          const ny = d > 1e-4 ? dy / d : 0;
          forceX += nx * z.strength * 2.5;
          forceY += ny * z.strength * 2.5;
        }
        break;
      }
      case 'custom': {
        if (z.visualKind === 'wind_tunnel' || z.dirX !== undefined || z.dirY !== undefined) {
          const wDir = normalize2D(z.dirX ?? 1, z.dirY ?? 0);
          const wx = wDir.length > 1e-4 ? wDir.x : 1;
          const wy = wDir.length > 1e-4 ? wDir.y : 0;
          forceX += wx * z.strength * 2.5;
          forceY += wy * z.strength * 2.5;
        }
        break;
      }
    }
  }

  return { frictionMult, speedMult, bounceMult, forceX, forceY };
}

export function stepZoneTtls(world: WorldState): void {
  for (let i = world.zones.length - 1; i >= 0; i--) {
    const z = world.zones[i];
    if (!z || z.persistent) {
      continue;
    }
    z.ttl -= DT;
    if (z.ttl <= 0) {
      world.zones.splice(i, 1);
    }
  }
}

export function stepSpecialEngineZones(world: WorldState, events: TickPhysicsEvents): void {
  for (let i = 0; i < world.zones.length; i++) {
    const z = world.zones[i];
    if (!z || z.phase === 'telegraph') {
      continue;
    }

    // Overdrive Beacon: +14/s Ultimate Charge to every fighter standing inside (heroes only in PvE)
    if (z.visualKind === 'overdrive_beacon' && z.ultChargePerSec && z.ultChargePerSec > 0) {
      for (let pi = 0; pi < world.players.length; pi++) {
        const p = world.players[pi];
        if (!p || p.lifecycle !== 'ALIVE' || p.ultimateActiveTicks > 0) {
          continue;
        }
        if (world.pve !== null && (p.team === 'enemies' || p.team === 'neutral')) {
          continue;
        }
        if (isCircleOverlappingZone(p.x, p.y, p.radius, z)) {
          addPlayerUltimateCharge(world, p, z.ultChargePerSec * DT);
        }
      }
      continue;
    }

    // Zestlock Alchemical Acid Pool: +4% corrosion damage every 0.8s routed through canonical combat accounting
    if (z.visualKind === 'acid_pool' && z.damageTimer !== undefined) {
      z.damageTimer -= DT;
      if (z.damageTimer <= 0) {
        z.damageTimer = 0.8;
        const owner = z.ownerPlayerId ? (findPlayer(world, z.ownerPlayerId) ?? null) : null;
        const victims = world.players.slice();
        for (let pi = victims.length - 1; pi >= 0; pi--) {
          const victim = victims[pi];
          if (!victim || !world.players.includes(victim)) {
            continue;
          }
          if (!isCircleOverlappingZone(victim.x, victim.y, victim.radius, z)) {
            continue;
          }
          applyPassiveCorrosionDamage(world, {
            attacker: owner,
            attackerId: z.ownerPlayerId ?? null,
            ...(z.ownerTeam !== undefined ? { attackerTeam: z.ownerTeam } : {}),
            victim,
            damage: 4,
            fxColor: '#84CC16',
          });
        }
      }
      continue;
    }

    // Peachy Blossom Vortex Ultimate: 4 rhythmic ribbon hits pulling foes inward -> final 540 KB launch
    if (z.visualKind === 'blossom_vortex' && z.damageTimer !== undefined) {
      z.damageTimer -= DT;
      if (z.damageTimer <= 0 && (z.hitPulseCount ?? 0) < 4) {
        z.damageTimer = 0.55;
        z.hitPulseCount = (z.hitPulseCount ?? 0) + 1;
        const isFinal = z.hitPulseCount >= 4;
        const attacker = z.ownerPlayerId ? (findPlayer(world, z.ownerPlayerId) ?? null) : null;
        world.events.push(
          { k: 'sfx', id: isFinal ? 'ultimate_burst' : 'whoosh', x: z.x, y: z.y, pitch: 1.25 },
          { k: 'fx', preset: 'petals', x: z.x, y: z.y, color: z.color, count: isFinal ? 7 : 4 },
        );
        const victims = world.players.slice();
        for (let pi = victims.length - 1; pi >= 0; pi--) {
          const victim = victims[pi];
          if (
            !victim ||
            victim.lifecycle !== 'ALIVE' ||
            !world.players.includes(victim) ||
            victim.id === z.ownerPlayerId ||
            !isOwnerHostileToVictim(attacker, z.ownerTeam, victim)
          ) {
            continue;
          }
          if (!isCircleOverlappingZone(victim.x, victim.y, victim.radius, z)) {
            continue;
          }
          const dx = victim.x - z.x;
          const dirX = isFinal ? (dx >= 0 ? 0.65 : -0.65) : dx >= 0 ? -0.3 : 0.3;
          applyCombatHit(world, events, {
            attacker,
            ...(z.ownerTeam !== undefined ? { attackerTeam: z.ownerTeam } : {}),
            victim,
            damage: 7,
            baseKb: isFinal ? 540 : 140,
            kbScaling: isFinal ? 520 : 90,
            dirX,
            dirY: isFinal ? -0.78 : -0.35,
            attackKind: 'blossom_tempest',
            isUltimateHit: isFinal,
            isRemoteHazard: true,
          });
        }
      }
    }
  }
}
