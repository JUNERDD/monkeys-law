import type { ExecutePveDmActionResult, MatchSideEffect } from '@monkeys-law/engine';
import type {
  EnemyArchetypeId,
  PackedAgentPveContext,
  ParticipantRole,
  PveDmAction,
} from '@monkeys-law/shared';
import type { PveDirectorHost } from './pveDirectorCoordinator.js';
import { bridgeExecutePveDmAction, bridgeGetPackedAgentPveContext } from './pveMachineBridge.js';

export type DmCurseWindowOpenedEffect = Extract<
  MatchSideEffect,
  { type: 'PVE_DM_CURSE_WINDOW_OPENED' }
>;
export type DmThreatReadyEffect = Extract<MatchSideEffect, { type: 'PVE_DM_THREAT_READY' }>;
export type DmMatchConcludedEffect = Extract<MatchSideEffect, { type: 'PVE_DM_MATCH_CONCLUDED' }>;

export interface PveDmEventListener {
  readonly onCurseWindowOpened?: (effect: DmCurseWindowOpenedEffect) => void;
  readonly onThreatReady?: (effect: DmThreatReadyEffect) => void;
  readonly onMatchConcluded?: (effect: DmMatchConcludedEffect) => void;
}

/**
 * Coordinates server-side Dungeon Master actions, `12s` boss curse window tracking,
 * disconnect fallback release, and structured event dispatch for Phase 3 `WaitBroker`.
 */
export class PveDmCoordinator {
  private readonly host: PveDirectorHost;
  private readonly listeners = new Set<PveDmEventListener>();
  private activeCurseWindowEpoch: string | null = null;
  private activeCurseWindowBossId: EnemyArchetypeId | null = null;
  private lastMatchConcluded: DmMatchConcludedEffect | null = null;

  constructor(host: PveDirectorHost) {
    this.host = host;
  }

  subscribe(listener: PveDmEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getActiveCurseWindowEpoch(): string | null {
    return this.activeCurseWindowEpoch;
  }

  getActiveCurseWindowBossId(): EnemyArchetypeId | null {
    return this.activeCurseWindowBossId;
  }

  getLastMatchConcluded(): DmMatchConcludedEffect | null {
    return this.lastMatchConcluded;
  }

  reset(): void {
    this.activeCurseWindowEpoch = null;
    this.activeCurseWindowBossId = null;
    this.lastMatchConcluded = null;
  }

  onBossMutatorCompileStarted(epoch: string): void {
    if (this.activeCurseWindowEpoch === epoch) {
      this.activeCurseWindowEpoch = null;
      this.activeCurseWindowBossId = null;
    }
  }

  onCurseWindowOpened(effect: DmCurseWindowOpenedEffect): void {
    if (this.host.isDisposed()) {
      return;
    }
    this.activeCurseWindowEpoch = effect.epoch;
    this.activeCurseWindowBossId = effect.bossId;
    this.host.broadcastSnapshotAndRoomState();
    for (const listener of this.listeners) {
      listener.onCurseWindowOpened?.(effect);
    }
  }

  onThreatReady(effect: DmThreatReadyEffect): void {
    if (this.host.isDisposed()) {
      return;
    }
    for (const listener of this.listeners) {
      listener.onThreatReady?.(effect);
    }
  }

  onMatchConcluded(effect: DmMatchConcludedEffect): void {
    if (this.host.isDisposed()) {
      return;
    }
    this.activeCurseWindowEpoch = null;
    this.activeCurseWindowBossId = null;
    this.lastMatchConcluded = effect;
    this.host.broadcastSnapshotAndRoomState();
    for (const listener of this.listeners) {
      listener.onMatchConcluded?.(effect);
    }
  }

  executeDmAction(participantId: string, action: PveDmAction): ExecutePveDmActionResult {
    if (this.host.isDisposed()) {
      return { ok: false, reason: 'DM_INACTIVE' };
    }
    const res = bridgeExecutePveDmAction(this.host.machine, participantId, action);
    if (!res.ok) {
      return res;
    }
    const effects = this.host.machine.drainPendingSideEffects();
    if (effects.length > 0) {
      this.host.dispatchSideEffects(effects);
    }
    this.host.broadcastSnapshotAndRoomState();
    return res;
  }

  getPackedPveContext(
    viewerRole: ParticipantRole,
    viewerId: string,
  ): PackedAgentPveContext | undefined {
    return bridgeGetPackedAgentPveContext(this.host.machine, viewerRole, viewerId);
  }

  handleDmDisconnected(seatId: string, mode: 'disconnect' | 'remove' = 'disconnect'): boolean {
    if (this.host.isDisposed()) {
      return false;
    }
    const changed =
      mode === 'remove'
        ? this.host.machine.agent.removeSeat(seatId, 'left')
        : this.host.machine.agent.disconnectSeat(seatId);
    if (!changed) {
      return false;
    }
    this.activeCurseWindowEpoch = null;
    this.activeCurseWindowBossId = null;
    const effects = this.host.machine.drainPendingSideEffects();
    if (effects.length > 0) {
      this.host.dispatchSideEffects(effects);
    }
    this.host.broadcastSnapshotAndRoomState();
    return true;
  }
}
