// ---------------------------------------------------------------------------
// Per-Room Volatile RAM Compile Counters (Heavy Forge vs Lightweight Narrative)
// ---------------------------------------------------------------------------

const ONE_HOUR_MS = 60 * 60 * 1000;
export const MAX_MATCH_COUNTER_ENTRIES = 1024;

export class RoomCompileCounters {
  private readonly platformMatchCounts = new Map<string, number>();
  private readonly byokMatchCounts = new Map<string, number>();
  private readonly platformRoomHourlyTimestamps = new Map<string, number[]>();
  private readonly byokRoomHourlyTimestamps = new Map<string, number[]>();

  private readonly platformNarrativeMatchCounts = new Map<string, number>();
  private readonly byokNarrativeMatchCounts = new Map<string, number>();
  private readonly platformNarrativeHourlyTimestamps = new Map<string, number[]>();
  private readonly byokNarrativeHourlyTimestamps = new Map<string, number[]>();

  private readonly nowMs: () => number;
  private readonly maxMatchEntries: number;

  constructor(nowMs: () => number, maxMatchEntries: number = MAX_MATCH_COUNTER_ENTRIES) {
    this.nowMs = nowMs;
    this.maxMatchEntries = Math.max(1, Math.trunc(maxMatchEntries));
  }

  getPlatformMatchUsed(matchKey: string): number {
    return this.platformMatchCounts.get(matchKey) ?? 0;
  }

  getByokMatchUsed(matchKey: string): number {
    return this.byokMatchCounts.get(matchKey) ?? 0;
  }

  getPlatformHourlyUsed(roomId: string): number {
    return this.pruneAndCountHourly(this.platformRoomHourlyTimestamps, roomId);
  }

  getByokHourlyUsed(roomId: string): number {
    return this.pruneAndCountHourly(this.byokRoomHourlyTimestamps, roomId);
  }

  getPlatformNarrativeMatchUsed(matchKey: string): number {
    return this.platformNarrativeMatchCounts.get(matchKey) ?? 0;
  }

  getByokNarrativeMatchUsed(matchKey: string): number {
    return this.byokNarrativeMatchCounts.get(matchKey) ?? 0;
  }

  getPlatformNarrativeHourlyUsed(roomId: string): number {
    return this.pruneAndCountHourly(this.platformNarrativeHourlyTimestamps, roomId);
  }

  getByokNarrativeHourlyUsed(roomId: string): number {
    return this.pruneAndCountHourly(this.byokNarrativeHourlyTimestamps, roomId);
  }

  getMatchCounterSizes(): {
    readonly platform: number;
    readonly byok: number;
    readonly platformNarrative: number;
    readonly byokNarrative: number;
  } {
    return {
      platform: this.platformMatchCounts.size,
      byok: this.byokMatchCounts.size,
      platformNarrative: this.platformNarrativeMatchCounts.size,
      byokNarrative: this.byokNarrativeMatchCounts.size,
    };
  }

  recordPlatformCompile(matchKey: string, roomId: string): void {
    this.incrementBoundedMatchCount(this.platformMatchCounts, matchKey);
    this.recordHourlyTimestamp(this.platformRoomHourlyTimestamps, roomId);
  }

  recordByokCompile(matchKey: string, roomId: string): void {
    this.incrementBoundedMatchCount(this.byokMatchCounts, matchKey);
    this.recordHourlyTimestamp(this.byokRoomHourlyTimestamps, roomId);
  }

  recordPlatformNarrative(matchKey: string, roomId: string): void {
    this.incrementBoundedMatchCount(this.platformNarrativeMatchCounts, matchKey);
    this.recordHourlyTimestamp(this.platformNarrativeHourlyTimestamps, roomId);
  }

  recordByokNarrative(matchKey: string, roomId: string): void {
    this.incrementBoundedMatchCount(this.byokNarrativeMatchCounts, matchKey);
    this.recordHourlyTimestamp(this.byokNarrativeHourlyTimestamps, roomId);
  }

  clearMatch(roomId: string, matchId: string): void {
    const matchKey = `${roomId}:${matchId}`;
    this.platformMatchCounts.delete(matchKey);
    this.byokMatchCounts.delete(matchKey);
    this.platformNarrativeMatchCounts.delete(matchKey);
    this.byokNarrativeMatchCounts.delete(matchKey);
  }

  clearRoom(roomId: string): void {
    const prefix = `${roomId}:`;
    for (const map of [
      this.platformMatchCounts,
      this.byokMatchCounts,
      this.platformNarrativeMatchCounts,
      this.byokNarrativeMatchCounts,
    ]) {
      for (const key of map.keys()) {
        if (key.startsWith(prefix)) {
          map.delete(key);
        }
      }
    }
    this.platformRoomHourlyTimestamps.delete(roomId);
    this.byokRoomHourlyTimestamps.delete(roomId);
    this.platformNarrativeHourlyTimestamps.delete(roomId);
    this.byokNarrativeHourlyTimestamps.delete(roomId);
  }

  private incrementBoundedMatchCount(map: Map<string, number>, matchKey: string): void {
    const existing = map.get(matchKey);
    if (existing !== undefined) {
      map.set(matchKey, existing + 1);
      return;
    }
    while (map.size >= this.maxMatchEntries) {
      const oldestKey = map.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      map.delete(oldestKey);
    }
    map.set(matchKey, 1);
  }

  private pruneAndCountHourly(map: Map<string, number[]>, roomId: string): number {
    const cutoff = this.nowMs() - ONE_HOUR_MS;
    const list = map.get(roomId);
    if (!list || list.length === 0) {
      return 0;
    }
    let keepIdx = 0;
    while (keepIdx < list.length && (list[keepIdx] ?? 0) <= cutoff) {
      keepIdx += 1;
    }
    if (keepIdx > 0) {
      list.splice(0, keepIdx);
    }
    return list.length;
  }

  private recordHourlyTimestamp(map: Map<string, number[]>, roomId: string): void {
    let list = map.get(roomId);
    if (!list) {
      list = [];
      map.set(roomId, list);
    }
    list.push(this.nowMs());
  }
}
