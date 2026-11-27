export class ReconnectScheduler {
  private readonly nowMs: () => number;
  private readonly reconnectWindowMs: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;

  private timer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private startedAtMs: number | null = null;

  constructor(
    nowMs: () => number,
    reconnectWindowMs: number,
    baseBackoffMs: number,
    maxBackoffMs: number,
  ) {
    this.nowMs = nowMs;
    this.reconnectWindowMs = reconnectWindowMs;
    this.baseBackoffMs = baseBackoffMs;
    this.maxBackoffMs = maxBackoffMs;
  }

  reset(): void {
    this.attempt = 0;
    this.startedAtMs = null;
  }

  clear(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  schedule(
    isCancelled: () => boolean,
    onReconnecting: () => void,
    onRetry: () => void,
    onExhausted: () => void,
  ): void {
    const now = this.nowMs();
    if (this.startedAtMs === null) {
      this.startedAtMs = now;
    }
    const elapsed = now - this.startedAtMs;
    if (elapsed >= this.reconnectWindowMs) {
      onExhausted();
      return;
    }
    const delay = Math.min(this.maxBackoffMs, this.baseBackoffMs * Math.pow(2, this.attempt));
    const waitMs = Math.min(delay, this.reconnectWindowMs - elapsed);
    this.attempt += 1;
    onReconnecting();
    this.clear();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (isCancelled()) return;
      if (this.startedAtMs !== null && this.nowMs() - this.startedAtMs >= this.reconnectWindowMs) {
        onExhausted();
        return;
      }
      onRetry();
    }, waitMs);
  }
}
