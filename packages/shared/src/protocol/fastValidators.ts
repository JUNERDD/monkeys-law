import { MAX_ACTIVE_COMBATANTS } from '../constants/combat.js';
import { MAX_STAGE_PLATFORMS, MAX_STAGE_PROPS } from '../constants/simulation.js';
import { MAX_ACTIVE_ARENA_EVENTS } from '../events.js';
import { MAP_IDS } from '../maps/types.js';
import type { ClientVisibilityMessage, InputFrameMessage } from './clientMessages.js';
import { GAME_PHASES } from './common.js';
import {
  isValidFastEntity,
  isValidFastPlatform,
  isValidFastPlayer,
  isValidFastProp,
  isValidFastZone,
} from './fastEntityValidators.js';
import {
  isValidFastArenaEvent,
  isValidFastPveState,
  isValidFastSensoryEvent,
} from './fastEventValidators.js';
import {
  hasOnlyKnownKeys,
  isFiniteInRange,
  isFiniteNum,
  isInSet,
  isNonNegInt,
  isNonNegNum,
  isPlainRecord,
  isPosInt,
  isPosNum,
  isStrLen,
} from './fastPrimitives.js';
import type { SnapshotMessage } from './serverMessages.js';

export { isPlainRecord };

const GAME_PHASE_SET = new Set<string>(GAME_PHASES);
const MAP_ID_SET = new Set<string>(MAP_IDS);

const ARENA_OPT_KEYS = ['playableBounds', 'worldBounds', 'beltPlane'] as const;
const BELT_PLANE_OPT_KEYS = ['biomeTheme'] as const;
const SNAPSHOT_OPT_KEYS = ['arenaEvents', 'pveState'] as const;
const INPUT_OPT_KEYS = ['downSkill', 'ultimate', 'throwItem', 'aimX', 'aimY'] as const;

function isValidFastBeltPlane(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isFiniteNum(val.minZ) &&
    isFiniteNum(val.maxZ) &&
    val.minZ < val.maxZ &&
    isFiniteNum(val.groundY) &&
    (val.biomeTheme === undefined || isStrLen(val.biomeTheme, 1, 32)) &&
    hasOnlyKnownKeys(val, 3, BELT_PLANE_OPT_KEYS)
  );
}

function isValidFastBlastZone(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isFiniteNum(val.left) &&
    isFiniteNum(val.right) &&
    isFiniteNum(val.top) &&
    isFiniteNum(val.bottom) &&
    val.left < val.right &&
    val.top < val.bottom &&
    hasOnlyKnownKeys(val, 4)
  );
}

function isValidFastArena(arena: unknown): boolean {
  if (!isPlainRecord(arena)) return false;
  if (
    !isInSet(arena.mapId, MAP_ID_SET) ||
    !isValidFastBlastZone(arena.blastZone) ||
    (arena.playableBounds !== undefined && !isValidFastBlastZone(arena.playableBounds)) ||
    (arena.worldBounds !== undefined && !isValidFastBlastZone(arena.worldBounds)) ||
    (arena.beltPlane !== undefined && !isValidFastBeltPlane(arena.beltPlane)) ||
    !Array.isArray(arena.platforms) ||
    arena.platforms.length > MAX_STAGE_PLATFORMS ||
    !Array.isArray(arena.props) ||
    arena.props.length > MAX_STAGE_PROPS ||
    (arena.lavaY !== null && !isFiniteNum(arena.lavaY)) ||
    typeof arena.suddenDeath !== 'boolean' ||
    typeof arena.shrinkWarning !== 'boolean' ||
    typeof arena.bumpBorder !== 'boolean' ||
    !isPosNum(arena.radius) ||
    !isPosNum(arena.baseRadius) ||
    !isPosNum(arena.minRadius) ||
    !isFiniteNum(arena.gravityX) ||
    !isFiniteNum(arena.gravityY) ||
    !isPosNum(arena.frictionMult) ||
    (arena.themeTint !== null && !isStrLen(arena.themeTint, 4, 16)) ||
    !hasOnlyKnownKeys(arena, 15, ARENA_OPT_KEYS)
  ) {
    return false;
  }
  for (let i = 0; i < arena.platforms.length; i++) {
    if (!isValidFastPlatform(arena.platforms[i])) return false;
  }
  for (let i = 0; i < arena.props.length; i++) {
    if (!isValidFastProp(arena.props[i])) return false;
  }
  return true;
}

/**
 * Fast allocation-light structural validator for high-frequency 30Hz SNAPSHOT frames.
 * Enforces full `SnapshotMessageSchema` / `ServerSnapshotSchema` `.strict()` field, enum,
 * range, finiteness, and unknown-key rejection parity without per-frame Zod allocation churn.
 */
export function isFastValidSnapshotMessage(raw: unknown): raw is SnapshotMessage {
  if (!isPlainRecord(raw) || raw.type !== 'SNAPSHOT' || !hasOnlyKnownKeys(raw, 2)) {
    return false;
  }
  const snap = raw.snapshot;
  if (!isPlainRecord(snap)) return false;

  if (
    !isNonNegInt(snap.tick) ||
    !isNonNegInt(snap.roundTick) ||
    !isInSet(snap.phase, GAME_PHASE_SET) ||
    !isNonNegNum(snap.phaseTimeLeftSec) ||
    !isNonNegInt(snap.round) ||
    !isPosInt(snap.totalRounds) ||
    !isValidFastArena(snap.arena) ||
    !Array.isArray(snap.players) ||
    snap.players.length > MAX_ACTIVE_COMBATANTS ||
    !Array.isArray(snap.entities) ||
    !Array.isArray(snap.zones) ||
    !Array.isArray(snap.events) ||
    !hasOnlyKnownKeys(snap, 11, SNAPSHOT_OPT_KEYS)
  ) {
    return false;
  }

  if (snap.arenaEvents !== undefined) {
    if (!Array.isArray(snap.arenaEvents) || snap.arenaEvents.length > MAX_ACTIVE_ARENA_EVENTS) {
      return false;
    }
    for (let i = 0; i < snap.arenaEvents.length; i++) {
      if (!isValidFastArenaEvent(snap.arenaEvents[i])) return false;
    }
  }

  if (snap.pveState !== undefined && !isValidFastPveState(snap.pveState)) {
    return false;
  }

  for (let i = 0; i < snap.players.length; i++) {
    if (!isValidFastPlayer(snap.players[i])) return false;
  }
  for (let i = 0; i < snap.entities.length; i++) {
    if (!isValidFastEntity(snap.entities[i])) return false;
  }
  for (let i = 0; i < snap.zones.length; i++) {
    if (!isValidFastZone(snap.zones[i])) return false;
  }
  for (let i = 0; i < snap.events.length; i++) {
    if (!isValidFastSensoryEvent(snap.events[i])) return false;
  }

  return true;
}

/**
 * Fast allocation-light structural validator for high-frequency 30Hz INPUT frames.
 * Enforces full `InputFrameMessageSchema` `.strict()` parity including optional-aware
 * unknown-key rejection across all 5 optional fields (`downSkill`, `ultimate`, `throwItem`,
 * `aimX`, `aimY`).
 */
export function isFastValidInputMessage(raw: unknown): raw is InputFrameMessage {
  if (!isPlainRecord(raw) || raw.type !== 'INPUT') return false;
  return (
    isNonNegInt(raw.seq) &&
    isFiniteInRange(raw.moveX, -1, 1) &&
    isFiniteInRange(raw.moveY, -1, 1) &&
    typeof raw.jump === 'boolean' &&
    typeof raw.attack === 'boolean' &&
    typeof raw.special === 'boolean' &&
    typeof raw.shield === 'boolean' &&
    (raw.downSkill === undefined || typeof raw.downSkill === 'boolean') &&
    (raw.ultimate === undefined || typeof raw.ultimate === 'boolean') &&
    (raw.throwItem === undefined || typeof raw.throwItem === 'boolean') &&
    (raw.aimX === undefined || isFiniteInRange(raw.aimX, -1, 1)) &&
    (raw.aimY === undefined || isFiniteInRange(raw.aimY, -1, 1)) &&
    hasOnlyKnownKeys(raw, 8, INPUT_OPT_KEYS)
  );
}

/**
 * Fast structural validator for `CLIENT_VISIBILITY` C2S control frames.
 * Enforces full `ClientVisibilityMessageSchema` `.strict()` parity.
 */
export function isFastValidClientVisibilityMessage(raw: unknown): raw is ClientVisibilityMessage {
  return (
    isPlainRecord(raw) &&
    raw.type === 'CLIENT_VISIBILITY' &&
    typeof raw.hidden === 'boolean' &&
    hasOnlyKnownKeys(raw, 2)
  );
}
