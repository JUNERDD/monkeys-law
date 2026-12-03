import { TICK_MS, type GamePhase, type SnapshotWireMeta } from '@monkeys-law/shared';

/**
 * Zero-allocation rolling-window effective packet/snapshot loss monitor driven by
 * authoritative `0x93` `SnapshotWireMeta` (`serverDropped + wireSeqGap`), foreground
 * post-stall (`>= 140ms`) coalesced-burst (`<= 8ms`) expiration, or strictly monotonic
 * 30Hz server `ServerSnapshot.tick` (`world.matchTick`).
 *
 * - `0x93` delta frames record `directLost = clamp(serverDropped + wireSeqGap)` so
 *   healthy 15Hz/10Hz pacing and 5Hz modal phases report 0.0% loss, while both server
 *   backpressure drops and WebRTC UDP `wireSeq` gaps surface accurately with zero
 *   double-counting.
 * - During visible full-rate phases (`LOBBY_WARMUP`, `ROUND_INTRO`, `ROUND_ACTIVE`,
 *   `WAVE_CLEAR`, `PVE_TOWN`), a `>= 140ms` inter-arrival stall with `directLost === 0`
 *   arms a coalesced-burst budget so immediately superseded frames arriving `<= 8ms`
 *   apart register as effective loss instead of reporting silent `0.0%`.
 * - Protocol decode rejections are tracked separately via `recordProtocolError()`.
 */
export const DEFAULT_PACKET_LOSS_WINDOW_SIZE = 120;
export const TCP_STALL_THRESHOLD_MS = 140;
export const COALESCED_BURST_MAX_GAP_MS = 8;
const MAX_TICK_GAP_PER_SAMPLE = 600;

function isFullRatePhase(phase: GamePhase): boolean {
  return (
    phase === 'LOBBY_WARMUP' ||
    phase === 'ROUND_INTRO' ||
    phase === 'ROUND_ACTIVE' ||
    phase === 'WAVE_CLEAR' ||
    phase === 'PVE_TOWN'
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
  private lastReceivedAtMs: number | null = null;
  private coalescedBurstBudget = 0;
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
    this.clearStallTracking();
    this.protocolErrorCount = 0;
    this.connected = false;
  }

  markConnected(): void {
    this.clearWindow();
    this.lastTick = null;
    this.lastWireSeq = null;
    this.lastPhaseWasModal = false;
    this.clearStallTracking();
    this.connected = true;
  }

  resetWindow(): void {
    const wasActive = this.connected || this.lastTick !== null || this.lastWireSeq !== null;
    this.clearWindow();
    this.lastTick = null;
    this.lastWireSeq = null;
    this.lastPhaseWasModal = false;
    this.clearStallTracking();
    if (wasActive) {
      this.connected = true;
    }
  }

  clearStallTracking(): void {
    this.lastReceivedAtMs = null;
    this.coalescedBurstBudget = 0;
  }

  recordProtocolError(): void {
    this.protocolErrorCount += 1;
  }

  getProtocolErrorCount(): number {
    return this.protocolErrorCount;
  }

  recordSnapshotTick(
    tick: number,
    wireMeta?: SnapshotWireMeta,
    phase?: GamePhase,
    receivedAtMs?: number,
  ): void {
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
          this.clearStallTracking();
          return;
        }
      }
      const wireSeqGap = this.lastWireSeq !== null ? Math.max(0, seq - this.lastWireSeq - 1) : 0;
      this.lastWireSeq = seq;
      this.lastTick = intTick;
      this.lastPhaseWasModal = false;
      const rawDropped = Number.isFinite(wireMeta.serverDropped)
        ? Math.trunc(wireMeta.serverDropped)
        : 0;
      const serverDropped = Math.max(0, rawDropped);
      const directLost = Math.min(MAX_TICK_GAP_PER_SAMPLE, serverDropped + wireSeqGap);

      if (this.consumeStallBurst(phase, receivedAtMs, directLost)) {
        this.pushSample(1, 1);
        return;
      }

      const expected = 1 + directLost;
      this.pushSample(expected, directLost);
      return;
    }

    if (phase !== undefined && !isFullRatePhase(phase)) {
      this.lastTick = intTick;
      this.lastPhaseWasModal = true;
      this.clearStallTracking();
      return;
    }

    if (this.lastPhaseWasModal) {
      this.lastPhaseWasModal = false;
      this.lastTick = intTick;
      this.consumeStallBurst(phase, receivedAtMs, 0);
      return;
    }

    if (this.lastTick === null) {
      this.lastTick = intTick;
      this.consumeStallBurst(phase, receivedAtMs, 0);
      return;
    }

    const delta = intTick - this.lastTick;
    if (delta === 0) return;
    if (delta < 0) {
      this.clearWindow();
      this.lastTick = intTick;
      this.clearStallTracking();
      return;
    }

    this.lastTick = intTick;
    const expected = delta > MAX_TICK_GAP_PER_SAMPLE ? MAX_TICK_GAP_PER_SAMPLE : delta;
    const lost = expected - 1;
    if (this.consumeStallBurst(phase, receivedAtMs, lost)) {
      this.pushSample(1, 1);
      return;
    }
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

  private consumeStallBurst(
    phase: GamePhase | undefined,
    receivedAtMs: number | undefined,
    directLost: number,
  ): boolean {
    if (
      receivedAtMs === undefined ||
      !Number.isFinite(receivedAtMs) ||
      (phase !== undefined && !isFullRatePhase(phase))
    ) {
      this.clearStallTracking();
      return false;
    }

    const prevMs = this.lastReceivedAtMs;
    this.lastReceivedAtMs = receivedAtMs;
    if (prevMs === null) {
      this.coalescedBurstBudget = 0;
      return false;
    }

    const interArrivalMs = receivedAtMs - prevMs;
    if (interArrivalMs < 0) {
      this.coalescedBurstBudget = 0;
      return false;
    }

    if (interArrivalMs >= TCP_STALL_THRESHOLD_MS) {
      this.coalescedBurstBudget =
        directLost === 0
          ? Math.min(MAX_TICK_GAP_PER_SAMPLE, Math.max(0, Math.floor(interArrivalMs / TICK_MS) - 1))
          : 0;
      return false;
    }

    if (interArrivalMs <= COALESCED_BURST_MAX_GAP_MS && this.coalescedBurstBudget > 0) {
      if (directLost === 0) {
        this.coalescedBurstBudget -= 1;
        return true;
      }
      this.coalescedBurstBudget = 0;
      return false;
    }

    this.coalescedBurstBudget = 0;
    return false;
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
