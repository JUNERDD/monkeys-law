import { z } from 'zod';
import { PveLootKindSchema, type PveLootKind } from '../campaign/lootDrops.js';
import { MOD_ADD_ULT_CHARGE_MAX, MOD_ADD_ULT_CHARGE_MIN } from '../constants/modLimits.js';
import { MapPickupKindSchema, type MapPickupKind } from '../maps/types.js';
import type { ModSfxId } from '../sensory/audioCatalog.js';
import {
  ModAnnounceToneSchema,
  type ModAnnounceTone,
  type ParticlePreset,
} from '../sensory/events.js';
import type {
  ModHookEventMap,
  PlaySfxOptions,
  RadialForceOptions,
  SpawnEntityOptions,
  SpawnParticlesOptions,
  SpawnZoneOptions,
  UpdateEntityPatch,
} from './hooksAndApi.js';
import {
  PLAYER_MOD_KEYS,
  type ArenaRulePatch,
  type ModHookName,
  type PlayerModKey,
  type PlayerModValue,
} from './worldView.js';

// ---------------------------------------------------------------------------
// ModCommand Discriminated Union (All 24 Primitives)
// ---------------------------------------------------------------------------

export const MOD_COMMAND_TYPES = [
  'spawnEntity',
  'updateEntity',
  'destroyEntity',
  'spawnItem',
  'spawnZone',
  'destroyZone',
  'applyImpulse',
  'applyRadialForce',
  'addDamage',
  'swapPlayers',
  'teleportPlayer',
  'setPlayerMod',
  'clearPlayerMod',
  'setGlobalPlayerMod',
  'setArenaRule',
  'pulseArenaShrink',
  'playSfx',
  'spawnParticles',
  'screenShake',
  'announce',
  'giveWeapon',
  'addUltimateCharge',
  'setTeamMod',
  'spawnLoot',
] as const;

export type ModCommandType = (typeof MOD_COMMAND_TYPES)[number];
export const ModCommandTypeSchema = z.enum(MOD_COMMAND_TYPES);

export const MOD_TEAM_TARGETS = ['heroes', 'enemies'] as const;
export type ModTeamTarget = (typeof MOD_TEAM_TARGETS)[number];
export const ModTeamTargetSchema = z.enum(MOD_TEAM_TARGETS);

export const SetTeamModCommandSchema = z
  .object({
    type: z.literal('setTeamMod'),
    team: ModTeamTargetSchema,
    key: z.enum(PLAYER_MOD_KEYS),
    value: z.union([z.number().finite(), z.boolean(), z.string().max(16), z.null()]),
    durationSec: z.number().finite().positive().max(60).optional(),
  })
  .strict();

export const SpawnLootCommandSchema = z
  .object({
    type: z.literal('spawnLoot'),
    lootKind: PveLootKindSchema,
    x: z.number().finite(),
    y: z.number().finite(),
    z: z.number().finite().optional(),
  })
  .strict();

export const GiveWeaponCommandSchema = z
  .object({
    type: z.literal('giveWeapon'),
    playerId: z.string().min(1).max(64),
    kind: MapPickupKindSchema,
    uses: z.number().int().min(1).max(10).optional(),
  })
  .strict();

export const AddUltimateChargeCommandSchema = z
  .object({
    type: z.literal('addUltimateCharge'),
    playerId: z.string().min(1).max(64),
    delta: z.number().finite().min(MOD_ADD_ULT_CHARGE_MIN).max(MOD_ADD_ULT_CHARGE_MAX),
  })
  .strict();

/**
 * Matches the QuickJS sandbox envelope contract for `api.announce`:
 * strictly enforces the allowed key set (`type`, `text`, `tone`, `textZh`),
 * string types, and valid `tone`, while downstream `commandApplier` owns
 * sanitization and truncation to `ANNOUNCE_MAX_LEN`.
 */
export const AnnounceCommandSchema = z
  .object({
    type: z.literal('announce'),
    text: z.string(),
    tone: ModAnnounceToneSchema.optional(),
    textZh: z.string().optional(),
  })
  .strict();

export type ModCommand =
  | { type: 'spawnEntity'; id: string; opts: SpawnEntityOptions }
  | { type: 'updateEntity'; entityId: string; patch: UpdateEntityPatch }
  | { type: 'destroyEntity'; entityId: string }
  | { type: 'spawnItem'; id: string; kind: MapPickupKind; x: number; y: number }
  | { type: 'spawnZone'; id: string; opts: SpawnZoneOptions }
  | { type: 'destroyZone'; zoneId: string }
  | { type: 'applyImpulse'; targetId: string; ix: number; iy: number }
  | {
      type: 'applyRadialForce';
      x: number;
      y: number;
      radius: number;
      strength: number;
      opts?: RadialForceOptions;
    }
  | { type: 'addDamage'; playerId: string; delta: number }
  | { type: 'swapPlayers'; playerAId: string; playerBId: string }
  | { type: 'teleportPlayer'; playerId: string; x: number; y: number }
  | {
      type: 'setPlayerMod';
      playerId: string;
      key: PlayerModKey;
      value: PlayerModValue;
      durationSec?: number;
    }
  | { type: 'clearPlayerMod'; playerId: string; key?: PlayerModKey }
  | {
      type: 'setGlobalPlayerMod';
      key: PlayerModKey;
      value: PlayerModValue;
      durationSec?: number;
    }
  | { type: 'setArenaRule'; patch: ArenaRulePatch }
  | { type: 'pulseArenaShrink'; deltaRadius: number }
  | { type: 'playSfx'; sfxId: ModSfxId; opts?: PlaySfxOptions }
  | {
      type: 'spawnParticles';
      x: number;
      y: number;
      preset: ParticlePreset;
      opts?: SpawnParticlesOptions;
    }
  | { type: 'screenShake'; intensity: number; durationSec?: number }
  | { type: 'announce'; text: string; tone?: ModAnnounceTone; textZh?: string }
  | { type: 'giveWeapon'; playerId: string; kind: MapPickupKind; uses?: number }
  | { type: 'addUltimateCharge'; playerId: string; delta: number }
  | {
      type: 'setTeamMod';
      team: ModTeamTarget;
      key: PlayerModKey;
      value: PlayerModValue;
      durationSec?: number;
    }
  | { type: 'spawnLoot'; lootKind: PveLootKind; x: number; y: number; z?: number };

// ---------------------------------------------------------------------------
// Sandbox Execution & Port Contract
// ---------------------------------------------------------------------------

export const SANDBOX_ERROR_CODES = [
  'BATCH_TOO_LARGE',
  'STORE_TOO_LARGE',
  'TIMEOUT',
  'OOM',
  'STACK_OVERFLOW',
  'RUNTIME_ERROR',
  'INVALID_ENVELOPE',
] as const;

export type SandboxErrorCode = (typeof SANDBOX_ERROR_CODES)[number];

export interface SandboxError {
  readonly code: SandboxErrorCode;
  readonly message: string;
}

export interface SandboxExecResult {
  readonly ok: boolean;
  readonly commands: readonly ModCommand[];
  readonly cpuMs: number;
  readonly error?: SandboxError;
  readonly timedOut: boolean;
  readonly oom: boolean;
  readonly batchTooLarge: boolean;
  readonly storeTooLarge: boolean;
}

export interface LoadedModInfo {
  readonly modId: string;
  readonly hooks: readonly ModHookName[];
  readonly initCpuMs: number;
}

export type ModLoadResult =
  | { readonly ok: true; readonly info: LoadedModInfo }
  | { readonly ok: false; readonly cpuMs: number; readonly error: SandboxError };

export interface ModRuntimePort {
  loadMod(modId: string, code: string): ModLoadResult;
  resetRound(roundIndex: number, matchSeed: number, modId?: string): void;
  dispatchHook<H extends ModHookName>(
    modId: string,
    hook: H,
    worldJson: string,
    event?: ModHookEventMap[H],
  ): SandboxExecResult;
  hasHook?(modId: string, hook: ModHookName): boolean;
  unloadMod(modId: string): void;
  disposeAll(): void;
}
