import {
  STAGE_ITEM_STATS,
  TERMINAL_SPEED,
  clampVector2D,
  getWeaponDef,
  normalize2D,
} from '@monkeys-law/shared';
import { tryUsePocketConsumable } from '../pve/mountsAndConsumables.js';
import {
  ENGINE_OWNER_MOD_ID,
  recomputePlayerModifiers,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { spawnEngineProjectile } from './combatTypes.js';
import { consumeOneHeldItemUse } from './weaponGrants.js';
import { triggerRangedHeldWeapon } from './weaponsRanged.js';

export function throwHeldItem(
  world: WorldState,
  player: PlayerState,
  mx: number,
  my: number,
): boolean {
  if (!player.heldItem || player.heldItemUses <= 0) {
    return tryUsePocketConsumable(world, player);
  }
  if (Math.abs(mx) > 0.2) {
    player.facing = mx > 0 ? 1 : -1;
  }

  const thrownKind = player.heldItem;
  const weapon = getWeaponDef(thrownKind);
  const hadSketch = player.heldSketchId !== null || player.heldSketchSpec !== null;
  const sketchDmgMult = player.heldSketchSpec?.damageMult ?? 1;
  player.heldItem = null;
  player.heldItemUses = 0;
  player.heldItemMaxUses = 0;
  player.heldSketchId = null;
  player.heldSketchSpec = null;
  player.activeWeaponKind = null;
  player.activeWeaponSketchId = null;
  player.activeWeaponSketchMeleeSpec = null;
  if (hadSketch) {
    recomputePlayerModifiers(world, player);
  }
  player.canHitCancel = false;
  player.actionState = 'item_use';
  player.actionTick = 0;
  player.actionDurationTicks = 6;
  player.attackDir = 'forward';
  player.attackHitTargets.clear();

  const aimNorm = normalize2D(
    Math.abs(mx) > 0.2 ? mx : player.facing,
    Math.abs(my) > 0.25 ? my : -0.18,
  );
  const id = `eng_throw_${world.nextEngineEntitySeq++}`;
  spawnEngineProjectile(world, {
    id,
    ownerModId: ENGINE_OWNER_MOD_ID,
    kind: 'thrown_weapon',
    projectileKind: 'thrown_weapon',
    visualKind: 'thrown_weapon',
    shape: 'circle',
    ownerPlayerId: player.id,
    x: player.x + player.facing * (player.radius + 14),
    y: player.y - 4,
    vx: aimNorm.x * weapon.throwSpeed,
    vy: aimNorm.y * weapon.throwSpeed,
    radius: 16,
    solid: false,
    bounciness: 0.35,
    color: weapon.color,
    emoji: weapon.emoji,
    ttl: 1.8,
    tag: thrownKind,
    rotation: 0,
    damage: Math.round(weapon.throwDamage * sketchDmgMult),
    baseKb: weapon.throwBaseKb,
    kbScaling: 320,
    angleDeg: -26,
    gravityScale: 0.65,
    isWeaponHit: true,
  });

  world.events.push(
    { k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 1.2 },
    {
      k: 'float',
      text: 'WEAPON THROW!',
      textZh: '投掷武器！',
      x: player.x,
      y: player.y - player.radius - 14,
      color: weapon.color,
    },
  );
  return true;
}

export function triggerHeldItem(
  world: WorldState,
  player: PlayerState,
  mx: number,
  my: number,
): boolean {
  const item = player.heldItem;
  if (!item || player.heldItemUses <= 0) {
    return false;
  }

  const weaponDef = getWeaponDef(item);

  // Explicit melee weapon dispatch (`hammer`, `katana`, `greatsword`) via `activeWeaponKind` + `meleeSpec`!
  if (weaponDef.meleeSpec) {
    if (Math.abs(mx) > 0.2) {
      player.facing = mx > 0 ? 1 : -1;
    }
    const spec = weaponDef.meleeSpec;
    const preConsumeSpeedMult = player.mods.speedMult;
    const sm = player.heldSketchSpec;
    player.activeWeaponKind = item;
    if (sm && sm.weaponKind === item) {
      player.activeWeaponSketchId = player.heldSketchId;
      player.activeWeaponSketchMeleeSpec = {
        ...spec,
        damage: Math.round(spec.damage * sm.damageMult),
        baseKb: Math.round(spec.baseKb * sm.kbMult),
        kbScaling: Math.round(spec.kbScaling * sm.kbMult),
        range: Math.round(spec.range * sm.rangeMult),
        radius: Math.round(spec.radius * sm.rangeMult),
      };
    } else {
      player.activeWeaponSketchId = null;
      player.activeWeaponSketchMeleeSpec = null;
    }
    consumeOneHeldItemUse(player, world);
    player.actionState = 'item_use';
    player.actionTick = 0;
    player.actionDurationTicks = spec.durationTicks;
    player.attackDir = 'forward';
    player.attackHitTargets.clear();
    player.canHitCancel = false;

    if (spec.dashVx) {
      const dashVel = clampVector2D(
        player.facing * spec.dashVx * preConsumeSpeedMult,
        Math.min(player.vy, -25),
        TERMINAL_SPEED,
      );
      player.vx = dashVel.x;
      player.vy = dashVel.y;
      player.dashTimer = 0.14;
    }

    if (item === 'katana') {
      world.events.push(
        { k: 'sfx', id: 'katana_slash', x: player.x, y: player.y },
        {
          k: 'fx',
          preset: 'slash',
          x: player.x + player.facing * 26,
          y: player.y,
          color: weaponDef.color,
          count: 3,
        },
      );
    } else if (item === 'greatsword') {
      world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 0.6 });
    } else {
      world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 0.75 });
    }
    return true;
  }

  switch (item) {
    case 'bomb': {
      if (Math.abs(mx) > 0.2) {
        player.facing = mx > 0 ? 1 : -1;
      }
      const stats = STAGE_ITEM_STATS.bomb;
      const sm = player.heldSketchSpec;
      const dmgMult = sm?.damageMult ?? 1;
      const kbMult = sm?.kbMult ?? 1;
      const projMult = sm?.projectileSpeedMult ?? 1;
      const blastMult = sm?.blastRadiusMult ?? 1;
      player.activeWeaponKind = null;
      player.activeWeaponSketchId = null;
      player.activeWeaponSketchMeleeSpec = null;
      consumeOneHeldItemUse(player, world);
      player.canHitCancel = false;
      player.actionState = 'item_use';
      player.actionTick = 0;
      player.actionDurationTicks = 7;
      player.attackDir = 'forward';
      player.attackHitTargets.clear();

      const aimNorm = normalize2D(
        Math.abs(mx) > 0.2 ? mx : player.facing,
        my < -0.3 ? my - 0.2 : -0.34,
      );
      const id = `eng_bomb_${world.nextEngineEntitySeq++}`;
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'thrown_bomb',
        projectileKind: 'thrown_bomb',
        ownerPlayerId: player.id,
        x: player.x + player.facing * (player.radius + 14),
        y: player.y - 6,
        vx: aimNorm.x * stats.throwSpeed * projMult,
        vy: aimNorm.y * stats.throwSpeed * projMult,
        radius: Math.round(15 * blastMult),
        solid: false,
        bounciness: 0.55,
        color: stats.color,
        emoji: stats.emoji,
        ttl: stats.fuseSec,
        tag: 'bomb',
        damage: Math.round(stats.damage * dmgMult),
        baseKb: Math.round(stats.baseKb * kbMult),
        kbScaling: Math.round(stats.kbScaling * kbMult),
        blastRadius: Math.round(stats.blastRadius * blastMult),
        gravityScale: 0.95,
        isWeaponHit: true,
      });
      world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 1.1 });
      return true;
    }

    case 'spring_mine': {
      if (Math.abs(mx) > 0.2) {
        player.facing = mx > 0 ? 1 : -1;
      }
      const stats = STAGE_ITEM_STATS.spring_mine;
      const sm = player.heldSketchSpec;
      const dmgMult = sm?.damageMult ?? 1;
      const kbMult = sm?.kbMult ?? 1;
      player.activeWeaponKind = null;
      player.activeWeaponSketchId = null;
      player.activeWeaponSketchMeleeSpec = null;
      consumeOneHeldItemUse(player, world);
      player.canHitCancel = false;
      player.actionState = 'item_use';
      player.actionTick = 0;
      player.actionDurationTicks = 7;
      player.attackDir = 'down';
      player.attackHitTargets.clear();

      const id = `eng_mine_${world.nextEngineEntitySeq++}`;
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'spring_mine',
        projectileKind: 'spring_mine_trap',
        ownerPlayerId: player.id,
        x: player.x,
        y: player.y + player.radius * 0.4,
        vx: 0,
        vy: 60,
        radius: 16,
        solid: false,
        bounciness: 0.2,
        color: stats.color,
        emoji: stats.emoji,
        ttl: stats.mineTtlSec,
        tag: 'spring_mine',
        damage: Math.round(stats.damage * dmgMult),
        baseKb: Math.round(stats.baseKb * kbMult),
        kbScaling: Math.round(stats.kbScaling * kbMult),
        angleDeg: -86,
        gravityScale: 0.85,
        armedTimer: stats.armedDelaySec,
        isWeaponHit: true,
      });
      world.events.push({ k: 'sfx', id: 'pop', x: player.x, y: player.y, pitch: 0.9 });
      return true;
    }

    case 'slime_blaster':
    case 'railgun':
    case 'frost_staff':
    case 'boomerang':
    case 'lightning_rod':
      if (player.itemFireCooldown > 0) {
        // Reject cleanly before mutating player.facing so buffered shots stay intact mid-jab
        return false;
      }
      if (Math.abs(mx) > 0.2) {
        player.facing = mx > 0 ? 1 : -1;
      }
      return triggerRangedHeldWeapon(world, player, item);

    default:
      player.heldItem = null;
      player.heldItemUses = 0;
      player.heldItemMaxUses = 0;
      player.heldSketchId = null;
      player.heldSketchSpec = null;
      player.activeWeaponKind = null;
      player.activeWeaponSketchId = null;
      player.activeWeaponSketchMeleeSpec = null;
      return false;
  }
}
