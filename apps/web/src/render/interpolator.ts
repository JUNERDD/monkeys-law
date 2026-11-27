import { CLIENT_INTERP_DELAY_MS, CLIENT_SNAPSHOT_BUFFER_SIZE, clamp } from '@monkeys-law/shared';
import type {
  PackedArenaEvent,
  PackedEntity,
  PackedPlatform,
  PackedPlayer,
  PackedProp,
  PackedZone,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { applyLocalFeedbackToPlayer } from './arena/localInputFeedbackTracker.js';
import type { LocalFeedbackState } from './arena/localInputFeedbackTracker.js';
import {
  indexById,
  interpolateArenaEvent,
  interpolateEntity,
  interpolatePlatform,
  interpolatePlayer,
  interpolateProp,
  interpolateZone,
  lerp,
  mapIfChanged,
} from './interpolator/entityLerp.js';
import type { LocalPlayerPredictor } from './interpolator/localPredictor.js';
import { TELEPORT_SNAP_THRESHOLD } from './interpolator/types.js';
import type {
  InterpolatedFrame,
  SampleLocalFeedbackState,
  TimestampedSnapshot,
} from './interpolator/types.js';

export { TELEPORT_SNAP_THRESHOLD };
export type {
  InterpolatedFrame,
  LocalFeedbackState,
  SampleLocalFeedbackState,
  TimestampedSnapshot,
};

export const LOCAL_PLAYER_INTERP_DELAY_MS = 28;

interface MutableBracketPair {
  prev: TimestampedSnapshot;
  next: TimestampedSnapshot;
  t: number;
}

/**
 * Snapshot ring buffer interpolating remote entities at ~75ms delay while sampling
 * the local player at low delay or via an attached `LocalPlayerPredictor`.
 */
export class SnapshotInterpolator {
  readonly capacity: number;
  readonly delayMs: number;

  private readonly ring: (TimestampedSnapshot | undefined)[];
  private head = 0;
  private count = 0;
  private localPredictor: LocalPlayerPredictor | null = null;
  private readonly scratchPrevPlayers = new Map<string, PackedPlayer>();
  private readonly scratchPrevPlatforms = new Map<string, PackedPlatform>();
  private readonly scratchPrevProps = new Map<string, PackedProp>();
  private readonly scratchPrevEntities = new Map<string, PackedEntity>();
  private readonly scratchPrevZones = new Map<string, PackedZone>();
  private readonly scratchPrevArenaEvents = new Map<string, PackedArenaEvent>();
  private cachedBracketPrevSnapshot: ServerSnapshot | null = null;
  private cachedBracketPrevTick: number | null = null;
  private cachedBracketNextTick: number | null = null;
  private bracketReindexCount = 0;

  constructor(capacity = CLIENT_SNAPSHOT_BUFFER_SIZE, delayMs = CLIENT_INTERP_DELAY_MS) {
    this.capacity = Math.max(2, Math.floor(capacity));
    this.delayMs = Math.max(0, delayMs);
    this.ring = Array.from<TimestampedSnapshot | undefined>({ length: this.capacity });
  }

  get size(): number {
    return this.count;
  }

  getBracketReindexCount(): number {
    return this.bracketReindexCount;
  }

  attachLocalPredictor(predictor: LocalPlayerPredictor | null): void {
    this.localPredictor = predictor;
  }

  getLocalPredictor(): LocalPlayerPredictor | null {
    return this.localPredictor;
  }

  reset(): void {
    this.ring.fill(undefined);
    this.head = 0;
    this.count = 0;
    this.bracketReindexCount = 0;
    this.clearScratchMaps();
    this.localPredictor?.reset();
  }

  push(snapshot: ServerSnapshot, receivedAtMs: number): void {
    const latest = this.getLatest();
    const monotonicTime =
      latest !== null && receivedAtMs < latest.receivedAtMs ? latest.receivedAtMs : receivedAtMs;
    const entry: TimestampedSnapshot = { receivedAtMs: monotonicTime, snapshot };
    if (this.count < this.capacity) {
      this.ring[(this.head + this.count) % this.capacity] = entry;
      this.count += 1;
    } else {
      this.ring[this.head] = entry;
      this.head = (this.head + 1) % this.capacity;
    }
  }

  getLatest(): TimestampedSnapshot | null {
    if (this.count === 0) return null;
    return this.ring[(this.head + this.count - 1) % this.capacity] ?? null;
  }

  private getAt(logicalIndex: number): TimestampedSnapshot | undefined {
    if (logicalIndex < 0 || logicalIndex >= this.count) return undefined;
    return this.ring[(this.head + logicalIndex) % this.capacity];
  }

  private findBracket(
    targetTimeMs: number,
    oldest: TimestampedSnapshot,
    newest: TimestampedSnapshot,
  ): MutableBracketPair {
    if (targetTimeMs <= oldest.receivedAtMs) return { prev: oldest, next: oldest, t: 0 };
    if (targetTimeMs >= newest.receivedAtMs) return { prev: newest, next: newest, t: 1 };
    for (let i = this.count - 1; i >= 1; i--) {
      const next = this.getAt(i);
      const prev = this.getAt(i - 1);
      if (prev && next && prev.receivedAtMs <= targetTimeMs) {
        const span = next.receivedAtMs - prev.receivedAtMs;
        return {
          prev,
          next,
          t: span > 0 ? clamp((targetTimeMs - prev.receivedAtMs) / span, 0, 1) : 1,
        };
      }
    }
    return { prev: oldest, next: newest, t: 1 };
  }

  private sampleLocalPlayer(
    nowMs: number,
    oldest: TimestampedSnapshot,
    newest: TimestampedSnapshot,
    localFeedback: SampleLocalFeedbackState,
    allowLowDelayBracket: boolean,
  ): PackedPlayer | null {
    const pid = localFeedback.playerId;
    if (!pid) return null;
    if (localFeedback.predictedLocalPlayer?.id === pid) {
      return applyLocalFeedbackToPlayer(localFeedback.predictedLocalPlayer, localFeedback);
    }
    let fallback: PackedPlayer | null = null;
    if (allowLowDelayBracket) {
      const localDelay = Math.min(
        this.delayMs,
        Math.max(0, localFeedback.localDelayMs ?? LOCAL_PLAYER_INTERP_DELAY_MS),
      );
      const bracket = this.findBracket(nowMs - localDelay, oldest, newest);
      const nextLocal = bracket.next.snapshot.players.find((p) => p.id === pid);
      if (nextLocal) {
        fallback =
          bracket.prev === bracket.next
            ? nextLocal
            : interpolatePlayer(
                bracket.prev.snapshot.players.find((p) => p.id === pid),
                nextLocal,
                bracket.t,
              );
      }
    } else {
      fallback = newest.snapshot.players.find((p) => p.id === pid) ?? null;
    }
    if (this.localPredictor && localFeedback.predictionDtSec !== undefined) {
      const pred = this.localPredictor.sample(nowMs, localFeedback.predictionDtSec, pid, fallback);
      if (pred?.id === pid) return applyLocalFeedbackToPlayer(pred, localFeedback);
    }
    return allowLowDelayBracket && fallback
      ? applyLocalFeedbackToPlayer(fallback, localFeedback)
      : null;
  }

  private clearScratchMaps(): void {
    this.scratchPrevPlayers.clear();
    this.scratchPrevPlatforms.clear();
    this.scratchPrevProps.clear();
    this.scratchPrevEntities.clear();
    this.scratchPrevZones.clear();
    this.scratchPrevArenaEvents.clear();
    this.cachedBracketPrevSnapshot = null;
    this.cachedBracketPrevTick = null;
    this.cachedBracketNextTick = null;
  }

  private ensureBracketIndexed(prevSnap: ServerSnapshot, nextSnap: ServerSnapshot): void {
    if (
      this.cachedBracketPrevSnapshot === prevSnap &&
      this.cachedBracketPrevTick === prevSnap.tick &&
      this.cachedBracketNextTick === nextSnap.tick
    ) {
      return;
    }
    indexById(this.scratchPrevPlayers, prevSnap.players);
    indexById(this.scratchPrevPlatforms, prevSnap.arena.platforms);
    indexById(this.scratchPrevProps, prevSnap.arena.props);
    indexById(this.scratchPrevEntities, prevSnap.entities);
    indexById(this.scratchPrevZones, prevSnap.zones);
    indexById(this.scratchPrevArenaEvents, prevSnap.arenaEvents);
    this.cachedBracketPrevSnapshot = prevSnap;
    this.cachedBracketPrevTick = prevSnap.tick;
    this.cachedBracketNextTick = nextSnap.tick;
    this.bracketReindexCount += 1;
  }

  sample(nowMs: number, localFeedback?: SampleLocalFeedbackState): InterpolatedFrame | null {
    if (this.count === 0) return null;
    const renderTimeMs = nowMs - this.delayMs;
    const oldest = this.getAt(0);
    const newest = this.getAt(this.count - 1);
    if (!oldest || !newest) return null;

    if (this.count === 1 || renderTimeMs <= oldest.receivedAtMs) {
      const localOverride = localFeedback?.playerId
        ? this.sampleLocalPlayer(nowMs, oldest, newest, localFeedback, this.count >= 2)
        : null;
      return {
        snapshot: this.withLocalFeedback(oldest.snapshot, localFeedback, localOverride),
        renderTimeMs,
        alpha: 0,
        bufferedCount: this.count,
      };
    }
    if (renderTimeMs >= newest.receivedAtMs) {
      const localOverride = localFeedback?.playerId
        ? this.sampleLocalPlayer(nowMs, oldest, newest, localFeedback, false)
        : null;
      return {
        snapshot: this.withLocalFeedback(newest.snapshot, localFeedback, localOverride),
        renderTimeMs,
        alpha: 1,
        bufferedCount: this.count,
      };
    }

    const { prev, next, t } = this.findBracket(renderTimeMs, oldest, newest);
    const localOverride = localFeedback?.playerId
      ? this.sampleLocalPlayer(nowMs, oldest, newest, localFeedback, true)
      : null;
    this.ensureBracketIndexed(prev.snapshot, next.snapshot);

    const prevArena = prev.snapshot.arena;
    const nextArena = next.snapshot.arena;
    const interpolatedRadius =
      Math.abs(nextArena.radius - prevArena.radius) > TELEPORT_SNAP_THRESHOLD
        ? nextArena.radius
        : lerp(prevArena.radius, nextArena.radius, t);
    const sameMap = prevArena.mapId === nextArena.mapId;
    const interpolatedLavaY =
      sameMap &&
      prevArena.lavaY !== null &&
      nextArena.lavaY !== null &&
      Math.abs(nextArena.lavaY - prevArena.lavaY) <= TELEPORT_SNAP_THRESHOLD
        ? lerp(prevArena.lavaY, nextArena.lavaY, t)
        : nextArena.lavaY;
    const platforms = sameMap
      ? mapIfChanged(nextArena.platforms, this.scratchPrevPlatforms, t, interpolatePlatform)
      : nextArena.platforms;
    const props = sameMap
      ? mapIfChanged(nextArena.props, this.scratchPrevProps, t, interpolateProp)
      : nextArena.props;
    const entities = mapIfChanged(
      next.snapshot.entities,
      this.scratchPrevEntities,
      t,
      interpolateEntity,
    );
    const zones = mapIfChanged(next.snapshot.zones, this.scratchPrevZones, t, interpolateZone);
    const arenaEvents = next.snapshot.arenaEvents
      ? mapIfChanged(
          next.snapshot.arenaEvents,
          this.scratchPrevArenaEvents,
          t,
          interpolateArenaEvent,
        )
      : undefined;
    const players = next.snapshot.players.map((p) =>
      localOverride && p.id === localOverride.id
        ? localOverride
        : interpolatePlayer(this.scratchPrevPlayers.get(p.id), p, t, localFeedback),
    );
    const arenaChanged =
      interpolatedRadius !== nextArena.radius ||
      interpolatedLavaY !== nextArena.lavaY ||
      platforms !== nextArena.platforms ||
      props !== nextArena.props;

    return {
      snapshot: {
        ...next.snapshot,
        arena: arenaChanged
          ? { ...nextArena, radius: interpolatedRadius, lavaY: interpolatedLavaY, platforms, props }
          : nextArena,
        players,
        entities,
        zones,
        ...(arenaEvents !== undefined ? { arenaEvents } : {}),
      },
      renderTimeMs,
      alpha: t,
      bufferedCount: this.count,
    };
  }

  private withLocalFeedback(
    snapshot: ServerSnapshot,
    localFeedback?: LocalFeedbackState,
    localOverride?: PackedPlayer | null,
  ): ServerSnapshot {
    if (!localFeedback?.playerId) return snapshot;
    return {
      ...snapshot,
      players: snapshot.players.map((p) =>
        localOverride && p.id === localOverride.id
          ? localOverride
          : applyLocalFeedbackToPlayer(p, localFeedback),
      ),
    };
  }
}
