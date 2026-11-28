import {
  DAMAGE_PCT_MIN,
  DT,
  HITSTOP_ULTIMATE_MS,
  MAX_ZONES_PER_ROOM,
  ULTIMATE_CHARGE_MAX,
  ULTIMATE_STARTUP_INVULN_TICKS,
  clamp,
  getFighterDef,
} from '@monkeys-law/shared';
import {
  ENGINE_OWNER_MOD_ID,
  getWorldClampBounds,
  isPveSquadHero,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import { startChallengerUltimate } from './challengerUltimates.js';
import {
  pushCoalescedShake,
  spawnEngineProjectile,
  type TickPhysicsEvents,
} from './combatTypes.js';

export function startPlayerUltimate(
  world: WorldState,
  player: PlayerState,
  mx: number,
  events: TickPhysicsEvents,
): boolean {
  if (player.ultimateCharge < ULTIMATE_CHARGE_MAX - 1e-6 || player.ultimateActiveTicks > 0) {
    return false;
  }

  if (Math.abs(mx) > 0.2) {
    player.facing = mx > 0 ? 1 : -1;
  }

  const def = getFighterDef(player.fighterId);
  player.ultimateCharge = 0;
  player.actionState = 'ultimate';
  player.actionTick = 0;
  player.ultimateBurstPhase = 0;
  player.invulnTicks = Math.max(player.invulnTicks, ULTIMATE_STARTUP_INVULN_TICKS);
  player.attackDir = 'forward';
  player.attackHitTargets.clear();
  player.canHitCancel = false;
  player.activeWeaponKind = null;
  player.counterStanceTicks = 0;

  switch (def.ultimateKind) {
    case 'crimson_flurry':
      player.actionDurationTicks = 30;
      player.ultimateActiveTicks = 30;
      player.vx = 0;
      player.vy = 0;
      break;

    case 'thunder_overdrive':
      player.actionDurationTicks = 28;
      player.ultimateActiveTicks = 28;
      player.starArmorTimer = Math.max(player.starArmorTimer, 4.0);
      break;

    case 'colossus_meteor':
      player.actionDurationTicks = 34;
      player.ultimateActiveTicks = 34;
      player.invulnTicks = Math.max(player.invulnTicks, 20);
      player.grounded = false;
      player.standingPlatformId = null;
      player.vy = -520;
      break;

    case 'blossom_tempest': {
      player.actionDurationTicks = 28;
      player.ultimateActiveTicks = 28;
      const healMult = world.pve && isPveSquadHero(player) ? world.pve.relicBonuses.healingMult : 1;
      const healAmt = Math.round(18 * healMult);
      player.damagePct = Math.max(DAMAGE_PCT_MIN, player.damagePct - healAmt);
      world.events.push(
        { k: 'fx', preset: 'hearts', x: player.x, y: player.y, color: '#FB7185', count: 5 },
        {
          k: 'fx',
          preset: 'petals',
          x: player.x,
          y: player.y,
          color: def.secondaryColor,
          count: 6,
        },
        {
          k: 'float',
          text: `-${healAmt}% HEAL!`,
          textZh: `-${healAmt}% 回复！`,
          x: player.x,
          y: player.y - player.radius - 16,
          color: '#FB7185',
        },
      );
      for (let zi = world.zones.length - 1; zi >= 0; zi--) {
        const z = world.zones[zi];
        if (z && z.visualKind === 'blossom_vortex' && z.ownerPlayerId === player.id) {
          world.zones.splice(zi, 1);
        }
      }
      if (world.zones.length < MAX_ZONES_PER_ROOM) {
        world.zones.push({
          id: `eng_ult_blossom_${world.nextEngineEntitySeq++}`,
          ownerModId: ENGINE_OWNER_MOD_ID,
          ownerPlayerId: player.id,
          ownerTeam: player.team,
          x: player.x,
          y: player.y,
          radius: 230,
          effect: 'gravity',
          strength: 260,
          color: def.secondaryColor,
          ttl: 2.6,
          tag: 'blossom_vortex',
          visualKind: 'blossom_vortex',
          shape: 'circle',
          phase: 'active',
          damageTimer: 0.55,
          hitPulseCount: 0,
          label: 'BLOSSOM TYPHOON',
          labelZh: '繁花风暴',
        });
      }
      break;
    }

    case 'citrus_barrage':
      player.actionDurationTicks = 26;
      player.ultimateActiveTicks = 26;
      break;

    case 'sovereign_beam': {
      player.actionDurationTicks = 28;
      player.ultimateActiveTicks = 28;
      const telegraphSec = 10 * DT;
      const beamBounds = getWorldClampBounds(world);
      const beamCenterX = clamp(
        player.x + player.facing * (460 + player.radius * 0.5),
        beamBounds.left,
        beamBounds.right,
      );
      spawnEngineProjectile(world, {
        id: `eng_ult_solar_${world.nextEngineEntitySeq++}`,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'solar_beam',
        projectileKind: 'solar_beam',
        visualKind: 'solar_beam',
        shape: 'beam',
        w: 920,
        h: 74,
        ownerPlayerId: player.id,
        x: beamCenterX,
        y: player.y,
        vx: 0,
        vy: 0,
        radius: 37,
        solid: false,
        static: true,
        bounciness: 0,
        color: def.color,
        emoji: '👑',
        ttl: telegraphSec + 0.55,
        tag: 'solar_beam',
        phase: 'telegraph',
        telegraphProgress: 0,
        telegraphSec,
        telegraphRemainingSec: telegraphSec,
        activeTtlSec: 0.55,
        dirX: player.facing,
        dirY: 0,
        damage: 30,
        baseKb: 640,
        kbScaling: 560,
        angleDeg: -22,
        hitTargetIds: new Set<string>(),
        isUltimateHit: true,
        label: 'SOVEREIGN CANNON',
        labelZh: '君王圣光炮',
      });
      break;
    }

    case 'valkyrie_mach_bridge':
    case 'audit_proof_overload':
    case 'verdict_of_open_eyes':
    case 'grand_ledger_rewrite':
      startChallengerUltimate(world, player, def);
      break;
  }

  world.events.push(
    { k: 'sfx', id: 'ultimate_burst', x: player.x, y: player.y },
    { k: 'voice', id: 'announce_ultimate' },
    { k: 'fx', preset: 'ultimate_aura', x: player.x, y: player.y, color: def.color, count: 7 },
    { k: 'hitstop', ms: HITSTOP_ULTIMATE_MS },
  );
  emitCharacterVocalSfx(world, player, 'char_effort', { pitchScale: 0.96, volScale: 1.0 });
  pushCoalescedShake(world, 0.5, 220);

  events.abilityEvents.push({
    playerId: player.id,
    x: player.x,
    y: player.y,
    aimX: player.aimX,
    aimY: player.aimY,
    hitPlayerIds: [],
  });
  return true;
}
