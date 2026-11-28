import type { MatchMachine, MatchSideEffect } from '@monkeys-law/engine';
import type { SensoryEvent, ServerMessage, ServerSnapshot } from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { CompileQueue } from '../../api/compileQueue.js';
import type { RoomLlmKeyVault } from '../../api/llmQuota.js';
import { MODAL_PHASE_SNAPSHOT_STRIDE, isFullRateSnapshotPhase } from './clientStreamPacer.js';
import type { RoomSubsystems } from './subsystems.js';

export interface RoomTickLifecycleHost {
  readonly roomId: string;
  readonly machine: MatchMachine;
  readonly llmKeyVault: RoomLlmKeyVault;
  readonly compileQueue: CompileQueue;
  readonly subsystems: RoomSubsystems;
  readonly pendingExtraSensoryEvents: SensoryEvent[];
  readonly idleGcMs: number;
  readonly unjoinedGcMs: number;
  readonly isDisposed: () => boolean;
  readonly setLastSnapshot: (snapshot: ServerSnapshot) => void;
  readonly handleSideEffects: (effects: readonly MatchSideEffect[]) => void;
  readonly broadcast: (message: ServerMessage) => void;
  readonly broadcastRoomState: () => void;
  readonly stopLoop: () => void;
  readonly scheduleIdleEviction: (delayMs: number) => void;
}

/**
 * Executes one authoritative 30Hz simulation tick, merges extra sensory events,
 * dispatches side effects, and fans out adaptive snapshots.
 */
export function executeRoomTick(host: RoomTickLifecycleHost): ServerSnapshot | null {
  if (host.isDisposed()) {
    return null;
  }
  const tickResult = host.machine.tick();
  const snapshot: ServerSnapshot =
    host.pendingExtraSensoryEvents.length > 0
      ? {
          ...tickResult.snapshot,
          events: [
            ...tickResult.snapshot.events,
            ...host.pendingExtraSensoryEvents.splice(0, host.pendingExtraSensoryEvents.length),
          ],
        }
      : tickResult.snapshot;

  host.setLastSnapshot(snapshot);
  if (tickResult.sideEffects.length > 0) {
    host.handleSideEffects(tickResult.sideEffects);
  }
  if (tickResult.roomStateChanged) {
    host.broadcastRoomState();
  }
  if (
    isFullRateSnapshotPhase(snapshot.phase) ||
    snapshot.pveState?.activeCutscene != null ||
    tickResult.phaseChanged ||
    tickResult.roomStateChanged ||
    snapshot.events.length > 0 ||
    snapshot.tick % MODAL_PHASE_SNAPSHOT_STRIDE === 0
  ) {
    host.broadcast({ type: 'SNAPSHOT', snapshot });
  }
  return snapshot;
}

/**
 * Handles a WebSocket close: enters phase-aware disconnect grace (preserving the volatile
 * host BYOK vault in RAM until grace expiry/migration while blocking disconnected-host billing),
 * and schedules idle eviction when zero connected humans remain.
 */
export function handleRoomSocketDisconnect(
  host: RoomTickLifecycleHost,
  socket: WebSocket,
  checkZeroHumanIdleState: () => void,
): void {
  const playerId = host.subsystems.clients.disconnectSocket(socket);
  if (!playerId || host.isDisposed()) {
    return;
  }
  host.machine.disconnectPlayer(playerId);
  host.handleSideEffects(host.machine.drainPendingSideEffects());
  host.broadcastRoomState();
  if (host.machine.getConnectedHumanCount() === 0) {
    host.scheduleIdleEviction(host.idleGcMs);
  }
  checkZeroHumanIdleState();
}

/**
 * Tears down active compiles, rotates host session, wipes volatile BYOK keys, and arms
 * idle room GC once zero human players remain in the roster.
 */
export function runZeroHumanIdleCheck(host: RoomTickLifecycleHost): void {
  if (host.isDisposed() || host.machine.getHumanCount() !== 0) {
    return;
  }
  host.compileQueue.abortRoomJobs(host.roomId, 'zero_humans');
  host.subsystems.pveDirector.abortJobs('zero_humans');
  host.subsystems.pveDirector.rotateHostSession('zero_humans');
  host.llmKeyVault.wipe('zero_humans');
  host.subsystems.clients.setHostIp(null);
  host.stopLoop();
  host.scheduleIdleEviction(
    host.subsystems.clients.hasHadHuman() ? host.idleGcMs : host.unjoinedGcMs,
  );
}
