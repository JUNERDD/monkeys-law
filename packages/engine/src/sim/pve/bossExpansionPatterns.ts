import { MAX_ACTIVE_COMBATANTS, MAX_ZONES_PER_ROOM } from '@monkeys-law/shared';
import {
  pushCoalescedShake,
  spawnEngineProjectile,
  type TickPhysicsEvents,
} from '../combat/combatTypes.js';
import { ENGINE_OWNER_MOD_ID, type PlayerState, type WorldState } from '../world.js';
import { spawnBossBeam, spawnBossColumn } from './bossPatternHelpers.js';
import { spawnPveActor } from './spawner.js';

export interface ExpansionBossCallbacks {
  readonly fireSlam: (
    world: WorldState,
    boss: PlayerState,
    events: TickPhysicsEvents,
    radius: number,
    damage: number,
    color: string,
  ) => void;
  readonly fireFan: (
    world: WorldState,
    boss: PlayerState,
    target: PlayerState,
    count: number,
    color: string,
    emoji: string,
  ) => void;
}

/**
 * Executes bespoke 3-pattern boss choreographies for the 6 expansion bosses:
 * `brigand_weld`, `mirage_siren`, `dune_sultan`, `arch_auditor`, `justiciar_vow`,
 * and 3-phase `censor_vellum`. Returns `true` if handled.
 */
export function executeExpansionBossPattern(
  world: WorldState,
  boss: PlayerState,
  target: PlayerState,
  pattern: number,
  events: TickPhysicsEvents,
  cb: ExpansionBossCallbacks,
): boolean {
  const phase = boss.bossPhase;
  const dir: 1 | -1 = target.x >= boss.x ? 1 : -1;
  boss.facing = dir;

  switch (boss.enemyKind) {
    case 'brigand_weld': {
      if (pattern === 0) {
        boss.vx = dir * (480 + phase * 65);
        cb.fireSlam(
          world,
          boss,
          events,
          175 + phase * 20,
          Math.round(16 * boss.pveDamageMult),
          '#F97316',
        );
      } else if (pattern === 1) {
        const count = phase >= 2 ? 3 : 2;
        for (let b = 0; b < count; b++) {
          spawnEngineProjectile(world, {
            id: `pve_weld_bomb_${world.nextEngineEntitySeq++}`,
            ownerModId: ENGINE_OWNER_MOD_ID,
            kind: 'goblin_bomb',
            projectileKind: 'goblin_bomb',
            ownerPlayerId: boss.id,
            ownerTeam: boss.team,
            x: boss.x + dir * (boss.radius + 14),
            y: boss.y - 14,
            z: boss.z,
            vx: dir * (240 + b * 120),
            vy: -360 - b * 30,
            radius: 15,
            solid: false,
            bounciness: 0.45,
            color: '#F97316',
            emoji: '💣',
            ttl: 1.7,
            tag: 'weld_rivet_bomb',
            damage: Math.round(14 * boss.pveDamageMult),
            baseKb: 250,
            kbScaling: 185,
            blastRadius: 96,
            gravityScale: 0.9,
          });
        }
        world.events.push({ k: 'sfx', id: 'whoosh', x: boss.x, y: boss.y, pitch: 0.85 });
      } else {
        spawnBossColumn(
          world,
          boss,
          target.x,
          target.y,
          target.z,
          '#F97316',
          '⚓',
          Math.round(17 * boss.pveDamageMult),
          'weld_harpoon_drop',
        );
      }
      return true;
    }

    case 'mirage_siren': {
      if (pattern === 0) {
        cb.fireFan(world, boss, target, phase >= 2 ? 4 : 2, '#5EEAD4', '🪈');
      } else if (pattern === 1) {
        boss.vx = -dir * 320;
        if (world.zones.length < MAX_ZONES_PER_ROOM) {
          world.zones.push({
            id: `pve_echo_veil_${world.nextEngineEntitySeq++}`,
            ownerModId: ENGINE_OWNER_MOD_ID,
            ownerPlayerId: boss.id,
            ownerTeam: boss.team,
            x: target.x,
            y: target.y,
            radius: 115,
            effect: 'sticky',
            strength: 180,
            color: '#5EEAD4',
            ttl: 3.4,
            tag: 'mirage_echo_veil',
            visualKind: 'blossom_vortex',
            shape: 'circle',
            phase: 'active',
            damageTimer: 1.0,
            label: 'JADE MIRAGE',
            labelZh: '竹影回响',
          });
        }
        world.events.push({
          k: 'fx',
          preset: 'petals',
          x: boss.x,
          y: boss.y,
          color: '#5EEAD4',
          count: 6,
        });
      } else {
        spawnBossColumn(
          world,
          boss,
          target.x,
          target.y,
          target.z,
          '#5EEAD4',
          '✨',
          Math.round(15 * boss.pveDamageMult),
          'mirage_echo_pillar',
        );
      }
      return true;
    }

    case 'dune_sultan': {
      if (pattern === 0) {
        spawnBossBeam(
          world,
          boss,
          dir,
          '#FACC15',
          '⚖️',
          Math.round(18 * boss.pveDamageMult),
          'qasim_scale_beam',
          'GOLDEN TOLL',
          '金秤税光',
        );
      } else if (pattern === 1) {
        cb.fireFan(world, boss, target, phase >= 2 ? 3 : 2, '#FACC15', '🪙');
      } else {
        cb.fireSlam(
          world,
          boss,
          events,
          180 + phase * 18,
          Math.round(16 * boss.pveDamageMult),
          '#FACC15',
        );
      }
      return true;
    }

    case 'arch_auditor': {
      if (pattern === 0) {
        cb.fireFan(world, boss, target, phase >= 2 ? 4 : 3, '#A3E635', '📜');
      } else if (pattern === 1) {
        spawnBossColumn(
          world,
          boss,
          target.x,
          target.y,
          target.z,
          '#A3E635',
          '🔔',
          Math.round(17 * boss.pveDamageMult),
          'auditor_bell_toll',
        );
        if (phase >= 2) {
          spawnBossColumn(
            world,
            boss,
            target.x + dir * 120,
            target.y,
            target.z,
            '#A3E635',
            '🔔',
            Math.round(15 * boss.pveDamageMult),
            'auditor_bell_toll',
          );
        }
      } else {
        cb.fireSlam(world, boss, events, 165, Math.round(15 * boss.pveDamageMult), '#A3E635');
        if (world.players.length < MAX_ACTIVE_COMBATANTS - 1) {
          spawnPveActor(world, {
            archetypeId: 'crypt_thrall',
            role: 'minion',
            side: dir,
            delayRemainingSec: 0,
            spawnMinX: boss.x - 140,
            spawnMaxX: boss.x + 140,
            spawnZ: boss.z,
          });
        }
      }
      return true;
    }

    case 'justiciar_vow': {
      if (pattern === 0) {
        boss.vx = dir * (540 + phase * 75);
        cb.fireSlam(
          world,
          boss,
          events,
          155 + phase * 16,
          Math.round(16 * boss.pveDamageMult),
          '#F59E0B',
        );
      } else if (pattern === 1) {
        cb.fireFan(world, boss, target, phase >= 2 ? 4 : 2, '#F59E0B', '⚔️');
      } else {
        spawnBossBeam(
          world,
          boss,
          dir,
          '#F59E0B',
          '⚖️',
          Math.round(19 * boss.pveDamageMult),
          'solenne_edict_cleave',
          'OBSIDIAN DECREE',
          '黑曜裁决',
        );
      }
      return true;
    }

    case 'censor_vellum': {
      if (pattern === 0) {
        if (phase >= 2) {
          spawnBossBeam(
            world,
            boss,
            dir,
            '#DC2626',
            '📜',
            Math.round((18 + phase * 2) * boss.pveDamageMult),
            'vellum_redaction_beam',
            'REDACTION EDICT',
            '红笔删裁',
          );
        } else {
          boss.vx = dir * 500;
          cb.fireSlam(world, boss, events, 170, Math.round(16 * boss.pveDamageMult), '#DC2626');
        }
      } else if (pattern === 1) {
        cb.fireFan(world, boss, target, phase >= 3 ? 5 : phase === 2 ? 4 : 2, '#DC2626', '🖋️');
      } else {
        const offsets = phase >= 3 ? [-135, 0, 135] : phase === 2 ? [-95, 95] : [0];
        for (const ox of offsets) {
          spawnBossColumn(
            world,
            boss,
            target.x + ox,
            target.y,
            target.z,
            phase >= 3 ? '#F5F0E1' : '#DC2626',
            phase >= 3 ? '✦' : '📜',
            Math.round((16 + phase * 2) * boss.pveDamageMult),
            'vellum_collapse_pillar',
          );
        }
        if (phase >= 3) {
          boss.veilGlitchPct = 0.45;
          pushCoalescedShake(world, 0.55, 220);
        }
      }
      return true;
    }

    default:
      return false;
  }
}
