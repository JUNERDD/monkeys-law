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
 * dispatches side effects, fans out adaptive snapshots, and wakes Agent waiters.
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
  host.subsystems?.agentBridge.onRoomTick(snapshot, tickResult);
  return snapshot;
}

/**
 * Handles a WebSocket close:
 * - If the `playerId` holds an active HTTP/MCP `AgentSession` (transient `ws-stream` EOF),
 *   detaches the `/ws` stream via `machine.agent.detachWsStream(playerId)` ONLY without
 *   marking `player.connected = false` or revoking `WISH_PHASE`/PvE hero eligibility;
 * - Otherwise runs normal human disconnect grace and schedules idle eviction only when
 *   both connected humans and active Agent sessions reach zero.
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
  if (host.subsystems.agentBridge.hasActiveSession(playerId)) {
    host.machine.agent.detachWsStream(playerId);
    return;
  }
  host.machine.disconnectPlayer(playerId);
  host.handleSideEffects(host.machine.drainPendingSideEffects());
  host.broadcastRoomState();
  if (
    host.machine.getConnectedHumanCount() === 0 &&
    host.subsystems.agentBridge.getActiveSessionCount() === 0
  ) {
    host.scheduleIdleEviction(host.idleGcMs);
  }
  checkZeroHumanIdleState();
}

/**
 * Tears down active compiles, rotates host session, wipes volatile BYOK keys, and arms
 * idle room GC once BOTH human participants (including pure spectator hosts) AND active
 * HTTP/MCP Agent sessions reach zero.
 */
export function runZeroHumanIdleCheck(host: RoomTickLifecycleHost): void {
  if (host.isDisposed() || host.subsystems.agentBridge.getActiveSessionCount() > 0) {
    return;
  }
  if (host.machine.getHumanCount() > 0) {
    if (host.machine.getConnectedHumanCount() === 0) {
      host.scheduleIdleEviction(host.idleGcMs);
    }
    return;
  }
  host.compileQueue.abortRoomJobs(host.roomId, 'zero_humans');
  host.subsystems.pveDirector.abortJobs('zero_humans');
  host.subsystems.pveDirector.rotateHostSession('zero_humans');
  host.llmKeyVault.wipe('zero_humans');
  host.subsystems.clients.setHostIp(null);
  host.stopLoop();
  const hadAnyParticipant =
    host.subsystems.clients.hasHadHuman() || host.subsystems.agentBridge.hasEverHadAgent();
  host.scheduleIdleEviction(hadAnyParticipant ? host.idleGcMs : host.unjoinedGcMs);
}
