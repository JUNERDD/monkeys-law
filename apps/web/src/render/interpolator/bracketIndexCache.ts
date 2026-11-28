import type {
  PackedArenaEvent,
  PackedEntity,
  PackedPlatform,
  PackedPlayer,
  PackedProp,
  PackedZone,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { indexById } from './entityLerp.js';

/**
 * Reusable ID-lookup maps for the currently active interpolation bracket so
 * 60fps sampling avoids per-frame Map allocations and redundant re-indexing.
 */
export class BracketIndexCache {
  readonly players = new Map<string, PackedPlayer>();
  readonly platforms = new Map<string, PackedPlatform>();
  readonly props = new Map<string, PackedProp>();
  readonly entities = new Map<string, PackedEntity>();
  readonly zones = new Map<string, PackedZone>();
  readonly arenaEvents = new Map<string, PackedArenaEvent>();

  private cachedPrevSnapshot: ServerSnapshot | null = null;
  private cachedPrevTick: number | null = null;
  private cachedNextTick: number | null = null;
  private reindexCount = 0;

  getReindexCount(): number {
    return this.reindexCount;
  }

  reset(): void {
    this.players.clear();
    this.platforms.clear();
    this.props.clear();
    this.entities.clear();
    this.zones.clear();
    this.arenaEvents.clear();
    this.cachedPrevSnapshot = null;
    this.cachedPrevTick = null;
    this.cachedNextTick = null;
    this.reindexCount = 0;
  }

  ensureIndexed(prevSnap: ServerSnapshot, nextSnap: ServerSnapshot): void {
    if (
      this.cachedPrevSnapshot === prevSnap &&
      this.cachedPrevTick === prevSnap.tick &&
      this.cachedNextTick === nextSnap.tick
    ) {
      return;
    }
    indexById(this.players, prevSnap.players);
    indexById(this.platforms, prevSnap.arena.platforms);
    indexById(this.props, prevSnap.arena.props);
    indexById(this.entities, prevSnap.entities);
    indexById(this.zones, prevSnap.zones);
    indexById(this.arenaEvents, prevSnap.arenaEvents);
    this.cachedPrevSnapshot = prevSnap;
    this.cachedPrevTick = prevSnap.tick;
    this.cachedNextTick = nextSnap.tick;
    this.reindexCount += 1;
  }
}
