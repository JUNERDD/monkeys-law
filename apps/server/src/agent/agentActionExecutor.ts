import { findPlayer, type MatchMachine, type MatchSideEffect } from '@monkeys-law/engine';
import {
  AgentActResponseSchema,
  AgentWishResponseSchema,
  type AgentActRequest,
  type AgentActResponse,
  type AgentWishRequest,
  type AgentWishResponse,
} from '@monkeys-law/shared';
import type { CompileQueue } from '../api/compileQueue.js';
import type { RoomClientRegistry } from '../rooms/instance/clientRegistry.js';
import type { PveDirectorCoordinator } from '../rooms/instance/pveDirectorCoordinator.js';
import { SKETCH_COMMIT_COOLDOWN_MS, VOTE_EVICT_COOLDOWN_MS } from '../rooms/instance/types.js';
import type { AgentSessionRecord } from './agentSessionStore.js';

export class AgentGatewayError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AgentGatewayError';
    this.status = status;
    this.code = code;
  }
}

export interface AgentExecutionHost {
  readonly roomId: string;
  readonly machine: MatchMachine;
  readonly clients: RoomClientRegistry;
  readonly compileQueue: CompileQueue;
  readonly pveDirector: PveDirectorCoordinator;
  readonly dispatchSideEffects: (effects: readonly MatchSideEffect[]) => void;
  readonly broadcastRoomState: () => void;
  readonly broadcastSnapshotAndRoomState: () => void;
  readonly nowMs: () => number;
}

export function executeAgentAct(
  host: AgentExecutionHost,
  session: AgentSessionRecord,
  req: AgentActRequest,
): AgentActResponse {
  if (session.role === 'spectator') {
    throw new AgentGatewayError(
      403,
      'SPECTATOR_ACTION_FORBIDDEN',
      'Spectator seats cannot issue combat actions.',
    );
  }

  let appliedDirective: AgentActResponse['appliedDirective'];
  let maneuverAccepted: boolean | undefined;
  let calloutEmitted: boolean | undefined;
  let sketchCommitted: boolean | undefined;

  if (req.directive !== undefined) {
    if (session.role !== 'combatant') {
      throw new AgentGatewayError(
        403,
        'SPECTATOR_ACTION_FORBIDDEN',
        'Tactical directives are restricted to combatant slots.',
      );
    }
    const res = host.machine.agent.setTacticalDirective(session.playerId, req.directive);
    if (!res.ok) {
      throw new AgentGatewayError(400, 'INVALID_REQUEST', `Directive rejected (${res.reason}).`);
    }
    appliedDirective = findPlayer(host.machine.world, session.playerId)?.agent?.directive;
    host.broadcastRoomState();
  }

  if (req.maneuver !== undefined) {
    if (session.role !== 'combatant') {
      throw new AgentGatewayError(
        403,
        'SPECTATOR_ACTION_FORBIDDEN',
        'Combat maneuvers are restricted to combatant slots.',
      );
    }
    const res = host.machine.agent.issueAgentManeuver(
      session.playerId,
      req.maneuver,
      req.maneuverTargetSlot ?? null,
    );
    maneuverAccepted = res.ok;
  }

  if (req.callout !== undefined) {
    const res = host.machine.agent.emitPresetCallout(
      session.playerId,
      req.callout.presetId,
      req.callout.emoji,
    );
    calloutEmitted = res.ok;
  }

  if (req.sketch !== undefined) {
    if (session.role !== 'combatant') {
      throw new AgentGatewayError(
        403,
        'SPECTATOR_ACTION_FORBIDDEN',
        'Sketch commits are restricted to combatant slots.',
      );
    }
    const client = host.clients.getClient(session.playerId);
    const now = host.nowMs();
    if (client && now - (client.lastSketchCommitMs ?? 0) >= SKETCH_COMMIT_COOLDOWN_MS) {
      client.lastSketchCommitMs = now;
      const res = host.machine.commitSketch(session.playerId, req.sketch);
      sketchCommitted = res.ok;
      if (res.ok) {
        host.dispatchSideEffects(host.machine.drainPendingSideEffects());
      }
    } else {
      sketchCommitted = false;
    }
  }

  return AgentActResponseSchema.parse({
    ok: true,
    ...(appliedDirective ? { appliedDirective } : {}),
    ...(maneuverAccepted !== undefined ? { maneuverAccepted } : {}),
    ...(calloutEmitted !== undefined ? { calloutEmitted } : {}),
    ...(sketchCommitted !== undefined ? { sketchCommitted } : {}),
    tick: host.machine.world.matchTick,
  });
}

export function executeAgentWish(
  host: AgentExecutionHost,
  session: AgentSessionRecord,
  req: AgentWishRequest,
): AgentWishResponse {
  if (session.role !== 'combatant') {
    throw new AgentGatewayError(
      403,
      'SPECTATOR_ACTION_FORBIDDEN',
      'Non-combatant seats cannot submit wishes or eviction votes.',
    );
  }
  if (host.machine.getPhase() !== 'WISH_PHASE') {
    throw new AgentGatewayError(
      409,
      'INVALID_PHASE',
      'Wishes and eviction votes are only accepted during WISH_PHASE.',
    );
  }

  let wishAccepted = false;
  let voteEvictAccepted = false;

  if (req.wishText !== undefined && req.wishText.trim().length > 0) {
    const res = host.machine.submitWish(session.playerId, req.wishText, req.wishEpoch);
    if (!res.ok && req.voteEvictRuleId === undefined) {
      const code =
        res.reason === 'NOT_A_WISHER'
          ? 'NOT_A_WISHER'
          : res.reason === 'WISH_ALREADY_SUBMITTED'
            ? 'WISH_ALREADY_SUBMITTED'
            : res.reason === 'INVALID_PHASE' || res.reason === 'STALE_EPOCH'
              ? 'INVALID_PHASE'
              : 'INVALID_MESSAGE';
      const status = code === 'NOT_A_WISHER' ? 403 : code === 'INVALID_MESSAGE' ? 400 : 409;
      throw new AgentGatewayError(status, code, `Wish rejected (${res.reason ?? 'invalid'}).`);
    }
    if (res.ok) {
      wishAccepted = true;
      host.dispatchSideEffects(host.machine.drainPendingSideEffects());
      host.broadcastRoomState();
    }
  }

  if (req.voteEvictRuleId !== undefined) {
    const client = host.clients.getClient(session.playerId);
    const now = host.nowMs();
    if (client && now - client.lastVoteEvictMs >= VOTE_EVICT_COOLDOWN_MS) {
      if (host.machine.voteEvict(session.playerId, req.voteEvictRuleId)) {
        client.lastVoteEvictMs = now;
        voteEvictAccepted = true;
        host.broadcastRoomState();
      } else if (host.machine.getActiveRules().some((r) => r.rule.id === req.voteEvictRuleId)) {
        client.lastVoteEvictMs = now;
        voteEvictAccepted = true;
      }
    }
  }

  return AgentWishResponseSchema.parse({
    ok: true,
    wishAccepted,
    voteEvictAccepted,
    phase: host.machine.getPhase(),
  });
}
