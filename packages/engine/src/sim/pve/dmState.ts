import {
  DM_ARENA_EVENT_COSTS,
  DM_ARENA_EVENT_KINDS,
  DM_SPAWN_PACK_CATALOG,
  DM_SPAWN_PACK_IDS,
  DM_THREAT_CONSTANTS,
  DT,
  HERO_SLOT_REGEX,
  MAX_ACTIVE_ARENA_EVENTS,
  MAX_ACTIVE_COMBATANTS,
  SNAPSHOT_QUANT_SCALE,
  clamp,
  quantize,
} from '@monkeys-law/shared';
import type { DmSpawnPackId, PackedPveDmSummary } from '@monkeys-law/shared';
import type { PveDmRuntimeState, WorldState } from '../world.js';

export { buildPackedAgentPveContext } from './dmContextBuilder.js';

export interface CreatePveDmRuntimeOptions {
  readonly dmParticipantId: string | null;
  readonly active?: boolean;
  readonly duelSingleChapter?: boolean;
}

function createInitialPackCooldowns(): Record<DmSpawnPackId, number> {
  return {
    shield_wall: 0,
    sniper_crossfire: 0,
    barrel_saboteurs: 0,
    shadow_stalkers: 0,
  };
}

/**
 * Allocates deterministic runtime state for the asymmetrical PvE Dungeon Master.
 */
export function createPveDmRuntimeState(options: CreatePveDmRuntimeOptions): PveDmRuntimeState {
  return {
    active: options.active ?? options.dmParticipantId !== null,
    dmParticipantId: options.dmParticipantId,
    duelSingleChapter: options.duelSingleChapter ?? true,
    threat: DM_THREAT_CONSTANTS.waveBaseThreat,
    maxThreat: DM_THREAT_CONSTANTS.maxThreat,
    packCooldownTicks: createInitialPackCooldowns(),
    eventCooldownTicks: 0,
    bossDirectiveCooldownTicks: 0,
    bossDirective: null,
    curseUsedThisChapter: false,
    curseWindow: null,
    packsSpawnedCount: 0,
    eventsTriggeredCount: 0,
    matchOutcome: 'ongoing',
  };
}

/**
 * Computes 0-based wave baseline threat `min(100, 30 + max(0, waveIndex - 1) * 10)`,
 * preserves higher banked threat (`max(current, base)`), caps at `maxThreat` (100),
 * and clears stale previous-wave boss directives.
 */
export function resetDmWaveThreat(world: WorldState, waveIndex: number): void {
  const dm = world.pve?.dmState;
  if (!dm || !dm.active) {
    return;
  }
  const waveOrder = Math.max(0, Math.trunc(waveIndex) - 1);
  const baseThreat = Math.min(
    dm.maxThreat,
    DM_THREAT_CONSTANTS.waveBaseThreat + waveOrder * DM_THREAT_CONSTANTS.waveStepThreat,
  );
  dm.threat = Math.min(dm.maxThreat, Math.max(dm.threat, baseThreat));
  dm.bossDirective = null;
}

/**
 * Deterministically closes an open DM curse window as `timed_out` and queues a default
 * `PVE_BOSS_MUTATOR_REQUESTED` fallback effect using the preserved window epoch.
 */
export function expireDmCurseWindowOnWorld(world: WorldState): boolean {
  const pve = world.pve;
  const dm = pve?.dmState;
  const cw = dm?.curseWindow;
  if (!pve || !dm || !cw || cw.status !== 'open') {
    return false;
  }
  cw.status = 'timed_out';
  cw.remainingTicks = 0;
  pve.pendingEffects.push({
    type: 'PVE_BOSS_MUTATOR_REQUESTED',
    bossId: cw.bossId,
    bossName: cw.bossName,
    epoch: cw.epoch,
  });
  return true;
}

function hasActionableDmMove(world: WorldState, dm: PveDmRuntimeState): boolean {
  if (dm.threat < DM_THREAT_CONSTANTS.minActionableThreat) {
    return false;
  }
  const pve = world.pve;
  const canSpawnInZone = pve !== null && (pve.stageStyle !== 'belt_scroll' || pve.scrollZoneActive);
  const hasSpawnHeadroom =
    canSpawnInZone &&
    world.players.length < MAX_ACTIVE_COMBATANTS &&
    world.players.length + pve.pendingSpawns.length < MAX_ACTIVE_COMBATANTS;
  if (hasSpawnHeadroom) {
    for (const pack of DM_SPAWN_PACK_CATALOG) {
      if (dm.packCooldownTicks[pack.id] === 0 && dm.threat >= pack.cost) {
        return true;
      }
    }
  }
  if (dm.eventCooldownTicks === 0 && world.activeArenaEvents.length < MAX_ACTIVE_ARENA_EVENTS) {
    for (const kind of DM_ARENA_EVENT_KINDS) {
      if (dm.threat >= DM_ARENA_EVENT_COSTS[kind]) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Pure 30Hz deterministic DM tick step (`DT = 1/30`, zero wall-clock or `Math.random`):
 * regenerates threat (`+3.0/s`, capped at `100`), decrements cooldown ticks, emits the
 * `PVE_DM_THREAT_READY` rising edge, and expires `12s` (`360`-tick) curse windows to fallback.
 */
export function stepPveDmState(world: WorldState): void {
  const pve = world.pve;
  const dm = pve?.dmState;
  if (!pve || !dm || world.phase !== 'ROUND_ACTIVE') {
    return;
  }
  if (!dm.active) {
    if (dm.curseWindow?.status === 'open') {
      expireDmCurseWindowOnWorld(world);
    }
    return;
  }

  const wasActionable = hasActionableDmMove(world, dm);

  dm.threat = Math.min(dm.maxThreat, dm.threat + DM_THREAT_CONSTANTS.regenPerSec * DT);
  for (const packId of DM_SPAWN_PACK_IDS) {
    if (dm.packCooldownTicks[packId] > 0) {
      dm.packCooldownTicks[packId] -= 1;
    }
  }
  if (dm.eventCooldownTicks > 0) {
    dm.eventCooldownTicks -= 1;
  }
  if (dm.bossDirectiveCooldownTicks > 0) {
    dm.bossDirectiveCooldownTicks -= 1;
  }

  const isActionableNow = hasActionableDmMove(world, dm);
  if (!wasActionable && isActionableNow) {
    pve.pendingEffects.push({
      type: 'PVE_DM_THREAT_READY',
      dmThreat: clamp(quantize(dm.threat, SNAPSHOT_QUANT_SCALE), 0, dm.maxThreat),
    });
  }

  if (dm.curseWindow && dm.curseWindow.status === 'open') {
    dm.curseWindow.remainingTicks = Math.max(0, dm.curseWindow.remainingTicks - 1);
    if (dm.curseWindow.remainingTicks === 0) {
      expireDmCurseWindowOnWorld(world);
    }
  }
}

/**
 * Packs `world.pve.dmState` into the strictly validated zero-free-text
 * `PackedPveDmSummary` attached to `PackedPveState.dmState`.
 */
export function packPveDmSummary(dm: PveDmRuntimeState | null): PackedPveDmSummary | undefined {
  if (!dm) {
    return undefined;
  }
  const rawFocusSlot = dm.bossDirective?.focusHeroSlot ?? null;
  const bossFocusSlot =
    rawFocusSlot !== null && HERO_SLOT_REGEX.test(rawFocusSlot) ? rawFocusSlot : null;
  return {
    active: dm.active,
    threat: clamp(quantize(dm.threat, SNAPSHOT_QUANT_SCALE), 0, dm.maxThreat),
    maxThreat: clamp(Math.trunc(dm.maxThreat), 1, DM_THREAT_CONSTANTS.maxThreat),
    eventCooldownSec: Math.max(0, quantize(dm.eventCooldownTicks * DT, SNAPSHOT_QUANT_SCALE)),
    curseWindowRemainingSec:
      dm.curseWindow && dm.curseWindow.status === 'open'
        ? Math.max(0, quantize(dm.curseWindow.remainingTicks * DT, SNAPSHOT_QUANT_SCALE))
        : 0,
    curseUsedThisChapter: dm.curseUsedThisChapter,
    bossFocusSlot,
    bossAggression: dm.bossDirective?.aggression ?? null,
    matchOutcome: dm.matchOutcome,
  };
}
