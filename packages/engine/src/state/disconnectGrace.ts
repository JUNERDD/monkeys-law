import {
  RECONNECT_GRACE_COMBAT_SEC,
  RECONNECT_GRACE_LOBBY_SEC,
  TICK_RATE,
  type GamePhase,
} from '@monkeys-law/shared';
import type { WorldState } from '../sim/world.js';

export const LOBBY_RECONNECT_GRACE_TICKS = Math.round(RECONNECT_GRACE_LOBBY_SEC * TICK_RATE);
export const COMBAT_RECONNECT_GRACE_TICKS = Math.round(RECONNECT_GRACE_COMBAT_SEC * TICK_RATE);

const ACTIVE_COMBAT_GRACE_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'ROUND_INTRO',
  'ROUND_ACTIVE',
  'WAVE_CLEAR',
  'ROUND_END',
]);

/**
 * Returns `true` when `phase` is an active combat phase subject to the tighter 25s grace window.
 */
export function isActiveCombatGracePhase(phase: GamePhase): boolean {
  return ACTIVE_COMBAT_GRACE_PHASES.has(phase);
}

/**
 * Deterministic phase-aware disconnect grace budget expressed strictly in integer simulation ticks.
 */
export function getDisconnectGraceTicksForPhase(phase: GamePhase): number {
  return isActiveCombatGracePhase(phase)
    ? COMBAT_RECONNECT_GRACE_TICKS
    : LOBBY_RECONNECT_GRACE_TICKS;
}

/**
 * Clamps any disconnected human player's remaining grace ticks to the combat ceiling when
 * transitioning into or ticking inside an active combat phase (never extends shorter remaining grace).
 */
export function clampDisconnectGraceForCombat(world: WorldState): void {
  if (!isActiveCombatGracePhase(world.phase)) {
    return;
  }
  for (const p of world.players) {
    if (
      !p.isBot &&
      !p.connected &&
      !p.agent?.graceExempt &&
      p.disconnectGraceTicks > COMBAT_RECONNECT_GRACE_TICKS
    ) {
      p.disconnectGraceTicks = COMBAT_RECONNECT_GRACE_TICKS;
    }
  }
}

/**
 * Advances deterministic disconnect grace counters by one tick, clamping first during combat
 * phases, and returns IDs of players whose grace window expired on this tick.
 */
export function stepDisconnectGraceTicks(world: WorldState): string[] {
  clampDisconnectGraceForCombat(world);
  const expiredIds: string[] = [];
  for (const p of world.players) {
    if (p.isBot || p.connected || p.agent?.graceExempt) {
      continue;
    }
    p.disconnectGraceTicks -= 1;
    if (p.disconnectGraceTicks <= 0) {
      expiredIds.push(p.id);
    }
  }
  return expiredIds;
}
