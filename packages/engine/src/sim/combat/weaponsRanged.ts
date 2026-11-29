import { DT, STAGE_ITEM_STATS, clamp, type MapPickupKind } from '@monkeys-law/shared';
import {
  ENGINE_OWNER_MOD_ID,
  getWorldClampBounds,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { spawnEngineProjectile } from './combatTypes.js';
import { consumeOneHeldItemUse } from './weaponGrants.js';

function beginRangedWeaponUse(
  world: WorldState,
  player: PlayerState,
  activeWeaponKind: MapPickupKind | null,
  fireCooldown: number,
  durationTicks: number,
): void {
  player.activeWeaponKind = activeWeaponKind;
  player.activeWeaponSketchId =
    activeWeaponKind !== null && player.heldSketchSpec?.weaponKind === activeWeaponKind
      ? player.heldSketchId
      : null;
  player.activeWeaponSketchMeleeSpec = null;
  consumeOneHeldItemUse(player, world);
  player.itemFireCooldown = fireCooldown;
  player.canHitCancel = false;
  player.actionState = 'item_use';
  player.actionTick = 0;
  player.actionDurationTicks = durationTicks;
  player.attackDir = 'forward';
  player.attackHitTargets.clear();
}

export function triggerRangedHeldWeapon(
  world: WorldState,
  player: PlayerState,
  item: 'slime_blaster' | 'railgun' | 'frost_staff' | 'boomerang' | 'lightning_rod',
): boolean {
  if (player.itemFireCooldown > 0) {
    // Return false so the action input buffer retains the press until cooldown expires!
    return false;
  }

  const sm = player.heldSketchSpec;
  const dmgMult = sm?.damageMult ?? 1;
  const kbMult = sm?.kbMult ?? 1;
  const projMult = sm?.projectileSpeedMult ?? 1;

  switch (item) {
    case 'slime_blaster': {
      const stats = STAGE_ITEM_STATS.slime_blaster;
      beginRangedWeaponUse(world, player, 'slime_blaster', stats.fireCooldownSec, 5);
      const id = `eng_slime_${world.nextEngineEntitySeq++}`;
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'slime_shot',
        projectileKind: 'slime_shot',
        ownerPlayerId: player.id,
        x: player.x + player.facing * (player.radius + 14),
        y: player.y - 2,
        vx: player.facing * stats.projectileSpeed * projMult,
        vy: 0,
        radius: 11,
        solid: false,
        bounciness: 0,
        color: stats.color,
        emoji: '🟢',
        ttl: 1.25,
        tag: 'slime_shot',
        damage: Math.round(stats.damage * dmgMult),
        baseKb: Math.round(stats.baseKb * kbMult),
        kbScaling: Math.round(stats.kbScaling * kbMult),
        angleDeg: -22,
        gravityScale: 0,
        isWeaponHit: true,
      });
      world.events.push(
        { k: 'sfx', id: 'pop', x: player.x, y: player.y, pitch: 1.3 },
        {
          k: 'fx',
          preset: 'splash',
          x: player.x + player.facing * 24,
          y: player.y,
          color: stats.color,
          count: 3,
        },
      );
      return true;
    }

    case 'railgun': {
      const stats = STAGE_ITEM_STATS.railgun;
      const telegraphTicks = sm?.scopedLaser
        ? Math.max(2, stats.telegraphTicks - 2)
        : stats.telegraphTicks;
      beginRangedWeaponUse(world, player, 'railgun', 0.4, telegraphTicks + 4);
      const telegraphSec = telegraphTicks * DT;
      const bounds = getWorldClampBounds(world);
      const beamCenterX = clamp(
        player.x + player.facing * (stats.beamWidth * 0.5 + player.radius * 0.6),
        bounds.left,
        bounds.right,
      );
      const id = `eng_rail_${world.nextEngineEntitySeq++}`;
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'rail_beam',
        projectileKind: 'rail_beam',
        visualKind: 'rail_beam',
        shape: 'beam',
        w: stats.beamWidth,
        h: stats.beamHeight,
        ownerPlayerId: player.id,
        x: beamCenterX,
        y: player.y - 2,
        vx: 0,
        vy: 0,
        radius: stats.beamHeight * 0.5,
        solid: false,
        static: true,
        bounciness: 0,
        color: stats.color,
        emoji: stats.emoji,
        ttl: telegraphSec + stats.beamTtlSec,
        tag: 'rail_beam',
        phase: 'telegraph',
        telegraphProgress: 0,
        telegraphSec,
        telegraphRemainingSec: telegraphSec,
        activeTtlSec: stats.beamTtlSec,
        dirX: player.facing,
        dirY: 0,
        damage: Math.round(stats.damage * dmgMult),
        baseKb: Math.round(stats.baseKb * kbMult),
        kbScaling: Math.round(stats.kbScaling * kbMult),
        angleDeg: -20,
        hitTargetIds: new Set<string>(),
        isWeaponHit: true,
      });
      world.events.push({ k: 'sfx', id: 'zap', x: player.x, y: player.y, pitch: 1.5, vol: 0.7 });
      return true;
    }

    case 'frost_staff': {
      const stats = STAGE_ITEM_STATS.frost_staff;
      beginRangedWeaponUse(world, player, 'frost_staff', 0.22, 6);
      const id = `eng_frost_${world.nextEngineEntitySeq++}`;
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'frost_lance',
        projectileKind: 'frost_lance',
        visualKind: 'frost_lance',
        shape: 'circle',
        ownerPlayerId: player.id,
        x: player.x + player.facing * (player.radius + 16),
        y: player.y - 2,
        vx: player.facing * stats.projectileSpeed,
        vy: 0,
        radius: 13,
        solid: false,
        bounciness: 0,
        color: stats.color,
        emoji: stats.emoji,
        ttl: 1.4,
        tag: 'frost_lance',
        dirX: player.facing,
        dirY: 0,
        damage: stats.damage,
        baseKb: stats.baseKb,
        kbScaling: stats.kbScaling,
        angleDeg: -24,
        gravityScale: 0,
        chillDurationSec: stats.chillDurationSec,
        isWeaponHit: true,
      });
      world.events.push(
        { k: 'sfx', id: 'frost_cast', x: player.x, y: player.y },
        {
          k: 'fx',
          preset: 'frost',
          x: player.x + player.facing * 24,
          y: player.y,
          color: stats.color,
          count: 4,
        },
      );
      return true;
    }

    case 'boomerang': {
      const stats = STAGE_ITEM_STATS.boomerang;
      beginRangedWeaponUse(world, player, 'boomerang', 0.24, 6);
      const id = `eng_boom_${world.nextEngineEntitySeq++}`;
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'boomerang',
        projectileKind: 'boomerang',
        visualKind: 'boomerang',
        shape: 'circle',
        ownerPlayerId: player.id,
        x: player.x + player.facing * (player.radius + 16),
        y: player.y - 2,
        vx: player.facing * stats.projectileSpeed,
        vy: 0,
        radius: 16,
        solid: false,
        bounciness: 0,
        color: stats.color,
        emoji: stats.emoji,
        ttl: 2.5,
        tag: 'boomerang',
        rotation: 0,
        damage: stats.damage,
        baseKb: stats.baseKb,
        kbScaling: stats.kbScaling,
        angleDeg: -28,
        gravityScale: 0,
        outboundTimer: stats.outboundSec,
        returning: false,
        hitTargetIds: new Set<string>(),
        isWeaponHit: true,
      });
      world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 1.35 });
      return true;
    }

    case 'lightning_rod': {
      const stats = STAGE_ITEM_STATS.lightning_rod;
      beginRangedWeaponUse(world, player, 'lightning_rod', 0.32, 8);
      const bounds = getWorldClampBounds(world);
      const strikeX = clamp(
        player.x + player.facing * stats.strikeOffsetX,
        bounds.left,
        bounds.right,
      );
      const id = `eng_lrod_${world.nextEngineEntitySeq++}`;
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'lightning_strike',
        projectileKind: 'lightning_strike',
        visualKind: 'lightning_bolt',
        shape: 'column',
        w: stats.columnWidth,
        h: stats.columnHeight,
        ownerPlayerId: player.id,
        x: strikeX,
        y: player.y - 260,
        vx: 0,
        vy: 0,
        radius: stats.columnWidth * 0.5,
        solid: false,
        static: true,
        bounciness: 0,
        color: stats.color,
        emoji: stats.emoji,
        ttl: stats.telegraphSec + 0.35,
        tag: 'lightning_rod',
        phase: 'telegraph',
        telegraphProgress: 0,
        telegraphSec: stats.telegraphSec,
        telegraphRemainingSec: stats.telegraphSec,
        activeTtlSec: 0.35,
        damage: stats.damage,
        baseKb: stats.baseKb,
        kbScaling: stats.kbScaling,
        angleDeg: -82,
        hitTargetIds: new Set<string>(),
        isWeaponHit: true,
      });
      world.events.push({ k: 'sfx', id: 'zap', x: strikeX, y: player.y, pitch: 1.35, vol: 0.52 });
      return true;
    }
  }
}
