import type { DatabaseSync } from 'node:sqlite';
import type {
  BeforeAttemptResult,
  LlmProviderAdapter,
  ProviderAdapterConfig,
  ProviderSecurityConfig,
  TransportFetchFn,
} from '@monkeys-law/compiler';
import type { LlmMode, LlmProvider } from '@monkeys-law/shared';
import type { RoomLlmKeyVault } from './roomLlmKeyVault.js';

// ---------------------------------------------------------------------------
// Shared Quota Contracts & Split Narrative / Forge Budget Defaults
// ---------------------------------------------------------------------------

export type QuotaBudgetCategory = 'forge' | 'narrative';

export const DEFAULT_PLATFORM_NARRATIVE_MATCH_CAP = 36;
export const DEFAULT_PLATFORM_NARRATIVE_HOURLY_CAP = 120;
export const DEFAULT_BYOK_NARRATIVE_MATCH_CAP = 48;
export const DEFAULT_BYOK_NARRATIVE_HOURLY_CAP = 180;

export interface ActivePlatformProvider {
  readonly provider: LlmProvider;
  readonly apiKey: string;
  readonly model?: string;
  readonly baseUrl?: string;
  readonly presetId?: string;
  readonly connectionName?: string;
  readonly security?: ProviderSecurityConfig;
}

export interface RoomQuotaContext {
  readonly roomId: string;
  readonly matchId: string;
  readonly hostIp: string | null;
  readonly vault: RoomLlmKeyVault;
}

export interface LiveRoomQuotaContext {
  readonly roomId: string;
  readonly matchId: string;
  readonly getHostIp: () => string | null;
  readonly isHostConnected?: () => boolean;
  readonly vault: RoomLlmKeyVault;
}

export interface CompileAttemptAuthorizer {
  readonly tier: LlmMode;
  readonly fallbackOnly: boolean;
  readonly fallbackReason?: string;
  readonly byokSignal?: AbortSignal;
  readonly beforeAttempt?: (attempt: 1 | 2) => BeforeAttemptResult;
}

export type BuildAdapterFn = (params: {
  readonly provider: LlmProvider;
  readonly apiKey: string;
  readonly model?: string;
  readonly baseUrl?: string;
  readonly presetId?: string;
  readonly security?: ProviderSecurityConfig;
}) => LlmProviderAdapter;

export interface LlmQuotaManagerOptions {
  readonly db: DatabaseSync;
  readonly platformProvider?: LlmProvider;
  readonly platformApiKey?: string;
  readonly platformModel?: string;
  readonly platformBaseUrl?: string;
  readonly getActivePlatformProvider?: () => ActivePlatformProvider | null;
  readonly platformDailyPerIp?: number;
  readonly platformDailyGlobalCap?: number;
  readonly platformMatchCap?: number;
  readonly platformRoomHourlyCap?: number;
  readonly byokMatchCap?: number;
  readonly byokRoomHourlyCap?: number;
  readonly platformNarrativeMatchCap?: number;
  readonly platformNarrativeHourlyCap?: number;
  readonly byokNarrativeMatchCap?: number;
  readonly byokNarrativeHourlyCap?: number;
  readonly security?: ProviderSecurityConfig;
  /** Injectable UTC millisecond clock for deterministic cross-midnight / sliding-window tests. */
  readonly nowMs?: () => number;
  /** Optional HTTP fetch override passed into provider adapters (for tests). */
  readonly fetchImpl?: TransportFetchFn;
  /** Optional provider adapter factory override (for tests). */
  readonly providerFactory?: (config: ProviderAdapterConfig) => LlmProviderAdapter;
}
