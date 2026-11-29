import { MAX_ACTIVE_COMBATANTS } from '../../constants/combat.js';
import { MAX_STAGE_PLATFORMS, MAX_STAGE_PROPS } from '../../constants/simulation.js';
import { MAX_ACTIVE_ARENA_EVENTS } from '../../events.js';
import type { MapId, PackedPlatform, PackedProp } from '../../maps/types.js';
import { GAME_PHASES } from '../common.js';
import { isValidFastPveState } from '../fastEventValidators.js';
import type { PackedPveState } from '../pve.js';
import type { SnapshotMessage } from '../serverMessages.js';
import type { PackedPlayer } from '../snapshot.js';
import { decodeBinaryPong } from './hotFrames.js';
import * as IO from './io.js';
import { decodeBinarySnapshot } from './snapshotCodec.js';
import { clonePlatform, cloneProp } from './snapshotDeltaCompare.js';
import { readPlayerDynamic, readPlayerStatic } from './snapshotDeltaPlayers.js';
import {
  DELTA_FLAG_ARENA_EVENTS,
  DELTA_FLAG_KEYFRAME,
  DELTA_FLAG_PLATFORMS_FULL,
  DELTA_FLAG_PROPS_FULL,
  DELTA_PVE_MASK,
  DELTA_PVE_NONE,
  DELTA_PVE_SHIFT,
  DELTA_PVE_UNCHANGED,
  DELTA_PVE_UPDATED,
  PLAYER_STATIC_MAX_SLOTS,
  PLAYER_TAG_DEFINE,
  PLAYER_TAG_RESERVED,
  PLAYER_TAG_SLOT_MASK,
  type CachedPlayerStatic,
  type DecodedBinaryServerFrame,
} from './snapshotDeltaTypes.js';
import * as Ent from './snapshotEntities.js';
import { readArenaHeader, readSensoryEvent } from './snapshotSections.js';

/**
 * Per-connection stateful binary server frame decoder accepting `0x92` (`PONG`),
 * `0x91` (stateless full `SNAPSHOT`, also seeding baseline), and `0x93` (`SNAPSHOT_DELTA`).
 * Rejects malformed frames cleanly (`null`) without mutating existing baseline state.
 */
export class BinarySnapshotDecoder {
  private hasBaselineState = false;
  private baselineMapId: MapId | null = null;
  private baselinePlatforms: PackedPlatform[] = [];
  private baselineProps: PackedProp[] = [];
  // The immutable validated text can seed a fresh object for every caller.
  private baselinePveJson: string | undefined;
  private readonly playerStaticSlots: Array<CachedPlayerStatic | undefined> = Array.from(
    { length: PLAYER_STATIC_MAX_SLOTS },
    () => undefined,
  );

  reset(): void {
    this.hasBaselineState = false;
    this.baselineMapId = null;
    this.baselinePlatforms = [];
    this.baselineProps = [];
    this.baselinePveJson = undefined;
    this.playerStaticSlots.fill(undefined);
  }

  hasBaseline(): boolean {
    return this.hasBaselineState;
  }

  decode(bytes: Uint8Array): DecodedBinaryServerFrame | null {
    if (bytes.byteLength === 0) return null;
    const op = bytes[0];
    if (op === IO.BIN_V1_OP_PONG) {
      const pong = decodeBinaryPong(bytes);
      return pong ? { message: pong } : null;
    }
    if (op === IO.BIN_V1_OP_SNAPSHOT) {
      const msg = decodeBinarySnapshot(bytes);
      if (!msg) return null;
      this.hasBaselineState = true;
      this.baselineMapId = msg.snapshot.arena.mapId;
      this.baselinePlatforms = msg.snapshot.arena.platforms.map(clonePlatform);
      this.baselineProps = msg.snapshot.arena.props.map(cloneProp);
      this.baselinePveJson = JSON.stringify(msg.snapshot.pveState);
      this.playerStaticSlots.fill(undefined);
      return { message: msg };
    }
    if (op === IO.BIN_V1_OP_SNAPSHOT_DELTA) {
      return this.decodeDelta(bytes);
    }
    return null;
  }

  private decodeDelta(bytes: Uint8Array): DecodedBinaryServerFrame | null {
    if (bytes.byteLength < 8 || bytes.byteLength > IO.MAX_BINARY_SNAPSHOT_BYTES) {
      return null;
    }
    const r = new IO.BinaryReader(bytes);
    r.u8();
    const wireSeq = r.vu(1);
    const serverDropped = r.vu(0);
    const flags = r.mask8(6);
    if (r.failed) return null;

    const isKeyframe = (flags & DELTA_FLAG_KEYFRAME) !== 0;
    const platformsFull = (flags & DELTA_FLAG_PLATFORMS_FULL) !== 0;
    const propsFull = (flags & DELTA_FLAG_PROPS_FULL) !== 0;
    const hasArenaEvents = (flags & DELTA_FLAG_ARENA_EVENTS) !== 0;
    const pveStateMode = (flags >> DELTA_PVE_SHIFT) & DELTA_PVE_MASK;

    if (
      pveStateMode === 3 ||
      (!isKeyframe && !this.hasBaselineState) ||
      (isKeyframe && (!platformsFull || !propsFull || pveStateMode === DELTA_PVE_UNCHANGED)) ||
      (!isKeyframe && pveStateMode === DELTA_PVE_UNCHANGED && this.baselinePveJson === undefined)
    ) {
      return null;
    }

    const tick = r.vu();
    const roundTick = r.vu();
    const phase = r.en(GAME_PHASES);
    const phaseTimeLeftSec = r.numIn(0);
    const round = r.vu();
    const totalRounds = r.vu(1);
    if (r.failed) return null;

    const arena = readArenaHeader(r);
    if (!arena || (!isKeyframe && arena.mapId !== this.baselineMapId)) {
      return null;
    }

    const platforms = this.readPlatforms(r, platformsFull);
    if (!platforms) return null;
    arena.platforms = platforms.map(clonePlatform);

    const props = this.readProps(r, propsFull);
    if (!props) return null;
    arena.props = props.map(cloneProp);

    const pendingSlotUpdates = new Map<number, CachedPlayerStatic>();
    const players = this.readPlayers(r, isKeyframe, pendingSlotUpdates);
    if (!players) return null;

    const entities = r.list(r.vu(), IO.MAX_BINARY_ENTITIES, Ent.readPackedEntity);
    const zones = entities ? r.list(r.vu(), IO.MAX_BINARY_ZONES, Ent.readPackedZone) : null;
    const events = zones ? r.list(r.vu(), IO.MAX_BINARY_EVENTS, readSensoryEvent) : null;
    if (!entities || !zones || !events) return null;

    const snapshot: SnapshotMessage['snapshot'] = {
      tick,
      roundTick,
      phase,
      phaseTimeLeftSec,
      round,
      totalRounds,
      arena,
      players,
      entities,
      zones,
      events,
    };

    if (hasArenaEvents) {
      const arenaEvents = r.list(r.u8(), MAX_ACTIVE_ARENA_EVENTS, Ent.readArenaEvent);
      if (!arenaEvents) return null;
      snapshot.arenaEvents = arenaEvents;
    }

    let nextPveJson = this.baselinePveJson;
    if (pveStateMode === DELTA_PVE_NONE) {
      nextPveJson = undefined;
    } else if (pveStateMode === DELTA_PVE_UNCHANGED) {
      snapshot.pveState = JSON.parse(this.baselinePveJson!) as PackedPveState;
    } else if (pveStateMode === DELTA_PVE_UPDATED) {
      const raw = r.str(2, IO.MAX_BINARY_PVE_JSON_BYTES, IO.MAX_BINARY_PVE_JSON_BYTES);
      if (r.failed) return null;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!isValidFastPveState(parsed)) return null;
        const pveState = parsed as PackedPveState;
        snapshot.pveState = pveState;
        nextPveJson = raw;
      } catch {
        return null;
      }
    }

    if (!r.isEof) return null;

    // Commit decoded baseline atomically only after full frame validation + EOF.
    this.hasBaselineState = true;
    this.baselineMapId = arena.mapId;
    this.baselinePlatforms = platforms;
    this.baselineProps = props;
    this.baselinePveJson = nextPveJson;
    if (isKeyframe) {
      this.playerStaticSlots.fill(undefined);
    }
    for (const [slot, stat] of pendingSlotUpdates) {
      this.playerStaticSlots[slot] = stat;
    }

    return {
      message: { type: 'SNAPSHOT', snapshot },
      wireMeta: { wireSeq, serverDropped },
    };
  }

  private readPlatforms(r: IO.BinaryReader, full: boolean): PackedPlatform[] | null {
    if (full) {
      return r.list(r.u8(), MAX_STAGE_PLATFORMS, Ent.readPackedPlatform);
    }
    const changedCount = r.u8(0, this.baselinePlatforms.length);
    if (r.failed) return null;
    if (changedCount === 0) return this.baselinePlatforms;
    const platforms = this.baselinePlatforms.slice();
    let lastIdx = -1;
    for (let i = 0; i < changedCount; i++) {
      const idx = r.u8();
      if (!r.check(idx > lastIdx && idx < platforms.length)) return null;
      const updated = Ent.readPackedPlatform(r);
      if (!updated || !r.check(updated.id === platforms[idx]!.id)) return null;
      platforms[idx] = updated;
      lastIdx = idx;
    }
    return platforms;
  }

  private readProps(r: IO.BinaryReader, full: boolean): PackedProp[] | null {
    if (full) {
      return r.list(r.u8(), MAX_STAGE_PROPS, Ent.readPackedProp);
    }
    const changedCount = r.u8(0, this.baselineProps.length);
    if (r.failed) return null;
    if (changedCount === 0) return this.baselineProps;
    const props = this.baselineProps.slice();
    let lastIdx = -1;
    for (let i = 0; i < changedCount; i++) {
      const idx = r.u8();
      if (!r.check(idx > lastIdx && idx < props.length)) return null;
      const updated = Ent.readPackedProp(r);
      if (!updated || !r.check(updated.id === props[idx]!.id)) return null;
      props[idx] = updated;
      lastIdx = idx;
    }
    return props;
  }

  private readPlayers(
    r: IO.BinaryReader,
    isKeyframe: boolean,
    pendingSlotUpdates: Map<number, CachedPlayerStatic>,
  ): PackedPlayer[] | null {
    const count = r.u8(0, MAX_ACTIVE_COMBATANTS);
    if (r.failed) return null;
    const players: PackedPlayer[] = [];
    for (let i = 0; i < count; i++) {
      const tag = r.u8();
      if (r.failed || (tag & PLAYER_TAG_RESERVED) !== 0) return null;
      const isDefine = (tag & PLAYER_TAG_DEFINE) !== 0;
      const slot = tag & PLAYER_TAG_SLOT_MASK;
      let stat: CachedPlayerStatic | undefined;
      if (isDefine) {
        const parsed = readPlayerStatic(r);
        if (!parsed) return null;
        pendingSlotUpdates.set(slot, parsed);
        stat = parsed;
      } else {
        if (isKeyframe) return null;
        stat = pendingSlotUpdates.get(slot) ?? this.playerStaticSlots[slot];
        if (!stat) return null;
      }
      const player = readPlayerDynamic(r, stat);
      if (!player) return null;
      players.push(player);
    }
    return players;
  }
}
