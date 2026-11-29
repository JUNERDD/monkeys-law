import type { VoiceReleaseFn } from './synthPrimitives.js';

export const MAX_ACTIVE_VOICES = 24;

interface ActiveVoiceEntry {
  readonly endAtMs: number;
  released: boolean;
}

/**
 * Tracks concurrent Web Audio effects with O(1) swap-pop release on `onended`
 * plus wall-clock expiry pruning so chaotic combat bursts never spawn unbounded nodes.
 */
export class VoiceBudget {
  readonly maxVoices: number;
  private readonly active: ActiveVoiceEntry[] = [];

  constructor(maxVoices = MAX_ACTIVE_VOICES) {
    this.maxVoices = Math.max(1, Math.floor(maxVoices));
  }

  hasCapacity(nowMs: number, reserved = 0): boolean {
    this.pruneExpired(nowMs);
    return this.active.length < this.maxVoices - reserved;
  }

  getActiveCount(nowMs: number): number {
    this.pruneExpired(nowMs);
    return this.active.length;
  }

  tryAcquire(
    nowMs: number,
    baseAudioTimeSec: number,
    stopAtSec: number,
    reserved = 0,
  ): VoiceReleaseFn | null {
    if (!this.hasCapacity(nowMs, reserved)) {
      return null;
    }
    const durationMs = Math.max(20, (stopAtSec - baseAudioTimeSec) * 1000);
    const entry: ActiveVoiceEntry = { endAtMs: nowMs + durationMs, released: false };
    this.active.push(entry);
    return () => {
      if (entry.released) return;
      entry.released = true;
      const idx = this.active.indexOf(entry);
      if (idx !== -1) {
        const lastIdx = this.active.length - 1;
        if (idx !== lastIdx) {
          this.active[idx] = this.active[lastIdx]!;
        }
        this.active.pop();
      }
    };
  }

  clear(): void {
    this.active.length = 0;
  }

  private pruneExpired(nowMs: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const entry = this.active[i]!;
      if (entry.released || entry.endAtMs <= nowMs) {
        const lastIdx = this.active.length - 1;
        if (i !== lastIdx) {
          this.active[i] = this.active[lastIdx]!;
        }
        this.active.pop();
      }
    }
  }
}
