import { ACTION_BUFFER_TICKS } from '@monkeys-law/shared';
import {
  BUFFERED_ACTION_KINDS,
  clearActionBuffers,
  type BufferedActionKind,
  type PlayerState,
} from '../world.js';

export { clearActionBuffers };

export function bufferPlayerAction(
  player: PlayerState,
  kind: BufferedActionKind,
  moveX: number,
  moveY: number,
): void {
  const slot = player.actionBuffers[kind];
  slot.ticksLeft = ACTION_BUFFER_TICKS;
  slot.moveX = moveX;
  slot.moveY = moveY;
}

export function hasBufferedAction(player: PlayerState, kind: BufferedActionKind): boolean {
  return player.actionBuffers[kind].ticksLeft > 0;
}

/**
 * Returns the movement direction captured when `kind` was buffered (with `invertControls` applied),
 * falling back to the current tick's `(fallbackMx, fallbackMy)` when no buffered slot is active.
 */
export function getBufferedActionDir(
  player: PlayerState,
  kind: BufferedActionKind,
  fallbackMx: number,
  fallbackMy: number,
): { readonly mx: number; readonly my: number } {
  const slot = player.actionBuffers[kind];
  if (slot.ticksLeft > 0) {
    return player.mods.invertControls
      ? { mx: -slot.moveX, my: -slot.moveY }
      : { mx: slot.moveX, my: slot.moveY };
  }
  return { mx: fallbackMx, my: fallbackMy };
}

export function consumeBufferedAction(player: PlayerState, kind: BufferedActionKind): void {
  const slot = player.actionBuffers[kind];
  slot.ticksLeft = 0;
  slot.moveX = 0;
  slot.moveY = 0;
}

/**
 * Clears single-tick rising-edge latches and transient sub-tick directional pulses,
 * and ticks down any remaining multi-tick action input buffers at the end of a physics tick.
 */
export function finalizePlayerInputTick(player: PlayerState): void {
  player.pendingJump = false;
  player.tickLatchedMoveX = 0;
  player.tickLatchedMoveY = 0;

  for (let i = 0; i < BUFFERED_ACTION_KINDS.length; i++) {
    const kind = BUFFERED_ACTION_KINDS[i]!;
    const slot = player.actionBuffers[kind];
    if (slot.ticksLeft > 0) {
      slot.ticksLeft -= 1;
      if (slot.ticksLeft === 0) {
        slot.moveX = 0;
        slot.moveY = 0;
      }
    }
  }
}
