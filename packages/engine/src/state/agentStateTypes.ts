import type {
  AgentControlMode,
  AgentDirectivePatch,
  AgentManeuver,
  CalloutPresetId,
  MacroBurstMessage,
  ParticipantRole,
  RoomSeatSummary,
  SafeEmoji,
} from '@monkeys-law/shared';

export type {
  AgentControlMode,
  AgentDirectivePatch,
  AgentManeuver,
  CalloutPresetId,
  MacroBurstMessage,
  ParticipantRole,
  RoomSeatSummary,
  SafeEmoji,
};

export type NonCombatantRole = 'spectator' | 'pve_dm';

export interface NonCombatantSeat {
  readonly id: string;
  name: string;
  readonly role: NonCombatantRole;
  isHost: boolean;
  readonly isAgent: boolean;
  connected: boolean;
  readonly joinedOrder: number;
  disconnectGraceTicks: number;
  readonly reconnectToken?: string;
  graceExempt: boolean;
  readonly slotLabel: string;
}

export type AddSeatOptions = {
  readonly id: string;
  readonly name: string;
  readonly isAgent?: boolean;
  readonly reconnectToken?: string;
  readonly graceExempt?: boolean;
} & (
  | { readonly participantRole: NonCombatantRole; readonly role?: never }
  | { readonly role: NonCombatantRole; readonly participantRole?: never }
);

export type AddSeatResult =
  | { readonly ok: true; readonly seat: NonCombatantSeat }
  | {
      readonly ok: false;
      readonly reason: 'DUPLICATE_ID' | 'ROOM_FULL' | 'DM_SEAT_TAKEN' | 'INVALID_ROLE_FOR_MODE';
    };

export type AgentControlResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason:
        | 'UNKNOWN_PLAYER'
        | 'NOT_AN_AGENT'
        | 'INVALID_PHASE'
        | 'INVALID_ROLE'
        | 'INVALID_DIRECTIVE'
        | 'INVALID_MANEUVER'
        | 'INVALID_MACRO'
        | 'CONTROL_MODE_LOCKED'
        | 'RATE_LIMITED';
    };

export type EmitCalloutResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: 'UNKNOWN_PARTICIPANT' | 'INVALID_ROLE' | 'INVALID_CALLOUT' | 'RATE_LIMITED';
    };
