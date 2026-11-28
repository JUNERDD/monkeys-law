import type { MapId, PackedPlatform, PackedProp } from '../../maps/types.js';
import { GAME_PHASES } from '../common.js';
import type { SnapshotMessage } from '../serverMessages.js';
import type { PackedPlayer } from '../snapshot.js';
import * as IO from './io.js';
import {
  arePlatformsEqual,
  arePlayerStaticEqual,
  arePropsEqual,
  clampNonNegSafeInt,
  clonePlatform,
  cloneProp,
  extractPlayerStatic,
  hasSamePlatformLayout,
  hasSamePropLayout,
} from './snapshotDeltaCompare.js';
import { writePlayerDynamic, writePlayerStatic } from './snapshotDeltaPlayers.js';
import {
  DELTA_FLAG_ARENA_EVENTS,
  DELTA_FLAG_KEYFRAME,
  DELTA_FLAG_PLATFORMS_FULL,
  DELTA_FLAG_PROPS_FULL,
  DELTA_PVE_NONE,
  DELTA_PVE_SHIFT,
  DELTA_PVE_UNCHANGED,
  DELTA_PVE_UPDATED,
  PLAYER_STATIC_MAX_SLOTS,
  PLAYER_TAG_DEFINE,
  type BinarySnapshotEncodeOptions,
  type CachedPlayerStatic,
} from './snapshotDeltaTypes.js';
import * as Ent from './snapshotEntities.js';
import { writeArenaHeader, writeSensoryEvent } from './snapshotSections.js';

interface PlayerSlotEntry {
  readonly slot: number;
  readonly data: CachedPlayerStatic;
}

interface StagedPlayerCacheCommit {
  readonly nextCache: Map<string, PlayerSlotEntry> | null;
  readonly nextOwners: Array<string | undefined> | null;
}

/**
 * Per-connection stateful binary snapshot delta encoder (`0x93`).
 * Maintains platform/prop baselines, serialized `pveState` deduplication, and a bounded
 * 64-slot player static roster table. State commits atomically only after encoding succeeds.
 */
export class BinarySnapshotEncoder {
  private wireSeq = 0;
  private hasBaseline = false;
  private baselineMapId: MapId | null = null;
  private baselinePlatforms: PackedPlatform[] = [];
  private baselineProps: PackedProp[] = [];
  private lastPveStateJson: string | undefined = undefined;
  private playerStaticCache = new Map<string, PlayerSlotEntry>();
  private slotOwners: Array<string | undefined> = Array.from(
    { length: PLAYER_STATIC_MAX_SLOTS },
    () => undefined,
  );

  reset(): void {
    this.wireSeq = 0;
    this.hasBaseline = false;
    this.baselineMapId = null;
    this.baselinePlatforms = [];
    this.baselineProps = [];
    this.lastPveStateJson = undefined;
    this.playerStaticCache.clear();
    this.slotOwners.fill(undefined);
  }

  getWireSeq(): number {
    return this.wireSeq;
  }

  encode(msg: SnapshotMessage, options?: BinarySnapshotEncodeOptions): Uint8Array {
    const s = msg.snapshot;
    const a = s.arena;
    const nextWireSeq = this.wireSeq + 1;
    const serverDropped = clampNonNegSafeInt(options?.serverDropped);
    const isKeyframe =
      !this.hasBaseline || options?.forceKeyframe === true || this.baselineMapId !== a.mapId;

    const platformsFull = isKeyframe || !hasSamePlatformLayout(this.baselinePlatforms, a.platforms);
    const changedPlatformIndices: number[] = [];
    if (!platformsFull) {
      for (let i = 0; i < a.platforms.length; i++) {
        if (!arePlatformsEqual(this.baselinePlatforms[i]!, a.platforms[i]!)) {
          changedPlatformIndices.push(i);
        }
      }
    }

    const propsFull = isKeyframe || !hasSamePropLayout(this.baselineProps, a.props);
    const changedPropIndices: number[] = [];
    if (!propsFull) {
      for (let i = 0; i < a.props.length; i++) {
        if (!arePropsEqual(this.baselineProps[i]!, a.props[i]!)) {
          changedPropIndices.push(i);
        }
      }
    }

    let pveStateMode: number;
    let pveJson: string | undefined;
    if (s.pveState === undefined) {
      pveStateMode = DELTA_PVE_NONE;
    } else {
      pveJson = JSON.stringify(s.pveState);
      pveStateMode =
        !isKeyframe && this.lastPveStateJson !== undefined && pveJson === this.lastPveStateJson
          ? DELTA_PVE_UNCHANGED
          : DELTA_PVE_UPDATED;
    }

    const flags =
      (isKeyframe ? DELTA_FLAG_KEYFRAME : 0) |
      (platformsFull ? DELTA_FLAG_PLATFORMS_FULL : 0) |
      (propsFull ? DELTA_FLAG_PROPS_FULL : 0) |
      (s.arenaEvents !== undefined ? DELTA_FLAG_ARENA_EVENTS : 0) |
      (pveStateMode << DELTA_PVE_SHIFT);

    const w = new IO.BinaryWriter(isKeyframe ? 2048 : 512);
    w.u8(IO.BIN_V1_OP_SNAPSHOT_DELTA);
    w.vu(nextWireSeq);
    w.vu(serverDropped);
    w.u8(flags);

    w.vu(s.tick);
    w.vu(s.roundTick);
    w.en(s.phase, GAME_PHASES);
    w.num(s.phaseTimeLeftSec);
    w.vu(s.round);
    w.vu(s.totalRounds);

    writeArenaHeader(w, a);
    if (platformsFull) {
      w.u8(a.platforms.length);
      for (const p of a.platforms) Ent.writePackedPlatform(w, p);
    } else {
      w.u8(changedPlatformIndices.length);
      for (const idx of changedPlatformIndices) {
        w.u8(idx);
        Ent.writePackedPlatform(w, a.platforms[idx]!);
      }
    }

    if (propsFull) {
      w.u8(a.props.length);
      for (const p of a.props) Ent.writePackedProp(w, p);
    } else {
      w.u8(changedPropIndices.length);
      for (const idx of changedPropIndices) {
        w.u8(idx);
        Ent.writePackedProp(w, a.props[idx]!);
      }
    }

    const playerCommit = this.writePlayers(w, s.players, isKeyframe);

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
    if (pveStateMode === DELTA_PVE_UPDATED) {
      w.str(pveJson!);
    }

    const out = w.toUint8Array();

    // Commit state atomically after serialization succeeds.
    this.wireSeq = nextWireSeq;
    this.hasBaseline = true;
    this.baselineMapId = a.mapId;
    if (platformsFull) {
      this.baselinePlatforms = a.platforms.map(clonePlatform);
    } else {
      for (const idx of changedPlatformIndices) {
        this.baselinePlatforms[idx] = clonePlatform(a.platforms[idx]!);
      }
    }
    if (propsFull) {
      this.baselineProps = a.props.map(cloneProp);
    } else {
      for (const idx of changedPropIndices) {
        this.baselineProps[idx] = cloneProp(a.props[idx]!);
      }
    }
    if (pveStateMode === DELTA_PVE_NONE) {
      this.lastPveStateJson = undefined;
    } else if (pveStateMode === DELTA_PVE_UPDATED) {
      this.lastPveStateJson = pveJson;
    }
    this.commitPlayerCache(playerCommit, s.players);
    return out;
  }

  private writePlayers(
    w: IO.BinaryWriter,
    players: readonly PackedPlayer[],
    isKeyframe: boolean,
  ): StagedPlayerCacheCommit {
    w.u8(players.length);
    if (isKeyframe) {
      const nextCache = new Map<string, PlayerSlotEntry>();
      const nextOwners: Array<string | undefined> = Array.from(
        { length: PLAYER_STATIC_MAX_SLOTS },
        () => undefined,
      );
      let nextFreeSlot = 0;
      for (const p of players) {
        const existing = nextCache.get(p.id);
        let slot: number;
        if (existing) {
          slot = existing.slot;
        } else {
          if (nextFreeSlot >= PLAYER_STATIC_MAX_SLOTS) {
            throw new RangeError('Player static slot table exhausted on keyframe');
          }
          slot = nextFreeSlot++;
        }
        w.u8(PLAYER_TAG_DEFINE | slot);
        writePlayerStatic(w, p);
        writePlayerDynamic(w, p);
        nextCache.set(p.id, { slot, data: extractPlayerStatic(p) });
        nextOwners[slot] = p.id;
      }
      return { nextCache, nextOwners };
    }

    let overlayCache: Map<string, PlayerSlotEntry> | null = null;
    let overlayOwners: Array<string | undefined> | null = null;
    let activeIds: Set<string> | null = null;

    for (const p of players) {
      const cache = overlayCache ?? this.playerStaticCache;
      const existing = cache.get(p.id);
      if (existing && arePlayerStaticEqual(existing.data, p)) {
        w.u8(existing.slot);
        writePlayerDynamic(w, p);
        continue;
      }
      if (!overlayCache) {
        overlayCache = new Map(this.playerStaticCache);
        overlayOwners = this.slotOwners.slice();
        activeIds = new Set<string>();
        for (const active of players) activeIds.add(active.id);
      }
      let slot: number;
      if (existing) {
        slot = existing.slot;
        overlayCache.delete(p.id);
      } else {
        slot = this.allocateOrEvictSlot(overlayCache, overlayOwners!, activeIds!);
      }
      w.u8(PLAYER_TAG_DEFINE | slot);
      writePlayerStatic(w, p);
      writePlayerDynamic(w, p);
      overlayCache.set(p.id, { slot, data: extractPlayerStatic(p) });
      overlayOwners![slot] = p.id;
    }

    return { nextCache: overlayCache, nextOwners: overlayOwners };
  }

  private allocateOrEvictSlot(
    cache: Map<string, PlayerSlotEntry>,
    owners: Array<string | undefined>,
    activeIds: ReadonlySet<string>,
  ): number {
    const freeIdx = owners.indexOf(undefined);
    if (freeIdx !== -1) return freeIdx;
    for (const [candidateId, candidateEntry] of cache) {
      if (!activeIds.has(candidateId)) {
        cache.delete(candidateId);
        owners[candidateEntry.slot] = undefined;
        return candidateEntry.slot;
      }
    }
    throw new RangeError('Player static slot table exhausted');
  }

  private commitPlayerCache(
    commit: StagedPlayerCacheCommit,
    players: readonly PackedPlayer[],
  ): void {
    if (commit.nextCache && commit.nextOwners) {
      this.playerStaticCache = commit.nextCache;
      this.slotOwners = commit.nextOwners;
    }
    for (const p of players) {
      const entry = this.playerStaticCache.get(p.id);
      if (entry) {
        this.playerStaticCache.delete(p.id);
        this.playerStaticCache.set(p.id, entry);
      }
    }
  }
}
