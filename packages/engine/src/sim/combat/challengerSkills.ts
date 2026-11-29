import {
  DOWN_SPECIAL_DEPLOYMENTS,
  MAX_ZONES_PER_ROOM,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
  type FighterDef,
} from '@monkeys-law/shared';
import {
  ENGINE_OWNER_MOD_ID,
  findPlayer,
  getWorldClampBounds,
  isOwnerHostileToVictim,
  type EngineProjectileKind,
  type PlayerState,
  type WorldState,
} from '../world.js';
import {
  isReflectableProjectileEntity,
  pushCoalescedShake,
  reflectProjectileEntity,
  spawnEngineProjectile,
  type TickPhysicsEvents,
} from './combatTypes.js';
import { applyRadialSpecialBurst } from './radialBurst.js';

function removeOwnedProjectiles(
  world: WorldState,
  ownerPlayerId: string,
  kind: EngineProjectileKind,
): void {
  for (let ei = world.entities.length - 1; ei >= 0; ei--) {
    const existing = world.entities[ei];
    if (existing && existing.projectileKind === kind && existing.ownerPlayerId === ownerPlayerId) {
      world.entities.splice(ei, 1);
    }
  }
}

function reflectNearbyProjectiles(world: WorldState, player: PlayerState, radius: number): boolean {
  let reflectedAny = false;
  for (let ei = 0; ei < world.entities.length; ei++) {
    const ent = world.entities[ei];
    if (!ent || !isReflectableProjectileEntity(ent) || ent.ownerPlayerId === player.id) {
      continue;
    }
    const projOwner = ent.ownerPlayerId ? (findPlayer(world, ent.ownerPlayerId) ?? null) : null;
    if (!isOwnerHostileToVictim(projOwner, ent.ownerTeam, player)) {
      continue;
    }
    if (Math.hypot(ent.x - player.x, ent.y - player.y) <= radius + ent.radius) {
      reflectProjectileEntity(ent, player, 1.35, 0.7, 1.4);
      reflectedAny = true;
    }
  }
  return reflectedAny;
}

/**
 * Executes neutral/side Signature Specials for the 4 Challenger fighters.
 * Returns `true` if handled.
 */
export function executeChallengerSpecial(
  world: WorldState,
  player: PlayerState,
  def: FighterDef,
  events: TickPhysicsEvents,
  hitPlayerIds: string[],
): boolean {
  switch (def.specialKind) {
    case 'gale_lance_thrust': {
      // Aeris: High-velocity aerial/ground lance lunge + active thrust hitbox
      const lungeSpeed = 700 * player.mods.dashPowerMult;
      const clampedVel = clampVector2D(
        player.facing * lungeSpeed,
        player.grounded ? -65 : Math.min(player.vy * 0.4, -30),
        TERMINAL_SPEED,
      );
      player.vx = clampedVel.x;
      player.vy = clampedVel.y;
      player.dashTimer = 0.24;
      world.events.push(
        { k: 'sfx', id: 'dash_whoosh', x: player.x, y: player.y, pitch: 1.25 },
        {
          k: 'fx',
          preset: 'slash',
          x: player.x + player.facing * 26,
          y: player.y,
          color: def.secondaryColor,
          count: 5,
        },
      );
      return true;
    }

    case 'syntax_dart': {
      // Patch-09: Rapid cyan syntax dart projectile
      spawnEngineProjectile(world, {
        id: `eng_syntax_${world.nextEngineEntitySeq++}`,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'volt_bolt',
        projectileKind: 'volt_bolt',
        ownerPlayerId: player.id,
        x: player.x + player.facing * (player.radius + 16),
        y: player.y - 2,
        vx: player.facing * 780,
        vy: 0,
        radius: 12,
        solid: false,
        bounciness: 0,
        color: def.secondaryColor,
        emoji: '⚡',
        ttl: 1.25,
        tag: 'syntax_dart',
        damage: 11,
        baseKb: 220,
        kbScaling: 280,
        angleDeg: -24,
        gravityScale: 0,
      });
      world.events.push(
        { k: 'sfx', id: 'zap', x: player.x, y: player.y, pitch: 1.3 },
        {
          k: 'fx',
          preset: 'lightning',
          x: player.x + player.facing * 22,
          y: player.y,
          color: def.secondaryColor,
          count: 4,
        },
      );
      return true;
    }

    case 'sever_decree': {
      // Solenne: Disciplined forward iaijutsu cleave with high shield-break hitbox
      const stepVel = clampVector2D(
        player.facing * 520 * player.mods.dashPowerMult,
        Math.min(player.vy, 0),
        TERMINAL_SPEED,
      );
      player.vx = stepVel.x;
      player.vy = stepVel.y;
      player.dashTimer = 0.16;
      player.actionDurationTicks = 16;
      world.events.push(
        { k: 'sfx', id: 'katana_slash', x: player.x, y: player.y, pitch: 0.95 },
        {
          k: 'fx',
          preset: 'slash',
          x: player.x + player.facing * 28,
          y: player.y,
          color: def.secondaryColor,
          count: 5,
        },
      );
      return true;
    }

    case 'calligraphy_lash': {
      // Vespera: Ink-brush sweep + mid-range spirit ink arc projectile
      spawnEngineProjectile(world, {
        id: `eng_ink_lash_${world.nextEngineEntitySeq++}`,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'magic_bolt',
        projectileKind: 'magic_bolt',
        ownerPlayerId: player.id,
        x: player.x + player.facing * (player.radius + 16),
        y: player.y - 4,
        vx: player.facing * 560,
        vy: -25,
        radius: 15,
        solid: false,
        bounciness: 0,
        color: def.color,
        emoji: '🖌️',
        ttl: 0.95,
        tag: 'calligraphy_lash',
        damage: 11,
        baseKb: 250,
        kbScaling: 310,
        angleDeg: -30,
        gravityScale: 0.08,
      });
      world.events.push(
        { k: 'sfx', id: 'chalk_draw', x: player.x, y: player.y, pitch: 1.15 },
        {
          k: 'fx',
          preset: 'chalk_dust',
          x: player.x + player.facing * 24,
          y: player.y,
          color: def.secondaryColor,
          count: 5,
        },
      );
      void events;
      void hitPlayerIds;
      return true;
    }

    default:
      return false;
  }
}

/**
 * Executes tactical Down-Specials for the 4 Challenger fighters.
 * Returns `true` if handled.
 */
export function executeChallengerDownSpecial(
  world: WorldState,
  player: PlayerState,
  def: FighterDef,
  events: TickPhysicsEvents,
  hitPlayerIds: string[],
): boolean {
  const castY = player.y + (world.arena.beltPlane ? player.z : 0);
  switch (def.downSpecialKind) {
    case 'sky_intercept': {
      // Aeris: 135px upward gale intercept burst + projectile deflection
      const radius = 135;
      const reflectedAny = reflectNearbyProjectiles(world, player, radius);
      applyRadialSpecialBurst(world, player, events, hitPlayerIds, {
        radius,
        damage: 11,
        baseKb: 310,
        kbScaling: 340,
        dirY: -0.82,
        attackKind: 'sky_intercept',
      });
      world.events.push(
        { k: 'sfx', id: 'whoosh', x: player.x, y: castY, pitch: reflectedAny ? 1.45 : 1.25 },
        { k: 'fx', preset: 'ring', x: player.x, y: castY, color: def.secondaryColor, count: 2 },
      );
      return true;
    }

    case 'sandbox_trap': {
      // Patch-09: Deploys a static 20-Tick Sandbox Trap (reuses vault_trap freeze logic)
      removeOwnedProjectiles(world, player.id, 'vault_trap');
      const bounds = getWorldClampBounds(world);
      const deployment = DOWN_SPECIAL_DEPLOYMENTS.sandbox_trap;
      const tx = clamp(player.x + player.facing * deployment.offsetX, bounds.left, bounds.right);
      spawnEngineProjectile(world, {
        id: `eng_sandbox_${world.nextEngineEntitySeq++}`,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'vault_trap',
        projectileKind: 'vault_trap',
        visualKind: 'vault_trap',
        shape: 'circle',
        ownerPlayerId: player.id,
        x: tx,
        y: player.y,
        vx: 0,
        vy: 0,
        radius: 30,
        solid: false,
        static: true,
        bounciness: 0,
        color: def.secondaryColor,
        emoji: '⏳',
        ttl: 6.0,
        tag: deployment.tag,
        armedTimer: 0.2,
        damage: 12,
        baseKb: 150,
        kbScaling: 120,
        label: '20-TICK SANDBOX',
        labelZh: '廿帧沙盒框',
      });
      world.events.push(
        { k: 'sfx', id: deployment.sound, x: tx, y: castY, pitch: deployment.pitch },
        { k: 'fx', preset: 'ring', x: tx, y: castY, color: def.secondaryColor, count: 3 },
      );
      return true;
    }

    case 'unblinking_stance': {
      // Solenne: 18-tick disciplined sword counter stance
      player.counterStanceTicks = 18;
      player.actionDurationTicks = 20;
      world.events.push(
        { k: 'sfx', id: 'parry_clang', x: player.x, y: castY, pitch: 1.15 },
        { k: 'fx', preset: 'ring', x: player.x, y: castY, color: def.secondaryColor, count: 1 },
      );
      return true;
    }

    case 'lantern_barrier_seal': {
      // Vespera: Reflects nearby projectiles & inscribes a slowing lantern ink zone
      const reflectedAny = reflectNearbyProjectiles(world, player, 96 + player.radius);
      for (let zi = world.zones.length - 1; zi >= 0; zi--) {
        const z = world.zones[zi];
        if (z && z.tag === 'lantern_barrier_seal' && z.ownerPlayerId === player.id) {
          world.zones.splice(zi, 1);
        }
      }
      if (world.zones.length < MAX_ZONES_PER_ROOM) {
        world.zones.push({
          id: `eng_ink_seal_${world.nextEngineEntitySeq++}`,
          ownerModId: ENGINE_OWNER_MOD_ID,
          ownerPlayerId: player.id,
          ownerTeam: player.team,
          x: player.x,
          y: player.y + player.radius * 0.45,
          radius: 105,
          effect: 'sticky',
          strength: 200,
          color: def.color,
          ttl: 5.0,
          tag: 'lantern_barrier_seal',
          visualKind: 'acid_pool',
          shape: 'rect',
          w: 210,
          h: 46,
          phase: 'active',
          damageTimer: 0.9,
          label: 'LANTERN SEAL',
          labelZh: '星灯墨阵',
        });
      }
      world.events.push(
        { k: 'sfx', id: 'chalk_peel', x: player.x, y: castY, pitch: reflectedAny ? 1.3 : 1.05 },
        {
          k: 'fx',
          preset: 'chalk_dust',
          x: player.x,
          y: castY,
          color: def.secondaryColor,
          count: 6,
        },
      );
      pushCoalescedShake(world, 0.2, 95);
      return true;
    }

    default:
      return false;
  }
}
