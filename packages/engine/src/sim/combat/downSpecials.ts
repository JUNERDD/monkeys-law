import {
  ATTACK_KIT,
  DOWN_SPECIAL_COOLDOWN_SEC,
  DOWN_SPECIAL_DEPLOYMENTS,
  MAX_ZONES_PER_ROOM,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
  getFighterDef,
} from '@monkeys-law/shared';
import { triggerPveHeroMagic } from '../pve/magicSystem.js';
import {
  ENGINE_OWNER_MOD_ID,
  getWorldClampBounds,
  isPveSquadHero,
  type EngineProjectileKind,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import { executeChallengerDownSpecial } from './challengerSkills.js';
import {
  pushCoalescedShake,
  spawnEngineProjectile,
  specTotalTicks,
  type TickPhysicsEvents,
} from './combatTypes.js';
import { applyRadialSpecialBurst } from './radialBurst.js';

function removeOwnedProjectilesOfKind(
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

export function startPlayerDownSpecial(
  world: WorldState,
  player: PlayerState,
  mx: number,
  events: TickPhysicsEvents,
): boolean {
  if (player.downSpecialCooldown > 0) {
    return false;
  }

  if (Math.abs(mx) > 0.2) {
    player.facing = mx > 0 ? 1 : -1;
  }

  const def = getFighterDef(player.fighterId);
  player.downSpecialCooldown =
    DOWN_SPECIAL_COOLDOWN_SEC * player.mods.dashCooldownMult * player.pveCooldownMult;
  player.actionState = 'down_special';
  player.actionTick = 0;
  player.actionDurationTicks = specTotalTicks(ATTACK_KIT.downSpecial);
  player.attackDir = 'down';
  player.attackHitTargets.clear();
  player.canHitCancel = false;
  player.activeWeaponKind = null;

  const hitPlayerIds: string[] = [];
  const castY = player.y + (world.arena.beltPlane ? player.z : 0);
  emitCharacterVocalSfx(world, player, 'char_effort');

  switch (def.downSpecialKind) {
    case 'thorn_counter': {
      // Bramble: 16-tick Thorn Parry Stance — any hit triggers 115px 360° counter-slash
      world.events.push({ k: 'sfx', id: 'skill_cast', x: player.x, y: castY });
      player.counterStanceTicks = 16;
      player.actionDurationTicks = 18;
      world.events.push({
        k: 'fx',
        preset: 'ring',
        x: player.x,
        y: castY,
        color: def.secondaryColor,
        count: 1,
      });
      break;
    }

    case 'tesla_coil': {
      // Volt Bean: Static tesla_pylon (max 1/player, 6s TTL, 135px pulse every 1.2s)
      removeOwnedProjectilesOfKind(world, player.id, 'tesla_pylon');
      const id = `eng_tesla_${world.nextEngineEntitySeq++}`;
      const deployment = DOWN_SPECIAL_DEPLOYMENTS.tesla_coil;
      const teslaBounds = getWorldClampBounds(world);
      const px = clamp(
        player.x + player.facing * deployment.offsetX,
        teslaBounds.left,
        teslaBounds.right,
      );
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'tesla_pylon',
        projectileKind: 'tesla_pylon',
        visualKind: 'tesla_pylon',
        shape: 'circle',
        ownerPlayerId: player.id,
        x: px,
        y: player.y,
        vx: 0,
        vy: 0,
        radius: 22,
        solid: false,
        static: true,
        bounciness: 0,
        color: def.color,
        emoji: '⚡',
        ttl: 6.0,
        tag: deployment.tag,
        pulseTimer: 0.35,
        damage: 8,
        baseKb: 240,
        kbScaling: 220,
        angleDeg: -42,
        label: 'TESLA COIL',
        labelZh: '特斯拉线圈',
      });
      world.events.push(
        { k: 'sfx', id: deployment.sound, x: px, y: castY, pitch: deployment.pitch },
        { k: 'fx', preset: 'lightning', x: px, y: castY, color: def.secondaryColor, count: 4 },
      );
      break;
    }

    case 'iron_bulwark': {
      // Aubergoliath: 2.5s Super-Armor + 125px radial shockwave push damaging props & shields
      player.starArmorTimer = Math.max(player.starArmorTimer, 2.5);
      const roarRadius = 125;
      applyRadialSpecialBurst(world, player, events, hitPlayerIds, {
        radius: roarRadius,
        damage: 10,
        baseKb: 320,
        kbScaling: 320,
        dirY: -0.58,
        attackKind: 'iron_bulwark',
        shieldBreakMult: 1.6,
      });
      events.blastPulses.push({
        x: player.x,
        y: player.y,
        radius: roarRadius,
        damage: 22,
        kb: 340,
        attackerId: player.id,
        attackerTeam: player.team,
      });
      world.events.push(
        { k: 'sfx', id: 'knockback_heavy', x: player.x, y: castY },
        { k: 'fx', preset: 'shockwave', x: player.x, y: castY, color: def.color, count: 1 },
      );
      pushCoalescedShake(world, 0.28, 120);
      break;
    }

    case 'petal_decoy': {
      // Peachy: Instant invulnerable evasive hop leaving a floating petal_bomb entity
      const origX = player.x;
      const origY = player.y;
      player.invulnTicks = Math.max(player.invulnTicks, 8);
      player.actionDurationTicks = 12;
      player.grounded = false;
      player.standingPlatformId = null;
      const hopVel = clampVector2D(-player.facing * 360, -340, TERMINAL_SPEED);
      player.vx = hopVel.x;
      player.vy = hopVel.y;

      const id = `eng_petal_${world.nextEngineEntitySeq++}`;
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'petal_bomb',
        projectileKind: 'petal_bomb',
        visualKind: 'petal_bomb',
        shape: 'circle',
        ownerPlayerId: player.id,
        x: origX,
        y: origY,
        vx: 0,
        vy: 0,
        radius: 22,
        solid: false,
        static: true,
        bounciness: 0,
        color: def.secondaryColor,
        emoji: '🌸',
        ttl: 1.5,
        tag: 'petal_bomb',
        damage: 14,
        baseKb: 380,
        kbScaling: 360,
        blastRadius: 105,
        label: 'PETAL DECOY',
        labelZh: '花瓣幻影',
      });
      world.events.push(
        { k: 'sfx', id: 'whoosh', x: origX, y: castY, pitch: 1.4 },
        { k: 'fx', preset: 'petals', x: origX, y: castY, color: def.secondaryColor, count: 5 },
      );
      break;
    }

    case 'zest_turret': {
      // Zestlock: Rectangular acid_pool zone underfoot (220x48, sticky slow + 4% corrosion every 0.8s)
      for (let zi = world.zones.length - 1; zi >= 0; zi--) {
        const z = world.zones[zi];
        if (z && z.visualKind === 'acid_pool' && z.ownerPlayerId === player.id) {
          world.zones.splice(zi, 1);
        }
      }
      if (world.zones.length < MAX_ZONES_PER_ROOM) {
        const zId = `eng_acid_pool_${world.nextEngineEntitySeq++}`;
        world.zones.push({
          id: zId,
          ownerModId: ENGINE_OWNER_MOD_ID,
          ownerPlayerId: player.id,
          ownerTeam: player.team,
          x: player.x,
          y: player.y + player.radius * 0.5,
          radius: 110,
          effect: 'sticky',
          strength: 220,
          color: '#84CC16',
          ttl: 5.5,
          tag: 'acid_pool',
          visualKind: 'acid_pool',
          shape: 'rect',
          w: 220,
          h: 48,
          phase: 'active',
          damageTimer: 0.8,
          label: 'ACID POOL',
          labelZh: '炼金腐蚀池',
        });
      }
      world.events.push(
        { k: 'sfx', id: 'pop', x: player.x, y: castY, pitch: 0.85 },
        { k: 'fx', preset: 'splash', x: player.x, y: castY + 12, color: '#84CC16', count: 5 },
      );
      break;
    }

    case 'gilded_snare': {
      // Gilded: Floating vault_trap entity (6s TTL, radius 30 -> 12 dmg + 22 ticks hitstun freeze)
      removeOwnedProjectilesOfKind(world, player.id, 'vault_trap');
      const id = `eng_snare_${world.nextEngineEntitySeq++}`;
      const deployment = DOWN_SPECIAL_DEPLOYMENTS.gilded_snare;
      const snareBounds = getWorldClampBounds(world);
      const sx = clamp(
        player.x + player.facing * deployment.offsetX,
        snareBounds.left,
        snareBounds.right,
      );
      spawnEngineProjectile(world, {
        id,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'vault_trap',
        projectileKind: 'vault_trap',
        visualKind: 'vault_trap',
        shape: 'circle',
        ownerPlayerId: player.id,
        x: sx,
        y: player.y,
        vx: 0,
        vy: 0,
        radius: 30,
        solid: false,
        static: true,
        bounciness: 0,
        color: def.color,
        emoji: '⏳',
        ttl: 6.0,
        tag: deployment.tag,
        armedTimer: 0.2,
        damage: 12,
        baseKb: 140,
        kbScaling: 110,
        label: 'TIME SEAL',
        labelZh: '黄金时停印',
      });
      world.events.push(
        { k: 'sfx', id: deployment.sound, x: sx, y: castY, pitch: deployment.pitch },
        { k: 'fx', preset: 'stars', x: sx, y: castY, color: def.color, count: 4 },
      );
      break;
    }

    case 'sky_intercept':
    case 'sandbox_trap':
    case 'unblinking_stance':
    case 'lantern_barrier_seal':
      executeChallengerDownSpecial(world, player, def, events, hitPlayerIds);
      break;
  }

  if (world.pve && isPveSquadHero(player)) {
    triggerPveHeroMagic(world, player, 'down_special', events);
  }

  events.abilityEvents.push({
    playerId: player.id,
    x: player.x,
    y: player.y,
    aimX: player.aimX,
    aimY: player.aimY,
    hitPlayerIds,
  });
  return true;
}
