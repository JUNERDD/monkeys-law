import {
  AGENT_CONTROL_MODES,
  AgentDirectivePatchSchema,
  AgentManeuverSchema,
  FOCUS_TARGET_SLOT_REGEX,
  MANEUVER_TTL_TICKS,
  MANUAL_OVERRIDE_BACKOFF_TICKS,
} from '@monkeys-law/shared';
import type {
  AgentControlMode,
  AgentDirectivePatch,
  AgentManeuver,
  CalloutPresetId,
  MacroBurstMessage,
  PackedAgentPveContext,
  ParticipantRole,
  PveDmAction,
  RoomSeatSummary,
  SafeEmoji,
  SensoryEvent,
} from '@monkeys-law/shared';
import { expandMacroBurstFrames } from '../sim/bots/macroBurst.js';
import { buildPackedAgentPveContext } from '../sim/pve/dmState.js';
import { findPlayer, resetAgentTransientControlState, type WorldState } from '../sim/world.js';
import { executePresetCallout } from './agentCallouts.js';
import type {
  AddSeatOptions,
  AddSeatResult,
  AgentControlResult,
  EmitCalloutResult,
  ExecutePveDmActionResult,
  NonCombatantSeat,
} from './agentStateTypes.js';
import type { PveDirector } from './pveDirector.js';
import { clearPlayerHeldInputs, getRoomMembers } from './rosterQueries.js';
import type { RoomRosterManager } from './roomRoster.js';

export { executePresetCallout } from './agentCallouts.js';

export interface AgentMatchControllerBridge {
  readonly world: WorldState;
  readonly roster: RoomRosterManager;
  readonly pve: PveDirector;
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly markRoomStateDirty: () => void;
}

/**
 * Single authoritative facade mounted at `MatchMachine.agent` owning non-combatant
 * seats, transient `/ws` detach isolation, 30Hz tactical directives, one-shot
 * maneuvers, `MACRO_BURST` ingestion, preset callouts, and PvE DM control/observation.
 */
export class AgentMatchController {
  private readonly bridge: AgentMatchControllerBridge;
  private readonly lastCalloutTickByActor = new Map<string, number>();

  constructor(bridge: AgentMatchControllerBridge) {
    this.bridge = bridge;
  }

  addSeat(options: AddSeatOptions): AddSeatResult {
    return this.bridge.roster.addSeat(options);
  }

  disconnectSeat(seatId: string): boolean {
    return this.bridge.roster.disconnectSeat(seatId);
  }

  reconnectSeat(seatId: string, reconnectToken?: string): boolean {
    return this.bridge.roster.reconnectSeat(seatId, reconnectToken);
  }

  removeSeat(seatId: string, reason: 'disconnect_grace_expired' | 'left' = 'left'): boolean {
    this.lastCalloutTickByActor.delete(seatId);
    return this.bridge.roster.removeSeat(seatId, reason);
  }

  getSeat(seatId: string): NonCombatantSeat | undefined {
    return this.bridge.roster.getSeat(seatId);
  }

  getSpectators(): RoomSeatSummary[] {
    return this.bridge.roster.buildSpectatorSummaries();
  }

  getDmSeat(): RoomSeatSummary | null {
    return this.bridge.roster.buildDmSeatSummary();
  }

  getConnectedCombatantHumanCount(): number {
    return this.bridge.roster.getConnectedCombatantHumanCount();
  }

  getConnectedSpectatorCount(): number {
    return this.bridge.roster.getConnectedSpectatorCount();
  }

  getConnectedAgentCount(): number {
    return this.bridge.roster.getConnectedAgentCount();
  }

  getActiveParticipantCount(): number {
    return this.bridge.roster.getActiveParticipantCount();
  }

  hasAutonomousPveParticipants(): boolean {
    return this.bridge.roster.hasAutonomousPveParticipants();
  }

  /**
   * Executes one of the 4 authoritative PvE Dungeon Master actions
   * (`spawn_pack`, `trigger_event`, `boss_directive`, `submit_curse_wish`).
   */
  executePveDmAction(participantId: string, action: PveDmAction): ExecutePveDmActionResult {
    return this.bridge.pve.executeDmAction(participantId, action);
  }

  /**
   * Returns a strictly zero-free-text `PackedAgentPveContext` for the given viewer role.
   */
  getPackedAgentPveContext(
    viewerRole: ParticipantRole,
    viewerId: string,
  ): PackedAgentPveContext | undefined {
    return buildPackedAgentPveContext(this.bridge.world, viewerRole, viewerId);
  }

  setPveDmDuelSingleChapter(enabled: boolean): void {
    this.bridge.pve.setDmDuelSingleChapter(enabled);
  }

  /**
   * Detaches a transient `/ws` input stream (`ws-stream` EOF) without marking the
   * participant disconnected or triggering `onWishPlayerLeft`. Clears held inputs,
   * empties `macroBurstQueue`, and immediately hands control back to 30Hz autopilot.
   */
  detachWsStream(playerId: string): boolean {
    const player = findPlayer(this.bridge.world, playerId);
    if (player !== undefined) {
      if (player.isBot || !player.connected) {
        return false;
      }
      clearPlayerHeldInputs(player);
      player.lastAckSeq = -1;
      if (player.agent) {
        player.agent.macroBurstQueue.length = 0;
        player.agent.manualOverrideUntilTick = -1;
        player.agent.idleInputTicks = 0;
        player.agent.lastActiveInputTick = -1;
      }
      return true;
    }
    const seat = this.bridge.roster.getSeat(playerId);
    return seat !== undefined && seat.connected;
  }

  setControlMode(playerId: string, controlMode: AgentControlMode): AgentControlResult {
    if (!AGENT_CONTROL_MODES.includes(controlMode)) {
      return { ok: false, reason: 'INVALID_DIRECTIVE' };
    }
    const player = findPlayer(this.bridge.world, playerId);
    if (!player) {
      return { ok: false, reason: 'UNKNOWN_PLAYER' };
    }
    if (!player.agent) {
      return { ok: false, reason: 'NOT_AN_AGENT' };
    }
    player.agent.controlMode = controlMode;
    player.agent.autopilot = controlMode !== 'manual_ws';
    if (controlMode === 'autopilot') {
      player.agent.macroBurstQueue.length = 0;
      player.agent.manualOverrideUntilTick = -1;
      player.agent.idleInputTicks = 0;
      player.agent.lastActiveInputTick = -1;
    }
    this.bridge.markRoomStateDirty();
    return { ok: true };
  }

  setTacticalDirective(playerId: string, patch: AgentDirectivePatch): AgentControlResult {
    const player = findPlayer(this.bridge.world, playerId);
    if (!player) {
      return { ok: false, reason: 'UNKNOWN_PLAYER' };
    }
    if (!player.agent) {
      return { ok: false, reason: 'NOT_AN_AGENT' };
    }
    const parsed = AgentDirectivePatchSchema.safeParse(patch);
    if (!parsed.success) {
      return { ok: false, reason: 'INVALID_DIRECTIVE' };
    }
    const prevStance = player.agent.directive.stance;
    const data = parsed.data;
    player.agent.directive = {
      stance: data.stance ?? player.agent.directive.stance,
      focusTargetSlot:
        data.focusTargetSlot !== undefined
          ? data.focusTargetSlot
          : player.agent.directive.focusTargetSlot,
      preferredRangePx: data.preferredRangePx ?? player.agent.directive.preferredRangePx,
      aggression: data.aggression ?? player.agent.directive.aggression,
      reserveUltimate: data.reserveUltimate ?? player.agent.directive.reserveUltimate,
      updatedAtTick: this.bridge.world.matchTick,
    };
    if (player.agent.directive.stance !== prevStance) {
      this.bridge.markRoomStateDirty();
    }
    return { ok: true };
  }

  issueAgentManeuver(
    playerId: string,
    maneuver: AgentManeuver,
    targetSlot: string | null = null,
  ): AgentControlResult {
    const player = findPlayer(this.bridge.world, playerId);
    if (!player) {
      return { ok: false, reason: 'UNKNOWN_PLAYER' };
    }
    if (!player.agent) {
      return { ok: false, reason: 'NOT_AN_AGENT' };
    }
    if (!AgentManeuverSchema.safeParse(maneuver).success) {
      return { ok: false, reason: 'INVALID_MANEUVER' };
    }
    if (targetSlot !== null && !FOCUS_TARGET_SLOT_REGEX.test(targetSlot)) {
      return { ok: false, reason: 'INVALID_MANEUVER' };
    }
    player.agent.pendingManeuver = {
      maneuver,
      targetSlot,
      issuedAtTick: this.bridge.world.matchTick,
      expiresAtTick: this.bridge.world.matchTick + MANEUVER_TTL_TICKS,
    };
    player.botDecisionTick = -1;
    return { ok: true };
  }

  enqueueMacroBurst(playerId: string, message: MacroBurstMessage): AgentControlResult {
    const world = this.bridge.world;
    const player = findPlayer(world, playerId);
    if (!player) {
      return { ok: false, reason: 'UNKNOWN_PLAYER' };
    }
    if (!player.agent) {
      return { ok: false, reason: 'NOT_AN_AGENT' };
    }
    if (player.agent.controlMode === 'autopilot') {
      return { ok: false, reason: 'CONTROL_MODE_LOCKED' };
    }
    if (
      (world.phase !== 'LOBBY_WARMUP' && world.phase !== 'ROUND_ACTIVE') ||
      player.lifecycle !== 'ALIVE'
    ) {
      return { ok: false, reason: 'INVALID_PHASE' };
    }
    const expanded = expandMacroBurstFrames(message);
    if (!expanded) {
      return { ok: false, reason: 'INVALID_MACRO' };
    }
    player.agent.macroBurstQueue = expanded;
    player.agent.manualOverrideUntilTick = world.matchTick + MANUAL_OVERRIDE_BACKOFF_TICKS;
    player.agent.idleInputTicks = 0;
    player.agent.lastActiveInputTick = world.matchTick;
    return { ok: true };
  }

  emitPresetCallout(
    actorId: string,
    presetId: CalloutPresetId,
    emoji?: SafeEmoji,
  ): EmitCalloutResult {
    return executePresetCallout(
      this.bridge.world,
      this.bridge.roster,
      this.bridge.pendingSensoryEvents,
      this.lastCalloutTickByActor,
      actorId,
      presetId,
      emoji,
    );
  }

  resetForFreshMatch(): void {
    this.lastCalloutTickByActor.clear();
    for (const p of getRoomMembers(this.bridge.world)) {
      if (p.agent) {
        resetAgentTransientControlState(p.agent);
      }
    }
  }
}
