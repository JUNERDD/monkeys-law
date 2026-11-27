import {
  COYOTE_TICKS,
  DROP_THROUGH_TICKS,
  MOVE_INPUT_DEADZONE,
  normalizeMoveStick,
} from '@monkeys-law/shared';
import type { PackedPlatform, PackedPlayer, ServerSnapshot } from '@monkeys-law/shared';
import type { InputFramePayload } from '../../input/types.js';

const JUMP_SFX_DEDUP_MS = 280;
const JUMP_SFX_DEDUP_RADIUS_PX = 260;

export interface PendingInputBuffer {
  hasInput: boolean;
  minSeq: number;
  maxSeq: number;
  moveX: number;
  moveY: number;
  latchedMoveX: number;
  latchedMoveY: number;
  latchedMoveXSeq: number;
  latchedMoveYSeq: number;
  jumpPressed: boolean;
  jumpPressSeq: number;
  jumpCount: number;
}

export interface PulseTrackedInput {
  minSeq?: number;
  latchedMoveX: number;
  latchedMoveY: number;
  latchedMoveXSeq: number;
  latchedMoveYSeq: number;
  jumpPressed: boolean;
  jumpPressSeq: number;
  jumpCount?: number;
}

export interface JumpEchoEntry {
  readonly id: 'jump_whoosh' | 'double_jump';
  readonly x: number;
  readonly y: number;
  minAckSeq: number;
  bound: boolean;
  readonly expiresAtMs: number;
}

export interface AuthoritativeAirTimers {
  lastTick: number | null;
  coyoteTicks: number;
  dropThroughTicks: number;
  standingPlat: PackedPlatform | null;
}

export function createAuthoritativeAirTimers(): AuthoritativeAirTimers {
  return { lastTick: null, coyoteTicks: 0, dropThroughTicks: 0, standingPlat: null };
}

/**
 * Tracks server-side `coyoteTicks` and `dropThroughTicks` across authoritative snapshots so
 * partial-ack (`minSeq <= ackSeq < maxSeq`) and `< 33.3ms` LAN anchoring (`matched === null`)
 * preserve exact pass-through drop-through and ledge walk-off coyote windows.
 */
export function advanceAuthoritativeAirTimers(
  timers: AuthoritativeAirTimers,
  snapshot: ServerSnapshot,
  prevAuth: PackedPlayer | null,
  sp: PackedPlayer,
  standing: PackedPlatform | null,
  hardReset: boolean,
): void {
  if (hardReset || timers.lastTick === null || prevAuth === null) {
    timers.coyoteTicks = sp.grounded ? COYOTE_TICKS : 0;
    timers.dropThroughTicks = 0;
    timers.standingPlat = standing;
    timers.lastTick = snapshot.tick;
    return;
  }

  const tickDelta = Math.max(0, snapshot.tick - timers.lastTick);
  if (sp.grounded) {
    timers.coyoteTicks = COYOTE_TICKS;
    timers.dropThroughTicks = 0;
  } else if (prevAuth.grounded) {
    const steps = Math.max(1, tickDelta);
    const jumpedOff = sp.actionState === 'jump' || sp.vy < -50;
    const prevPlat = timers.standingPlat;
    const droppedThrough =
      !jumpedOff &&
      snapshot.arena.beltPlane === undefined &&
      prevPlat !== null &&
      prevPlat.passThrough &&
      sp.vy >= 80 &&
      sp.y > prevAuth.y + 1 &&
      Math.abs(sp.x - prevPlat.x) <= prevPlat.w * 0.5 + sp.radius * 0.45;
    timers.dropThroughTicks = droppedThrough ? Math.max(0, DROP_THROUGH_TICKS - (steps - 1)) : 0;
    timers.coyoteTicks = jumpedOff ? 0 : Math.max(0, COYOTE_TICKS - steps);
  } else if (tickDelta > 0) {
    timers.dropThroughTicks = Math.max(0, timers.dropThroughTicks - tickDelta);
    const airJumpFired =
      (sp.actionState === 'jump' && prevAuth.actionState !== 'jump') ||
      (sp.vy < -50 && prevAuth.vy >= -50) ||
      sp.jumpsLeft < prevAuth.jumpsLeft;
    timers.coyoteTicks = airJumpFired ? 0 : Math.max(0, timers.coyoteTicks - tickDelta);
  }
  timers.standingPlat = standing;
  timers.lastTick = snapshot.tick;
}

export function createPendingInput(): PendingInputBuffer {
  return {
    hasInput: false,
    minSeq: 0,
    maxSeq: 0,
    moveX: 0,
    moveY: 0,
    latchedMoveX: 0,
    latchedMoveY: 0,
    latchedMoveXSeq: -1,
    latchedMoveYSeq: -1,
    jumpPressed: false,
    jumpPressSeq: -1,
    jumpCount: 0,
  };
}

export function clearPendingInput(p: PendingInputBuffer, resetAxes: boolean): void {
  p.hasInput = false;
  p.latchedMoveX = 0;
  p.latchedMoveY = 0;
  p.latchedMoveXSeq = -1;
  p.latchedMoveYSeq = -1;
  p.jumpPressed = false;
  p.jumpPressSeq = -1;
  p.jumpCount = 0;
  if (resetAxes) {
    p.moveX = 0;
    p.moveY = 0;
  }
}

export function recordPendingInput(
  p: PendingInputBuffer,
  frame: InputFramePayload,
  prevJump: boolean,
): { readonly nextPrevJump: boolean; readonly jumpRisingEdge: boolean } {
  const { moveX, moveY } = normalizeMoveStick(frame.moveX, frame.moveY);
  const jump = Boolean(frame.jump);
  const jumpRisingEdge = jump && !prevJump;
  if (jumpRisingEdge) {
    p.jumpPressed = true;
    p.jumpPressSeq = frame.seq;
    p.jumpCount += 1;
  }
  if (Math.abs(moveX) > MOVE_INPUT_DEADZONE) {
    p.latchedMoveX = moveX;
    p.latchedMoveXSeq = frame.seq;
  }
  if (Math.abs(moveY) > MOVE_INPUT_DEADZONE) {
    p.latchedMoveY = moveY;
    p.latchedMoveYSeq = frame.seq;
  }
  p.moveX = moveX;
  p.moveY = moveY;
  if (!p.hasInput) p.minSeq = frame.seq;
  p.hasInput = true;
  p.maxSeq = frame.seq;
  return { nextPrevJump: jump, jumpRisingEdge };
}

/** Retires latched rising-edge jumps and sub-tick stick pulses already processed by `ackSeq`. */
export function pruneAckedInputPulses(target: PulseTrackedInput, ackSeq: number): void {
  if (target.jumpPressed && target.jumpPressSeq >= 0 && target.jumpPressSeq <= ackSeq) {
    target.jumpPressed = false;
    target.jumpPressSeq = -1;
    if (target.jumpCount !== undefined) target.jumpCount = 0;
  } else if (
    target.jumpCount !== undefined &&
    target.jumpCount > 1 &&
    target.minSeq !== undefined &&
    target.minSeq <= ackSeq
  ) {
    target.jumpCount = 1;
  }
  if (
    target.latchedMoveX !== 0 &&
    target.latchedMoveXSeq >= 0 &&
    target.latchedMoveXSeq <= ackSeq
  ) {
    target.latchedMoveX = 0;
    target.latchedMoveXSeq = -1;
  }
  if (
    target.latchedMoveY !== 0 &&
    target.latchedMoveYSeq >= 0 &&
    target.latchedMoveYSeq <= ackSeq
  ) {
    target.latchedMoveY = 0;
    target.latchedMoveYSeq = -1;
  }
}

export function resolveJumpSfxMinAckSeq(
  echoes: readonly JumpEchoEntry[],
  pending: Readonly<PendingInputBuffer>,
  lastSeenSeq: number,
  lastAckSeq: number | null,
  explicitSeq?: number,
): { readonly minAckSeq: number; readonly bound: boolean } {
  if (explicitSeq !== undefined) return { minAckSeq: explicitSeq, bound: true };
  const ackFloor = lastAckSeq !== null ? lastAckSeq + 1 : 0;
  if (
    pending.jumpPressed &&
    pending.jumpPressSeq >= ackFloor &&
    !echoes.some((e) => e.bound && e.minAckSeq === pending.jumpPressSeq)
  ) {
    return { minAckSeq: pending.jumpPressSeq, bound: true };
  }
  return { minAckSeq: Math.max(lastSeenSeq + 1, ackFloor), bound: false };
}

/**
 * Binds an unbound local jump echo to the exact `frame.seq` of its rising `jump: true` packet,
 * advancing `minAckSeq` past any synthetic `jump: false` reset frame emitted first by `InputController`.
 */
export function syncJumpEchoesOnInputFrame(
  echoes: JumpEchoEntry[],
  seq: number,
  jumpRisingEdge: boolean,
): void {
  if (jumpRisingEdge) {
    for (let i = 0; i < echoes.length; i++) {
      const e = echoes[i]!;
      if (!e.bound) {
        e.minAckSeq = seq;
        e.bound = true;
        return;
      }
    }
    return;
  }
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]!;
    if (!e.bound && e.minAckSeq <= seq) e.minAckSeq = seq + 1;
  }
}

export function countUnboundJumpEchoes(
  echoes: readonly JumpEchoEntry[],
  lastAckSeq: number | null,
): number {
  let count = 0;
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]!;
    if (!e.bound && (lastAckSeq === null || e.minAckSeq > lastAckSeq)) count += 1;
  }
  return count;
}

export function pushJumpEcho(
  echoes: JumpEchoEntry[],
  id: 'jump_whoosh' | 'double_jump',
  x: number,
  y: number,
  nowMs: number,
  minAckSeq: number,
  bound: boolean,
): void {
  echoes.push({ id, x, y, minAckSeq, bound, expiresAtMs: nowMs + JUMP_SFX_DEDUP_MS });
  if (echoes.length > 6) echoes.shift();
}

export function consumeMatchingJumpEcho(
  echoes: JumpEchoEntry[],
  id: 'jump_whoosh' | 'double_jump',
  x: number | undefined,
  y: number | undefined,
  nowMs: number,
  ackSeq: number | null,
  pitch?: number,
): boolean {
  if (pitch !== undefined) return false;
  for (let i = 0; i < echoes.length;) {
    const e = echoes[i]!;
    if (e.expiresAtMs < nowMs) {
      echoes.splice(i, 1);
    } else if (ackSeq !== null && ackSeq < e.minAckSeq) {
      i += 1;
    } else if (
      e.id === id &&
      (x === undefined ||
        y === undefined ||
        Math.hypot(x - e.x, y - e.y) <= JUMP_SFX_DEDUP_RADIUS_PX)
    ) {
      echoes.splice(i, 1);
      return true;
    } else {
      i += 1;
    }
  }
  return false;
}
