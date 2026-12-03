import { MAX_ACTIVE_COMBATANTS } from '../constants/combat.js';
import { MAX_STAGE_PLATFORMS, MAX_STAGE_PROPS } from '../constants/simulation.js';
import { MAX_ACTIVE_ARENA_EVENTS } from '../events.js';
import { GAME_PHASES } from '../protocol/common.js';
import { isValidFastPveState } from '../protocol/fastEventValidators.js';
import { decodeBinaryPong } from '../protocol/binary/hotFrames.js';
import * as IO from '../protocol/binary/io.js';
import { decodeBinarySnapshot } from '../protocol/binary/snapshotCodec.js';
import { readPlayerDynamic, readPlayerStatic } from '../protocol/binary/snapshotDeltaPlayers.js';
import {
  DELTA_FLAG_ARENA_EVENTS,
  DELTA_FLAG_KEYFRAME,
  DELTA_FLAG_PLATFORMS_FULL,
  DELTA_FLAG_PROPS_FULL,
  DELTA_PVE_MASK,
  DELTA_PVE_SHIFT,
  DELTA_PVE_UNCHANGED,
  DELTA_PVE_UPDATED,
  PLAYER_TAG_DEFINE,
  PLAYER_TAG_RESERVED,
  type CachedPlayerStatic,
} from '../protocol/binary/snapshotDeltaTypes.js';
import * as Ent from '../protocol/binary/snapshotEntities.js';
import { readArenaHeader, readSensoryEvent } from '../protocol/binary/snapshotSections.js';

// ---------------------------------------------------------------------------
// Stateless `bin_v1` Binary Server Frame Classifier for Dual-Channel P2P
// ---------------------------------------------------------------------------

export type P2pBinaryFrameClass = 'pong' | 'reliable_snapshot' | 'unreliable_delta' | 'invalid';

export interface P2pBinaryFrameInspection {
  readonly kind: P2pBinaryFrameClass;
  readonly wireSeq: number;
}

const INVALID_FRAME: P2pBinaryFrameInspection = Object.freeze({
  kind: 'invalid',
  wireSeq: 0,
});

const PONG_FRAME: P2pBinaryFrameInspection = Object.freeze({
  kind: 'pong',
  wireSeq: 0,
});

const FULL_SNAPSHOT_FRAME: P2pBinaryFrameInspection = Object.freeze({
  kind: 'reliable_snapshot',
  wireSeq: 0,
});

/**
 * Placeholder static player record used when walking `0x93` delta frames statelessly.
 * `readPlayerDynamic` copies fields from `stat` without branching its wire parsing on it.
 */
const PLACEHOLDER_PLAYER_STATIC: CachedPlayerStatic = Object.freeze({
  id: 'p',
  name: 'p',
  color: '#0000',
  fighterId: 'bramble',
  isBot: false,
  isHost: false,
  team: undefined,
  role: undefined,
  enemyKind: undefined,
  pveWeaponId: undefined,
  companionId: undefined,
});

function inspectPlatforms(r: IO.BinaryReader, full: boolean): { ok: boolean; changed: boolean } {
  if (full) {
    const platforms = r.list(r.u8(), MAX_STAGE_PLATFORMS, Ent.readPackedPlatform);
    return { ok: platforms !== null, changed: true };
  }
  const changedCount = r.u8(0, MAX_STAGE_PLATFORMS);
  if (r.failed) return { ok: false, changed: false };
  let lastIdx = -1;
  for (let i = 0; i < changedCount; i++) {
    const idx = r.u8();
    if (!r.check(idx > lastIdx && idx < MAX_STAGE_PLATFORMS)) {
      return { ok: false, changed: false };
    }
    if (!Ent.readPackedPlatform(r)) {
      return { ok: false, changed: false };
    }
    lastIdx = idx;
  }
  return { ok: !r.failed, changed: changedCount > 0 };
}

function inspectProps(r: IO.BinaryReader, full: boolean): { ok: boolean; changed: boolean } {
  if (full) {
    const props = r.list(r.u8(), MAX_STAGE_PROPS, Ent.readPackedProp);
    return { ok: props !== null, changed: true };
  }
  const changedCount = r.u8(0, MAX_STAGE_PROPS);
  if (r.failed) return { ok: false, changed: false };
  let lastIdx = -1;
  for (let i = 0; i < changedCount; i++) {
    const idx = r.u8();
    if (!r.check(idx > lastIdx && idx < MAX_STAGE_PROPS)) {
      return { ok: false, changed: false };
    }
    if (!Ent.readPackedProp(r)) {
      return { ok: false, changed: false };
    }
    lastIdx = idx;
  }
  return { ok: !r.failed, changed: changedCount > 0 };
}

function inspectPlayers(
  r: IO.BinaryReader,
  isKeyframe: boolean,
): { ok: boolean; hasDefine: boolean } {
  const count = r.u8(0, MAX_ACTIVE_COMBATANTS);
  if (r.failed) return { ok: false, hasDefine: false };
  let hasDefine = false;
  for (let i = 0; i < count; i++) {
    const tag = r.u8();
    if (r.failed || (tag & PLAYER_TAG_RESERVED) !== 0) {
      return { ok: false, hasDefine: false };
    }
    const isDefine = (tag & PLAYER_TAG_DEFINE) !== 0;
    let stat = PLACEHOLDER_PLAYER_STATIC;
    if (isDefine) {
      hasDefine = true;
      const parsed = readPlayerStatic(r);
      if (!parsed) return { ok: false, hasDefine: false };
      stat = parsed;
    } else if (isKeyframe) {
      return { ok: false, hasDefine: false };
    }
    if (!readPlayerDynamic(r, stat)) {
      return { ok: false, hasDefine: false };
    }
  }
  return { ok: !r.failed, hasDefine };
}

function inspectDeltaFrame(bytes: Uint8Array): P2pBinaryFrameInspection {
  if (bytes.byteLength < 8 || bytes.byteLength > IO.MAX_BINARY_SNAPSHOT_BYTES) {
    return INVALID_FRAME;
  }
  const r = new IO.BinaryReader(bytes);
  r.u8();
  const wireSeq = r.vu(1);
  r.vu(0); // serverDropped
  const flags = r.mask8(6);
  if (r.failed) return INVALID_FRAME;

  const isKeyframe = (flags & DELTA_FLAG_KEYFRAME) !== 0;
  const platformsFull = (flags & DELTA_FLAG_PLATFORMS_FULL) !== 0;
  const propsFull = (flags & DELTA_FLAG_PROPS_FULL) !== 0;
  const hasArenaEvents = (flags & DELTA_FLAG_ARENA_EVENTS) !== 0;
  const pveStateMode = (flags >> DELTA_PVE_SHIFT) & DELTA_PVE_MASK;

  if (
    pveStateMode === 3 ||
    (isKeyframe && (!platformsFull || !propsFull || pveStateMode === DELTA_PVE_UNCHANGED))
  ) {
    return INVALID_FRAME;
  }

  r.vu(); // tick
  r.vu(); // roundTick
  r.en(GAME_PHASES);
  r.numIn(0); // phaseTimeLeftSec
  r.vu(); // round
  r.vu(1); // totalRounds
  if (r.failed) return INVALID_FRAME;

  if (!readArenaHeader(r)) return INVALID_FRAME;

  const platforms = inspectPlatforms(r, platformsFull);
  if (!platforms.ok) return INVALID_FRAME;

  const props = inspectProps(r, propsFull);
  if (!props.ok) return INVALID_FRAME;

  const players = inspectPlayers(r, isKeyframe);
  if (!players.ok) return INVALID_FRAME;

  const entities = r.list(r.vu(), IO.MAX_BINARY_ENTITIES, Ent.readPackedEntity);
  const zones = entities ? r.list(r.vu(), IO.MAX_BINARY_ZONES, Ent.readPackedZone) : null;
  const events = zones ? r.list(r.vu(), IO.MAX_BINARY_EVENTS, readSensoryEvent) : null;
  if (!entities || !zones || !events) return INVALID_FRAME;

  if (hasArenaEvents) {
    const arenaEvents = r.list(r.u8(), MAX_ACTIVE_ARENA_EVENTS, Ent.readArenaEvent);
    if (!arenaEvents) return INVALID_FRAME;
  }

  if (pveStateMode === DELTA_PVE_UPDATED) {
    const raw = r.str(2, IO.MAX_BINARY_PVE_JSON_BYTES, IO.MAX_BINARY_PVE_JSON_BYTES);
    if (r.failed) return INVALID_FRAME;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isValidFastPveState(parsed)) return INVALID_FRAME;
    } catch {
      return INVALID_FRAME;
    }
  }

  if (!r.isEof) return INVALID_FRAME;

  // Steady-state PvP uses `DELTA_PVE_NONE` on every tick and must stay `unreliable_delta`
  // unless another baseline mutation or one-tick sensory event requires reliable delivery.
  const needsReliable =
    isKeyframe ||
    platformsFull ||
    platforms.changed ||
    propsFull ||
    props.changed ||
    hasArenaEvents ||
    pveStateMode === DELTA_PVE_UPDATED ||
    players.hasDefine ||
    events.length > 0;

  return {
    kind: needsReliable ? 'reliable_snapshot' : 'unreliable_delta',
    wireSeq,
  };
}

/**
 * Classifies an encoded `bin_v1` server-to-client binary frame (`0x91`, `0x92`, `0x93`)
 * for dual-channel WebRTC DataChannel routing without modifying the underlying wire format.
 */
export function inspectBinaryServerFrameForP2p(bytes: Uint8Array): P2pBinaryFrameInspection {
  if (bytes.byteLength === 0) return INVALID_FRAME;
  const op = bytes[0];
  if (op === IO.BIN_V1_OP_PONG) {
    return decodeBinaryPong(bytes) ? PONG_FRAME : INVALID_FRAME;
  }
  if (op === IO.BIN_V1_OP_SNAPSHOT) {
    return decodeBinarySnapshot(bytes) ? FULL_SNAPSHOT_FRAME : INVALID_FRAME;
  }
  if (op === IO.BIN_V1_OP_SNAPSHOT_DELTA) {
    return inspectDeltaFrame(bytes);
  }
  return INVALID_FRAME;
}
