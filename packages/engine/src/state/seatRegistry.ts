import {
  MAX_PVE_DM_SEATS,
  MAX_SPECTATOR_SEATS,
  PLAYER_NAME_MAX_LEN,
  isPveMatchMode,
  sanitizeText,
} from '@monkeys-law/shared';
import type { GamePhase, RoomConfig, RoomSeatSummary } from '@monkeys-law/shared';
import type {
  AddSeatOptions,
  AddSeatResult,
  NonCombatantRole,
  NonCombatantSeat,
  SeatLifecycleEvent,
} from './agentStateTypes.js';
import {
  COMBAT_RECONNECT_GRACE_TICKS,
  getDisconnectGraceTicksForPhase,
  isActiveCombatGracePhase,
} from './disconnectGrace.js';

function resolveSeatRole(options: AddSeatOptions): NonCombatantRole {
  return options.participantRole ?? options.role;
}

function toRoomSeatSummary(seat: NonCombatantSeat): RoomSeatSummary {
  return {
    id: seat.id,
    name: seat.name,
    participantRole: seat.role,
    isHost: seat.isHost,
    isAgent: seat.isAgent,
    connected: seat.connected,
    slotLabel: seat.slotLabel,
  };
}

/**
 * Isolated registry for non-combatant seats (`spectator` and `pve_dm`).
 * Seats stored here NEVER enter `world.players`, never occupy `MAX_PLAYERS = 6`,
 * and are never promoted by `promoteQueuedSpectatorsOnWorld`.
 */
export class SeatRegistry {
  private readonly seats = new Map<string, NonCombatantSeat>();
  private readonly onSeatLifecycle:
    | ((seat: NonCombatantSeat, event: SeatLifecycleEvent) => void)
    | undefined;

  constructor(onSeatLifecycle?: (seat: NonCombatantSeat, event: SeatLifecycleEvent) => void) {
    this.onSeatLifecycle = onSeatLifecycle;
  }

  has(seatId: string): boolean {
    return this.seats.has(seatId);
  }

  get(seatId: string): NonCombatantSeat | undefined {
    return this.seats.get(seatId);
  }

  getDmSeat(): NonCombatantSeat | undefined {
    for (const seat of this.seats.values()) {
      if (seat.role === 'pve_dm') {
        return seat;
      }
    }
    return undefined;
  }

  private allocateSpectatorSlotLabel(): string {
    const used = new Set<string>();
    for (const seat of this.seats.values()) {
      if (seat.role === 'spectator') {
        used.add(seat.slotLabel);
      }
    }
    for (let i = 1; i <= MAX_SPECTATOR_SEATS; i++) {
      const candidate = `SPEC_${i}`;
      if (!used.has(candidate)) {
        return candidate;
      }
    }
    return `SPEC_${MAX_SPECTATOR_SEATS}`;
  }

  addSeat(
    options: AddSeatOptions,
    config: RoomConfig,
    joinedOrder: number,
    canClaimHost: boolean,
  ): AddSeatResult {
    if (this.seats.has(options.id)) {
      return { ok: false, reason: 'DUPLICATE_ID' };
    }

    const role = resolveSeatRole(options);
    if (role === 'pve_dm') {
      if (!isPveMatchMode(config.matchMode)) {
        return { ok: false, reason: 'INVALID_ROLE_FOR_MODE' };
      }
      let dmCount = 0;
      for (const s of this.seats.values()) {
        if (s.role === 'pve_dm') {
          dmCount += 1;
        }
      }
      if (dmCount >= MAX_PVE_DM_SEATS) {
        return { ok: false, reason: 'DM_SEAT_TAKEN' };
      }
    } else {
      let specCount = 0;
      for (const s of this.seats.values()) {
        if (s.role === 'spectator') {
          specCount += 1;
        }
      }
      if (specCount >= MAX_SPECTATOR_SEATS) {
        return { ok: false, reason: 'ROOM_FULL' };
      }
    }

    const isAgent = options.isAgent ?? false;
    const graceExempt = options.graceExempt ?? isAgent;
    const isHost = role === 'spectator' && canClaimHost;
    const fallbackName = role === 'pve_dm' ? 'Dungeon Master' : 'Spectator';
    const seat: NonCombatantSeat = {
      id: options.id,
      name: sanitizeText(options.name, PLAYER_NAME_MAX_LEN) || fallbackName,
      role,
      isHost,
      isAgent,
      connected: true,
      joinedOrder,
      disconnectGraceTicks: 0,
      ...(options.reconnectToken !== undefined ? { reconnectToken: options.reconnectToken } : {}),
      graceExempt,
      slotLabel: role === 'pve_dm' ? 'DM' : this.allocateSpectatorSlotLabel(),
    };
    this.seats.set(seat.id, seat);
    this.onSeatLifecycle?.(seat, 'added');
    return { ok: true, seat };
  }

  disconnectSeat(seatId: string, phase: GamePhase): boolean {
    const seat = this.seats.get(seatId);
    if (!seat || !seat.connected) {
      return false;
    }
    seat.connected = false;
    seat.disconnectGraceTicks = seat.graceExempt ? 0 : getDisconnectGraceTicksForPhase(phase);
    this.onSeatLifecycle?.(seat, 'disconnected');
    return true;
  }

  reconnectSeat(seatId: string, reconnectToken?: string): NonCombatantSeat | null {
    const seat = this.seats.get(seatId);
    if (!seat) {
      return null;
    }
    if (seat.reconnectToken !== undefined && seat.reconnectToken !== reconnectToken) {
      return null;
    }
    seat.connected = true;
    seat.disconnectGraceTicks = 0;
    this.onSeatLifecycle?.(seat, 'reconnected');
    return seat;
  }

  removeSeat(seatId: string): NonCombatantSeat | null {
    const seat = this.seats.get(seatId);
    if (!seat) {
      return null;
    }
    this.seats.delete(seatId);
    this.onSeatLifecycle?.(seat, 'removed');
    return seat;
  }

  evictDmSeat(): NonCombatantSeat | null {
    const dm = this.getDmSeat();
    if (!dm) {
      return null;
    }
    this.seats.delete(dm.id);
    this.onSeatLifecycle?.(dm, 'removed');
    return dm;
  }

  syncHostFlags(hostPlayerId: string | null): void {
    for (const seat of this.seats.values()) {
      seat.isHost = hostPlayerId !== null && seat.id === hostPlayerId;
    }
  }

  /**
   * Deterministic fallback host candidate among pure spectators (NEVER `pve_dm`).
   */
  findLowestJoinOrderConnectedSpectator(): NonCombatantSeat | null {
    let candidate: NonCombatantSeat | null = null;
    for (const seat of this.seats.values()) {
      if (seat.role !== 'spectator' || !seat.connected) {
        continue;
      }
      if (!candidate || seat.joinedOrder < candidate.joinedOrder) {
        candidate = seat;
      }
    }
    return candidate;
  }

  clampDisconnectGraceForCombat(phase: GamePhase): void {
    if (!isActiveCombatGracePhase(phase)) {
      return;
    }
    for (const seat of this.seats.values()) {
      if (
        !seat.connected &&
        !seat.graceExempt &&
        seat.disconnectGraceTicks > COMBAT_RECONNECT_GRACE_TICKS
      ) {
        seat.disconnectGraceTicks = COMBAT_RECONNECT_GRACE_TICKS;
      }
    }
  }

  stepDisconnectGraceTicks(phase: GamePhase): string[] {
    this.clampDisconnectGraceForCombat(phase);
    const expiredIds: string[] = [];
    for (const seat of this.seats.values()) {
      if (seat.connected || seat.graceExempt) {
        continue;
      }
      seat.disconnectGraceTicks -= 1;
      if (seat.disconnectGraceTicks <= 0) {
        expiredIds.push(seat.id);
      }
    }
    return expiredIds;
  }

  getConnectedSpectatorCount(): number {
    let count = 0;
    for (const seat of this.seats.values()) {
      if (seat.role === 'spectator' && seat.connected) {
        count += 1;
      }
    }
    return count;
  }

  getConnectedHumanSeatCount(): number {
    let count = 0;
    for (const seat of this.seats.values()) {
      if (!seat.isAgent && seat.connected) {
        count += 1;
      }
    }
    return count;
  }

  getHumanSeatCount(): number {
    let count = 0;
    for (const seat of this.seats.values()) {
      if (!seat.isAgent) {
        count += 1;
      }
    }
    return count;
  }

  getConnectedAgentSeatCount(): number {
    let count = 0;
    for (const seat of this.seats.values()) {
      if (seat.isAgent && seat.connected) {
        count += 1;
      }
    }
    return count;
  }

  getConnectedSeatCount(): number {
    let count = 0;
    for (const seat of this.seats.values()) {
      if (seat.connected) {
        count += 1;
      }
    }
    return count;
  }

  hasConnectedDmSeat(): boolean {
    const dm = this.getDmSeat();
    return dm !== undefined && dm.connected;
  }

  buildSpectatorSummaries(): RoomSeatSummary[] {
    const spectators: NonCombatantSeat[] = [];
    for (const seat of this.seats.values()) {
      if (seat.role === 'spectator') {
        spectators.push(seat);
      }
    }
    spectators.sort((a, b) => a.joinedOrder - b.joinedOrder);
    return spectators.map(toRoomSeatSummary);
  }

  buildDmSeatSummary(): RoomSeatSummary | null {
    const dm = this.getDmSeat();
    return dm ? toRoomSeatSummary(dm) : null;
  }
}
