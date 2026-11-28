import { clamp, type GamePhase } from '@monkeys-law/shared';

export interface SnapshotInterpolatorOptions {
  readonly adaptiveDelay?: boolean;
  readonly minDelayMs?: number;
  readonly maxDelayMs?: number;
}

const DEFAULT_MIN_DELAY_MS = 45;
const DEFAULT_MAX_DELAY_MS = 115;
const INITIAL_MEAN_INTERVAL_MS = 1000 / 30;
const INITIAL_JITTER_MS = 4;
const MEAN_EWMA_ALPHA = 0.12;
const JITTER_EWMA_ALPHA = 0.18;
const MEAN_DELAY_MULTIPLIER = 1.35;
const JITTER_DELAY_MULTIPLIER = 2.2;
const RAMP_UP_ALPHA = 0.35;
const DECAY_ALPHA = 0.08;
const MAX_VALID_DT_MS = 400;

/**
 * Returns `true` for interactive/combat phases that broadcast snapshots at full `30Hz`,
 * and `false` for modal/intermission phases broadcast at `5Hz` (`200ms`).
 */
export function isFullRateSnapshotPhase(phase: GamePhase): boolean {
  return (
    phase === 'LOBBY_WARMUP' ||
    phase === 'ROUND_INTRO' ||
    phase === 'ROUND_ACTIVE' ||
    phase === 'WAVE_CLEAR'
  );
}

/**
 * Zero-allocation EWMA arrival-interval and jitter estimator for adaptive
 * snapshot interpolation delay.
 */
export class JitterEstimator {
  readonly minDelayMs: number;
  readonly maxDelayMs: number;
  private readonly initialDelayMs: number;

  private meanIntervalMs = INITIAL_MEAN_INTERVAL_MS;
  private jitterMs = INITIAL_JITTER_MS;
  private effectiveDelayMs: number;
  private lastTick = 0;
  private lastReceivedAtMs = 0;
  private hasSample = false;

  constructor(baseDelayMs: number, options?: SnapshotInterpolatorOptions) {
    this.minDelayMs = Math.max(0, options?.minDelayMs ?? DEFAULT_MIN_DELAY_MS);
    this.maxDelayMs = Math.max(this.minDelayMs, options?.maxDelayMs ?? DEFAULT_MAX_DELAY_MS);
    this.initialDelayMs = clamp(baseDelayMs, this.minDelayMs, this.maxDelayMs);
    this.effectiveDelayMs = this.initialDelayMs;
  }

  getEffectiveDelayMs(): number {
    return this.effectiveDelayMs;
  }

  getJitterMs(): number {
    return this.jitterMs;
  }

  clearAnchor(): void {
    this.lastTick = 0;
    this.lastReceivedAtMs = 0;
    this.hasSample = false;
  }

  reset(): void {
    this.meanIntervalMs = INITIAL_MEAN_INTERVAL_MS;
    this.jitterMs = INITIAL_JITTER_MS;
    this.effectiveDelayMs = this.initialDelayMs;
    this.clearAnchor();
  }

  record(tick: number, receivedAtMs: number, phase?: GamePhase): void {
    if (!Number.isFinite(tick) || !Number.isFinite(receivedAtMs)) return;
    if (phase !== undefined && !isFullRateSnapshotPhase(phase)) {
      this.clearAnchor();
      return;
    }
    if (!this.hasSample) {
      this.lastTick = tick;
      this.lastReceivedAtMs = receivedAtMs;
      this.hasSample = true;
      return;
    }
    if (tick < this.lastTick) {
      this.lastTick = tick;
      this.lastReceivedAtMs = receivedAtMs;
      return;
    }
    if (tick === this.lastTick) return;

    const dtMs = receivedAtMs - this.lastReceivedAtMs;
    this.lastTick = tick;
    this.lastReceivedAtMs = receivedAtMs;
    if (dtMs <= 0 || dtMs > MAX_VALID_DT_MS) return;

    const deviation = Math.abs(dtMs - this.meanIntervalMs);
    this.meanIntervalMs += MEAN_EWMA_ALPHA * (dtMs - this.meanIntervalMs);
    this.jitterMs += JITTER_EWMA_ALPHA * (deviation - this.jitterMs);

    const targetDelayMs = clamp(
      this.meanIntervalMs * MEAN_DELAY_MULTIPLIER + this.jitterMs * JITTER_DELAY_MULTIPLIER,
      this.minDelayMs,
      this.maxDelayMs,
    );
    const stepAlpha = targetDelayMs > this.effectiveDelayMs ? RAMP_UP_ALPHA : DECAY_ALPHA;
    this.effectiveDelayMs = clamp(
      this.effectiveDelayMs + stepAlpha * (targetDelayMs - this.effectiveDelayMs),
      this.minDelayMs,
      this.maxDelayMs,
    );
  }
}
