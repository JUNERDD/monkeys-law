import crypto from 'node:crypto';
import { isTelemetryTrackedActor, type MatchMachine } from '@monkeys-law/engine';
import {
  MIN_COMBATANTS,
  isFighterId,
  isPveMatchMode,
  type AgentControlMode,
  type AgentJoinRequest,
  type AgentJoinSide,
  type AgentObservation,
  type AgentSlot,
  type ParticipantRole,
} from '@monkeys-law/shared';
import { WS_OPEN } from '../rooms/instance/types.js';
import { AgentGatewayError, type AgentExecutionHost } from './agentActionExecutor.js';
import { generateAgentSessionToken, type AgentSessionStore } from './agentSessionStore.js';
import type { WaitBroker } from './waitBroker.js';

export interface AgentJoinOutcome {
  readonly sessionToken: string;
  readonly playerId: string;
  readonly slot: AgentSlot;
  readonly role: ParticipantRole;
  readonly controlMode: AgentControlMode;
  readonly turnsRemaining: number;
  readonly observation: AgentObservation;
}

export interface EnrolledAgentSeat {
  readonly playerId: string;
  readonly sessionToken: string;
  readonly slot: AgentSlot;
  readonly role: ParticipantRole;
  readonly controlMode: AgentControlMode;
  readonly isHost: boolean;
}

export function countConnectedNonBotCombatants(machine: MatchMachine): number {
  return machine.world.players.filter(
    (p) =>
      isTelemetryTrackedActor(p) && p.lifecycle !== 'SPECTATOR_QUEUED' && !p.isBot && p.connected,
  ).length;
}

export function isRoomAutoStartReady(
  machine: MatchMachine,
  targetCombatants: number,
  explicitSoloBotFill = false,
): boolean {
  const config = machine.getConfig();
  const combatants = countConnectedNonBotCombatants(machine);
  if (isPveMatchMode(config.matchMode)) {
    const dmConnected = machine.agent.getDmSeat()?.connected === true;
    return (combatants >= 1 && dmConnected) || combatants >= 2;
  }
  if (combatants >= targetCombatants && combatants >= MIN_COMBATANTS) {
    return true;
  }
  return explicitSoloBotFill && config.autoFillBots && combatants >= 1;
}

export function evictIdleAgentSessions(
  host: AgentExecutionHost & { readonly checkZeroHumanIdleState: () => void },
  sessions: AgentSessionStore,
  waitBroker: WaitBroker,
): void {
  const expired = sessions.collectIdleExpiredPlayerIds((id) => waitBroker.hasActiveWaiter(id));
  for (const playerId of expired) {
    const removed = sessions.removeSession(playerId);
    waitBroker.removeSession(playerId);
    const attachedSocket = host.clients.getClient(playerId)?.socket;
    if (attachedSocket) {
      host.clients.detachSocket(attachedSocket);
      if (attachedSocket.readyState === WS_OPEN) {
        try {
          attachedSocket.close(1000, 'agent_idle_timeout');
        } catch {
          // Ignore close errors
        }
      }
    }
    host.clients.cleanupPlayerRecord(playerId);
    if (removed?.role === 'pve_dm') {
      host.pveDirector.dm.handleDmDisconnected(playerId, 'remove');
    } else {
      host.machine.removePlayer(playerId, 'disconnect_grace_expired');
      host.dispatchSideEffects(host.machine.drainPendingSideEffects());
      host.broadcastRoomState();
    }
    host.checkZeroHumanIdleState();
  }
}

export function resolveRequestedAgentRole(
  side: AgentJoinSide,
  isPve: boolean,
  nonBotCombatantCount: number,
  hasDmSeat: boolean,
): ParticipantRole {
  if (side === 'spectator') return 'spectator';
  if (!isPve) {
    if (side === 'pve_dm' || side === 'hero') {
      throw new AgentGatewayError(
        400,
        'INVALID_ROLE_FOR_MODE',
        `Side "${side}" is only available in PvE rooms.`,
      );
    }
    return 'combatant';
  }
  if (side === 'pve_dm') return 'pve_dm';
  if (side === 'hero' || side === 'fighter') return 'combatant';
  if (nonBotCombatantCount === 0) return 'combatant';
  if (!hasDmSeat) return 'pve_dm';
  return 'combatant';
}

export function enrollAgentInMachine(
  machine: MatchMachine,
  req: AgentJoinRequest,
  nonBotCombatantCount: number,
): EnrolledAgentSeat {
  const isPve = isPveMatchMode(machine.getConfig().matchMode);
  const side: AgentJoinSide = req.side ?? 'auto';
  const role = resolveRequestedAgentRole(
    side,
    isPve,
    nonBotCombatantCount,
    machine.agent.getDmSeat() !== null,
  );
  const controlMode: AgentControlMode = req.controlMode ?? 'hybrid';
  const playerId = `ag_${crypto.randomBytes(6).toString('hex')}`;
  const sessionToken = generateAgentSessionToken();

  if (role === 'combatant') {
    const added = machine.addPlayer({
      id: playerId,
      name: req.playerName ?? 'Arena Agent',
      reconnectToken: sessionToken,
      isAgent: true,
      agentControlMode: controlMode,
      graceExempt: true,
      ...(req.fighterId && isFighterId(req.fighterId) ? { fighterId: req.fighterId } : {}),
    });
    if (!added.ok || !added.player) {
      throw new AgentGatewayError(409, 'ROOM_FULL', 'All 6 combatant slots in this room are full.');
    }
    return {
      playerId,
      sessionToken,
      slot: (added.player.agent?.slotLabel ?? 'P1') as AgentSlot,
      role,
      controlMode,
      isHost: added.player.isHost,
    };
  }

  const seatRes = machine.agent.addSeat({
    id: playerId,
    name: req.playerName ?? (role === 'pve_dm' ? 'Dungeon Master' : 'Spectator'),
    reconnectToken: sessionToken,
    participantRole: role,
    isAgent: true,
    graceExempt: true,
  });
  if (!seatRes.ok) {
    const status = seatRes.reason === 'INVALID_ROLE_FOR_MODE' ? 400 : 409;
    throw new AgentGatewayError(
      status,
      seatRes.reason,
      `Unable to claim ${role} seat (${seatRes.reason}).`,
    );
  }
  return {
    playerId,
    sessionToken,
    slot: seatRes.seat.slotLabel as AgentSlot,
    role,
    controlMode,
    isHost: seatRes.seat.isHost,
  };
}
