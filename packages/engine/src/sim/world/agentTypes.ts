import { createDefaultBotTacticalDirective } from '@monkeys-law/shared';
import type { AgentControlMode, AgentManeuver, BotTacticalDirective } from '@monkeys-law/shared';
import type { PlayerInput } from './playerTypes.js';

export interface PendingAgentManeuver {
  readonly maneuver: AgentManeuver;
  readonly targetSlot: string | null;
  readonly issuedAtTick: number;
  readonly expiresAtTick: number;
}

export interface AgentCombatControlState {
  controlMode: AgentControlMode;
  autopilot: boolean;
  graceExempt: boolean;
  slotLabel: string;
  directive: BotTacticalDirective;
  pendingManeuver: PendingAgentManeuver | null;
  manualOverrideUntilTick: number;
  idleInputTicks: number;
  /** Last `world.matchTick` when an active external `/ws` or macro-burst frame was ingested. */
  lastActiveInputTick: number;
  macroBurstQueue: PlayerInput[];
}

export interface CreateAgentControlStateOptions {
  readonly controlMode?: AgentControlMode;
  readonly graceExempt?: boolean;
  readonly slotLabel: string;
  readonly updatedAtTick?: number;
}

export function createAgentCombatControlState(
  options: CreateAgentControlStateOptions,
): AgentCombatControlState {
  const controlMode: AgentControlMode = options.controlMode ?? 'hybrid';
  return {
    controlMode,
    autopilot: controlMode !== 'manual_ws',
    graceExempt: options.graceExempt ?? true,
    slotLabel: options.slotLabel,
    directive: createDefaultBotTacticalDirective(options.updatedAtTick ?? 0),
    pendingManeuver: null,
    manualOverrideUntilTick: -1,
    idleInputTicks: 0,
    lastActiveInputTick: -1,
    macroBurstQueue: [],
  };
}

/**
 * Resets per-life / per-round transient agent control buffers while preserving
 * the agent's configured `controlMode`, `autopilot`, `graceExempt`, `slotLabel`,
 * and `directive` tactical preferences across respawns and rounds.
 */
export function resetAgentTransientControlState(agent: AgentCombatControlState): void {
  agent.pendingManeuver = null;
  agent.macroBurstQueue.length = 0;
  agent.manualOverrideUntilTick = -1;
  agent.idleInputTicks = 0;
  agent.lastActiveInputTick = -1;
}
