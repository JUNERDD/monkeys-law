import type { ParticleSystem } from './particleSystem.js';

const FLOAT_DEDUP_WINDOW_MS = 900;
const FLOAT_GOLD_MERGE_RADIUS = 180;
const FLOAT_MIN_VERTICAL_SEP = 24;
const FLOAT_NEAR_X_WINDOW = 130;
const GOLD_FLOAT_RE = /^\+(\d+)\s*(G|金币)$/i;
const NUMERIC_DAMAGE_RE = /^[+-]?\d+(?:\s*(?:%|HP|DMG))?!?$/i;
const SUPPRESSED_NOISY_BANNER_RE =
  /^(?:UNSTOPPABLE!?|DEFEATED!?|PARRY!?|\d+\s*HIT(?:\s+COMBO)?!?|势不可挡[！!]?|击败[！!]?|完美弹反[！!]?|\d+\s*(?:连超燃连击|连击)[！!]?)$/i;

/**
 * Manages arcade canvas floating combat numbers:
 * - Drops noisy text banners (`"UNSTOPPABLE!"`, `"DEFEATED!"`, `"5 HIT COMBO!"`, `"PARRY!"`),
 * - Allows crisp arcade damage numerals (`30`, `7`, `31`) to pop freely side-by-side,
 * - Merges nearby gold drops (`+5G` + `+5G` -> `+10G`),
 * - Enforces active cap (`5`) and `>= 24px` vertical anti-overlap separation.
 */
export class FloatingTextManager {
  private clockMs = 0;
  private readonly recentFloatMs = new Map<string, number>();

  advanceClock(dtMs: number): void {
    this.clockMs += dtMs;
  }

  syncClock(nowMs?: number): void {
    if (nowMs !== undefined && Number.isFinite(nowMs) && nowMs > this.clockMs) {
      this.clockMs = nowMs;
    }
  }

  push(
    particleSystem: ParticleSystem,
    text: string,
    rawX: number,
    rawY: number,
    color?: string,
  ): void {
    const trimmed = text.trim();
    if (!trimmed) return;

    // 1) Drop noisy English / zh-CN combat spam banners so numeric pops own the battlefield
    if (SUPPRESSED_NOISY_BANNER_RE.test(trimmed)) {
      return;
    }

    const floats = particleSystem.floatingTexts;

    // 2) Merge nearby gold drops (`+5G` + `+5G` -> `+10G`)
    const goldMatch = GOLD_FLOAT_RE.exec(trimmed);
    if (goldMatch?.[1] && goldMatch[2]) {
      const addAmt = Number.parseInt(goldMatch[1], 10);
      const unit = goldMatch[2];
      for (let i = floats.length - 1; i >= 0; i--) {
        const other = floats[i]!;
        const otherGold = GOLD_FLOAT_RE.exec(other.text);
        if (
          otherGold?.[1] &&
          Math.hypot(other.x - rawX, other.y - rawY) <= FLOAT_GOLD_MERGE_RADIUS
        ) {
          const prevAmt = Number.parseInt(otherGold[1], 10);
          other.text = `+${prevAmt + addAmt}${unit}`;
          other.age = 0;
          other.x = (other.x + rawX) * 0.5;
          other.y = Math.min(other.y, rawY);
          return;
        }
      }
    }

    // 3) Deduplicate repeated non-numeric callouts within 900ms (numeric damage pops like `30` + `30` flow freely!)
    const isNumericDamage = NUMERIC_DAMAGE_RE.test(trimmed) || goldMatch !== null;
    if (!isNumericDamage) {
      const dedupKey = trimmed.toUpperCase();
      const lastMs = this.recentFloatMs.get(dedupKey);
      if (lastMs !== undefined && this.clockMs - lastMs < FLOAT_DEDUP_WINDOW_MS) {
        return;
      }
      this.recentFloatMs.set(dedupKey, this.clockMs);
      if (this.recentFloatMs.size > 32) {
        for (const [k, ts] of this.recentFloatMs.entries()) {
          if (this.clockMs - ts >= FLOAT_DEDUP_WINDOW_MS || this.recentFloatMs.size > 24) {
            this.recentFloatMs.delete(k);
          }
        }
      }
    }

    // 4) Enforce >= 24px vertical anti-overlap separation between horizontally nearby floats
    const fx = rawX;
    let fy = rawY;
    for (let pass = 0; pass < 6; pass++) {
      let shifted = false;
      for (let i = 0; i < floats.length; i++) {
        const other = floats[i]!;
        if (
          Math.abs(other.x - fx) < FLOAT_NEAR_X_WINDOW &&
          Math.abs(other.y - fy) < FLOAT_MIN_VERTICAL_SEP
        ) {
          fy = Math.min(fy, other.y - FLOAT_MIN_VERTICAL_SEP);
          shifted = true;
        }
      }
      if (!shifted) break;
    }

    particleSystem.pushFloat(trimmed, fx, fy, color);
  }

  reset(): void {
    this.clockMs = 0;
    this.recentFloatMs.clear();
  }
}
