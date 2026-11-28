import {
  ANNOUNCE_MAX_LEN,
  DAMAGE_PCT_MIN,
  DT,
  clamp,
  getDifficultyPreset,
  getPveNpcDef,
  getPveTownBuffDef,
  sanitizeText,
  type PveScrollCampEncounter,
  type PveScrollZoneDef,
} from '@monkeys-law/shared';
import { isPveSquadHero, type WorldState } from '../world.js';
import { getActiveHeroPlayers } from './campaignState.js';
import { emitStoryDialogueBubbles, startMissionCutsceneTrigger } from './cutsceneRunner.js';
import { getTownBuffGoldMult, recordBountyProgress } from './pveTownBuffsAndBounties.js';
import { grantHeroXp, syncHeroCombatStats } from './rpgStats.js';
import { drainPendingWaveSpawns } from './spawner.js';

export function countZoneTotalExpectedEnemies(
  zone: PveScrollZoneDef,
  waveSizeBonus: number,
): number {
  let total = 0;
  for (const entry of zone.spawns) {
    total += entry.role === 'minion' ? Math.max(1, entry.count + waveSizeBonus) : entry.count;
  }
  for (const rw of zone.reinforcementWaves ?? []) {
    for (const entry of rw.spawns) {
      total += entry.role === 'minion' ? Math.max(1, entry.count + waveSizeBonus) : entry.count;
    }
  }
  return Math.max(1, total);
}

/**
 * Triggers timed `reinforcementWaves` once `scrollZoneElapsedSec >= delaySeconds`.
 * Returns `true` if any reinforcement waves are still unspawned for the current zone.
 */
export function stepZoneReinforcementWaves(world: WorldState, zone: PveScrollZoneDef): boolean {
  const pve = world.pve;
  const bp = world.arena.beltPlane;
  const waves = zone.reinforcementWaves;
  if (!pve || !bp || !waves || waves.length === 0) {
    return false;
  }

  const preset = getDifficultyPreset(world.difficulty);
  const laneMin = bp.minZ + 22;
  const laneMax = bp.maxZ - 22;
  const laneSpan = Math.max(20, laneMax - laneMin);
  let spawnedAnyThisTick = false;

  for (let ri = 0; ri < waves.length; ri++) {
    if (pve.scrollZoneTriggeredReinforcements[ri]) {
      continue;
    }
    const rw = waves[ri]!;
    if (pve.scrollZoneElapsedSec < rw.delaySeconds) {
      continue;
    }
    pve.scrollZoneTriggeredReinforcements[ri] = true;
    spawnedAnyThisTick = true;

    for (const entry of rw.spawns) {
      const count =
        entry.role === 'minion' ? Math.max(1, entry.count + preset.pve.waveSizeBonus) : entry.count;
      for (let c = 0; c < count; c++) {
        const frac =
          count > 1 ? (c + 0.15 + world.pveRng() * 0.7) / count : 0.22 + world.pveRng() * 0.56;
        const zLane = clamp(laneMin + frac * laneSpan, laneMin, laneMax);
        pve.pendingSpawns.push({
          archetypeId: entry.archetypeId,
          role: entry.role,
          side: entry.side ?? (c % 2 === 0 ? 1 : -1),
          delayRemainingSec: entry.delaySec ?? 0,
          spawnMinX: zone.lockMinX + 80,
          spawnMaxX: zone.lockMaxX - 80,
          spawnZ: zLane,
        });
      }
    }
  }

  if (spawnedAnyThisTick) {
    drainPendingWaveSpawns(world, 0);
    world.events.push(
      { k: 'sfx', id: 'event_alert' },
      {
        k: 'announce',
        text: 'REINFORCEMENTS INCOMING!',
        textZh: '敌方援军突入战区！',
        tone: 'warning',
        icon: '⚔️',
      },
    );
  }

  return pve.scrollZoneTriggeredReinforcements.some((done) => !done);
}

/**
 * Advances `'outpost_defense'` holdout countdown and queues staggered flank raiders
 * if heroes clear the field early while significant holdout time remains.
 */
export function stepOutpostDefenseTimer(
  world: WorldState,
  zone: PveScrollZoneDef,
  activeEnemies: number,
  hasPendingReinforcements: boolean,
): boolean {
  const pve = world.pve;
  const bp = world.arena.beltPlane;
  if (!pve || !bp || zone.kind !== 'outpost_defense') {
    return false;
  }

  if (
    pve.scrollZoneHoldoutRemainingSec > 0 &&
    world.players.some(
      (p) =>
        isPveSquadHero(p) &&
        p.lifecycle === 'ALIVE' &&
        p.x >= zone.lockMinX &&
        p.x <= zone.lockMaxX,
    )
  ) {
    pve.scrollZoneHoldoutRemainingSec = Math.max(0, pve.scrollZoneHoldoutRemainingSec - DT);
  }
  pve.waveTimeLeftSec =
    pve.scrollZoneHoldoutRemainingSec > 0 ? pve.scrollZoneHoldoutRemainingSec : null;

  if (
    pve.scrollZoneHoldoutRemainingSec >= 2.5 &&
    activeEnemies === 0 &&
    !hasPendingReinforcements
  ) {
    const laneMin = bp.minZ + 22;
    const laneMax = bp.maxZ - 22;
    const laneSpan = Math.max(20, laneMax - laneMin);
    const archetypeId = zone.spawns[0]?.archetypeId ?? 'ironpaw_raider';
    for (let i = 0; i < 2; i++) {
      pve.pendingSpawns.push({
        archetypeId,
        role: 'minion',
        side: i % 2 === 0 ? 1 : -1,
        delayRemainingSec: i * 0.45,
        spawnMinX: zone.lockMinX + 80,
        spawnMaxX: zone.lockMaxX - 80,
        spawnZ: clamp(laneMin + (0.25 + world.pveRng() * 0.5) * laneSpan, laneMin, laneMax),
      });
    }
    pve.waveObjectiveTarget += 2;
    drainPendingWaveSpawns(world, 0);
  }

  return pve.scrollZoneHoldoutRemainingSec > 0;
}

export function awardOutpostDefenseClearBonus(world: WorldState): void {
  const pve = world.pve;
  if (!pve) return;
  const bonusGold = Math.round(45 * getTownBuffGoldMult(pve.activeTownBuff));
  const bonusXp = 65;
  pve.partyGold = Math.min(999999, pve.partyGold + bonusGold);
  for (const hero of getActiveHeroPlayers(world)) {
    grantHeroXp(world, hero, bonusXp);
  }
  world.events.push(
    { k: 'sfx', id: 'fanfare' },
    {
      k: 'announce',
      text: sanitizeText(`OUTPOST HELD! +${bonusGold}G & +${bonusXp} XP`, ANNOUNCE_MAX_LEN),
      textZh: sanitizeText(`据点守卫成功！+${bonusGold} 金币与 +${bonusXp} 经验`, ANNOUNCE_MAX_LEN),
      tone: 'hype',
      icon: '🛡️',
    },
  );
}

export function triggerWayfarerCampEncounter(
  world: WorldState,
  encounter: PveScrollCampEncounter,
): void {
  const pve = world.pve;
  if (!pve || pve.scrollZoneCampCompleted) {
    return;
  }
  pve.scrollZoneCampCompleted = true;

  const npc = getPveNpcDef(encounter.npcId);
  const bonusGold = Math.round(encounter.bonusGold * getTownBuffGoldMult(pve.activeTownBuff));
  pve.partyGold = Math.min(999999, pve.partyGold + bonusGold);

  if (encounter.grantBuffId) {
    pve.activeTownBuff = encounter.grantBuffId;
  }

  const healPctEff = clamp(encounter.healPct * pve.relicBonuses.healingMult, 0.05, 1);
  for (const hero of getActiveHeroPlayers(world)) {
    if (encounter.grantBuffId) {
      syncHeroCombatStats(world, hero);
    }
    if (hero.lifecycle !== 'ALIVE') {
      continue;
    }
    if (hero.maxHp > 0) {
      const healHp = Math.max(1, Math.round(hero.maxHp * healPctEff));
      hero.hp = Math.min(hero.maxHp, hero.hp + healHp);
    }
    hero.damagePct = Math.max(DAMAGE_PCT_MIN, hero.damagePct - Math.round(healPctEff * 100));
    if (hero.maxMana > 0) {
      hero.mana = Math.min(hero.maxMana, hero.mana + Math.round(hero.maxMana * 0.35));
    }
    const hy = hero.y + (world.arena.beltPlane ? hero.z : 0);
    world.events.push({
      k: 'fx',
      preset: 'hearts',
      x: hero.x,
      y: hy,
      color: '#34D399',
      count: 6,
    });
  }

  const buffSuffixEn = encounter.grantBuffId
    ? ` + ${getPveTownBuffDef(encounter.grantBuffId).name}`
    : '';
  const buffSuffixZh = encounter.grantBuffId
    ? ` + ${getPveTownBuffDef(encounter.grantBuffId).nameZh}`
    : '';
  world.events.push(
    { k: 'sfx', id: 'fanfare' },
    {
      k: 'announce',
      text: sanitizeText(
        `${npc.name}: Camp secured! +${bonusGold}G${buffSuffixEn}`,
        ANNOUNCE_MAX_LEN,
      ),
      textZh: sanitizeText(
        `${npc.nameZh}：旅人营地解围！+${bonusGold} 金币${buffSuffixZh}`,
        ANNOUNCE_MAX_LEN,
      ),
      tone: 'hype',
      icon: '⛺',
    },
  );

  const campLines =
    pve.epochState.cycle !== 'chronicle_1' && encounter.cycle2Dialogue
      ? encounter.cycle2Dialogue
      : encounter.rescueDialogue;
  emitStoryDialogueBubbles(world, campLines, encounter.npcId, 'chronicler');
  startMissionCutsceneTrigger(world, 'camp_rescue');

  recordBountyProgress(world, 'visit_wayfarer_camp', 1);
}
