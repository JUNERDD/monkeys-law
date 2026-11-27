/**
 * Zero-allocation rolling-window packet/snapshot loss monitor driven by
 * strictly monotonic 30Hz server `ServerSnapshot.tick` (`world.matchTick`).
 *
 * - Duplicate-tick control-sync snapshots (`delta === 0`) are ignored.
 * - Backward tick jumps (`delta < 0`) cleanly re-baseline the window.
 * - Server backpressure drops (`delta > 1`) record `delta - 1` lost frames
 *   across a fixed typed-array circular window (~4s at 30Hz).
 */
export const DEFAULT_PACKET_LOSS_WINDOW_SIZE = 120;
const MAX_TICK_GAP_PER_SAMPLE = 600;

export class PacketLossMonitor {
  private readonly windowSize: number;
  private readonly expectedRing: Uint32Array;
  private readonly lostRing: Uint32Array;
  private cursor = 0;
  private count = 0;
  private sumExpected = 0;
  private sumLost = 0;
  private lastTick: number | null = null;
  private connected = false;

  constructor(windowSize = DEFAULT_PACKET_LOSS_WINDOW_SIZE) {
    this.windowSize = Math.max(1, Math.trunc(windowSize));
    this.expectedRing = new Uint32Array(this.windowSize);
    this.lostRing = new Uint32Array(this.windowSize);
  }

  reset(): void {
    this.clearWindow();
    this.lastTick = null;
    this.connected = false;
  }

  markConnected(): void {
    this.clearWindow();
    this.lastTick = null;
    this.connected = true;
  }

  recordSnapshotTick(tick: number): void {
    if (!Number.isFinite(tick) || tick < 0) return;
    const intTick = Math.trunc(tick);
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

  getLossPct(): number | null {
    if (!this.connected && this.lastTick === null) {
      return null;
    }
    if (this.sumExpected <= 0) {
      return 0;
    }
    const rawPct = (this.sumLost / this.sumExpected) * 100;
    return Math.min(100, Math.max(0, Math.round(rawPct * 10) / 10));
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
