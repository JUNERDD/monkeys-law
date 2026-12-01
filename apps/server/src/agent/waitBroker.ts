import type { MatchMachine, MatchSideEffect } from '@monkeys-law/engine';
import {
  AGENT_WAIT_DEFAULT_TIMEOUT_MS,
  AGENT_WAIT_MAX_TIMEOUT_MS,
  AGENT_WAIT_MIN_TIMEOUT_MS,
  clamp,
  type AgentWaitRequest,
  type AgentWakeReason,
  type GamePhase,
  type ParticipantRole,
} from '@monkeys-law/shared';
import {
  WAKE_PRIORITY,
  attachHttpAbortHook,
  classifyPhaseWakeReason,
  computeCheckpointCadenceTicks,
  isTerminalMatchEnded,
} from './waitClassifier.js';
import { didCombatantUltimateBecomeReady, scanTickCombatEdges } from './waitTickScanner.js';

export { attachHttpAbortHook, isTerminalMatchEnded };

interface SessionWaitTracker {
  readonly playerId: string;
  role: ParticipantRole;
  readonly checkpointCadenceTicks: number;
  lastWakeTick: number;
  lastObservedPhase: GamePhase;
  pendingWakeReason: AgentWakeReason | null;
}

interface ActiveWaiter {
  readonly playerId: string;
  readonly timer: ReturnType<typeof setTimeout>;
  readonly cleanup: () => void;
  readonly settle: (outcome: WaitBrokerOutcome) => void;
}

export type WaitBrokerOutcome =
  | { readonly status: 'woken'; readonly wakeReason: AgentWakeReason }
  | { readonly status: 'conflict' }
  | { readonly status: 'aborted' };

/**
 * Event-driven long-polling broker (`<= 20s`, `.unref()` timers) supporting all 11
 * `AgentWakeReason`s, edge-latched `pendingWakeReason` delivery, single-waiter
 * `409 WAIT_CONFLICT` protection, and zero leaked handles across abort/dispose/shutdown.
 */
export class WaitBroker {
  private readonly trackers = new Map<string, SessionWaitTracker>();
  private readonly activeWaiters = new Map<string, ActiveWaiter>();
  private readonly prevStocksByPlayer = new Map<string, number>();
  private readonly prevUltReadyByPlayer = new Map<string, boolean>();
  private readonly seenHighTierEntityIds = new Set<string>();
  private disposed = false;

  getPendingWaiterCount(): number {
    return this.activeWaiters.size;
  }

  hasActiveWaiter(playerId: string): boolean {
    return this.activeWaiters.has(playerId);
  }

  registerSession(playerId: string, role: ParticipantRole, machine: MatchMachine): void {
    this.trackers.set(playerId, {
      playerId,
      role,
      checkpointCadenceTicks: computeCheckpointCadenceTicks(playerId),
      lastWakeTick: machine.world.matchTick,
      lastObservedPhase: machine.getPhase(),
      pendingWakeReason: null,
    });
  }

  removeSession(playerId: string): void {
    const waiter = this.activeWaiters.get(playerId);
    if (waiter) {
      waiter.settle({ status: 'woken', wakeReason: 'match_ended' });
    }
    this.trackers.delete(playerId);
    this.prevStocksByPlayer.delete(playerId);
    this.prevUltReadyByPlayer.delete(playerId);
  }

  notifySession(playerId: string, reason: AgentWakeReason, currentTick: number): void {
    const tracker = this.trackers.get(playerId);
    if (!tracker) return;
    const waiter = this.activeWaiters.get(playerId);
    if (waiter) {
      tracker.pendingWakeReason = null;
      tracker.lastWakeTick = currentTick;
      waiter.settle({ status: 'woken', wakeReason: reason });
      return;
    }
    const existing = tracker.pendingWakeReason;
    if (existing === null || WAKE_PRIORITY[reason] > WAKE_PRIORITY[existing]) {
      tracker.pendingWakeReason = reason;
    }
  }

  private recordCandidate(
    candidates: Map<string, AgentWakeReason>,
    playerId: string,
    reason: AgentWakeReason,
  ): void {
    const existing = candidates.get(playerId);
    if (existing === undefined || WAKE_PRIORITY[reason] > WAKE_PRIORITY[existing]) {
      candidates.set(playerId, reason);
    }
  }

  onSideEffects(
    machine: MatchMachine,
    sideEffects: readonly MatchSideEffect[],
    duelSingleChapter: boolean,
  ): void {
    if (this.disposed || this.trackers.size === 0) return;
    const tick = machine.world.matchTick;
    const candidates = new Map<string, AgentWakeReason>();
    for (const effect of sideEffects) {
      if (effect.type === 'PHASE_CHANGED') {
        if (effect.to === 'LOBBY_WARMUP') {
          this.prevStocksByPlayer.clear();
          this.prevUltReadyByPlayer.clear();
          this.seenHighTierEntityIds.clear();
        }
        for (const tracker of this.trackers.values()) {
          tracker.lastObservedPhase = effect.to;
          this.recordCandidate(
            candidates,
            tracker.playerId,
            classifyPhaseWakeReason(
              machine,
              tracker.playerId,
              tracker.role,
              effect.to,
              duelSingleChapter,
            ),
          );
        }
      } else if (effect.type === 'WISH_PHASE_STARTED') {
        if (machine.getPhase() === 'WISH_PHASE') {
          const hasActiveRules = machine.getActiveRules().length > 0;
          for (const t of this.trackers.values()) {
            if (t.role !== 'combatant') continue;
            const isWisher = effect.slots.some(
              (s) => s.playerId === t.playerId && !s.submitted && s.status === 'pending',
            );
            if (isWisher || hasActiveRules) {
              this.recordCandidate(candidates, t.playerId, 'wish_phase_open');
            }
          }
        }
      } else if (effect.type === 'PVE_DM_CURSE_WINDOW_OPENED') {
        for (const t of this.trackers.values()) {
          if (t.role === 'pve_dm') this.recordCandidate(candidates, t.playerId, 'dm_curse_window');
        }
      } else if (effect.type === 'PVE_DM_THREAT_READY') {
        for (const t of this.trackers.values()) {
          if (t.role === 'pve_dm') this.recordCandidate(candidates, t.playerId, 'dm_threat_ready');
        }
      } else if (effect.type === 'PVE_DM_MATCH_CONCLUDED') {
        for (const t of this.trackers.values()) {
          this.recordCandidate(candidates, t.playerId, 'match_ended');
        }
      }
    }
    for (const [playerId, reason] of candidates) {
      this.notifySession(playerId, reason, tick);
    }
  }

  onRoomTick(machine: MatchMachine, duelSingleChapter: boolean): void {
    if (this.disposed || this.trackers.size === 0) return;
    const tick = machine.world.matchTick;
    const phase = machine.world.phase;
    const { anyStockLost, highTierSpawned } = scanTickCombatEdges(machine, {
      prevStocksByPlayer: this.prevStocksByPlayer,
      prevUltReadyByPlayer: this.prevUltReadyByPlayer,
      seenHighTierEntityIds: this.seenHighTierEntityIds,
    });

    const candidates = new Map<string, AgentWakeReason>();
    for (const tracker of this.trackers.values()) {
      if (tracker.lastObservedPhase !== phase) {
        tracker.lastObservedPhase = phase;
        this.recordCandidate(
          candidates,
          tracker.playerId,
          classifyPhaseWakeReason(
            machine,
            tracker.playerId,
            tracker.role,
            phase,
            duelSingleChapter,
          ),
        );
        continue;
      }
      if (anyStockLost) this.recordCandidate(candidates, tracker.playerId, 'stock_lost');
      if (phase === 'ROUND_ACTIVE' && tracker.role === 'combatant') {
        if (didCombatantUltimateBecomeReady(machine, tracker.playerId, this.prevUltReadyByPlayer)) {
          this.recordCandidate(candidates, tracker.playerId, 'ultimate_ready');
        }
        if (highTierSpawned) {
          this.recordCandidate(candidates, tracker.playerId, 'high_tier_item_spawned');
        }
      }
      if (
        phase === 'ROUND_ACTIVE' &&
        tick - tracker.lastWakeTick >= tracker.checkpointCadenceTicks &&
        this.activeWaiters.has(tracker.playerId)
      ) {
        this.recordCandidate(candidates, tracker.playerId, 'tactical_checkpoint');
      }
    }
    for (const [playerId, reason] of candidates) {
      this.notifySession(playerId, reason, tick);
    }
  }

  waitForNextEvent(
    playerId: string,
    req: AgentWaitRequest,
    machine: MatchMachine,
    duelSingleChapter: boolean,
    bindAbort?: (onAbort: () => void) => {
      readonly alreadyAborted: boolean;
      readonly cleanup: () => void;
    },
  ): Promise<WaitBrokerOutcome> {
    if (this.activeWaiters.has(playerId)) return Promise.resolve({ status: 'conflict' });
    if (this.disposed) return Promise.resolve({ status: 'woken', wakeReason: 'match_ended' });

    let tracker = this.trackers.get(playerId);
    if (!tracker) {
      const role: ParticipantRole = machine.agent.getSeat(playerId)?.role ?? 'combatant';
      this.registerSession(playerId, role, machine);
      tracker = this.trackers.get(playerId)!;
    }

    const currentTick = machine.world.matchTick;
    if (tracker.pendingWakeReason !== null) {
      const latched = tracker.pendingWakeReason;
      tracker.pendingWakeReason = null;
      tracker.lastWakeTick = currentTick;
      return Promise.resolve({ status: 'woken', wakeReason: latched });
    }
    if (isTerminalMatchEnded(machine, duelSingleChapter)) {
      tracker.lastWakeTick = currentTick;
      return Promise.resolve({ status: 'woken', wakeReason: 'match_ended' });
    }
    if (
      machine.getPhase() === 'ROUND_ACTIVE' &&
      req.afterTick !== undefined &&
      currentTick - Math.max(req.afterTick, tracker.lastWakeTick) >= tracker.checkpointCadenceTicks
    ) {
      tracker.lastWakeTick = currentTick;
      return Promise.resolve({ status: 'woken', wakeReason: 'tactical_checkpoint' });
    }

    const timeoutMs = clamp(
      Math.trunc(req.timeoutMs ?? AGENT_WAIT_DEFAULT_TIMEOUT_MS),
      AGENT_WAIT_MIN_TIMEOUT_MS,
      AGENT_WAIT_MAX_TIMEOUT_MS,
    );

    return new Promise<WaitBrokerOutcome>((resolve) => {
      let settled = false;
      let abortCleanup = (): void => {};

      const settle = (outcome: WaitBrokerOutcome): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        abortCleanup();
        this.activeWaiters.delete(playerId);
        resolve(outcome);
      };

      const timer = setTimeout(() => {
        const t = this.trackers.get(playerId);
        if (t) t.lastWakeTick = machine.world.matchTick;
        settle({ status: 'woken', wakeReason: 'timeout' });
      }, timeoutMs);
      timer.unref();

      this.activeWaiters.set(playerId, { playerId, timer, cleanup: () => abortCleanup(), settle });

      if (bindAbort) {
        const bound = bindAbort(() => settle({ status: 'aborted' }));
        abortCleanup = bound.cleanup;
        if (bound.alreadyAborted) settle({ status: 'aborted' });
      }
    });
  }

  disposeAll(): void {
    this.disposed = true;
    for (const waiter of Array.from(this.activeWaiters.values())) {
      waiter.settle({ status: 'woken', wakeReason: 'match_ended' });
    }
    this.activeWaiters.clear();
    this.trackers.clear();
    this.prevStocksByPlayer.clear();
    this.prevUltReadyByPlayer.clear();
    this.seenHighTierEntityIds.clear();
  }
}
