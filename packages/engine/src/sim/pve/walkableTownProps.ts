import {
  DT,
  SOVEREIGN_SEAL_DEFS,
  clamp,
  getWalkableTownStage,
  sanitizeText,
  type TownInteractivePropDef,
} from '@monkeys-law/shared';
import { getActiveAttackHitbox } from '../combat/hitboxes.js';
import { findPlayer, isPveSquadHero, type PlayerState, type WorldState } from '../world.js';
import { BELT_MELEE_Z_TOLERANCE, isWithinZLane } from './beltScroll.js';

const NPC_PATROL_SPEED_PX_SEC = 84;
const NPC_WAYPOINT_DWELL_TICKS = 45;
const DUMMY_COMBO_RESET_TICKS = 90;

export function stepTownDummiesAndNpcPatrols(world: WorldState): void {
  const town = world.pve?.walkableTown;
  if (!town) return;
  const def = getWalkableTownStage(town.townId);

  for (let i = 0; i < world.players.length; i++) {
    const hero = world.players[i];
    if (!hero || !isPveSquadHero(hero) || hero.lifecycle !== 'ALIVE') continue;
    const hitbox = getActiveAttackHitbox(hero);
    if (!hitbox) continue;
    for (const prop of def.props) {
      if (prop.kind !== 'dummy_yard') continue;
      if (prop.cycleMask && !prop.cycleMask.includes(town.cycleLayer)) continue;
      const tracker = town.dummyTrackers[prop.propId];
      const hitKey = `town_dummy:${prop.propId}`;
      if (!tracker || hero.attackHitTargets.has(hitKey)) continue;
      if (!isWithinZLane(world, hero.z, prop.z, BELT_MELEE_Z_TOLERANCE + 24)) continue;
      if (Math.hypot(prop.x - hitbox.cx, def.groundY - 28 - hitbox.cy) > hitbox.radius + 32) {
        continue;
      }
      hero.attackHitTargets.add(hitKey);
      const dmg = Math.max(1, Math.round(hitbox.damage * hero.mods.damageDealtMult));
      if (world.matchTick - tracker.lastHitTick > DUMMY_COMBO_RESET_TICKS) {
        tracker.comboCount = 0;
        tracker.totalDamage = 0;
        tracker.windowStartTick = world.matchTick;
      }
      tracker.hits += 1;
      tracker.comboCount += 1;
      tracker.totalDamage += dmg;
      tracker.lastHitTick = world.matchTick;
      const elapsedSec = Math.max(0.5, (world.matchTick - tracker.windowStartTick) * DT);
      tracker.dps = Number((tracker.totalDamage / elapsedSec).toFixed(1));
      world.events.push(
        { k: 'sfx', id: 'hit_heavy', x: prop.x, y: def.groundY + prop.z },
        {
          k: 'fx',
          preset: 'sparks',
          x: prop.x,
          y: def.groundY + prop.z - 22,
          color: '#FACC15',
          count: 5,
        },
        {
          k: 'float',
          text: `${dmg} (${tracker.dps} DPS)`,
          x: prop.x,
          y: def.groundY + prop.z - 42,
          color: '#FACC15',
        },
      );
    }
  }

  const stepDist = NPC_PATROL_SPEED_PX_SEC * DT;
  for (let i = 0; i < town.npcs.length; i++) {
    const npc = town.npcs[i]!;
    const sched = def.npcSchedules[i];
    if (!sched || sched.patrolWaypoints.length === 0) continue;
    if (npc.dwellTicks > 0) {
      npc.dwellTicks -= 1;
      continue;
    }
    const wp = sched.patrolWaypoints[npc.waypointIdx % sched.patrolWaypoints.length]!;
    const dx = wp[0] - npc.x;
    const dz = wp[1] - npc.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= stepDist + 2) {
      npc.x = wp[0];
      npc.z = wp[1];
      npc.dwellTicks = NPC_WAYPOINT_DWELL_TICKS;
      npc.waypointIdx = (npc.waypointIdx + 1) % sched.patrolWaypoints.length;
    } else {
      npc.x += (dx / dist) * stepDist;
      npc.z += (dz / dist) * stepDist;
      if (Math.abs(dx) > 1) npc.facing = dx > 0 ? 1 : -1;
    }
  }
}

export interface TownPropInteractionResult {
  readonly ok: boolean;
  readonly prop?: TownInteractivePropDef;
  readonly walkingToProp?: boolean;
}

function pushTownSpeech(world: WorldState, speakerId: string, text: string, textZh: string): void {
  world.events.push({
    k: 'speech_bubble',
    speakerId: speakerId.slice(0, 64),
    text: sanitizeText(text, 160) || '...',
    textZh: sanitizeText(textZh, 160) || '…',
    tone: 'chronicler',
    durationMs: 3600,
  });
}

function applyPropEffect(
  world: WorldState,
  player: PlayerState,
  prop: TownInteractivePropDef,
): void {
  const pve = world.pve!;
  const town = pve.walkableTown!;
  const stageDef = getWalkableTownStage(town.townId);
  const py = stageDef.groundY + prop.z;

  switch (prop.kind) {
    case 'anvil':
      world.events.push(
        { k: 'sfx', id: 'parry_clang', x: prop.x, y: py, pitch: 1.1 },
        { k: 'fx', preset: 'sparks', x: prop.x, y: py - 18, color: '#F97316', count: 6 },
      );
      break;

    case 'cauldron':
      if (player.maxHp > 0) {
        player.hp = Math.min(
          player.maxHp,
          player.hp + Math.max(1, Math.round(player.maxHp * 0.15)),
        );
      }
      world.events.push(
        { k: 'sfx', id: 'food_chomp', x: prop.x, y: py },
        { k: 'fx', preset: 'hearts', x: prop.x, y: py - 16, color: '#FB7185', count: 5 },
      );
      break;

    case 'lantern_tree':
      if (player.maxMana > 0) {
        player.mana = player.maxMana;
      }
      world.events.push(
        { k: 'sfx', id: 'magic_cast', x: prop.x, y: py, pitch: 1.15 },
        { k: 'fx', preset: 'stars', x: prop.x, y: py - 24, color: '#A855F7', count: 6 },
      );
      break;

    case 'bounty_board':
      world.events.push(
        { k: 'sfx', id: 'pop', x: prop.x, y: py, pitch: 1.0 },
        { k: 'fx', preset: 'ring', x: prop.x, y: py - 18, color: '#D97706', count: 2 },
      );
      break;

    case 'dummy_yard': {
      const tracker = town.dummyTrackers[prop.propId];
      const dps = tracker?.dps ?? 0;
      const hits = tracker?.hits ?? 0;
      world.events.push(
        { k: 'sfx', id: 'bonk', x: prop.x, y: py, pitch: 1.05 },
        {
          k: 'float',
          text: `DUMMY ${hits} HITS · ${dps} DPS`,
          textZh: `木桩 ${hits} 连击 · ${dps} DPS`,
          x: prop.x,
          y: py - 42,
          color: '#FACC15',
        },
      );
      break;
    }

    case 'ink_wall': {
      // -25% Spirit-Ink wall-peel training wall: refunds chalk & tracks mastery
      town.inkWallPeelCount += 1;
      player.chalk = clamp(player.chalk + 25, 0, 100);
      world.events.push(
        { k: 'sfx', id: 'chalk_peel', x: prop.x, y: py, pitch: 1.15 },
        { k: 'fx', preset: 'chalk_dust', x: prop.x, y: py - 20, color: '#818CF8', count: 7 },
        {
          k: 'float',
          text: 'WALL-PEEL -25% INK!',
          textZh: '揭壁练习 省墨 -25%！',
          x: prop.x,
          y: py - 44,
          color: '#818CF8',
        },
      );
      break;
    }

    case 'curio_cart':
      world.events.push(
        { k: 'sfx', id: 'pop', x: prop.x, y: py, pitch: 1.25 },
        { k: 'fx', preset: 'stars', x: prop.x, y: py - 16, color: '#06B6D4', count: 4 },
      );
      break;

    case 'wishing_well': {
      if (pve.partyGold >= 10) {
        pve.partyGold -= 10;
      }
      world.events.push(
        { k: 'sfx', id: 'fanfare', x: prop.x, y: py, pitch: 1.2 },
        { k: 'fx', preset: 'stars', x: prop.x, y: py - 22, color: '#38BDF8', count: 6 },
      );
      pushTownSpeech(
        world,
        player.id,
        'The wishing well ripples with quiet echoes of six realms.',
        '许愿井泛起微光，回荡着六大界域的低语。',
      );
      break;
    }

    case 'chronicle_stele': {
      const cycle = pve.epochState.cycle;
      const sealCount = pve.epochState.plantedSeals.length;
      const text =
        cycle === 'convergence_act5'
          ? `Convergence Active · ${sealCount}/6 Sovereign Seals ablaze.`
          : cycle === 'chronicle_2'
            ? `Chronicle II (Rewind #${pve.epochState.rewindCount}) · ${sealCount}/6 dormant seals planted.`
            : 'Chronicle I · Lantern ledger records every broken gate.';
      const textZh =
        cycle === 'convergence_act5'
          ? `第五幕真律交汇已启 · ${sealCount}/6 枚主权暗印共鸣炽燃。`
          : cycle === 'chronicle_2'
            ? `第二周目（回溯 #${pve.epochState.rewindCount}）· 已埋下 ${sealCount}/6 枚休眠暗印。`
            : '第一周目 · 星灯编年碑铭记每一段征途。';
      world.events.push({ k: 'sfx', id: 'magic_cast', x: prop.x, y: py, pitch: 0.95 });
      pushTownSpeech(world, player.id, text, textZh);
      break;
    }

    case 'secret_alcove': {
      if (!town.inspectedSealAlcoves.includes(prop.propId)) {
        town.inspectedSealAlcoves.push(prop.propId);
      }
      const realmSeal = SOVEREIGN_SEAL_DEFS.find((s) => s.realmId === stageDef.kingdomId);
      const isPlanted = realmSeal ? pve.epochState.plantedSeals.includes(realmSeal.id) : false;
      const isAct5 = pve.epochState.cycle === 'convergence_act5';
      const msgEn = realmSeal
        ? isPlanted
          ? isAct5
            ? `${realmSeal.name} blazes across the Convergence rift!`
            : `${realmSeal.name} rests dormant beneath the Veil until T_apex.`
          : `Hidden alcove resonant with ${realmSeal.name}—search Cycle 2 blind spots.`
        : 'A concealed lantern niche hums beneath the masonry.';
      const msgZh = realmSeal
        ? isPlanted
          ? isAct5
            ? `${realmSeal.nameZh}已在交汇裂隙中炽烈燃亮！`
            : `${realmSeal.nameZh}正静默休眠于伪律盲区，静待顶点时刻。`
          : `暗格隐约共鸣着${realmSeal.nameZh}——请在第二周目追寻盲区线索。`
        : '石壁隐秘暗格中残留着微弱的星灯余温。';
      world.events.push(
        { k: 'sfx', id: 'magic_cast', x: prop.x, y: py, pitch: 1.05 },
        { k: 'fx', preset: 'ring', x: prop.x, y: py - 18, color: '#FACC15', count: 3 },
      );
      pushTownSpeech(world, player.id, msgEn, msgZh);
      break;
    }

    case 'rift_gate':
      world.events.push(
        { k: 'sfx', id: 'ultimate_ready', x: prop.x, y: py },
        { k: 'fx', preset: 'ultimate_aura', x: prop.x, y: py - 24, color: '#22D3EE', count: 6 },
      );
      break;
  }
}

/**
 * Interacts with a named interactive prop inside the active walkable sanctuary town,
 * enforcing cycle visibility and proximity checks.
 */
export function interactTownProp(
  world: WorldState,
  playerId: string,
  propId: string,
): TownPropInteractionResult {
  const pve = world.pve;
  const town = pve?.walkableTown;
  if (world.phase !== 'PVE_TOWN' || !pve || !town) {
    return { ok: false };
  }
  const player = findPlayer(world, playerId);
  if (!player || player.lifecycle !== 'ALIVE') {
    return { ok: false };
  }
  const stageDef = getWalkableTownStage(town.townId);
  const prop = stageDef.props.find((entry) => entry.propId === propId);
  if (!prop) {
    return { ok: false };
  }
  if (prop.cycleMask && !prop.cycleMask.includes(town.cycleLayer)) {
    return { ok: false };
  }

  const dist = Math.hypot(player.x - prop.x, player.z - prop.z);
  if (dist > prop.interactRadius + player.radius + 12) {
    town.moveIntents[player.id] = {
      targetX: clamp(prop.x, 36, stageDef.stageWidth - 36),
      targetZ: clamp(prop.z, stageDef.minZ + 16, stageDef.maxZ - 16),
      pendingPropId: prop.propId,
    };
    return { ok: true, prop, walkingToProp: true };
  }

  applyPropEffect(world, player, prop);
  town.lastPropInteraction = {
    propId: prop.propId,
    kind: prop.kind,
    serviceKind: prop.serviceKind,
    tick: world.matchTick,
  };
  return { ok: true, prop };
}
