import { MAX_ACTIVE_COMBATANTS } from '../../constants/combat.js';
import { MAX_STAGE_PLATFORMS, MAX_STAGE_PROPS } from '../../constants/simulation.js';
import { MAX_ACTIVE_ARENA_EVENTS } from '../../events.js';
import { GAME_PHASES } from '../common.js';
import { isValidFastPveState } from '../fastEventValidators.js';
import type { PackedPveState } from '../pve.js';
import type { PongMessage, SnapshotMessage } from '../serverMessages.js';
import type { PackedArena } from '../snapshot.js';
import { decodeBinaryPong } from './hotFrames.js';
import * as IO from './io.js';
import * as Ent from './snapshotEntities.js';
import { readPackedPlayer, writePackedPlayer } from './snapshotPlayers.js';
import {
  readArenaHeader,
  readSensoryEvent,
  writeArenaHeader,
  writeSensoryEvent,
} from './snapshotSections.js';

function writeArena(w: IO.BinaryWriter, a: PackedArena): void {
  writeArenaHeader(w, a);
  w.u8(a.platforms.length);
  for (const p of a.platforms) Ent.writePackedPlatform(w, p);
  w.u8(a.props.length);
  for (const p of a.props) Ent.writePackedProp(w, p);
}

function readArena(r: IO.BinaryReader): PackedArena | null {
  const arena = readArenaHeader(r);
  if (!arena) return null;
  const platforms = r.list(r.u8(), MAX_STAGE_PLATFORMS, Ent.readPackedPlatform);
  const props = platforms ? r.list(r.u8(), MAX_STAGE_PROPS, Ent.readPackedProp) : null;
  if (!platforms || !props || r.failed) return null;
  arena.platforms = platforms;
  arena.props = props;
  return arena;
}

export function encodeBinarySnapshot(msg: SnapshotMessage): Uint8Array {
  const s = msg.snapshot;
  const w = new IO.BinaryWriter(2048);
  w.u8(IO.BIN_V1_OP_SNAPSHOT);
  w.vu(s.tick);
  w.vu(s.roundTick);
  w.en(s.phase, GAME_PHASES);
  w.num(s.phaseTimeLeftSec);
  w.vu(s.round);
  w.vu(s.totalRounds);
  w.u8(IO.optMask(s.arenaEvents, s.pveState));
  writeArena(w, s.arena);
  w.u8(s.players.length);
  for (const p of s.players) writePackedPlayer(w, p);
  w.vu(s.entities.length);
  for (const e of s.entities) Ent.writePackedEntity(w, e);
  w.vu(s.zones.length);
  for (const z of s.zones) Ent.writePackedZone(w, z);
  w.vu(s.events.length);
  for (const ev of s.events) writeSensoryEvent(w, ev);
  if (s.arenaEvents !== undefined) {
    w.u8(s.arenaEvents.length);
    for (const ev of s.arenaEvents) Ent.writeArenaEvent(w, ev);
  }
  if (s.pveState !== undefined) w.str(JSON.stringify(s.pveState));
  return w.toUint8Array();
}

export function decodeBinarySnapshot(bytes: Uint8Array): SnapshotMessage | null {
  if (
    bytes.byteLength < 8 ||
    bytes.byteLength > IO.MAX_BINARY_SNAPSHOT_BYTES ||
    bytes[0] !== IO.BIN_V1_OP_SNAPSHOT
  ) {
    return null;
  }
  const r = new IO.BinaryReader(bytes);
  r.u8();
  const snapshot: SnapshotMessage['snapshot'] = {
    tick: r.vu(),
    roundTick: r.vu(),
    phase: r.en(GAME_PHASES),
    phaseTimeLeftSec: r.numIn(0),
    round: r.vu(),
    totalRounds: r.vu(1),
    arena: null as unknown as PackedArena,
    players: [],
    entities: [],
    zones: [],
    events: [],
  };
  const opt = r.mask8(2);
  const arena = r.failed ? null : readArena(r);
  const players = arena ? r.list(r.u8(), MAX_ACTIVE_COMBATANTS, readPackedPlayer) : null;
  const entities = players ? r.list(r.vu(), IO.MAX_BINARY_ENTITIES, Ent.readPackedEntity) : null;
  const zones = entities ? r.list(r.vu(), IO.MAX_BINARY_ZONES, Ent.readPackedZone) : null;
  const events = zones ? r.list(r.vu(), IO.MAX_BINARY_EVENTS, readSensoryEvent) : null;
  if (!arena || !players || !entities || !zones || !events) return null;
  snapshot.arena = arena;
  snapshot.players = players;
  snapshot.entities = entities;
  snapshot.zones = zones;
  snapshot.events = events;
  if (opt & 1) {
    const aEv = r.list(r.u8(), MAX_ACTIVE_ARENA_EVENTS, Ent.readArenaEvent);
    if (!aEv) return null;
    snapshot.arenaEvents = aEv;
  }
  if (opt & 2) {
    const raw = r.str(2, IO.MAX_BINARY_PVE_JSON_BYTES, IO.MAX_BINARY_PVE_JSON_BYTES);
    if (r.failed) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isValidFastPveState(parsed)) return null;
      snapshot.pveState = parsed as PackedPveState;
    } catch {
      return null;
    }
  }
  return r.isEof ? { type: 'SNAPSHOT', snapshot } : null;
}

export function decodeBinaryServerFrame(bytes: Uint8Array): SnapshotMessage | PongMessage | null {
  if (bytes.byteLength === 0) return null;
  if (bytes[0] === IO.BIN_V1_OP_SNAPSHOT) return decodeBinarySnapshot(bytes);
  if (bytes[0] === IO.BIN_V1_OP_PONG) return decodeBinaryPong(bytes);
  return null;
}
