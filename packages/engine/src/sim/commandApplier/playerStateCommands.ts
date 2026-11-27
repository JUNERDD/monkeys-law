import {
  PLAYER_MOD_DURATION_MAX_SEC,
  PLAYER_MOD_DURATION_MIN_SEC,
  TELEPORT_IMPULSE_IMMUNITY_SEC,
  clamp,
  isFiniteNumber,
} from '@monkeys-law/shared';
import type { PlayerModKey } from '@monkeys-law/shared';
import { clampToSafePlatform } from '../maps.js';
import {
  findPlayer,
  getWorldClampBounds,
  recomputePlayerModifiers,
  type PlayerState,
} from '../world.js';
import type { CommandApplyContext, CommandOutcome } from './types.js';
import {
  VALID_PLAYER_MOD_KEY_SET,
  hasForeignPlayerMod,
  isNonEmptyString,
  setModPlayerModifier,
  validateAndSanitizePlayerModValue,
} from './validation.js';

function placePlayerAtTeleportTarget(player: PlayerState, x: number, y: number): void {
  player.x = x;
  player.y = y;
  player.grounded = false;
  player.standingPlatformId = null;
  player.ledgePlatformId = null;
  player.ledgeSide = null;
  player.impulseImmuneTimer = Math.max(player.impulseImmuneTimer, TELEPORT_IMPULSE_IMMUNITY_SEC);
}

export function applySwapPlayers(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const playerAId = cmd['playerAId'];
  const playerBId = cmd['playerBId'];
  if (!isNonEmptyString(playerAId) || !isNonEmptyString(playerBId)) {
    return 'violation';
  }
  if (playerAId === playerBId) {
    return 'benign_drop';
  }
  const playerA = findPlayer(world, playerAId);
  const playerB = findPlayer(world, playerBId);
  if (!playerA || !playerB || playerA.lifecycle !== 'ALIVE' || playerB.lifecycle !== 'ALIVE') {
    return 'benign_drop';
  }
  if (!quotaTracker.tryConsumeSwapTeleport(modId, matchTick)) {
    return 'rate_limited';
  }

  const nextPosA = clampToSafePlatform(world, playerB.x, playerB.y, playerA.radius);
  const nextPosB = clampToSafePlatform(world, playerA.x, playerA.y, playerB.radius);
  placePlayerAtTeleportTarget(playerA, nextPosA.x, nextPosA.y);
  placePlayerAtTeleportTarget(playerB, nextPosB.x, nextPosB.y);
  return 'applied';
}

export function applyTeleportPlayer(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const playerId = cmd['playerId'];
  const x = cmd['x'];
  const y = cmd['y'];
  if (!isNonEmptyString(playerId) || !isFiniteNumber(x) || !isFiniteNumber(y)) {
    return 'violation';
  }
  const player = findPlayer(world, playerId);
  if (!player || player.lifecycle !== 'ALIVE') {
    return 'benign_drop';
  }
  if (!quotaTracker.tryConsumeSwapTeleport(modId, matchTick)) {
    return 'rate_limited';
  }

  const tpBounds = getWorldClampBounds(world);
  const clampedX = clamp(x, tpBounds.left, tpBounds.right);
  const clampedY = clamp(y, tpBounds.top, tpBounds.bottom);
  const safePos = clampToSafePlatform(world, clampedX, clampedY, player.radius);
  placePlayerAtTeleportTarget(player, safePos.x, safePos.y);
  return 'applied';
}

export function applySetPlayerMod(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, nowSec } = ctx;
  const playerId = cmd['playerId'];
  const key = cmd['key'];
  const rawValue = cmd['value'];
  const durationSec = cmd['durationSec'];
  if (
    !isNonEmptyString(playerId) ||
    typeof key !== 'string' ||
    !VALID_PLAYER_MOD_KEY_SET.has(key)
  ) {
    return 'violation';
  }
  if (durationSec !== undefined && !isFiniteNumber(durationSec)) {
    return 'violation';
  }
  const validated = validateAndSanitizePlayerModValue(key as PlayerModKey, rawValue);
  if (!validated.ok) {
    return 'violation';
  }
  const player = findPlayer(world, playerId);
  if (!player) {
    return 'benign_drop';
  }

  const expiresAtTime =
    durationSec !== undefined
      ? nowSec + clamp(durationSec, PLAYER_MOD_DURATION_MIN_SEC, PLAYER_MOD_DURATION_MAX_SEC)
      : null;
  setModPlayerModifier(world, modId, player, key as PlayerModKey, validated.value, expiresAtTime);
  return 'applied';
}

export function applyClearPlayerMod(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId } = ctx;
  const playerId = cmd['playerId'];
  const key = cmd['key'];
  if (
    !isNonEmptyString(playerId) ||
    (key !== undefined && (typeof key !== 'string' || !VALID_PLAYER_MOD_KEY_SET.has(key)))
  ) {
    return 'violation';
  }
  const typedKey = key as PlayerModKey | undefined;
  const byPlayer = world.modifiers.playerMods.get(modId);
  const byKey = byPlayer?.get(playerId);

  let removedAny = false;
  if (byKey) {
    if (typedKey !== undefined) {
      removedAny = byKey.delete(typedKey);
    } else if (byKey.size > 0) {
      byKey.clear();
      removedAny = true;
    }
    if (byKey.size === 0) {
      byPlayer?.delete(playerId);
    }
    if (byPlayer && byPlayer.size === 0) {
      world.modifiers.playerMods.delete(modId);
    }
  }

  if (removedAny) {
    const player = findPlayer(world, playerId);
    if (player) {
      recomputePlayerModifiers(world, player);
    }
    return 'applied';
  }

  if (hasForeignPlayerMod(world, modId, playerId, typedKey)) {
    return 'violation';
  }

  const player = findPlayer(world, playerId);
  return !player ? 'violation' : 'benign_drop';
}

export function applySetGlobalPlayerMod(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, nowSec } = ctx;
  const key = cmd['key'];
  const rawValue = cmd['value'];
  const durationSec = cmd['durationSec'];
  if (typeof key !== 'string' || !VALID_PLAYER_MOD_KEY_SET.has(key)) {
    return 'violation';
  }
  if (durationSec !== undefined && !isFiniteNumber(durationSec)) {
    return 'violation';
  }
  const validated = validateAndSanitizePlayerModValue(key as PlayerModKey, rawValue);
  if (!validated.ok) {
    return 'violation';
  }

  const expiresAtTime =
    durationSec !== undefined
      ? nowSec + clamp(durationSec, PLAYER_MOD_DURATION_MIN_SEC, PLAYER_MOD_DURATION_MAX_SEC)
      : null;
  for (let pIdx = 0; pIdx < world.players.length; pIdx++) {
    const p = world.players[pIdx];
    if (p && p.lifecycle !== 'SPECTATOR_QUEUED') {
      setModPlayerModifier(world, modId, p, key as PlayerModKey, validated.value, expiresAtTime);
    }
  }
  return 'applied';
}

export function applySetTeamMod(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, nowSec } = ctx;
  const team = cmd['team'];
  const key = cmd['key'];
  const rawValue = cmd['value'];
  const durationSec = cmd['durationSec'];
  if (
    (team !== 'heroes' && team !== 'enemies' && team !== 'all') ||
    typeof key !== 'string' ||
    !VALID_PLAYER_MOD_KEY_SET.has(key)
  ) {
    return 'violation';
  }
  if (durationSec !== undefined && !isFiniteNumber(durationSec)) {
    return 'violation';
  }
  const validated = validateAndSanitizePlayerModValue(key as PlayerModKey, rawValue);
  if (!validated.ok) {
    return 'violation';
  }
  const expiresAtTime =
    durationSec !== undefined
      ? nowSec + clamp(durationSec, PLAYER_MOD_DURATION_MIN_SEC, PLAYER_MOD_DURATION_MAX_SEC)
      : null;
  for (let pIdx = 0; pIdx < world.players.length; pIdx++) {
    const p = world.players[pIdx];
    if (!p || p.lifecycle === 'SPECTATOR_QUEUED') continue;
    if (team === 'all' || p.team === team) {
      setModPlayerModifier(world, modId, p, key as PlayerModKey, validated.value, expiresAtTime);
    }
  }
  return 'applied';
}
