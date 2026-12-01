import type { MatchSideEffect, MatchTickResult } from '@monkeys-law/engine';
import {
  AgentStatusResponseSchema,
  AgentWaitResponseSchema,
  MAX_PLAYERS,
  MIN_COMBATANTS,
  TICK_RATE,
  clamp,
  type AgentActRequest,
  type AgentActResponse,
  type AgentControlMode,
  type AgentJoinRequest,
  type AgentObservation,
  type AgentPveActionRequest,
  type AgentPveActionResponse,
  type AgentSlot,
  type AgentStatusResponse,
  type AgentWaitRequest,
  type AgentWaitResponse,
  type AgentWishRequest,
  type AgentWishResponse,
  type ParticipantRole,
  type ServerSnapshot,
} from '@monkeys-law/shared';
import type { RoomScheduler } from '../rooms/instance/tickLoop.js';
import {
  AgentGatewayError,
  executeAgentAct,
  executeAgentWish,
  type AgentExecutionHost,
} from './agentActionExecutor.js';
import { executeAgentPve } from './agentPveExecutor.js';
import {
  AgentSessionStore,
  type AgentSessionRecord,
  type AgentSessionStoreOptions,
} from './agentSessionStore.js';
import { buildAgentObservation, buildAgentScoreSummary } from './observationBuilder.js';
import {
  countConnectedNonBotCombatants,
  enrollAgentInMachine,
  evictIdleAgentSessions,
  isRoomAutoStartReady,
} from './roomAgentJoin.js';
import { WaitBroker } from './waitBroker.js';

export { AgentGatewayError };

const AUTO_START_DELAY_TICKS = 3 * TICK_RATE;
const IDLE_SWEEP_INTERVAL_TICKS = TICK_RATE;

export interface RoomAgentBridgeHost extends AgentExecutionHost {
  readonly roomCode: string;
  readonly scheduler: RoomScheduler;
  readonly isDisposed: () => boolean;
  readonly checkZeroHumanIdleState: () => void;
}

export interface AgentJoinOutcome {
  readonly sessionToken: string;
  readonly playerId: string;
  readonly slot: AgentSlot;
  readonly role: ParticipantRole;
  readonly controlMode: AgentControlMode;
  readonly turnsRemaining: number;
  readonly observation: AgentObservation;
}

/**
 * Per-room coordinator bridging HTTP/MCP Agent sessions, `WaitBroker` event wakeups,
 * `3s` auto-start countdowns, `90s` idle session GC, and `MatchMachine` control.
 */
export class RoomAgentBridge {
  private readonly host: RoomAgentBridgeHost;
  private readonly sessions: AgentSessionStore;
  private readonly waitBroker = new WaitBroker();
  private targetCombatants = MIN_COMBATANTS;
  private duelSingleChapter = true;
  private autoStartRemainingTicks: number | null = null;
  private idleSweepTicks = 0;
  private disposed = false;

  constructor(host: RoomAgentBridgeHost, sessionOpts?: AgentSessionStoreOptions) {
    this.host = host;
    this.sessions = new AgentSessionStore({ nowMs: host.nowMs, ...sessionOpts });
  }

  configureRoom(options: {
    readonly targetCombatants?: number;
    readonly duelSingleChapter?: boolean;
  }): void {
    if (options.targetCombatants !== undefined) {
      this.targetCombatants = clamp(
        Math.trunc(options.targetCombatants),
        MIN_COMBATANTS,
        MAX_PLAYERS,
      );
    }
    if (options.duelSingleChapter !== undefined) {
      this.duelSingleChapter = options.duelSingleChapter;
      this.host.machine.agent.setPveDmDuelSingleChapter(options.duelSingleChapter);
    }
  }

  hasEverHadAgent(): boolean {
    return this.sessions.hasEverHadAgent();
  }
  getActiveSessionCount(): number {
    return this.sessions.getActiveSessionCount();
  }
  hasActiveSession(playerId: string): boolean {
    return this.sessions.hasActiveSession(playerId);
  }
  getPendingWaiterCount(): number {
    return this.waitBroker.getPendingWaiterCount();
  }
  touchSession(playerId: string): void {
    this.sessions.touchSession(playerId);
  }

  joinAgent(req: AgentJoinRequest, clientIp: string | null): AgentJoinOutcome {
    if (this.disposed || this.host.isDisposed()) {
      throw new AgentGatewayError(404, 'ROOM_NOT_FOUND', 'Room is no longer active.');
    }
    const { machine } = this.host;
    const enrolled = enrollAgentInMachine(machine, req, countConnectedNonBotCombatants(machine));

    this.host.clients.registerHeadlessAgentClient(
      enrolled.playerId,
      enrolled.sessionToken,
      clientIp,
      enrolled.isHost,
    );
    const session = this.sessions.createSession({
      playerId: enrolled.playerId,
      sessionToken: enrolled.sessionToken,
      slot: enrolled.slot,
      role: enrolled.role,
      controlMode: enrolled.controlMode,
      matchId: machine.getMatchId(),
    });
    this.waitBroker.registerSession(enrolled.playerId, enrolled.role, machine);

    this.host.dispatchSideEffects(machine.drainPendingSideEffects());
    this.host.scheduler.cancelIdleEviction();
    this.host.scheduler.startLoop();
    this.host.broadcastRoomState();

    if (machine.getPhase() === 'LOBBY_WARMUP') {
      if (req.autoStart === false) {
        this.autoStartRemainingTicks = null;
      } else if (isRoomAutoStartReady(machine, this.targetCombatants, req.autoStart === true)) {
        if (this.autoStartRemainingTicks === null) {
          this.autoStartRemainingTicks = AUTO_START_DELAY_TICKS;
        }
      }
    }

    return {
      sessionToken: enrolled.sessionToken,
      playerId: enrolled.playerId,
      slot: enrolled.slot,
      role: enrolled.role,
      controlMode: enrolled.controlMode,
      turnsRemaining: session.turnsRemaining,
      observation: this.buildSessionObservation(session, 'phase_changed'),
    };
  }

  private requireSession(
    bearerToken: string | null,
    enforceTurnBudget: boolean,
  ): AgentSessionRecord {
    if (!bearerToken) {
      throw new AgentGatewayError(
        401,
        'UNAUTHORIZED',
        'Missing Authorization: Bearer <sessionToken>.',
      );
    }
    const session = this.sessions.authenticateBearer(bearerToken);
    if (!session) {
      throw new AgentGatewayError(401, 'UNAUTHORIZED', 'Invalid or expired agent session token.');
    }
    this.sessions.syncMatchEpoch(session, this.host.machine.getMatchId());
    if (enforceTurnBudget && session.turnsRemaining <= 0) {
      throw new AgentGatewayError(
        429,
        'AGENT_TURN_LIMIT_REACHED',
        'Maximum agent turns per match (45) reached.',
      );
    }
    return session;
  }

  private buildSessionObservation(
    session: AgentSessionRecord,
    wakeReason: AgentObservation['wakeReason'],
    forceMatchEnded = false,
  ): AgentObservation {
    return buildAgentObservation({
      machine: this.host.machine,
      playerId: session.playerId,
      mySlot: session.slot,
      myRole: session.role,
      controlMode: session.controlMode,
      wakeReason,
      turnsRemaining: session.turnsRemaining,
      duelSingleChapter: this.duelSingleChapter,
      forceMatchEnded,
    });
  }

  async waitTurn(
    bearerToken: string | null,
    req: AgentWaitRequest,
    bindAbort?: (onAbort: () => void) => {
      readonly alreadyAborted: boolean;
      readonly cleanup: () => void;
    },
  ): Promise<AgentWaitResponse | null> {
    const session = this.requireSession(bearerToken, true);
    const outcome = await this.waitBroker.waitForNextEvent(
      session.playerId,
      req,
      this.host.machine,
      this.duelSingleChapter,
      bindAbort,
    );
    if (outcome.status === 'aborted') return null;
    if (outcome.status === 'conflict') {
      throw new AgentGatewayError(
        409,
        'WAIT_CONFLICT',
        'A concurrent wait request is already pending for this session.',
      );
    }
    const turnsRemaining = this.sessions.consumeTurnOnWake(
      session,
      outcome.wakeReason,
      this.host.machine.getMatchId(),
    );
    const observation = this.buildSessionObservation(
      session,
      outcome.wakeReason,
      turnsRemaining <= 0 ||
        outcome.wakeReason === 'match_ended' ||
        this.disposed ||
        this.host.isDisposed(),
    );
    return AgentWaitResponseSchema.parse({
      observation,
      turnsRemaining,
      matchEnded: observation.matchEnded,
    });
  }

  submitAct(bearerToken: string | null, req: AgentActRequest): AgentActResponse {
    const session = this.requireSession(bearerToken, true);
    if (!this.sessions.tryConsumeActRateLimit(session.playerId)) {
      throw new AgentGatewayError(429, 'RATE_LIMITED', 'Agent act rate limit exceeded.');
    }
    return executeAgentAct(this.host, session, req);
  }

  submitWish(bearerToken: string | null, req: AgentWishRequest): AgentWishResponse {
    const session = this.requireSession(bearerToken, true);
    if (!this.sessions.tryConsumeMutationRateLimit(session.playerId)) {
      throw new AgentGatewayError(429, 'RATE_LIMITED', 'Agent wish rate limit exceeded.');
    }
    return executeAgentWish(this.host, session, req);
  }

  submitPve(bearerToken: string | null, req: AgentPveActionRequest): AgentPveActionResponse {
    const session = this.requireSession(bearerToken, true);
    if (!this.sessions.tryConsumeMutationRateLimit(session.playerId)) {
      throw new AgentGatewayError(429, 'RATE_LIMITED', 'Agent PvE action rate limit exceeded.');
    }
    return executeAgentPve(this.host, session, req.action, () =>
      this.buildSessionObservation(session, 'phase_changed'),
    );
  }

  getStatus(bearerToken: string | null): AgentStatusResponse {
    const session = this.requireSession(bearerToken, false);
    const observation = this.buildSessionObservation(session, 'phase_changed');
    return AgentStatusResponseSchema.parse({
      observation,
      scores: buildAgentScoreSummary(this.host.machine),
      turnsRemaining: session.turnsRemaining,
      matchEnded: observation.matchEnded,
    });
  }

  removeSession(playerId: string, _reason = 'left'): void {
    this.sessions.removeSession(playerId);
    this.waitBroker.removeSession(playerId);
  }

  onSideEffects(sideEffects: readonly MatchSideEffect[]): void {
    if (this.disposed) return;
    for (const ef of sideEffects) {
      if (ef.type === 'PHASE_CHANGED' && ef.to === 'LOBBY_WARMUP') {
        this.sessions.resetAllForMatch(this.host.machine.getMatchId());
      }
    }
    this.waitBroker.onSideEffects(this.host.machine, sideEffects, this.duelSingleChapter);
  }

  onRoomTick(_snapshot: ServerSnapshot, _tickResult: MatchTickResult): void {
    if (this.disposed || this.host.isDisposed()) return;

    if (this.autoStartRemainingTicks !== null) {
      if (
        this.host.machine.getPhase() !== 'LOBBY_WARMUP' ||
        !isRoomAutoStartReady(this.host.machine, this.targetCombatants, true)
      ) {
        this.autoStartRemainingTicks = null;
      } else {
        this.autoStartRemainingTicks -= 1;
        if (this.autoStartRemainingTicks <= 0) {
          this.autoStartRemainingTicks = null;
          const started = this.host.machine.startMatch();
          if (started.ok) {
            this.host.dispatchSideEffects(this.host.machine.drainPendingSideEffects());
            this.host.broadcastSnapshotAndRoomState();
          }
        }
      }
    }

    this.waitBroker.onRoomTick(this.host.machine, this.duelSingleChapter);

    this.idleSweepTicks += 1;
    if (this.idleSweepTicks >= IDLE_SWEEP_INTERVAL_TICKS) {
      this.idleSweepTicks = 0;
      evictIdleAgentSessions(this.host, this.sessions, this.waitBroker);
    }
  }

  dispose(_reason: string): void {
    if (this.disposed) return;
    this.disposed = true;
    this.autoStartRemainingTicks = null;
    this.waitBroker.disposeAll();
    this.sessions.disposeAll();
  }
}
