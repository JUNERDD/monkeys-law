import type { GraphicsQualityTier } from './graphicsSettings.js';

export interface FpsGovernorSnapshot {
  readonly fps: number;
  readonly avgFrameMs: number;
  readonly effectiveTier: GraphicsQualityTier;
  readonly tierChanged: boolean;
}

export interface FpsGovernorOptions {
  readonly maxTier?: GraphicsQualityTier;
}

export interface FpsGovernorFrameOptions {
  /** When false, tier upgrades are gated off (e.g. outside active combat phases). Default: true. */
  readonly allowUpgrade?: boolean;
  /**
   * Target frame interval in ms when intentional frame pacing is active (e.g. ~16.67ms on 120Hz 2:1).
   * Decouples intentional 60fps pacing from downgrade thresholds to avoid false-positive step-downs.
   */
  readonly pacedTargetFrameMs?: number;
}

const TIER_ORDER: readonly GraphicsQualityTier[] = ['low', 'medium', 'high'];

const DEFAULT_FRAME_MS = 1000 / 60;
const MAX_VALID_DT_MS = 200;
const EMA_ALPHA = 0.12;

const STEP_DOWN_THRESHOLD_MS = 19.5;
const PACED_STEP_DOWN_MARGIN_MS = 5.5;
const STEP_DOWN_SUSTAIN_MS = 2200;
const STEP_DOWN_COOLDOWN_MS = 4000;

const STEP_UP_THRESHOLD_MS = 11.5;
const STEP_UP_SUSTAIN_MS = 8000;
const STEP_UP_COOLDOWN_MS = 10000;

function tierToIndex(tier: GraphicsQualityTier): number {
  const idx = TIER_ORDER.indexOf(tier);
  return idx === -1 ? 2 : idx;
}

function indexToTier(index: number): GraphicsQualityTier {
  const clamped = Math.max(0, Math.min(TIER_ORDER.length - 1, index));
  return TIER_ORDER[clamped] ?? 'high';
}

function clampTier(tier: GraphicsQualityTier, maxTier: GraphicsQualityTier): GraphicsQualityTier {
  return indexToTier(Math.min(tierToIndex(tier), tierToIndex(maxTier)));
}

/**
 * Hysteresis-driven frame-time governor for `auto` graphics quality scaling.
 * Ignores hidden-tab frames and single-frame hitches (>200ms), steps down when
 * sustained EMA frame time exceeds 19.5ms (~<51fps, or pacedTarget + 5.5ms under
 * intentional 60fps pacing) for >=2200ms, and steps up conservatively only when
 * allowed during active combat with sustained EMA < 11.5ms for >=8000ms.
 */
export class FpsGovernor {
  private effectiveTier: GraphicsQualityTier;
  private maxTier: GraphicsQualityTier;
  private avgFrameMs = DEFAULT_FRAME_MS;
  private hasSample = false;
  private highPressureSinceMs: number | null = null;
  private headroomSinceMs: number | null = null;
  private lastTransitionMs: number | null = null;

  constructor(initialTier: GraphicsQualityTier = 'high', options?: FpsGovernorOptions) {
    this.maxTier = options?.maxTier ?? 'high';
    this.effectiveTier = clampTier(initialTier, this.maxTier);
  }

  reset(tier: GraphicsQualityTier, maxTier: GraphicsQualityTier = 'high'): void {
    this.maxTier = maxTier;
    this.effectiveTier = clampTier(tier, this.maxTier);
    this.avgFrameMs = DEFAULT_FRAME_MS;
    this.hasSample = false;
    this.highPressureSinceMs = null;
    this.headroomSinceMs = null;
    this.lastTransitionMs = null;
  }

  /** Resets EMA & sustain windows on visibility resume without altering the current tier. */
  resetFrameTimers(): void {
    this.avgFrameMs = DEFAULT_FRAME_MS;
    this.hasSample = false;
    this.highPressureSinceMs = null;
    this.headroomSinceMs = null;
  }

  getSnapshot(): FpsGovernorSnapshot {
    return {
      fps: this.computeFps(),
      avgFrameMs: this.avgFrameMs,
      effectiveTier: this.effectiveTier,
      tierChanged: false,
    };
  }

  recordFrame(
    dtMs: number,
    nowMs: number,
    isDocumentHidden = false,
    options?: FpsGovernorFrameOptions,
  ): FpsGovernorSnapshot {
    if (isDocumentHidden) {
      this.highPressureSinceMs = null;
      this.headroomSinceMs = null;
      return this.getSnapshot();
    }

    if (!Number.isFinite(dtMs) || dtMs <= 0 || dtMs > MAX_VALID_DT_MS || !Number.isFinite(nowMs)) {
      return this.getSnapshot();
    }

    if (this.lastTransitionMs !== null && nowMs < this.lastTransitionMs) {
      this.lastTransitionMs = null;
    }

    this.avgFrameMs = this.hasSample
      ? this.avgFrameMs + EMA_ALPHA * (dtMs - this.avgFrameMs)
      : dtMs;
    this.hasSample = true;

    const allowUpgrade = options?.allowUpgrade ?? true;
    const pacedTarget = options?.pacedTargetFrameMs;
    const stepDownThresholdMs =
      typeof pacedTarget === 'number' && Number.isFinite(pacedTarget) && pacedTarget > 0
        ? Math.max(STEP_DOWN_THRESHOLD_MS, pacedTarget + PACED_STEP_DOWN_MARGIN_MS)
        : STEP_DOWN_THRESHOLD_MS;

    const currentIdx = tierToIndex(this.effectiveTier);
    const maxIdx = tierToIndex(this.maxTier);
    let tierChanged = false;

    if (this.avgFrameMs > stepDownThresholdMs && currentIdx > 0) {
      this.headroomSinceMs = null;
      if (this.highPressureSinceMs === null || nowMs < this.highPressureSinceMs) {
        this.highPressureSinceMs = nowMs;
      } else {
        const sustainedMs = nowMs - this.highPressureSinceMs;
        const cooldownOk =
          this.lastTransitionMs === null || nowMs - this.lastTransitionMs >= STEP_DOWN_COOLDOWN_MS;
        if (sustainedMs >= STEP_DOWN_SUSTAIN_MS && cooldownOk) {
          this.effectiveTier = indexToTier(currentIdx - 1);
          this.lastTransitionMs = nowMs;
          this.highPressureSinceMs = null;
          this.headroomSinceMs = null;
          tierChanged = true;
        }
      }
    } else if (allowUpgrade && this.avgFrameMs < STEP_UP_THRESHOLD_MS && currentIdx < maxIdx) {
      this.highPressureSinceMs = null;
      if (this.headroomSinceMs === null || nowMs < this.headroomSinceMs) {
        this.headroomSinceMs = nowMs;
      } else {
        const sustainedMs = nowMs - this.headroomSinceMs;
        const cooldownOk =
          this.lastTransitionMs === null || nowMs - this.lastTransitionMs >= STEP_UP_COOLDOWN_MS;
        if (sustainedMs >= STEP_UP_SUSTAIN_MS && cooldownOk) {
          this.effectiveTier = indexToTier(currentIdx + 1);
          this.lastTransitionMs = nowMs;
          this.highPressureSinceMs = null;
          this.headroomSinceMs = null;
          tierChanged = true;
        }
      }
    } else {
      this.highPressureSinceMs = null;
      this.headroomSinceMs = null;
    }

    return {
      fps: this.computeFps(),
      avgFrameMs: this.avgFrameMs,
      effectiveTier: this.effectiveTier,
      tierChanged,
    };
  }

  private computeFps(): number {
    return Math.round(1000 / Math.max(1, this.avgFrameMs));
  }
}
