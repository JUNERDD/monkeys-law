import {
  DEFAULT_PVE_WEAPON_ID,
  DM_ARENA_EVENT_COSTS,
  DM_ARENA_EVENT_KINDS,
  DM_SPAWN_PACK_CATALOG,
  DM_SPAWN_PACK_IDS,
  DM_THREAT_CONSTANTS,
  DT,
  HERO_SLOT_REGEX,
  MAX_ACTIVE_ARENA_EVENTS,
  MAX_ACTIVE_COMBATANTS,
  MAX_PLAYERS,
  PVE_CURIO_BY_ID,
  PVE_TOWN_BY_ID,
  PVE_WORLD_MAP_NODE_BY_ID,
  SNAPSHOT_QUANT_SCALE,
  clamp,
  quantize,
} from '@monkeys-law/shared';
import type {
  DmArenaEventKind,
  DmSpawnPackId,
  PackedAgentPveContext,
  ParticipantRole,
  PveWorldMapNodeId,
} from '@monkeys-law/shared';
import type { PveDmRuntimeState, PveWorldRuntimeState, WorldState } from '../world.js';
import { createDefaultHeroProgress } from './rpgStats.js';

const MACHINE_CHOICE_ID_RE = /^[a-z0-9_-]{1,48}$/;
const MACHINE_GEAR_ID_RE = /^[a-z0-9_-]{1,64}$/;
const MACHINE_EPOCH_RE = /^[A-Za-z0-9_.:-]{1,96}$/;

function isKnownWorldMapNodeId(id: string): id is PveWorldMapNodeId {
  return Object.prototype.hasOwnProperty.call(PVE_WORLD_MAP_NODE_BY_ID, id);
}

function sanitizeGearMachineId(
  rawId: string | null,
  forgedMap: ReadonlyMap<string, string>,
  fallback: string | null,
): string | null {
  if (rawId === null) return null;
  const mapped = forgedMap.get(rawId);
  if (mapped !== undefined) return mapped;
  return MACHINE_GEAR_ID_RE.test(rawId) ? rawId : fallback;
}

function sanitizeMachineEpoch(rawEpoch: string): string {
  if (MACHINE_EPOCH_RE.test(rawEpoch)) {
    return rawEpoch;
  }
  const cleaned = rawEpoch.replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 96);
  return cleaned.length > 0 ? cleaned : 'epoch_0';
}

function buildCombatTelemetry(world: WorldState, pve: PveWorldRuntimeState) {
  const boss = world.players.find(
    (p) => p.role === 'boss' && (p.lifecycle === 'ALIVE' || p.lifecycle === 'FALLING'),
  );
  const bossHpPct =
    boss && boss.maxHp > 0 ? Math.round(clamp((boss.hp / boss.maxHp) * 100, 0, 100)) : 100;
  const totalHits = pve.totalHitsLanded;
  const rangedHitRatio =
    totalHits > 0 ? clamp(Number((pve.rangedHitsLanded / totalHits).toFixed(2)), 0, 1) : 0;
  return {
    bossHpPct,
    maxCombo: Math.max(0, Math.trunc(pve.maxSquadCombo)),
    rangedHitRatio,
    heroesDownedCount: Math.max(0, Math.trunc(pve.heroesDownedCount)),
  };
}

function buildDmContextBlock(
  world: WorldState,
  pve: PveWorldRuntimeState,
  dm: PveDmRuntimeState,
): NonNullable<PackedAgentPveContext['dm']> {
  const packCooldownsSec = {} as Record<DmSpawnPackId, number>;
  for (const id of DM_SPAWN_PACK_IDS) {
    packCooldownsSec[id] = Math.max(
      0,
      quantize(dm.packCooldownTicks[id] * DT, SNAPSHOT_QUANT_SCALE),
    );
  }

  const canActCombat = dm.active && world.phase === 'ROUND_ACTIVE';
  const canSpawnInZone = pve.stageStyle !== 'belt_scroll' || pve.scrollZoneActive;
  const hasSpawnHeadroom =
    canSpawnInZone &&
    world.players.length < MAX_ACTIVE_COMBATANTS &&
    world.players.length + pve.pendingSpawns.length < MAX_ACTIVE_COMBATANTS;
  const affordablePackIds: DmSpawnPackId[] = [];
  if (canActCombat && hasSpawnHeadroom) {
    for (const pack of DM_SPAWN_PACK_CATALOG) {
      if (dm.packCooldownTicks[pack.id] === 0 && dm.threat >= pack.cost) {
        affordablePackIds.push(pack.id);
      }
    }
  }

  const affordableEventKinds: DmArenaEventKind[] = [];
  if (
    canActCombat &&
    dm.eventCooldownTicks === 0 &&
    world.activeArenaEvents.length < MAX_ACTIVE_ARENA_EVENTS
  ) {
    for (const kind of DM_ARENA_EVENT_KINDS) {
      if (dm.threat >= DM_ARENA_EVENT_COSTS[kind]) {
        affordableEventKinds.push(kind);
      }
    }
  }

  const bossActive = world.players.some(
    (p) => p.role === 'boss' && (p.lifecycle === 'ALIVE' || p.lifecycle === 'FALLING'),
  );
  const rawFocusSlot = dm.bossDirective?.focusHeroSlot ?? null;
  const bossFocusHeroSlot =
    rawFocusSlot !== null && HERO_SLOT_REGEX.test(rawFocusSlot) ? rawFocusSlot : null;

  return {
    active: dm.active,
    duelSingleChapter: dm.duelSingleChapter,
    threat: clamp(quantize(dm.threat, SNAPSHOT_QUANT_SCALE), 0, dm.maxThreat),
    maxThreat: clamp(Math.trunc(dm.maxThreat), 1, DM_THREAT_CONSTANTS.maxThreat),
    threatRegenPerSec: DM_THREAT_CONSTANTS.regenPerSec,
    eventCooldownSec: Math.max(0, quantize(dm.eventCooldownTicks * DT, SNAPSHOT_QUANT_SCALE)),
    bossDirectiveCooldownSec: Math.max(
      0,
      quantize(dm.bossDirectiveCooldownTicks * DT, SNAPSHOT_QUANT_SCALE),
    ),
    packCooldownsSec,
    affordablePackIds,
    affordableEventKinds,
    activeCombatantsCount: clamp(world.players.length, 0, MAX_ACTIVE_COMBATANTS),
    maxCombatants: MAX_ACTIVE_COMBATANTS,
    activeArenaEventsCount: clamp(world.activeArenaEvents.length, 0, MAX_ACTIVE_ARENA_EVENTS),
    maxArenaEvents: MAX_ACTIVE_ARENA_EVENTS,
    bossActive,
    bossFocusHeroSlot,
    bossAggression: dm.bossDirective?.aggression ?? null,
    curseUsedThisChapter: dm.curseUsedThisChapter,
    curseWindow: dm.curseWindow
      ? {
          epoch: sanitizeMachineEpoch(dm.curseWindow.epoch),
          bossId: dm.curseWindow.bossId,
          remainingSec:
            dm.curseWindow.status === 'open'
              ? Math.max(0, quantize(dm.curseWindow.remainingTicks * DT, SNAPSHOT_QUANT_SCALE))
              : 0,
          status: dm.curseWindow.status,
        }
      : null,
    matchOutcome: dm.matchOutcome,
  };
}

/**
 * Builds a strictly zero-free-text `PackedAgentPveContext` for `AgentObservation.pveContext`.
 * Excludes all player names, `customWishText`, `forgedGear` prose, NPC dialogue, and chronicle
 * strings so indirect prompt injection cannot cross participant boundaries.
 */
export function buildPackedAgentPveContext(
  world: WorldState,
  viewerRole: ParticipantRole,
  _viewerId?: string,
): PackedAgentPveContext | undefined {
  const pve = world.pve;
  if (!pve) {
    return undefined;
  }

  let enemiesRemaining = pve.pendingSpawns.length;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p && p.team === 'enemies' && (p.lifecycle === 'ALIVE' || p.lifecycle === 'FALLING')) {
      enemiesRemaining += 1;
    }
  }

  const forgedMap = new Map<string, string>();
  for (let i = 0; i < pve.forgedGear.length; i++) {
    const g = pve.forgedGear[i];
    if (g) {
      forgedMap.set(g.id, `forged_${i + 1}`);
    }
  }

  const heroBuildsBySlot: PackedAgentPveContext['heroBuildsBySlot'] = {};
  const roomHeroes = world.players
    .filter((p) => p.team !== 'enemies' && p.team !== 'neutral' && p.enemyKind === undefined)
    .slice(0, MAX_PLAYERS);
  for (let i = 0; i < roomHeroes.length; i++) {
    const hero = roomHeroes[i]!;
    const slot = hero.agent?.slotLabel ?? `P${i + 1}`;
    if (!HERO_SLOT_REGEX.test(slot)) {
      continue;
    }
    const prog = pve.heroProgress[hero.id] ?? createDefaultHeroProgress();
    const weaponId =
      sanitizeGearMachineId(prog.equippedWeaponId, forgedMap, DEFAULT_PVE_WEAPON_ID) ??
      DEFAULT_PVE_WEAPON_ID;
    const companionId = sanitizeGearMachineId(prog.equippedCompanionId, forgedMap, null);
    heroBuildsBySlot[slot] = {
      fighterId: hero.fighterId,
      level: clamp(Math.trunc(prog.level), 1, 99),
      statPoints: clamp(Math.trunc(prog.statPoints), 0, 200),
      stats: {
        str: clamp(Math.trunc(prog.stats.str), 0, 50),
        def: clamp(Math.trunc(prog.stats.def), 0, 50),
        mag: clamp(Math.trunc(prog.stats.mag), 0, 50),
        agi: clamp(Math.trunc(prog.stats.agi), 0, 50),
      },
      equippedWeaponId: weaponId,
      equippedCompanionId: companionId,
      potions: clamp(Math.trunc(prog.potions), 0, 9),
      tonics: clamp(Math.trunc(prog.tonics), 0, 9),
    };
  }

  const townDef = pve.currentTownId ? PVE_TOWN_BY_ID[pve.currentTownId] : undefined;
  const availableTownMealIds = townDef ? townDef.availableBuffIds.slice(0, 8) : undefined;
  const availableTownCurioIds = townDef
    ? townDef.availableCurioIds
        .filter((id) => !(PVE_CURIO_BY_ID[id]?.oneTimePerRun && pve.purchasedCurioIds.includes(id)))
        .slice(0, 16)
    : undefined;
  const availableTownBountyIds = townDef
    ? townDef.availableBountyIds
        .filter(
          (id) =>
            !pve.completedBountyIds.includes(id) &&
            !pve.activeBounties.some((b) => b.bountyId === id),
        )
        .slice(0, 8)
    : undefined;

  const crossroads =
    world.phase === 'PVE_CROSSROADS' &&
    pve.crossroads !== null &&
    isKnownWorldMapNodeId(pve.crossroads.nodeId)
      ? {
          nodeId: pve.crossroads.nodeId,
          encounterId: pve.crossroads.encounterId,
          status: pve.crossroads.status,
          choiceIds: pve.crossroads.choices
            .map((c) => c.id)
            .filter((id) => MACHINE_CHOICE_ID_RE.test(id))
            .slice(0, 3),
          selectedChoiceId:
            pve.crossroads.selectedChoiceId &&
            MACHINE_CHOICE_ID_RE.test(pve.crossroads.selectedChoiceId)
              ? pve.crossroads.selectedChoiceId
              : null,
          ...(pve.crossroads.resolution
            ? {
                resolutionGoldDelta: Math.trunc(pve.crossroads.resolution.goldDelta),
                ...(pve.crossroads.resolution.waveTwist
                  ? { resolutionWaveTwist: pve.crossroads.resolution.waveTwist }
                  : {}),
              }
            : {}),
        }
      : undefined;

  const unlockedNodeIds = pve.unlockedNodeIds.filter(isKnownWorldMapNodeId).slice(0, 64);
  const completedNodeIds = pve.completedNodeIds.filter(isKnownWorldMapNodeId).slice(0, 64);
  const includeDm = pve.dmState !== null && (viewerRole === 'pve_dm' || viewerRole === 'spectator');

  return {
    missionId: pve.missionId,
    isSideQuest: pve.isSideQuest,
    chapterNumber: clamp(Math.trunc(pve.chapterNumber), 0, 24),
    stageStyle: pve.stageStyle,
    waveIndex: clamp(Math.trunc(pve.waveIndex), 0, 12),
    totalWaves: clamp(Math.trunc(pve.totalWaves), 1, 12),
    waveKind: pve.waveKind,
    waveObjectiveProgress: Math.max(0, quantize(pve.waveObjectiveProgress, SNAPSHOT_QUANT_SCALE)),
    waveObjectiveTarget: Math.max(1, quantize(pve.waveObjectiveTarget, SNAPSHOT_QUANT_SCALE)),
    enemiesRemaining: Math.max(0, Math.trunc(enemiesRemaining)),
    partyGold: Math.max(0, Math.trunc(pve.partyGold)),
    activeRelicIds: pve.activeRelicIds.slice(0, 16),
    ...(world.phase === 'CHAPTER_COMPLETE' && pve.relicChoices.length > 0
      ? { relicChoices: pve.relicChoices.slice(0, 3) }
      : {}),
    ...(world.phase === 'CHAPTER_COMPLETE' ? { relicPickedId: pve.relicPickedId } : {}),
    ...(isKnownWorldMapNodeId(pve.currentNodeId) ? { currentNodeId: pve.currentNodeId } : {}),
    ...(unlockedNodeIds.length > 0 ? { unlockedNodeIds } : {}),
    completedNodeIds,
    ...(pve.currentTownId !== null ? { currentTownId: pve.currentTownId } : {}),
    activeTownBuff: pve.activeTownBuff,
    ...(availableTownMealIds ? { availableTownMealIds } : {}),
    ...(availableTownCurioIds ? { availableTownCurioIds } : {}),
    ...(availableTownBountyIds ? { availableTownBountyIds } : {}),
    ...(pve.activeBounties.length > 0
      ? {
          activeBounties: pve.activeBounties.slice(0, 4).map((b) => ({
            bountyId: b.bountyId,
            progress: Math.max(0, Math.trunc(b.progress)),
            completed: Boolean(b.completed),
          })),
        }
      : {}),
    ...(crossroads ? { crossroads } : {}),
    heroBuildsBySlot,
    combatTelemetry: buildCombatTelemetry(world, pve),
    ...(includeDm ? { dm: buildDmContextBlock(world, pve, pve.dmState!) } : {}),
  };
}
