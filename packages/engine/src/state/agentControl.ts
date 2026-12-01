import {
  AGENT_CONTROL_MODES,
  AgentDirectivePatchSchema,
  AgentManeuverSchema,
  CALLOUT_COOLDOWN_TICKS,
  CalloutPresetIdSchema,
  FOCUS_TARGET_SLOT_REGEX,
  MANEUVER_TTL_TICKS,
  MANUAL_OVERRIDE_BACKOFF_TICKS,
  SafeEmojiSchema,
  getCalloutPreset,
} from '@monkeys-law/shared';
import type {
  AgentControlMode,
  AgentDirectivePatch,
  AgentManeuver,
  CalloutPresetId,
  MacroBurstMessage,
  RoomSeatSummary,
  SafeEmoji,
  SensoryEvent,
} from '@monkeys-law/shared';
import { expandMacroBurstFrames } from '../sim/bots/macroBurst.js';
import { findPlayer, resetAgentTransientControlState, type WorldState } from '../sim/world.js';
import type {
  AddSeatOptions,
  AddSeatResult,
  AgentControlResult,
  EmitCalloutResult,
  NonCombatantSeat,
} from './agentStateTypes.js';
import { clearPlayerHeldInputs, getRoomMembers, isRoomMember } from './rosterQueries.js';
import type { RoomRosterManager } from './roomRoster.js';

export interface AgentMatchControllerBridge {
  readonly world: WorldState;
  readonly roster: RoomRosterManager;
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly markRoomStateDirty: () => void;
}

const CALLOUT_BUBBLE_DURATION_MS = 2800;

/**
 * Validates participant identity, enforces deterministic per-actor callout cooldown
 * (`>= 60` ticks = `2.0s` @ 30Hz), and emits a standard bilingual `SpeechBubbleSensoryEvent`.
 */
export function executePresetCallout(
  world: WorldState,
  roster: RoomRosterManager,
  pendingSensoryEvents: SensoryEvent[],
  lastCalloutTickByActor: Map<string, number>,
  actorId: string,
  presetId: CalloutPresetId,
  emoji?: SafeEmoji,
): EmitCalloutResult {
  const player = findPlayer(world, actorId);
  const seat = player === undefined ? roster.getSeat(actorId) : undefined;
  if (player !== undefined) {
    if (player.isBot || !isRoomMember(player)) {
      return { ok: false, reason: 'INVALID_ROLE' };
    }
  } else if (seat !== undefined) {
    if (seat.role !== 'pve_dm') {
      return { ok: false, reason: 'INVALID_ROLE' };
    }
  } else {
    return { ok: false, reason: 'UNKNOWN_PARTICIPANT' };
  }

  if (!CalloutPresetIdSchema.safeParse(presetId).success) {
    return { ok: false, reason: 'INVALID_CALLOUT' };
  }
  if (emoji !== undefined && !SafeEmojiSchema.safeParse(emoji).success) {
    return { ok: false, reason: 'INVALID_CALLOUT' };
  }

  const lastTick = lastCalloutTickByActor.get(actorId);
  if (lastTick !== undefined && world.matchTick - lastTick < CALLOUT_COOLDOWN_TICKS) {
    return { ok: false, reason: 'RATE_LIMITED' };
  }
  lastCalloutTickByActor.set(actorId, world.matchTick);

  const preset = getCalloutPreset(presetId);
  pendingSensoryEvents.push({
    k: 'speech_bubble',
    speakerId: actorId,
    text: preset.en,
    textZh: preset.zhCN,
    tone: preset.tone,
    durationMs: CALLOUT_BUBBLE_DURATION_MS,
  });

  if (emoji !== undefined && player !== undefined && player.lifecycle === 'ALIVE') {
    pendingSensoryEvents.push({
      k: 'fx',
      preset: 'emoji',
      x: player.x,
      y: player.y - player.radius - 12,
      count: 1,
      emoji,
    });
  }

  return { ok: true };
}

/**
 * Single authoritative facade mounted at `MatchMachine.agent` owning non-combatant
 * seats, transient `/ws` detach isolation, 30Hz tactical directives, one-shot
 * maneuvers, `MACRO_BURST` ingestion, and rate-limited bilingual preset callouts.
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
