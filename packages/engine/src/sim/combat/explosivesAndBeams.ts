import {
  DT,
  HITSTOP_ULTIMATE_MS,
  STAGE_ITEM_STATS,
  clamp,
  getEventColumnEmissionOffset,
  isThunderColumnTag,
} from '@monkeys-law/shared';
import { triggerCrumblingPlatform } from '../maps.js';
import { BELT_AOE_Z_TOLERANCE, isBeltGateBetween, isWithinZLane } from '../pve/beltScroll.js';
import {
  findPlayer,
  isOwnerHostileToVictim,
  recomputePlayerModifiers,
  setTimedMapPlayerMod,
  type EntityState,
  type WorldState,
} from '../world.js';
import { pushCoalescedShake, type TickPhysicsEvents } from './combatTypes.js';
import { applyCombatHit } from './hitResolution.js';
import { pushMeteorImpactFx } from './meteorImpactFx.js';

export function detonateBombEntity(
  world: WorldState,
  bomb: EntityState,
  events: TickPhysicsEvents,
  removedIds: Set<string>,
  contactSurfaceY?: number,
): void {
  if (removedIds.has(bomb.id)) {
    return;
  }
  removedIds.add(bomb.id);
  const defaultStats = STAGE_ITEM_STATS.bomb;
  const blastRadius = bomb.blastRadius ?? defaultStats.blastRadius;
  const damage = bomb.damage ?? defaultStats.damage;
  const baseKb = bomb.baseKb ?? defaultStats.baseKb;
  const kbScaling = bomb.kbScaling ?? defaultStats.kbScaling;
  const attacker = bomb.ownerPlayerId ? (findPlayer(world, bomb.ownerPlayerId) ?? null) : null;
  const isPetal = bomb.projectileKind === 'petal_bomb';

  const depth = world.arena.beltPlane ? (bomb.z ?? 0) : 0;
  const bombY = bomb.y + depth;
  world.events.push({ k: 'sfx', id: isPetal ? 'pop' : 'bomb_explode', x: bomb.x, y: bombY });
  if (bomb.projectileKind === 'arena_meteor' && bomb.visualKind !== 'bowling_ball') {
    pushMeteorImpactFx(world.events, bomb.x, (contactSurfaceY ?? bomb.y) + depth);
  } else {
    world.events.push(
      {
        k: 'fx',
        preset: isPetal ? 'petals' : 'flame',
        x: bomb.x,
        y: bombY,
        color: isPetal ? '#FFB5C2' : '#F97316',
        count: 6,
      },
      { k: 'fx', preset: 'shockwave', x: bomb.x, y: bombY, color: '#FACC15', count: 1 },
      { k: 'fx', preset: 'smoke', x: bomb.x, y: bombY, count: 4 },
    );
  }
  pushCoalescedShake(world, isPetal ? 0.34 : 0.5, isPetal ? 145 : 220);

  const blastVictims = world.players.slice();
  for (let i = 0; i < blastVictims.length; i++) {
    const victim = blastVictims[i];
    if (!victim || victim.lifecycle !== 'ALIVE') {
      continue;
    }
    if (!isOwnerHostileToVictim(attacker, bomb.ownerTeam, victim)) {
      continue;
    }
    if (isPetal && attacker && victim.id === attacker.id) {
      continue;
    }
    if (!isWithinZLane(world, bomb.z, victim.z, BELT_AOE_Z_TOLERANCE)) {
      continue;
    }
    const dx = victim.x - bomb.x;
    const dy = victim.y - bomb.y;
    const d = Math.hypot(dx, dy);
    if (d > blastRadius + victim.radius || isBeltGateBetween(world, bomb.x, victim.x)) {
      continue;
    }
    const nx = d > 1e-4 ? dx / d : 0;
    const ny = d > 1e-4 ? Math.min(-0.35, dy / d) : -1;
    const falloff = 1 - clamp(d / (blastRadius + victim.radius), 0, 1) * 0.35;
    applyCombatHit(world, events, {
      attacker,
      projectileEntity: bomb,
      ...(bomb.ownerTeam !== undefined ? { attackerTeam: bomb.ownerTeam } : {}),
      victim,
      damage: damage * falloff,
      baseKb: baseKb * falloff,
      kbScaling: kbScaling * falloff,
      dirX: nx,
      dirY: ny,
      attackKind: bomb.projectileKind === 'thrown_bomb' ? 'bomb' : (bomb.projectileKind ?? 'bomb'),
      isRemoteHazard: true,
      ...(bomb.isUltimateHit !== undefined ? { isUltimateHit: bomb.isUltimateHit } : {}),
      ...(bomb.isWeaponHit !== undefined ? { isWeaponHit: bomb.isWeaponHit } : {}),
    });
  }

  // Bombs, meteors & citrus mortars blast destructible platforms, crumbling ledges & nearby props
  if (!isPetal) {
    const blastTeam = attacker?.team ?? bomb.ownerTeam;
    events.blastPulses.push({
      x: bomb.x,
      y: bomb.y,
      ...(bomb.z !== undefined ? { z: bomb.z } : {}),
      radius: blastRadius * 1.25,
      damage: 42,
      kb: 520,
      attackerId: attacker?.id ?? null,
      ...(blastTeam !== undefined ? { attackerTeam: blastTeam } : {}),
    });
    for (let pi = 0; pi < world.arena.platforms.length; pi++) {
      const plat = world.arena.platforms[pi];
      if (
        plat &&
        plat.kind === 'crumbling' &&
        Math.hypot(plat.x - bomb.x, plat.y - bomb.y) <= blastRadius + plat.w * 0.5
      ) {
        triggerCrumblingPlatform(world, plat);
      }
    }
  }
}

export function advanceEntityTelegraph(world: WorldState, ent: EntityState): void {
  if (ent.telegraphRemainingSec === undefined || ent.telegraphRemainingSec <= 0) {
    return;
  }
  ent.telegraphRemainingSec = Math.max(0, ent.telegraphRemainingSec - DT);
  const total = Math.max(DT, ent.telegraphSec ?? DT);
  ent.telegraphProgress = clamp(1 - ent.telegraphRemainingSec / total, 0, 1);
  if (ent.telegraphRemainingSec <= 1e-6) {
    const wasActive = ent.phase === 'active';
    ent.phase = 'active';
    ent.telegraphProgress = 1;
    if (ent.activeTtlSec !== undefined) {
      ent.ttl = ent.activeTtlSec;
    }
    const entY = ent.y + (world.arena.beltPlane ? (ent.z ?? 0) : 0);
    if (ent.projectileKind === 'rail_beam') {
      world.events.push(
        { k: 'sfx', id: 'railgun_fire', x: ent.x, y: entY },
        { k: 'fx', preset: 'lightning', x: ent.x, y: entY, color: '#22D3EE', count: 6 },
      );
      pushCoalescedShake(world, 0.35, 145);
    } else if (ent.projectileKind === 'solar_beam') {
      world.events.push(
        { k: 'sfx', id: 'ultimate_burst', x: ent.x, y: entY },
        { k: 'fx', preset: 'ultimate_aura', x: ent.x, y: entY, color: '#FFCA3A', count: 7 },
        { k: 'hitstop', ms: HITSTOP_ULTIMATE_MS },
      );
      pushCoalescedShake(world, 0.55, 210);
    } else if (ent.projectileKind === 'lightning_strike') {
      const thunder = isThunderColumnTag(ent.tag);
      // Fractional ticks can refresh the active TTL twice. Thunder has a single onset.
      if (thunder && wasActive) return;
      const impactY =
        entY +
        getEventColumnEmissionOffset(
          ent,
          world.arena.beltPlane?.groundY,
          world.arena,
          world.activeArenaEvents,
          world.zones,
        );
      world.events.push(
        { k: 'sfx', id: thunder ? 'boom' : 'zap', x: ent.x, y: impactY, pitch: 0.85 },
        {
          k: 'fx',
          preset: 'lightning',
          x: ent.x,
          y: impactY,
          color: ent.color,
          count: 6,
        },
        {
          k: 'fx',
          preset: 'shockwave',
          x: ent.x,
          y: impactY,
          color: '#FACC15',
          count: 1,
        },
      );
      pushCoalescedShake(world, 0.3, 130);
    }
  }
}

export function stepTeslaPylonEntity(
  world: WorldState,
  ent: EntityState,
  events: TickPhysicsEvents,
): void {
  ent.pulseTimer = Math.max(0, (ent.pulseTimer ?? 1.2) - DT);
  if (ent.pulseTimer > 0) {
    return;
  }
  ent.pulseTimer = 1.2;
  const owner = ent.ownerPlayerId ? (findPlayer(world, ent.ownerPlayerId) ?? null) : null;
  if (owner && owner.lifecycle === 'ALIVE' && Math.hypot(owner.x - ent.x, owner.y - ent.y) <= 165) {
    setTimedMapPlayerMod(world, owner.id, 'speedMult', 1.22, 1.25);
    recomputePlayerModifiers(world, owner);
  }
  const entY = ent.y + (world.arena.beltPlane ? (ent.z ?? 0) : 0);
  world.events.push(
    { k: 'sfx', id: 'zap', x: ent.x, y: entY, pitch: 1.25, vol: 0.7 },
    { k: 'fx', preset: 'lightning', x: ent.x, y: entY, color: ent.color, count: 4 },
    { k: 'fx', preset: 'ring', x: ent.x, y: entY, color: ent.color, count: 1 },
  );
  const pulseRadius = 135;
  const pulseTargets = world.players.slice();
  for (let pi = 0; pi < pulseTargets.length; pi++) {
    const target = pulseTargets[pi];
    if (
      !target ||
      target.lifecycle !== 'ALIVE' ||
      target.id === ent.ownerPlayerId ||
      !isOwnerHostileToVictim(owner, ent.ownerTeam, target) ||
      !isWithinZLane(world, ent.z, target.z, BELT_AOE_Z_TOLERANCE)
    ) {
      continue;
    }
    const dx = target.x - ent.x;
    const dy = target.y - ent.y;
    const d = Math.hypot(dx, dy);
    if (d <= pulseRadius + target.radius) {
      const nx = d > 1e-4 ? dx / d : 1;
      applyCombatHit(world, events, {
        attacker: owner,
        projectileEntity: ent,
        ...(ent.ownerTeam !== undefined ? { attackerTeam: ent.ownerTeam } : {}),
        victim: target,
        damage: ent.damage ?? 8,
        baseKb: ent.baseKb ?? 240,
        kbScaling: ent.kbScaling ?? 220,
        dirX: nx,
        dirY: -0.6,
        attackKind: 'tesla_coil',
        isRemoteHazard: true,
      });
    }
  }
}

export function stepPiercingBeamOrColumn(
  world: WorldState,
  ent: EntityState,
  events: TickPhysicsEvents,
): void {
  if (ent.w === undefined || ent.h === undefined || !ent.projectileKind) {
    return;
  }
  const attacker = ent.ownerPlayerId ? (findPlayer(world, ent.ownerPlayerId) ?? null) : null;
  const halfW = ent.w * 0.5;
  const halfH = ent.h * 0.5;
  const beamTargets = world.players.slice();
  for (let pi = 0; pi < beamTargets.length; pi++) {
    const target = beamTargets[pi];
    if (!target || target.lifecycle !== 'ALIVE') {
      continue;
    }
    if (ent.ownerPlayerId && target.id === ent.ownerPlayerId) {
      continue;
    }
    if (!isOwnerHostileToVictim(attacker, ent.ownerTeam, target)) {
      continue;
    }
    if (ent.hitTargetIds?.has(target.id)) {
      continue;
    }
    if (!isWithinZLane(world, ent.z, target.z, BELT_AOE_Z_TOLERANCE)) {
      continue;
    }
    if (
      Math.abs(target.x - ent.x) > halfW + target.radius ||
      Math.abs(target.y - ent.y) > halfH + target.radius
    ) {
      continue;
    }
    ent.hitTargetIds?.add(target.id);
    const dirSign =
      ent.dirX !== undefined && Math.abs(ent.dirX) > 0.1
        ? ent.dirX >= 0
          ? 1
          : -1
        : target.x >= ent.x
          ? 1
          : -1;
    const rad = ((ent.angleDeg ?? -45) * Math.PI) / 180;
    applyCombatHit(world, events, {
      attacker,
      projectileEntity: ent,
      ...(ent.ownerTeam !== undefined ? { attackerTeam: ent.ownerTeam } : {}),
      victim: target,
      damage: ent.damage ?? 20,
      baseKb: ent.baseKb ?? 480,
      kbScaling: ent.kbScaling ?? 460,
      dirX: dirSign * Math.cos(rad),
      dirY: Math.sin(rad),
      attackKind: ent.projectileKind,
      isRemoteHazard: true,
      ...(ent.isUltimateHit !== undefined ? { isUltimateHit: ent.isUltimateHit } : {}),
      ...(ent.isWeaponHit !== undefined ? { isWeaponHit: ent.isWeaponHit } : {}),
    });
  }
}
