import { MACRO_BURST_MAX_TICKS, isFastValidMacroBurstMessage } from '@monkeys-law/shared';
import type { MacroBurstMessage } from '@monkeys-law/shared';
import { ingestPlayerInputForPlayer } from '../physics/inputIngestion.js';
import type { PlayerInput, WorldState } from '../world.js';

/**
 * Validates and expands a `MACRO_BURST` message into per-tick `PlayerInput` frames
 * strictly capped at `MACRO_BURST_MAX_TICKS` (30 ticks = 1.0s @ 30Hz).
 */
export function expandMacroBurstFrames(message: MacroBurstMessage): PlayerInput[] | null {
  if (!isFastValidMacroBurstMessage(message)) {
    return null;
  }

  const expanded: PlayerInput[] = [];
  for (let i = 0; i < message.frames.length; i++) {
    const step = message.frames[i];
    if (!step) {
      return null;
    }
    const holdTicks = step.holdTicks ?? 1;
    for (let h = 0; h < holdTicks; h++) {
      if (expanded.length >= MACRO_BURST_MAX_TICKS) {
        return null;
      }
      expanded.push({
        seq: 0,
        moveX: step.moveX,
        moveY: step.moveY,
        jump: step.jump,
        attack: step.attack,
        special: step.special,
        shield: step.shield,
        ...(step.downSkill !== undefined ? { downSkill: step.downSkill } : {}),
        ...(step.ultimate !== undefined ? { ultimate: step.ultimate } : {}),
        ...(step.throwItem !== undefined ? { throwItem: step.throwItem } : {}),
        ...(step.aimX !== undefined ? { aimX: step.aimX } : {}),
        ...(step.aimY !== undefined ? { aimY: step.aimY } : {}),
      });
    }
  }

  return expanded.length > 0 ? expanded : null;
}

/**
 * Dequeues and ingests one frame per tick from each alive agent's `macroBurstQueue`
 * during active/lobby simulation, reusing `ingestPlayerInputForPlayer` rising-edge
 * detection and multi-tick action buffering deterministically.
 */
export function stepAgentMacroBursts(world: WorldState): void {
  if (world.phase !== 'LOBBY_WARMUP' && world.phase !== 'ROUND_ACTIVE') {
    return;
  }
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || p.lifecycle !== 'ALIVE' || !p.agent || p.agent.macroBurstQueue.length === 0) {
      continue;
    }
    if (p.agent.controlMode === 'autopilot') {
      p.agent.macroBurstQueue.length = 0;
      continue;
    }
    const frame = p.agent.macroBurstQueue.shift();
    if (!frame) {
      continue;
    }
    ingestPlayerInputForPlayer(
      world,
      p,
      { ...frame, seq: p.lastAckSeq + 1 },
      { internalSynthetic: true },
    );
    p.agent.idleInputTicks = 0;
    p.agent.lastActiveInputTick = world.matchTick;
  }
}
