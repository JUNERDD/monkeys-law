// ---------------------------------------------------------------------------
// Foreground App-Level WebSocket Liveness Heartbeat (5s idle PING / 3s timeout)
// ---------------------------------------------------------------------------

export const DEFAULT_WS_CLIENT_PING_INTERVAL_MS = 5_000;
export const DEFAULT_WS_CLIENT_PONG_TIMEOUT_MS = 3_000;

export interface WsHeartbeatHooks {
  readonly sendPing: () => boolean;
  readonly onTimeout: () => void;
}

/**
 * Monitors foreground WebSocket liveness using app-level `PING` probes:
 * - Any inbound WS message resets the idle timer and clears pending timeout state.
 * - After `pingIntervalMs` (default 5s) of inbound silence, sends a `PING` and arms
 *   a `pongTimeoutMs` (default 3s) timeout that forces close/reconnect if unacknowledged.
 * - Pauses cleanly when hidden (`document.hidden`) or inactive (e.g. Local Solo mode).
 */
export class WsHeartbeatController {
  private readonly pingIntervalMs: number;
  private readonly pongTimeoutMs: number;
  private readonly hooks: WsHeartbeatHooks;

  private active = false;
  private paused = false;
  private awaitingPong = false;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private timeoutTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    hooks: WsHeartbeatHooks,
    pingIntervalMs = DEFAULT_WS_CLIENT_PING_INTERVAL_MS,
    pongTimeoutMs = DEFAULT_WS_CLIENT_PONG_TIMEOUT_MS,
  ) {
    this.hooks = hooks;
    this.pingIntervalMs = Math.max(0, Math.trunc(pingIntervalMs));
    this.pongTimeoutMs = Math.max(0, Math.trunc(pongTimeoutMs));
  }

  isActive(): boolean {
    return this.active;
  }

  isPaused(): boolean {
    return this.paused;
  }

  isAwaitingPong(): boolean {
    return this.awaitingPong;
  }

  start(paused = false): void {
    this.stop();
    this.active = true;
    this.paused = paused;
    if (!this.paused) {
      this.scheduleIdlePing();
    }
  }

  stop(): void {
    this.active = false;
    this.paused = false;
    this.awaitingPong = false;
    this.clearTimers();
  }

  setPaused(paused: boolean): void {
    if (!this.active) {
      this.paused = paused;
      return;
    }
    if (this.paused === paused) {
      return;
    }
    this.paused = paused;
    this.awaitingPong = false;
    this.clearTimers();
    if (!this.paused) {
      this.scheduleIdlePing();
    }
  }

  /** Resets liveness timers on ANY inbound WS message (`PONG`, `SNAPSHOT`, `ROOM_STATE`, etc.). */
  noteInboundActivity(): void {
    if (!this.active || this.paused) {
      return;
    }
    this.awaitingPong = false;
    this.clearTimers();
    this.scheduleIdlePing();
  }

  /** Immediately probes the socket when waking from background, BFCache, or network restore. */
  probeNow(): void {
    if (!this.active || this.paused || this.awaitingPong) {
      return;
    }
    this.clearTimers();
    this.sendPingAndArmTimeout();
  }

  private scheduleIdlePing(): void {
    if (!this.active || this.paused || this.pingIntervalMs <= 0) {
      return;
    }
    this.clearTimers();
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (!this.active || this.paused) {
        return;
      }
      this.sendPingAndArmTimeout();
    }, this.pingIntervalMs);
  }

  private sendPingAndArmTimeout(): void {
    if (!this.active || this.paused) {
      return;
    }
    if (!this.hooks.sendPing()) {
      return;
    }
    this.awaitingPong = true;
    if (this.pongTimeoutMs <= 0) {
      return;
    }
    this.timeoutTimer = setTimeout(() => {
      this.timeoutTimer = null;
      if (!this.active || this.paused || !this.awaitingPong) {
        return;
      }
      this.stop();
      this.hooks.onTimeout();
    }, this.pongTimeoutMs);
  }

  private clearTimers(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.timeoutTimer !== null) {
      clearTimeout(this.timeoutTimer);
      this.timeoutTimer = null;
    }
  }
}
