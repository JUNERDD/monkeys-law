import { MANUAL_OVERRIDE_BACKOFF_TICKS, isFiniteNumber } from '@monkeys-law/shared';
import {
  clearPlayerTransientInputs,
  findPlayer,
  type PlayerInput,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { bufferPlayerAction } from './inputBuffer.js';

export interface IngestPlayerInputOptions {
  /**
   * True for engine-generated synthetic inputs (built-in bots, 30Hz autopilot, and
   * `MACRO_BURST` playback) so they bypass and never advance the external `/ws`
   * sequence watermark `player.lastAckSeq`.
   */
  readonly internalSynthetic?: boolean;
}

/**
 * Ingests a player input frame directly into an already-resolved `PlayerState`.
 */
export function ingestPlayerInputForPlayer(
  world: WorldState,
  player: PlayerState,
  raw: PlayerInput,
  options?: IngestPlayerInputOptions,
): boolean {
  const isSynthetic = options?.internalSynthetic === true;
  if (
    !isSynthetic &&
    (!isFiniteNumber(raw.seq) || !Number.isInteger(raw.seq) || raw.seq <= player.lastAckSeq)
  ) {
    return false;
  }

  let moveX = isFiniteNumber(raw.moveX) ? raw.moveX : 0;
  let moveY = isFiniteNumber(raw.moveY) ? raw.moveY : 0;
  const moveLen = Math.hypot(moveX, moveY);
  if (!Number.isFinite(moveLen) || moveLen === 0) {
    moveX = 0;
    moveY = 0;
  } else if (moveLen > 1) {
    moveX /= moveLen;
    moveY /= moveLen;
  }

  const rawAimX = raw.aimX !== undefined && isFiniteNumber(raw.aimX) ? raw.aimX : moveX;
  const rawAimY = raw.aimY !== undefined && isFiniteNumber(raw.aimY) ? raw.aimY : moveY;
  const aimLen = Math.hypot(rawAimX, rawAimY);
  if (Number.isFinite(aimLen) && aimLen > 0.05) {
    const nx = rawAimX / aimLen;
    const ny = rawAimY / aimLen;
    player.input.aimX = nx;
    player.input.aimY = ny;
    player.aimX = nx;
    player.aimY = ny;
  }

  const jump = Boolean(raw.jump);
  const attack = Boolean(raw.attack);
  const special = Boolean(raw.special);
  const shield = Boolean(raw.shield);
  const downSkill = Boolean(raw.downSkill);
  const ultimate = Boolean(raw.ultimate);
  const throwItem = Boolean(raw.throwItem);

  // Only latch transient pulses & multi-tick action buffers while physics actively steps this player
  const isPlayableSetpiece =
    (world.phase === 'CHAPTER_COMPLETE' || world.phase === 'CAMPAIGN_VICTORY') &&
    world.pve?.activeCutscene?.mode === 'playable_setpiece';
  const canBufferInputs =
    (world.phase === 'LOBBY_WARMUP' ||
      world.phase === 'ROUND_ACTIVE' ||
      world.phase === 'PVE_TOWN' ||
      isPlayableSetpiece) &&
    player.lifecycle === 'ALIVE';

  if (canBufferInputs) {
    // Preserve transient non-zero movement pulses when multiple packets arrive in 1 server tick
    if (Math.abs(moveX) > 0.08) {
      player.tickLatchedMoveX = moveX;
    }
    if (Math.abs(moveY) > 0.08) {
      player.tickLatchedMoveY = moveY;
    }

    // Capture direction at press time (preferring current packet axis, falling back to same-tick tap)
    const pressMoveX = Math.abs(moveX) > 0.08 ? moveX : player.tickLatchedMoveX;
    const pressMoveY = Math.abs(moveY) > 0.08 ? moveY : player.tickLatchedMoveY;

    // Rising-edge detection + deterministic multi-tick buffering preserves rapid taps & recovery inputs
    if (jump && !player.prevJump) {
      player.pendingJump = true;
    }
    if (attack && !player.prevAttack) {
      bufferPlayerAction(player, 'attack', pressMoveX, pressMoveY);
    }
    if (special && !player.prevSpecial) {
      bufferPlayerAction(player, 'special', pressMoveX, pressMoveY);
    }
    if (shield && !player.prevShield) {
      bufferPlayerAction(player, 'shield', pressMoveX, pressMoveY);
    }
    if (downSkill && !player.prevDownSkill) {
      bufferPlayerAction(player, 'downSkill', pressMoveX, pressMoveY);
    }
    if (ultimate && !player.prevUltimate) {
      bufferPlayerAction(player, 'ultimate', pressMoveX, pressMoveY);
    }
    if (throwItem && !player.prevThrowItem) {
      bufferPlayerAction(player, 'throwItem', pressMoveX, pressMoveY);
    }
  } else {
    clearPlayerTransientInputs(player);
  }

  player.prevJump = jump;
  player.prevAttack = attack;
  player.prevSpecial = special;
  player.prevShield = shield;
  player.prevDownSkill = downSkill;
  player.prevUltimate = ultimate;
  player.prevThrowItem = throwItem;

  if (!isSynthetic) {
    player.lastAckSeq = raw.seq;
  }
  if (
    world.phase === 'PVE_TOWN' &&
    world.pve?.walkableTown &&
    (Math.abs(moveX) > 0.12 || Math.abs(moveY) > 0.12 || jump || attack || special)
  ) {
    delete world.pve.walkableTown.moveIntents[player.id];
  }
  player.input.moveX = moveX;
  player.input.moveY = moveY;
  player.input.jump = jump;
  player.input.attack = attack;
  player.input.special = special;
  player.input.shield = shield;
  player.input.downSkill = downSkill;
  player.input.ultimate = ultimate;
  player.input.throwItem = throwItem;

  return true;
}

function isIdleInputFrame(raw: PlayerInput): boolean {
  const moveX = isFiniteNumber(raw.moveX) ? raw.moveX : 0;
  const moveY = isFiniteNumber(raw.moveY) ? raw.moveY : 0;
  return (
    Math.abs(moveX) < 0.08 &&
    Math.abs(moveY) < 0.08 &&
    !raw.jump &&
    !raw.attack &&
    !raw.special &&
    !raw.shield &&
    !raw.downSkill &&
    !raw.ultimate &&
    !raw.throwItem
  );
}

/**
 * Ingests a player input frame with strict `seq > lastAckSeq` monotonicity,
 * finite-number sanitization, move-vector clamping (`length <= 1`), multi-tick action
 * buffering with direction-at-press capture, sub-tick directional latching across
 * multi-packet-per-tick arrivals, and deterministic 45-tick agent manual-override tracking.
 */
export function ingestPlayerInput(world: WorldState, playerId: string, raw: PlayerInput): boolean {
  const player = findPlayer(world, playerId);
  if (!player) {
    return false;
  }
  if (player.agent?.controlMode === 'autopilot') {
    return false;
  }
  const accepted = ingestPlayerInputForPlayer(world, player, raw);
  if (accepted && player.agent) {
    const enteringOverride = world.matchTick > player.agent.manualOverrideUntilTick;
    player.agent.manualOverrideUntilTick = world.matchTick + MANUAL_OVERRIDE_BACKOFF_TICKS;
    player.agent.macroBurstQueue.length = 0;
    if (!isIdleInputFrame(raw)) {
      player.agent.idleInputTicks = 0;
      player.agent.lastActiveInputTick = world.matchTick + 1;
    } else if (enteringOverride) {
      player.agent.idleInputTicks = 0;
    }
  }
  return accepted;
}

/**
 * Defensively normalizes all players' stored inputs before stepping physics.
 */
export function sanitizeAllStoredInputs(world: WorldState): void {
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p) {
      continue;
    }
    const mx = isFiniteNumber(p.input.moveX) ? p.input.moveX : 0;
    const my = isFiniteNumber(p.input.moveY) ? p.input.moveY : 0;
    const len = Math.hypot(mx, my);
    if (!Number.isFinite(len) || len === 0) {
      p.input.moveX = 0;
      p.input.moveY = 0;
    } else if (len > 1) {
      p.input.moveX = mx / len;
      p.input.moveY = my / len;
    }
    const aimLen =
      isFiniteNumber(p.aimX) && isFiniteNumber(p.aimY) ? Math.hypot(p.aimX, p.aimY) : 0;
    if (Number.isFinite(aimLen) && aimLen > 0) {
      p.aimX /= aimLen;
      p.aimY /= aimLen;
    } else {
      p.aimX = p.facing;
      p.aimY = 0;
    }
  }
}
