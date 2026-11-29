import { HITSTOP_ULTIMATE_MS, clamp, getFighterDef } from '@monkeys-law/shared';
import { BELT_AOE_Z_TOLERANCE, isWithinZLane } from '../pve/beltScroll.js';
import {
  ENGINE_OWNER_MOD_ID,
  areHostileCombatants,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { stepChallengerUltimate } from './challengerUltimates.js';
import {
  pushCoalescedShake,
  spawnEngineProjectile,
  type TickPhysicsEvents,
} from './combatTypes.js';
import { applyCombatHit } from './hitResolution.js';

/**
 * Advances multi-stage active fighter Ultimate sequences each tick while `actionState === 'ultimate'`.
 */
export function stepPlayerUltimate(
  world: WorldState,
  player: PlayerState,
  events: TickPhysicsEvents,
): void {
  if (player.actionState !== 'ultimate' || player.ultimateActiveTicks <= 0) {
    return;
  }

  const def = getFighterDef(player.fighterId);
  const t = player.actionTick;

  switch (def.ultimateKind) {
    case 'crimson_flurry': {
      // Hold fighter steady between teleport slashes
      player.vx = 0;
      player.vy = 0;
      const slashTicks = [6, 12, 18, 24] as const;
      const hitNumber = slashTicks.indexOf(t as 6 | 12 | 18 | 24);
      if (hitNumber !== -1) {
        const isFinisher = hitNumber === 3;
        // Lock onto nearest alive enemy within 440px, else surge forward 100px
        let target: PlayerState | null = null;
        let bestDist = 440;
        for (let j = 0; j < world.players.length; j++) {
          const other = world.players[j];
          if (
            !other ||
            other.id === player.id ||
            other.lifecycle !== 'ALIVE' ||
            !areHostileCombatants(player, other) ||
            !isWithinZLane(world, player.z, other.z, BELT_AOE_Z_TOLERANCE)
          ) {
            continue;
          }
          const d = Math.hypot(other.x - player.x, other.y - player.y);
          if (d <= bestDist) {
            bestDist = d;
            target = other;
          }
        }
        const bz = world.arena.blastZone;
        if (target) {
          const sideSign = hitNumber % 2 === 0 ? -1 : 1;
          player.x = clamp(
            target.x + sideSign * (target.radius + player.radius + 8),
            bz.left + 80,
            bz.right - 80,
          );
          player.y = clamp(target.y, bz.top + 80, bz.bottom - 80);
          if (world.arena.beltPlane) {
            player.z = target.z;
          }
          player.facing = target.x >= player.x ? 1 : -1;
        } else {
          player.x = clamp(player.x + player.facing * 100, bz.left + 80, bz.right - 80);
        }

        world.events.push(
          { k: 'sfx', id: 'katana_slash', x: player.x, y: player.y, pitch: 0.9 + hitNumber * 0.14 },
          { k: 'fx', preset: 'slash', x: player.x, y: player.y, color: def.color, count: 5 },
          {
            k: 'fx',
            preset: 'ultimate_aura',
            x: player.x,
            y: player.y,
            color: '#F4C430',
            count: 4,
          },
        );

        const strikeRadius = 96;
        const slashTargets = world.players.slice();
        for (let j = 0; j < slashTargets.length; j++) {
          const other = slashTargets[j];
          if (
            !other ||
            other.id === player.id ||
            other.lifecycle !== 'ALIVE' ||
            !areHostileCombatants(player, other) ||
            !isWithinZLane(world, player.z, other.z, BELT_AOE_Z_TOLERANCE)
          ) {
            continue;
          }
          if (Math.hypot(other.x - player.x, other.y - player.y) <= strikeRadius + other.radius) {
            const rad = ((isFinisher ? -36 : -22) * Math.PI) / 180;
            applyCombatHit(world, events, {
              attacker: player,
              victim: other,
              damage: isFinisher ? 14 : 7,
              baseKb: isFinisher ? 620 : 120,
              kbScaling: isFinisher ? 520 : 80,
              dirX: player.facing * Math.cos(rad),
              dirY: Math.sin(rad),
              attackKind: 'crimson_flurry',
              isUltimateHit: isFinisher,
            });
          }
        }
      }
      break;
    }

    case 'thunder_overdrive': {
      // 4 sequential telegraphed vertical lightning columns fanning outward on both sides
      const schedule: ReadonlyArray<{ tick: number; offsetX: number }> = [
        { tick: 4, offsetX: -130 },
        { tick: 7, offsetX: 130 },
        { tick: 11, offsetX: -260 },
        { tick: 14, offsetX: 260 },
      ];
      for (const entry of schedule) {
        if (t === entry.tick) {
          const colX = clamp(
            player.x + entry.offsetX,
            world.arena.blastZone.left + 80,
            world.arena.blastZone.right - 80,
          );
          spawnEngineProjectile(world, {
            id: `eng_ult_volt_${world.nextEngineEntitySeq++}`,
            ownerModId: ENGINE_OWNER_MOD_ID,
            kind: 'lightning_strike',
            projectileKind: 'lightning_strike',
            visualKind: 'lightning_bolt',
            shape: 'column',
            w: 76,
            h: 920,
            ownerPlayerId: player.id,
            x: colX,
            y: player.y - 240,
            vx: 0,
            vy: 0,
            radius: 38,
            solid: false,
            static: true,
            bounciness: 0,
            color: def.color,
            emoji: '⚡',
            ttl: 0.85,
            tag: 'thunder_overdrive',
            phase: 'telegraph',
            telegraphProgress: 0,
            telegraphSec: 0.4,
            telegraphRemainingSec: 0.4,
            activeTtlSec: 0.4,
            damage: 22,
            baseKb: 520,
            kbScaling: 480,
            angleDeg: -80,
            hitTargetIds: new Set<string>(),
            isUltimateHit: true,
            label: 'HYPER-VOLT',
            labelZh: '极速雷暴',
          });
          world.events.push({ k: 'sfx', id: 'zap', x: colX, y: player.y, pitch: 1.35, vol: 0.28 });
        }
      }
      break;
    }

    case 'colossus_meteor': {
      if (t === 8 && player.ultimateBurstPhase === 0) {
        player.ultimateBurstPhase = 1;
        player.vy = 1250;
        player.vx *= 0.35;
        world.events.push({ k: 'sfx', id: 'whoosh', x: player.x, y: player.y, pitch: 0.55 });
      }
      const shouldQuake = player.ultimateBurstPhase === 1 && (player.grounded || t >= 18);
      if (shouldQuake) {
        player.ultimateBurstPhase = 2;
        const quakeRadius = 260;
        const quakeTargets = world.players.slice();
        for (let j = 0; j < quakeTargets.length; j++) {
          const other = quakeTargets[j];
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
          if (d <= quakeRadius + other.radius) {
            const nx = d > 1e-4 ? dx / d : player.facing;
            applyCombatHit(world, events, {
              attacker: player,
              victim: other,
              damage: 32,
              baseKb: 660,
              kbScaling: 560,
              dirX: nx,
              dirY: -0.72,
              attackKind: 'colossus_meteor',
              shieldBreakMult: 2.0,
              isUltimateHit: true,
            });
          }
        }
        events.blastPulses.push({
          x: player.x,
          y: player.y + player.radius * 0.5,
          z: player.z,
          radius: quakeRadius,
          damage: 64,
          kb: 680,
          attackerId: player.id,
          attackerTeam: player.team,
        });
        world.events.push(
          { k: 'sfx', id: 'knockback_heavy', x: player.x, y: player.y },
          { k: 'fx', preset: 'shockwave', x: player.x, y: player.y, color: def.color, count: 2 },
          { k: 'fx', preset: 'debris_stone', x: player.x, y: player.y, count: 7 },
          { k: 'hitstop', ms: HITSTOP_ULTIMATE_MS },
        );
        pushCoalescedShake(world, 0.64, 240);
      }
      break;
    }

    case 'citrus_barrage': {
      // Launch fanned salvo of 6 glowing citrus_mortar arcing bombs (2 per burst at ticks 4, 8, 12)
      const pairs: ReadonlyArray<{ tick: number; vxs: readonly [number, number]; vy: number }> = [
        { tick: 4, vxs: [-220, 220], vy: -700 },
        { tick: 8, vxs: [-400, 400], vy: -650 },
        { tick: 12, vxs: [-560, 560], vy: -590 },
      ];
      for (const pair of pairs) {
        if (t === pair.tick) {
          for (const mvx of pair.vxs) {
            spawnEngineProjectile(world, {
              id: `eng_ult_mortar_${world.nextEngineEntitySeq++}`,
              ownerModId: ENGINE_OWNER_MOD_ID,
              kind: 'citrus_mortar',
              projectileKind: 'citrus_mortar',
              visualKind: 'citrus_mortar',
              shape: 'circle',
              ownerPlayerId: player.id,
              x: player.x + (mvx >= 0 ? 18 : -18),
              y: player.y - 16,
              vx: mvx,
              vy: pair.vy,
              radius: 16,
              solid: false,
              bounciness: 0.4,
              color: def.color,
              emoji: '🍋',
              ttl: 2.2,
              tag: 'citrus_mortar',
              damage: 16,
              baseKb: 440,
              kbScaling: 420,
              blastRadius: 115,
              gravityScale: 0.95,
              armedTimer: 0.15,
              isUltimateHit: true,
            });
          }
          world.events.push({ k: 'sfx', id: 'pop', x: player.x, y: player.y, pitch: 0.85 });
        }
      }
      break;
    }

    case 'blossom_tempest':
    case 'sovereign_beam':
      // Zone / beam entities drive their own pulses and telegraph->active fire!
      break;

    case 'valkyrie_mach_bridge':
    case 'audit_proof_overload':
    case 'verdict_of_open_eyes':
    case 'grand_ledger_rewrite':
      stepChallengerUltimate(world, player, def, events);
      break;
  }
}
