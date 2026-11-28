import type { GamePhase, SnapshotWireMeta } from '@monkeys-law/shared';

/**
 * Zero-allocation rolling-window packet/snapshot loss monitor driven by
 * authoritative `0x93` `SnapshotWireMeta.serverDropped` (when present) or
 * strictly monotonic 30Hz server `ServerSnapshot.tick` (`world.matchTick`).
 *
 * - `0x93` delta frames record `lost = serverDropped`, `expected = 1 + lost` so
 *   healthy 15Hz/10Hz pacing and 5Hz modal phases report 0.0% packet loss.
 * - Legacy JSON / `0x91` frames skip gap accounting during non-full-rate modal
 *   phases and re-baseline cleanly on returning to 30Hz active/warmup phases.
 * - Protocol decode rejections are tracked separately via `recordProtocolError()`.
 */
export const DEFAULT_PACKET_LOSS_WINDOW_SIZE = 120;
const MAX_TICK_GAP_PER_SAMPLE = 600;

function isFullRatePhase(phase: GamePhase): boolean {
  return (
    phase === 'LOBBY_WARMUP' ||
    phase === 'ROUND_INTRO' ||
    phase === 'ROUND_ACTIVE' ||
    phase === 'WAVE_CLEAR'
  );
}

export class PacketLossMonitor {
  private readonly windowSize: number;
  private readonly expectedRing: Uint32Array;
  private readonly lostRing: Uint32Array;
  private cursor = 0;
  private count = 0;
  private sumExpected = 0;
  private sumLost = 0;
  private lastTick: number | null = null;
  private lastWireSeq: number | null = null;
  private lastPhaseWasModal = false;
  private protocolErrorCount = 0;
  private connected = false;

  constructor(windowSize = DEFAULT_PACKET_LOSS_WINDOW_SIZE) {
    this.windowSize = Math.max(1, Math.trunc(windowSize));
    this.expectedRing = new Uint32Array(this.windowSize);
    this.lostRing = new Uint32Array(this.windowSize);
  }

  reset(): void {
    this.clearWindow();
    this.lastTick = null;
    this.lastWireSeq = null;
    this.lastPhaseWasModal = false;
    this.protocolErrorCount = 0;
    this.connected = false;
  }

  markConnected(): void {
    this.clearWindow();
    this.lastTick = null;
    this.lastWireSeq = null;
    this.lastPhaseWasModal = false;
    this.connected = true;
  }

  resetWindow(): void {
    const wasActive = this.connected || this.lastTick !== null || this.lastWireSeq !== null;
    this.clearWindow();
    this.lastTick = null;
    this.lastWireSeq = null;
    this.lastPhaseWasModal = false;
    if (wasActive) {
      this.connected = true;
    }
  }

  recordProtocolError(): void {
    this.protocolErrorCount += 1;
  }

  getProtocolErrorCount(): number {
    return this.protocolErrorCount;
  }

  recordSnapshotTick(tick: number, wireMeta?: SnapshotWireMeta, phase?: GamePhase): void {
    if (!Number.isFinite(tick) || tick < 0) return;
    const intTick = Math.trunc(tick);

    if (wireMeta !== undefined) {
      if (!Number.isFinite(wireMeta.wireSeq) || wireMeta.wireSeq < 0) return;
      const seq = Math.trunc(wireMeta.wireSeq);
      if (this.lastWireSeq !== null) {
        if (seq === this.lastWireSeq) return;
        if (seq < this.lastWireSeq) {
          this.clearWindow();
          this.lastWireSeq = seq;
          this.lastTick = intTick;
          this.lastPhaseWasModal = false;
          return;
        }
      }
      this.lastWireSeq = seq;
      this.lastTick = intTick;
      this.lastPhaseWasModal = false;
      const rawDropped = Number.isFinite(wireMeta.serverDropped)
        ? Math.trunc(wireMeta.serverDropped)
        : 0;
      const lost = Math.min(MAX_TICK_GAP_PER_SAMPLE, Math.max(0, rawDropped));
      const expected = 1 + lost;
      this.pushSample(expected, lost);
      return;
    }

    if (phase !== undefined && !isFullRatePhase(phase)) {
      this.lastTick = intTick;
      this.lastPhaseWasModal = true;
      return;
    }

    if (this.lastPhaseWasModal) {
      this.lastPhaseWasModal = false;
      this.lastTick = intTick;
      return;
    }

    if (this.lastTick === null) {
      this.lastTick = intTick;
      return;
    }

    const delta = intTick - this.lastTick;
    if (delta === 0) return;
    if (delta < 0) {
      this.clearWindow();
      this.lastTick = intTick;
      return;
    }

    this.lastTick = intTick;
    const expected = delta > MAX_TICK_GAP_PER_SAMPLE ? MAX_TICK_GAP_PER_SAMPLE : delta;
    const lost = expected - 1;
    this.pushSample(expected, lost);
  }

  getLossPct(): number | null {
    if (!this.connected && this.lastTick === null && this.lastWireSeq === null) {
      return null;
    }
    if (this.sumExpected <= 0) {
      return 0;
    }
    const rawPct = (this.sumLost / this.sumExpected) * 100;
    return Math.min(100, Math.max(0, Math.round(rawPct * 10) / 10));
  }

  private pushSample(expected: number, lost: number): void {
    if (this.count === this.windowSize) {
      this.sumExpected -= this.expectedRing[this.cursor] ?? 0;
      this.sumLost -= this.lostRing[this.cursor] ?? 0;
    } else {
      this.count += 1;
    }

    this.expectedRing[this.cursor] = expected;
    this.lostRing[this.cursor] = lost;
    this.sumExpected += expected;
    this.sumLost += lost;
    this.cursor = (this.cursor + 1) % this.windowSize;
  }

  private clearWindow(): void {
    this.expectedRing.fill(0);
    this.lostRing.fill(0);
    this.cursor = 0;
    this.count = 0;
    this.sumExpected = 0;
    this.sumLost = 0;
  }
}
