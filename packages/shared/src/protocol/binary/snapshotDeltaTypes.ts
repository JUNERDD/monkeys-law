import type { CombatantRole, CombatantTeam, EnemyArchetypeId } from '../../campaign/types.js';
import type { FighterId } from '../../fighters.js';
import type { PongMessage, SnapshotMessage } from '../serverMessages.js';

// ---------------------------------------------------------------------------
// Stateful Binary Snapshot Delta Codec (`0x93`) Contracts & Flag Bitmasks
// ---------------------------------------------------------------------------

export const DELTA_FLAG_KEYFRAME = 1 << 0;
export const DELTA_FLAG_PLATFORMS_FULL = 1 << 1;
export const DELTA_FLAG_PROPS_FULL = 1 << 2;
export const DELTA_FLAG_ARENA_EVENTS = 1 << 3;
export const DELTA_PVE_SHIFT = 4;
export const DELTA_PVE_MASK = 0x03;

export const DELTA_PVE_NONE = 0;
export const DELTA_PVE_UNCHANGED = 1;
export const DELTA_PVE_UPDATED = 2;

export const PLAYER_STATIC_MAX_SLOTS = 64;
export const PLAYER_TAG_DEFINE = 0x80;
export const PLAYER_TAG_RESERVED = 0x40;
export const PLAYER_TAG_SLOT_MASK = 0x3f;

export interface SnapshotWireMeta {
  readonly wireSeq: number;
  readonly serverDropped: number;
}

export type DecodedBinaryServerFrame =
  | { readonly message: SnapshotMessage; readonly wireMeta?: SnapshotWireMeta }
  | { readonly message: PongMessage; readonly wireMeta?: undefined };

export interface BinarySnapshotEncodeOptions {
  readonly serverDropped?: number;
  readonly forceKeyframe?: boolean;
}

export interface CachedPlayerStatic {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly fighterId: FighterId;
  readonly isBot: boolean;
  readonly isHost: boolean;
  readonly team: CombatantTeam | undefined;
  readonly role: CombatantRole | undefined;
  readonly enemyKind: EnemyArchetypeId | undefined;
  readonly pveWeaponId: string | undefined;
  readonly companionId: string | undefined;
}
