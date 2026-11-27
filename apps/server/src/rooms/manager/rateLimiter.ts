import { LOCAL_IP_BUCKET, ONE_MINUTE_MS } from './types.js';
import type { RoomInstance } from '../roomInstance.js';

export interface RoomCreationLimits {
  readonly maxRooms: number;
  readonly maxCreatesPerIpPerMinute: number;
  readonly maxPendingUnjoinedPerIp: number;
  readonly nowMs: () => number;
}

export type ReservationResult =
  | { readonly ok: true; readonly ipKey: string }
  | {
      readonly ok: false;
      readonly code: 'RATE_LIMITED' | 'ROOM_LIMIT_REACHED';
      readonly message: string;
    };

/**
 * Synchronous pre-await admission guard and in-flight reservation ledger for room creation.
 * Eliminates async TOCTOU bursts across `checkStaticGate` and `RoomInstance.create`.
 */
export class RoomCreationRateLimiter {
  private readonly limits: RoomCreationLimits;
  private readonly ipCreateTimestamps = new Map<string, number[]>();
  private readonly inFlightCreatesByIp = new Map<string, number>();
  private inFlightGlobalCreates = 0;

  constructor(limits: RoomCreationLimits) {
    this.limits = limits;
  }

  getRateLimitBucketCount(): number {
    return this.ipCreateTimestamps.size;
  }

  getInFlightCounts(): { readonly global: number; readonly ipBuckets: number } {
    return {
      global: this.inFlightGlobalCreates,
      ipBuckets: this.inFlightCreatesByIp.size,
    };
  }

  private pruneStaleIpBuckets(cutoff: number): void {
    for (const [key, list] of this.ipCreateTimestamps) {
      let keepIdx = 0;
      while (keepIdx < list.length && (list[keepIdx] ?? 0) <= cutoff) {
        keepIdx += 1;
      }
      if (keepIdx >= list.length) {
        this.ipCreateTimestamps.delete(key);
      } else if (keepIdx > 0) {
        list.splice(0, keepIdx);
      }
    }
  }

  private countPendingUnjoinedForIp(
    roomsById: ReadonlyMap<string, RoomInstance>,
    ipKey: string,
  ): number {
    let count = 0;
    for (const room of roomsById.values()) {
      const roomCreatorKey = room.creatorIp ?? LOCAL_IP_BUCKET;
      if (room.isPendingUnjoined() && roomCreatorKey === ipKey) {
        count += 1;
      }
    }
    return count;
  }

  tryAcquireReservation(
    roomsById: ReadonlyMap<string, RoomInstance>,
    clientIp: string | null | undefined,
  ): ReservationResult {
    const now = this.limits.nowMs();
    this.pruneStaleIpBuckets(now - ONE_MINUTE_MS);

    const ipKey = clientIp ?? LOCAL_IP_BUCKET;
    const inFlightForIp = this.inFlightCreatesByIp.get(ipKey) ?? 0;

    // 1. Cap pending unjoined (0-human) + in-flight rooms per IP
    if (
      this.countPendingUnjoinedForIp(roomsById, ipKey) + inFlightForIp >=
      this.limits.maxPendingUnjoinedPerIp
    ) {
      return {
        ok: false,
        code: 'RATE_LIMITED',
        message:
          'Too many pending unjoined rooms from your IP. Join an existing room or wait briefly.',
      };
    }

    // 2. Per-IP sliding 60s creation rate limit including in-flight reservations
    const existingHits = this.ipCreateTimestamps.get(ipKey)?.length ?? 0;
    if (existingHits + inFlightForIp >= this.limits.maxCreatesPerIpPerMinute) {
      return {
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Room creation rate limit reached for your IP. Please try again shortly.',
      };
    }

    // 3. Global active + in-flight room capacity cap
    if (roomsById.size + this.inFlightGlobalCreates >= this.limits.maxRooms) {
      return {
        ok: false,
        code: 'ROOM_LIMIT_REACHED',
        message: `Maximum active room capacity (${this.limits.maxRooms}) reached.`,
      };
    }

    this.inFlightGlobalCreates += 1;
    this.inFlightCreatesByIp.set(ipKey, inFlightForIp + 1);
    return { ok: true, ipKey };
  }

  recordCreateHit(ipKey: string): void {
    const now = this.limits.nowMs();
    let list = this.ipCreateTimestamps.get(ipKey);
    if (!list) {
      list = [];
      this.ipCreateTimestamps.set(ipKey, list);
    }
    list.push(now);
  }

  releaseReservation(ipKey: string): void {
    this.inFlightGlobalCreates = Math.max(0, this.inFlightGlobalCreates - 1);
    const remainingForIp = (this.inFlightCreatesByIp.get(ipKey) ?? 0) - 1;
    if (remainingForIp <= 0) {
      this.inFlightCreatesByIp.delete(ipKey);
    } else {
      this.inFlightCreatesByIp.set(ipKey, remainingForIp);
    }
  }

  clear(): void {
    this.ipCreateTimestamps.clear();
    this.inFlightCreatesByIp.clear();
    this.inFlightGlobalCreates = 0;
  }
}
