import { z } from 'zod';
import { PLAYER_NAME_MAX_LEN } from '../constants/combat.js';

// ---------------------------------------------------------------------------
// Participant Roles, Join Sides, Control Modes & Seat Limits
// ---------------------------------------------------------------------------

export const PARTICIPANT_ROLES = ['combatant', 'spectator', 'pve_dm'] as const;
export type ParticipantRole = (typeof PARTICIPANT_ROLES)[number];
export const ParticipantRoleSchema = z.enum(PARTICIPANT_ROLES);

export const AGENT_JOIN_SIDES = ['auto', 'fighter', 'hero', 'pve_dm', 'spectator'] as const;
export type AgentJoinSide = (typeof AGENT_JOIN_SIDES)[number];
export const AgentJoinSideSchema = z.enum(AGENT_JOIN_SIDES);

export const AGENT_CONTROL_MODES = ['hybrid', 'autopilot', 'manual_ws'] as const;
export type AgentControlMode = (typeof AGENT_CONTROL_MODES)[number];
export const AgentControlModeSchema = z.enum(AGENT_CONTROL_MODES);

export const MAX_SPECTATOR_SEATS = 12;
export const MAX_PVE_DM_SEATS = 1;
export const MAX_AGENT_TURNS_PER_MATCH = 45;

export const ROOM_CODE_REGEX = /^[A-Z0-9]{4,8}$/;
export const HERO_SLOT_REGEX = /^P[1-6]$/;
export const AGENT_SLOT_REGEX = /^(?:P[1-6]|DM|SPEC_(?:[1-9]|1[0-2]))$/;

export const HeroSlotSchema = z.string().regex(HERO_SLOT_REGEX);
export type HeroSlot = z.infer<typeof HeroSlotSchema>;

export const AgentSlotSchema = z.string().regex(AGENT_SLOT_REGEX);
export type AgentSlot = z.infer<typeof AgentSlotSchema>;

/**
 * Low-frequency non-combatant seat summary broadcast inside `ROOM_STATE`
 * (`spectators` and `dmSeat`). Non-combatant seats never enter `world.players`
 * or `bin_v1` 30Hz snapshots.
 */
export const RoomSeatSummarySchema = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().min(1).max(PLAYER_NAME_MAX_LEN),
    participantRole: ParticipantRoleSchema,
    isHost: z.boolean(),
    isAgent: z.boolean(),
    connected: z.boolean(),
    slotLabel: z.string().min(1).max(16),
  })
  .strict();

export type RoomSeatSummary = z.infer<typeof RoomSeatSummarySchema>;
