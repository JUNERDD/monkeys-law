import type { MatchMachine } from '@monkeys-law/engine';
import { ConservedEpochStateSchema, type ConservedEpochState } from '@monkeys-law/shared';
import type { EpochStore } from '../../api/epochStore.js';

// ---------------------------------------------------------------------------
// Epoch State & Sketch-Brawl Persistence Bridge for RoomInstance
// (Zero secrets / zero credentials — stores strictly validated ConservedEpochState)
// ---------------------------------------------------------------------------

/**
 * Safely reads the authoritative `ConservedEpochState` from `MatchMachine.getEpochState()`.
 */
export function readMachineEpochState(machine: MatchMachine): ConservedEpochState | undefined {
  const candidate: unknown =
    typeof machine.getEpochState === 'function'
      ? machine.getEpochState()
      : machine.world.pve?.epochState;
  if (candidate === undefined) {
    return undefined;
  }
  const checked = ConservedEpochStateSchema.safeParse(candidate);
  return checked.success ? checked.data : undefined;
}

/**
 * Applies a strictly validated `ConservedEpochState` onto `MatchMachine.setEpochState`.
 */
export function applyMachineEpochState(machine: MatchMachine, rawState: unknown): boolean {
  const checked = ConservedEpochStateSchema.safeParse(rawState);
  if (!checked.success) {
    return false;
  }
  if (typeof machine.setEpochState === 'function') {
    machine.setEpochState(checked.data);
    return true;
  }
  return false;
}

/**
 * Persists the room's current validated `ConservedEpochState` into SQLite WAL storage.
 */
export function persistRoomEpochState(
  machine: MatchMachine,
  epochStore: EpochStore | undefined,
  profileKey: string,
): void {
  if (!epochStore) {
    return;
  }
  const state = readMachineEpochState(machine);
  if (!state) {
    return;
  }
  epochStore.saveEpochState(profileKey, state);
}

/**
 * Records completion of a `sketch_brawl` PvP match and increments the SQLite WAL
 * `sketch_brawl_matches` counter (unlocking `'vesper_playable'` at `>= 5`).
 * Pass `alreadyRecordedInMachine: true` when invoked from `PHASE_CHANGED -> MATCH_AWARDS`,
 * because `MatchMachine` already incremented its internal counter via `onSketchBrawlCompleted`.
 */
export function recordRoomSketchBrawlCompletion(
  machine: MatchMachine,
  epochStore: EpochStore | undefined,
  profileKey: string,
  options?: { readonly alreadyRecordedInMachine?: boolean },
): ConservedEpochState | undefined {
  let nextState: ConservedEpochState | undefined;
  if (
    !options?.alreadyRecordedInMachine &&
    typeof machine.recordSketchBrawlCompletion === 'function'
  ) {
    const res = machine.recordSketchBrawlCompletion();
    const checked = ConservedEpochStateSchema.safeParse(res);
    if (checked.success) {
      nextState = checked.data;
    }
  } else {
    nextState = readMachineEpochState(machine);
  }

  if (epochStore) {
    const stored = epochStore.recordSketchBrawlMatch(profileKey, nextState);
    if (stored) {
      nextState = stored.epochState;
      applyMachineEpochState(machine, stored.epochState);
    }
  }

  return nextState;
}
