/** Enter `>= 110Hz` mode when measured rAF period stays at or below ~9.2ms (120Hz=8.33ms, 144Hz=6.94ms). */
export const HIGH_REFRESH_ENTER_INTERVAL_MS = 9.2;
/** Hysteresis exit threshold above 10.2ms (still below 90Hz=11.11ms and 60Hz=16.67ms). */
export const HIGH_REFRESH_EXIT_INTERVAL_MS = 10.2;
/** Minimum consecutive valid rAF intervals before engaging 2:1 integer skipping. */
export const HIGH_REFRESH_MIN_SAMPLES = 4;
/** Maximum elapsed ms since last rendered frame where an alternate frame may be skipped (~14.5ms). */
export const PACED_SKIP_MAX_ELAPSED_MS = 14.5;
/** Canonical 60fps target frame interval in milliseconds. */
export const PACED_TARGET_60FPS_MS = 1000 / 60;

const MIN_VALID_RAF_INTERVAL_MS = 2;
const MAX_VALID_RAF_INTERVAL_MS = 40;
const INTERVAL_EMA_ALPHA = 0.25;

export interface FramePacingDecision {
  readonly shouldSkip: boolean;
  readonly isPaced: boolean;
  readonly pacedTargetFrameMs: number | undefined;
  readonly isHighRefreshDisplay: boolean;
  readonly estimatedDisplayIntervalMs: number | null;
}

/**
 * 2:1 integer rAF frame pacer for mobile `>= 110Hz` displays (120Hz/144Hz+).
 *
 * - Never skips frames on 90Hz (~11.11ms) or 60Hz (~16.67ms) displays, avoiding 45fps stutter.
 * - On `>= 110Hz` displays when `pacingEnabled` is true, skips strictly alternate frames while
 *   elapsed time since the last rendered frame is `< 14.5ms` so the caller keeps `lastNow`
 *   unchanged and delivers true ~16.67ms deltas on every rendered frame.
 */
export class MobileRafPacer {
  private lastRafNow: number | null = null;
  private lastRenderedNow: number | null = null;
  private displayIntervalEmaMs: number | null = null;
  private displaySampleCount = 0;
  private highRefreshDisplay = false;
  private skippedPrevious = false;

  reset(): void {
    this.lastRafNow = null;
    this.lastRenderedNow = null;
    this.displayIntervalEmaMs = null;
    this.displaySampleCount = 0;
    this.highRefreshDisplay = false;
    this.skippedPrevious = false;
  }

  isHighRefreshDisplay(): boolean {
    return this.highRefreshDisplay;
  }

  getEstimatedDisplayIntervalMs(): number | null {
    return this.displayIntervalEmaMs;
  }

  evaluateFrame(nowMs: number, pacingEnabled: boolean): FramePacingDecision {
    if (!Number.isFinite(nowMs)) {
      return {
        shouldSkip: false,
        isPaced: false,
        pacedTargetFrameMs: undefined,
        isHighRefreshDisplay: this.highRefreshDisplay,
        estimatedDisplayIntervalMs: this.displayIntervalEmaMs,
      };
    }

    if (this.lastRafNow !== null) {
      const rafInterval = nowMs - this.lastRafNow;
      if (rafInterval >= MIN_VALID_RAF_INTERVAL_MS && rafInterval <= MAX_VALID_RAF_INTERVAL_MS) {
        this.displayIntervalEmaMs =
          this.displayIntervalEmaMs === null
            ? rafInterval
            : this.displayIntervalEmaMs +
              INTERVAL_EMA_ALPHA * (rafInterval - this.displayIntervalEmaMs);
        this.displaySampleCount += 1;

        if (
          !this.highRefreshDisplay &&
          this.displaySampleCount >= HIGH_REFRESH_MIN_SAMPLES &&
          this.displayIntervalEmaMs <= HIGH_REFRESH_ENTER_INTERVAL_MS
        ) {
          this.highRefreshDisplay = true;
        } else if (
          this.highRefreshDisplay &&
          this.displayIntervalEmaMs > HIGH_REFRESH_EXIT_INTERVAL_MS
        ) {
          this.highRefreshDisplay = false;
        }
      }
    }
    this.lastRafNow = nowMs;

    if (!pacingEnabled || !this.highRefreshDisplay) {
      this.skippedPrevious = false;
      this.lastRenderedNow = nowMs;
      return {
        shouldSkip: false,
        isPaced: false,
        pacedTargetFrameMs: undefined,
        isHighRefreshDisplay: this.highRefreshDisplay,
        estimatedDisplayIntervalMs: this.displayIntervalEmaMs,
      };
    }

    const pacedTargetFrameMs = Math.max(
      PACED_TARGET_60FPS_MS,
      (this.displayIntervalEmaMs ?? 1000 / 120) * 2,
    );
    const elapsedSinceRender =
      this.lastRenderedNow !== null ? nowMs - this.lastRenderedNow : Number.POSITIVE_INFINITY;

    if (
      !this.skippedPrevious &&
      elapsedSinceRender > 0 &&
      elapsedSinceRender < PACED_SKIP_MAX_ELAPSED_MS
    ) {
      this.skippedPrevious = true;
      return {
        shouldSkip: true,
        isPaced: true,
        pacedTargetFrameMs,
        isHighRefreshDisplay: true,
        estimatedDisplayIntervalMs: this.displayIntervalEmaMs,
      };
    }

    this.skippedPrevious = false;
    this.lastRenderedNow = nowMs;
    return {
      shouldSkip: false,
      isPaced: true,
      pacedTargetFrameMs,
      isHighRefreshDisplay: true,
      estimatedDisplayIntervalMs: this.displayIntervalEmaMs,
    };
  }
}
