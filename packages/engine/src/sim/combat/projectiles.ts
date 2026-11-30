import { DT, STAGE_ITEM_STATS } from '@monkeys-law/shared';
import { BELT_MELEE_Z_TOLERANCE, isBeltGateBetween, isWithinZLane } from '../pve/beltScroll.js';
import {
  findPlayer,
  isOwnerHostileToVictim,
  recomputePlayerModifiers,
  setTimedMapPlayerMod,
  type PlayerState,
  type WorldState,
} from '../world.js';
import type { TickPhysicsEvents } from './combatTypes.js';
import {
  beltProjectileTargetTime,
  findBeltProjectileGateContact,
  findFirstBeltProjectileTarget,
  isImpactBomb,
  placeBeltProjectileAtContact,
  resolveBeltProjectileGateContact,
} from './beltProjectileContacts.js';
import {
  advanceEntityTelegraph,
  detonateBombEntity,
  stepPiercingBeamOrColumn,
  stepTeslaPylonEntity,
} from './explosivesAndBeams.js';
import { applyCombatHit } from './hitResolution.js';
import {
  isProximityProjectile,
  resolveTrapOrCrateTargetContact,
  stepBoomerangFlight,
} from './projectileTraps.js';
import { shatterSupplyCrateEntity } from './weaponGrants.js';

const projTargetSnapBuf: PlayerState[] = [];

export function stepCombatProjectiles(
  world: WorldState,
  events: TickPhysicsEvents,
  removedIds: Set<string>,
): void {
  let targetCount = -1;
  try {
    for (let i = 0; i < world.entities.length; i++) {
      const ent = world.entities[i];
      if (!ent || removedIds.has(ent.id)) {
        continue;
      }

      // Advance telegraph countdowns on ANY entity (projectiles, beams, columns, event reticles)
      advanceEntityTelegraph(world, ent);

      if (!ent.projectileKind) {
        continue;
      }

      // Telegraphing projectiles are purely visual warnings — ZERO combat damage!
      if (ent.phase === 'telegraph') {
        continue;
      }

      if (ent.armedTimer !== undefined && ent.armedTimer > 0) {
        ent.armedTimer = Math.max(0, ent.armedTimer - DT);
      }
      const proximity = isProximityProjectile(ent.projectileKind);
      const travelsInBelt =
        ent.motionStartX !== undefined && !proximity && world.arena.beltPlane !== undefined;
      const pierces = ent.shape === 'beam' || ent.shape === 'column';
      const gate = travelsInBelt && !pierces ? findBeltProjectileGateContact(world, ent) : null;

      // Fuse / TTL expiry for explosives & supply crates
      if (
        (ent.projectileKind === 'thrown_bomb' ||
          ent.projectileKind === 'citrus_mortar' ||
          ent.projectileKind === 'petal_bomb' ||
          ent.projectileKind === 'catapult_boulder' ||
          ent.projectileKind === 'goblin_bomb') &&
        ent.ttl <= DT + 1e-6
      ) {
        if (gate) resolveBeltProjectileGateContact(world, ent, gate, events, removedIds);
        else detonateBombEntity(world, ent, events, removedIds);
        continue;
      }
      if (ent.projectileKind === 'supply_crate' && ent.ttl <= DT + 1e-6) {
        shatterSupplyCrateEntity(world, ent, removedIds);
        continue;
      }

      // Spinning visual rotation for boomerang & thrown weapons
      if (ent.projectileKind === 'boomerang' || ent.projectileKind === 'thrown_weapon') {
        ent.rotation = (ent.rotation ?? 0) + 18 * DT;
      }

      if (ent.projectileKind === 'boomerang' && stepBoomerangFlight(world, ent, removedIds)) {
        continue;
      }

      // Tesla Pylon: periodic 135px shock arc every 1.2s + Volt Bean nearby speed boost
      if (ent.projectileKind === 'tesla_pylon') {
        stepTeslaPylonEntity(world, ent, events);
        continue;
      }

      // Volcanic Geyser column periodic re-hit reset so prolonged contact launches cleanly
      if (ent.projectileKind === 'arena_geyser' && ent.pulseTimer !== undefined) {
        ent.pulseTimer -= DT;
        if (ent.pulseTimer <= 0) {
          ent.pulseTimer = 0.65;
          ent.hitTargetIds?.clear();
        }
      }

      // Piercing AABB Beams & Columns (`rail_beam`, `solar_beam`, `lightning_strike`, `arena_geyser`)
      if (pierces && ent.w !== undefined && ent.h !== undefined) {
        stepPiercingBeamOrColumn(world, ent, events);
        continue;
      }

      // Standard circular projectile / trap vs players
      const projOwner = ent.ownerPlayerId ? (findPlayer(world, ent.ownerPlayerId) ?? null) : null;
      if (targetCount < 0) {
        targetCount = world.players.length;
        projTargetSnapBuf.length = targetCount;
        for (let k = 0; k < targetCount; k++) {
          projTargetSnapBuf[k] = world.players[k]!;
        }
      }
      const usesFirstContact = travelsInBelt && ent.projectileKind !== 'boomerang';
      const first = usesFirstContact
        ? findFirstBeltProjectileTarget(
            world,
            ent,
            projOwner,
            projTargetSnapBuf,
            gate?.time ?? Infinity,
          )
        : null;
      let deflected = false;
      for (let pi = 0; pi < targetCount; pi++) {
        const target = projTargetSnapBuf[pi];
        if (
          !target ||
          target.lifecycle !== 'ALIVE' ||
          (usesFirstContact && target !== first?.target)
        ) {
          continue;
        }

        const trapStatus = resolveTrapOrCrateTargetContact(
          world,
          ent,
          projOwner,
          target,
          events,
          removedIds,
        );
        if (trapStatus === 'break') {
          break;
        }
        if (trapStatus === 'continue') {
          continue;
        }

        // Skip owner for non-reflected projectiles during initial launch & enforce PvE hostility
        if (ent.ownerPlayerId === target.id && !ent.reflected) {
          continue;
        }
        if (!isOwnerHostileToVictim(projOwner, ent.ownerTeam, target)) {
          continue;
        }
        if (!isWithinZLane(world, ent.z, target.z, BELT_MELEE_Z_TOLERANCE)) {
          continue;
        }

        const previousX = ent.motionStartX ?? ent.x;
        const canHit = travelsInBelt
          ? (first?.time ?? beltProjectileTargetTime(ent, target)) < (gate?.time ?? Infinity)
          : Math.hypot(target.x - ent.x, target.y - ent.y) <= ent.radius + target.radius;
        if (!canHit || isBeltGateBetween(world, { x: previousX, z: ent.z }, target)) {
          continue;
        }

        const endX = ent.x;
        const endY = ent.y;
        if (first) placeBeltProjectileAtContact(ent, first.time);
        if (isImpactBomb(ent.projectileKind)) {
          detonateBombEntity(world, ent, events, removedIds);
          break;
        }

        if (ent.projectileKind === 'boomerang' && ent.hitTargetIds?.has(target.id)) {
          continue;
        }

        const attacker = projOwner;
        const facingSign = ent.vx >= 0 ? 1 : -1;
        const rad = ((ent.angleDeg ?? -28) * Math.PI) / 180;
        const outcome = applyCombatHit(world, events, {
          attacker,
          ...(ent.ownerTeam !== undefined ? { attackerTeam: ent.ownerTeam } : {}),
          victim: target,
          damage: ent.damage ?? 10,
          baseKb: ent.baseKb ?? 240,
          kbScaling: ent.kbScaling ?? 280,
          dirX: facingSign * Math.cos(rad),
          dirY: Math.sin(rad),
          attackKind: ent.projectileKind,
          projectileEntity: ent,
          ...(ent.isUltimateHit !== undefined ? { isUltimateHit: ent.isUltimateHit } : {}),
          ...(ent.isWeaponHit !== undefined ? { isWeaponHit: ent.isWeaponHit } : {}),
        });

        if (ent.projectileKind === 'frost_lance' && outcome === 'hit') {
          const chillSec = ent.chillDurationSec ?? STAGE_ITEM_STATS.frost_staff.chillDurationSec;
          setTimedMapPlayerMod(
            world,
            target.id,
            'speedMult',
            STAGE_ITEM_STATS.frost_staff.chillSpeedMult,
            chillSec,
          );
          setTimedMapPlayerMod(world, target.id, 'slippery', true, chillSec);
          recomputePlayerModifiers(world, target);
          const targetY = target.y + (world.arena.beltPlane ? target.z : 0);
          world.events.push(
            { k: 'fx', preset: 'frost', x: target.x, y: targetY, color: '#38BDF8', count: 5 },
            {
              k: 'float',
              text: 'FROZEN!',
              textZh: '寒霜减速！',
              x: target.x,
              y: targetY - target.radius - 16,
              color: '#38BDF8',
            },
          );
        }

        if (ent.projectileKind === 'boomerang') {
          deflected ||= outcome === 'parried';
          if (outcome === 'hit' || outcome === 'blocked') {
            ent.hitTargetIds?.add(target.id);
          }
          continue;
        }

        if (outcome !== 'parried' && outcome !== 'ignored') {
          removedIds.add(ent.id);
        }
        if (outcome === 'ignored') {
          ent.x = endX;
          ent.y = endY;
        }
        deflected = outcome === 'parried';
        break;
      }
      if (gate && !deflected && !removedIds.has(ent.id)) {
        resolveBeltProjectileGateContact(world, ent, gate, events, removedIds);
      }
    }
  } finally {
    projTargetSnapBuf.length = 0;
  }
}
