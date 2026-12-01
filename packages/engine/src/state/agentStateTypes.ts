import type {
  AgentControlMode,
  AgentDirectivePatch,
  AgentManeuver,
  CalloutPresetId,
  CampaignMissionId,
  DifficultyLevel,
  EnemyArchetypeId,
  MacroBurstMessage,
  PackedAgentPveContext,
  ParticipantRole,
  PveDmAction,
  RoomSeatSummary,
  SafeEmoji,
} from '@monkeys-law/shared';
import type {
  ExecutePveDmActionResult,
  PveDmActionRejectionReason,
} from '../sim/pve/dmExecutor.js';

export type {
  AgentControlMode,
  AgentDirectivePatch,
  AgentManeuver,
  CalloutPresetId,
  ExecutePveDmActionResult,
  MacroBurstMessage,
  PackedAgentPveContext,
  ParticipantRole,
  PveDmAction,
  PveDmActionRejectionReason,
  RoomSeatSummary,
  SafeEmoji,
};

export interface PveCombatTelemetry {
  readonly bossHpPct: number;
  readonly maxCombo: number;
  readonly rangedHitRatio: number;
  readonly heroesDownedCount: number;
}

export type PveDmSideEffect =
  | {
      readonly type: 'PVE_DM_CURSE_WINDOW_OPENED';
      readonly missionId: CampaignMissionId;
      readonly bossId: EnemyArchetypeId;
      readonly bossName: string;
      readonly difficulty: DifficultyLevel;
      readonly round: number;
      readonly remainingSec: number;
      readonly combatTelemetry: PveCombatTelemetry;
      readonly epoch: string;
    }
  | {
      readonly type: 'PVE_DM_THREAT_READY';
      readonly missionId: CampaignMissionId;
      readonly waveIndex: number;
      readonly threat: number;
    }
  | {
      readonly type: 'PVE_DM_MATCH_CONCLUDED';
      readonly missionId: CampaignMissionId;
      readonly winnerSide: 'heroes' | 'pve_dm';
      readonly reason: 'heroes_defeated' | 'chapter_cleared' | 'campaign_cleared';
      readonly duelSingleChapter: boolean;
    };

export type NonCombatantRole = 'spectator' | 'pve_dm';
export type SeatLifecycleEvent = 'added' | 'reconnected' | 'disconnected' | 'removed';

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
