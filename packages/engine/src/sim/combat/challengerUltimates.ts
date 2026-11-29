import {
  DAMAGE_PCT_MIN,
  DT,
  HITSTOP_ULTIMATE_MS,
  clamp,
  type FighterDef,
} from '@monkeys-law/shared';
import { BELT_AOE_Z_TOLERANCE, isWithinZLane } from '../pve/beltScroll.js';
import {
  ENGINE_OWNER_MOD_ID,
  areHostileCombatants,
  getWorldClampBounds,
  isPveSquadHero,
  type PlayerState,
  type WorldState,
} from '../world.js';
import {
  pushCoalescedShake,
  spawnEngineProjectile,
  type TickPhysicsEvents,
} from './combatTypes.js';
import { applyCombatHit } from './hitResolution.js';

/**
 * Initializes Challenger fighter Ultimates (`valkyrie_mach_bridge`, `audit_proof_overload`,
 * `verdict_of_open_eyes`, `grand_ledger_rewrite`). Returns `true` if handled.
 */
export function startChallengerUltimate(
  world: WorldState,
  player: PlayerState,
  def: FighterDef,
): boolean {
  switch (def.ultimateKind) {
    case 'valkyrie_mach_bridge':
      player.actionDurationTicks = 28;
      player.ultimateActiveTicks = 28;
      player.invulnTicks = Math.max(player.invulnTicks, 18);
      player.vy = Math.min(player.vy, -180);
      return true;

    case 'audit_proof_overload':
      player.actionDurationTicks = 28;
      player.ultimateActiveTicks = 28;
      player.starArmorTimer = Math.max(player.starArmorTimer, 3.0);
      return true;

    case 'verdict_of_open_eyes': {
      player.actionDurationTicks = 30;
      player.ultimateActiveTicks = 30;
      const telegraphSec = 9 * DT;
      const bounds = getWorldClampBounds(world);
      const beamX = clamp(
        player.x + player.facing * (440 + player.radius * 0.5),
        bounds.left,
        bounds.right,
      );
      spawnEngineProjectile(world, {
        id: `eng_ult_verdict_${world.nextEngineEntitySeq++}`,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'solar_beam',
        projectileKind: 'solar_beam',
        visualKind: 'solar_beam',
        shape: 'beam',
        w: 880,
        h: 72,
        ownerPlayerId: player.id,
        x: beamX,
        y: player.y,
        vx: 0,
        vy: 0,
        radius: 36,
        solid: false,
        static: true,
        bounciness: 0,
        color: def.secondaryColor,
        emoji: '⚖️',
        ttl: telegraphSec + 0.5,
        tag: 'verdict_of_open_eyes',
        phase: 'telegraph',
        telegraphProgress: 0,
        telegraphSec,
        telegraphRemainingSec: telegraphSec,
        activeTtlSec: 0.5,
        dirX: player.facing,
        dirY: 0,
        damage: 29,
        baseKb: 620,
        kbScaling: 540,
        angleDeg: -24,
        hitTargetIds: new Set<string>(),
        shieldBreakMult: 2.2,
        isUltimateHit: true,
        label: 'OPEN-EYE VERDICT',
        labelZh: '睁目终裁一剑',
      });
      return true;
    }

    case 'grand_ledger_rewrite': {
      player.actionDurationTicks = 28;
      player.ultimateActiveTicks = 28;
      const healMult = world.pve && isPveSquadHero(player) ? world.pve.relicBonuses.healingMult : 1;
      const healAmt = Math.round(12 * healMult);
      player.damagePct = Math.max(DAMAGE_PCT_MIN, player.damagePct - healAmt);
      world.events.push({
        k: 'fx',
        preset: 'chalk_dust',
        x: player.x,
        y: player.y,
        color: def.secondaryColor,
        count: 8,
      });
      return true;
    }

    default:
      return false;
  }
}

/**
 * Advances multi-tick Challenger Ultimates during `actionState === 'ultimate'`.
 * Returns `true` if handled.
 */
export function stepChallengerUltimate(
  world: WorldState,
  player: PlayerState,
  def: FighterDef,
  events: TickPhysicsEvents,
): boolean {
  const t = player.actionTick;
  const bz = world.arena.blastZone;

  switch (def.ultimateKind) {
    case 'valkyrie_mach_bridge': {
      // 3 high-speed sky-bridge lance sweeps across the arena
      const passTicks = [6, 13, 21] as const;
      const passIdx = passTicks.indexOf(t as 6 | 13 | 21);
      if (passIdx !== -1) {
        const isFinisher = passIdx === 2;
        const stepDir = passIdx === 1 ? -player.facing : player.facing;
        player.x = clamp(player.x + stepDir * 150, bz.left + 80, bz.right - 80);
        player.vx = stepDir * 480;
        player.vy = -80;
        world.events.push(
          { k: 'sfx', id: 'dash_whoosh', x: player.x, y: player.y, pitch: 1.1 + passIdx * 0.15 },
          {
            k: 'fx',
            preset: 'slash',
            x: player.x,
            y: player.y,
            color: def.secondaryColor,
            count: 6,
          },
        );
        const targets = world.players.slice();
        for (let j = 0; j < targets.length; j++) {
          const other = targets[j];
          if (
            !other ||
            other.id === player.id ||
            other.lifecycle !== 'ALIVE' ||
            !areHostileCombatants(player, other) ||
            !isWithinZLane(world, player.z, other.z, BELT_AOE_Z_TOLERANCE)
          ) {
            continue;
          }
          if (Math.hypot(other.x - player.x, other.y - player.y) <= 135 + other.radius) {
            applyCombatHit(world, events, {
              attacker: player,
              victim: other,
              damage: isFinisher ? 16 : 9,
              baseKb: isFinisher ? 600 : 180,
              kbScaling: isFinisher ? 520 : 120,
              dirX: stepDir * 0.8,
              dirY: -0.6,
              attackKind: 'valkyrie_mach_bridge',
              isUltimateHit: isFinisher,
            });
          }
        }
      }
      return true;
    }

    case 'audit_proof_overload': {
      // 3 sequential cyan 20-Tick Audit columns sweeping across targets
      const schedule: ReadonlyArray<{ tick: number; offsetX: number }> = [
        { tick: 5, offsetX: player.facing * 120 },
        { tick: 10, offsetX: player.facing * 260 },
        { tick: 15, offsetX: -player.facing * 140 },
      ];
      for (const entry of schedule) {
        if (t === entry.tick) {
          const colX = clamp(player.x + entry.offsetX, bz.left + 80, bz.right - 80);
          spawnEngineProjectile(world, {
            id: `eng_ult_audit_${world.nextEngineEntitySeq++}`,
            ownerModId: ENGINE_OWNER_MOD_ID,
            kind: 'lightning_strike',
            projectileKind: 'lightning_strike',
            visualKind: 'lightning_bolt',
            shape: 'column',
            w: 78,
            h: 900,
            ownerPlayerId: player.id,
            x: colX,
            y: player.y - 240,
            vx: 0,
            vy: 0,
            radius: 39,
            solid: false,
            static: true,
            bounciness: 0,
            color: def.secondaryColor,
            emoji: '⚡',
            ttl: 0.85,
            tag: 'audit_proof_overload',
            phase: 'telegraph',
            telegraphProgress: 0,
            telegraphSec: 0.35,
            telegraphRemainingSec: 0.35,
            activeTtlSec: 0.4,
            damage: 21,
            baseKb: 500,
            kbScaling: 460,
            angleDeg: -78,
            hitTargetIds: new Set<string>(),
            isUltimateHit: true,
            label: '20-TICK AUDIT',
            labelZh: '廿帧铁证过载',
          });
          world.events.push({ k: 'sfx', id: 'zap', x: colX, y: player.y, pitch: 1.4, vol: 0.28 });
        }
      }
      return true;
    }

    case 'grand_ledger_rewrite': {
      // Radial Spirit-Ink burst at tick 10 hitting all surrounding foes + launching 4 ink bolts
      if (t === 10) {
        const burstRadius = 235;
        const targets = world.players.slice();
        for (let j = 0; j < targets.length; j++) {
          const other = targets[j];
          if (
            !other ||
            other.id === player.id ||
            other.lifecycle !== 'ALIVE' ||
            !areHostileCombatants(player, other) ||
            !isWithinZLane(world, player.z, other.z, BELT_AOE_Z_TOLERANCE)
          ) {
            continue;
          }
          const dx = other.x - player.x;
          const dy = other.y - player.y;
          const d = Math.hypot(dx, dy);
          if (d <= burstRadius + other.radius) {
            applyCombatHit(world, events, {
              attacker: player,
              victim: other,
              damage: 26,
              baseKb: 580,
              kbScaling: 500,
              dirX: d > 1e-4 ? dx / d : player.facing,
              dirY: -0.68,
              attackKind: 'grand_ledger_rewrite',
              isUltimateHit: true,
            });
          }
        }
        const boltVxs = [-540, -260, 260, 540] as const;
        for (const bvx of boltVxs) {
          spawnEngineProjectile(world, {
            id: `eng_ult_ledger_${world.nextEngineEntitySeq++}`,
            ownerModId: ENGINE_OWNER_MOD_ID,
            kind: 'magic_bolt',
            projectileKind: 'magic_bolt',
            ownerPlayerId: player.id,
            x: player.x + (bvx >= 0 ? 18 : -18),
            y: player.y - 10,
            vx: bvx,
            vy: -240,
            radius: 16,
            solid: false,
            bounciness: 0.4,
            color: def.color,
            emoji: '🖌️',
            ttl: 1.6,
            tag: 'grand_ledger_rewrite',
            damage: 14,
            baseKb: 380,
            kbScaling: 360,
            angleDeg: -35,
            gravityScale: 0.65,
            isUltimateHit: true,
          });
        }
        world.events.push(
          { k: 'sfx', id: 'chalk_peel', x: player.x, y: player.y, pitch: 0.9 },
          {
            k: 'fx',
            preset: 'shockwave',
            x: player.x,
            y: player.y,
            color: def.secondaryColor,
            count: 2,
          },
          { k: 'hitstop', ms: HITSTOP_ULTIMATE_MS },
        );
        pushCoalescedShake(world, 0.56, 200);
      }
      return true;
    }

    case 'verdict_of_open_eyes':
      return true;

    default:
      return false;
  }
}
