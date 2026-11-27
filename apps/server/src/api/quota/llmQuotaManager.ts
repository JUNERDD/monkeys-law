import {
  createLlmProviderAdapter,
  type LlmProviderAdapter,
  type ProviderAdapterConfig,
  type ProviderSecurityConfig,
  type TransportFetchFn,
} from '@monkeys-law/compiler';
import {
  BYOK_ROOM_HOURLY_COMPILE_CAP,
  DEFAULT_BYOK_MATCH_COMPILE_CAP,
  DEFAULT_PLATFORM_DAILY_COMPILE_CAP,
  DEFAULT_PLATFORM_DAILY_COMPILES_PER_IP,
  MAX_BYOK_MATCH_COMPILE_CAP,
  PLATFORM_MATCH_COMPILE_CAP,
  PLATFORM_ROOM_HOURLY_COMPILE_CAP,
  clamp,
  isAnthropicOAuthToken,
  isPrintableAsciiKey,
  isValidModelId,
  toSafeLlmStatusSummary,
  type LlmMode,
  type LlmProvider,
  type LlmStatusSummary,
} from '@monkeys-law/shared';
import {
  DEFAULT_BYOK_NARRATIVE_HOURLY_CAP,
  DEFAULT_BYOK_NARRATIVE_MATCH_CAP,
  DEFAULT_PLATFORM_NARRATIVE_HOURLY_CAP,
  DEFAULT_PLATFORM_NARRATIVE_MATCH_CAP,
  createByokCompileAuthorizer,
  createPlatformCompileAuthorizer,
  resolveEnvPlatformProvider,
  type ActivePlatformProvider,
  type BuildAdapterFn,
  type CompileAttemptAuthorizer,
  type LiveRoomQuotaContext,
  type QuotaBudgetCategory,
  type RoomQuotaContext,
} from './compileAuthorizer.js';
import {
  DailyQuotaStore,
  type DailyReservationResult,
  type DailyUsageSnapshot,
} from './dailyQuotaStore.js';
import { RoomCompileCounters } from './roomCompileCounters.js';
import type { LlmQuotaManagerOptions } from './types.js';

export type { LlmQuotaManagerOptions } from './types.js';

// ---------------------------------------------------------------------------
// LlmQuotaManager (Hybrid 3-Tier Routing + Atomic BEGIN IMMEDIATE SQLite Quota)
// ---------------------------------------------------------------------------

function posInt(val: number | undefined, fallback: number): number {
  return Math.max(1, Math.trunc(val ?? fallback));
}

export class LlmQuotaManager {
  readonly platformProvider: LlmProvider;
  readonly platformDailyPerIp: number;
  readonly platformDailyGlobalCap: number;
  readonly platformMatchCap: number;
  readonly platformRoomHourlyCap: number;
  readonly byokMatchCap: number;
  readonly byokRoomHourlyCap: number;
  readonly platformNarrativeMatchCap: number;
  readonly platformNarrativeHourlyCap: number;
  readonly byokNarrativeMatchCap: number;
  readonly byokNarrativeHourlyCap: number;

  private readonly platformApiKey: string | undefined;
  private readonly platformModel: string | undefined;
  private readonly platformBaseUrl: string | undefined;
  private readonly getActivePlatformProvider: (() => ActivePlatformProvider | null) | undefined;
  private readonly security: ProviderSecurityConfig;
  private readonly fetchImpl: TransportFetchFn | undefined;
  private readonly providerFactory: (config: ProviderAdapterConfig) => LlmProviderAdapter;

  private readonly dailyStore: DailyQuotaStore;
  private readonly counters: RoomCompileCounters;

  constructor(options: LlmQuotaManagerOptions) {
    this.platformProvider = options.platformProvider ?? 'gemini';
    this.platformApiKey =
      options.platformApiKey &&
      isPrintableAsciiKey(options.platformApiKey) &&
      !(this.platformProvider === 'anthropic' && isAnthropicOAuthToken(options.platformApiKey))
        ? options.platformApiKey
        : undefined;
    this.platformModel =
      options.platformModel && isValidModelId(options.platformModel, this.platformProvider)
        ? options.platformModel
        : undefined;
    this.platformBaseUrl = options.platformBaseUrl;
    this.getActivePlatformProvider = options.getActivePlatformProvider;

    this.platformDailyPerIp = posInt(
      options.platformDailyPerIp,
      DEFAULT_PLATFORM_DAILY_COMPILES_PER_IP,
    );
    this.platformDailyGlobalCap = posInt(
      options.platformDailyGlobalCap,
      DEFAULT_PLATFORM_DAILY_COMPILE_CAP,
    );
    this.platformMatchCap = posInt(options.platformMatchCap, PLATFORM_MATCH_COMPILE_CAP);
    this.platformRoomHourlyCap = posInt(
      options.platformRoomHourlyCap,
      PLATFORM_ROOM_HOURLY_COMPILE_CAP,
    );
    this.byokMatchCap = clamp(
      Math.trunc(options.byokMatchCap ?? DEFAULT_BYOK_MATCH_COMPILE_CAP),
      1,
      MAX_BYOK_MATCH_COMPILE_CAP,
    );
    this.byokRoomHourlyCap = posInt(options.byokRoomHourlyCap, BYOK_ROOM_HOURLY_COMPILE_CAP);
    this.platformNarrativeMatchCap = posInt(
      options.platformNarrativeMatchCap,
      DEFAULT_PLATFORM_NARRATIVE_MATCH_CAP,
    );
    this.platformNarrativeHourlyCap = posInt(
      options.platformNarrativeHourlyCap,
      DEFAULT_PLATFORM_NARRATIVE_HOURLY_CAP,
    );
    this.byokNarrativeMatchCap = posInt(
      options.byokNarrativeMatchCap,
      DEFAULT_BYOK_NARRATIVE_MATCH_CAP,
    );
    this.byokNarrativeHourlyCap = posInt(
      options.byokNarrativeHourlyCap,
      DEFAULT_BYOK_NARRATIVE_HOURLY_CAP,
    );

    this.security = options.security ?? {};
    const nowMs = options.nowMs ?? (() => Date.now());
    this.fetchImpl = options.fetchImpl;
    this.providerFactory = options.providerFactory ?? createLlmProviderAdapter;

    this.dailyStore = new DailyQuotaStore({
      db: options.db,
      platformDailyPerIp: this.platformDailyPerIp,
      platformDailyGlobalCap: this.platformDailyGlobalCap,
      nowMs,
    });
    this.counters = new RoomCompileCounters(nowMs);
  }

  getUtcDay(timestampMs?: number): string {
    return this.dailyStore.getUtcDay(timestampMs);
  }

  private resolveActivePlatformProvider(): ActivePlatformProvider | null {
    const saved = this.getActivePlatformProvider?.();
    if (saved !== null && saved !== undefined) {
      return saved;
    }
    return resolveEnvPlatformProvider({
      platformProvider: this.platformProvider,
      platformApiKey: this.platformApiKey,
      platformModel: this.platformModel,
      platformBaseUrl: this.platformBaseUrl,
      security: this.security,
    });
  }

  hasPlatformPoolConfigured(): boolean {
    return this.resolveActivePlatformProvider() !== null;
  }

  getDailyUsage(hostIp: string | null): DailyUsageSnapshot {
    return this.dailyStore.getDailyUsage(hostIp, this.hasPlatformPoolConfigured());
  }

  tryReservePlatformDailyUnit(hostIp: string | null): DailyReservationResult {
    return this.dailyStore.tryReservePlatformDailyUnit(hostIp, this.hasPlatformPoolConfigured());
  }

  /**
   * Resolves the current effective LLM tier strictly in priority order:
   * `byok` > `platform_free` > `fallback_only`.
   */
  resolveTier(ctx: RoomQuotaContext): LlmMode {
    if (ctx.vault.hasKey()) {
      return 'byok';
    }
    if (this.hasPlatformPoolConfigured() && ctx.hostIp !== null) {
      const usage = this.getDailyUsage(ctx.hostIp);
      if (usage.remainingToday > 0) {
        return 'platform_free';
      }
    }
    return 'fallback_only';
  }

  /**
   * Builds a strictly validated, secret-free `LlmStatusSummary` for HUD / HTTP / WS responses.
   */
  getSafeStatusSummary(ctx: RoomQuotaContext): LlmStatusSummary {
    const tier = this.resolveTier(ctx);
    const matchKey = `${ctx.roomId}:${ctx.matchId}`;

    if (tier === 'byok') {
      const meta = ctx.vault.getSafeMetadata();
      return toSafeLlmStatusSummary({
        llmMode: 'byok',
        hasHostKey: true,
        ...(meta ? { provider: meta.provider } : {}),
        ...(meta?.model ? { model: meta.model } : {}),
        ...(meta?.presetId ? { presetId: meta.presetId } : {}),
        matchCompilesUsed: this.counters.getByokMatchUsed(matchKey),
        matchCompilesCap: this.byokMatchCap,
      });
    }

    if (tier === 'platform_free') {
      const usage = this.getDailyUsage(ctx.hostIp);
      const active = this.resolveActivePlatformProvider();
      return toSafeLlmStatusSummary({
        llmMode: 'platform_free',
        hasHostKey: false,
        platformRemainingToday: usage.remainingToday,
        provider: active?.provider ?? this.platformProvider,
        ...(active?.model ? { model: active.model } : {}),
        ...(active?.presetId ? { presetId: active.presetId } : {}),
        ...(active?.connectionName ? { connectionName: active.connectionName } : {}),
        matchCompilesUsed: this.counters.getPlatformMatchUsed(matchKey),
        matchCompilesCap: this.platformMatchCap,
      });
    }

    return toSafeLlmStatusSummary({
      llmMode: 'fallback_only',
      hasHostKey: false,
      ...(this.hasPlatformPoolConfigured() ? { platformRemainingToday: 0 } : {}),
    });
  }

  /**
   * Returns current match-level usage & cap for the lightweight `narrative`/`banter` budget.
   */
  getNarrativeBudgetUsage(ctx: RoomQuotaContext): { readonly used: number; readonly cap: number } {
    const matchKey = `${ctx.roomId}:${ctx.matchId}`;
    if (ctx.vault.hasKey()) {
      return {
        used: this.counters.getByokNarrativeMatchUsed(matchKey),
        cap: this.byokNarrativeMatchCap,
      };
    }
    return {
      used: this.counters.getPlatformNarrativeMatchUsed(matchKey),
      cap: this.platformNarrativeMatchCap,
    };
  }

  /** Lightweight narrative/banter authorizer (`36/match` platform, `48/match` BYOK). */
  createNarrativeAuthorizer(ctx: LiveRoomQuotaContext): CompileAttemptAuthorizer {
    return this.createCompileAuthorizer(ctx, { category: 'narrative' });
  }

  /** Creates a compile authorizer with main-thread `beforeAttempt(1 | 2)` guards. */
  createCompileAuthorizer(
    ctx: LiveRoomQuotaContext,
    options?: { readonly category?: QuotaBudgetCategory },
  ): CompileAttemptAuthorizer {
    const category: QuotaBudgetCategory = options?.category ?? 'forge';
    const isNarrative = category === 'narrative';
    const matchKey = `${ctx.roomId}:${ctx.matchId}`;

    if (ctx.vault.hasKey()) {
      return createByokCompileAuthorizer({
        ctx,
        matchKey,
        counters: this.counters,
        byokMatchCap: isNarrative ? this.byokNarrativeMatchCap : this.byokMatchCap,
        byokRoomHourlyCap: isNarrative ? this.byokNarrativeHourlyCap : this.byokRoomHourlyCap,
        category,
        buildAdapter: (params) => this.buildAdapter(params),
      });
    }

    if (this.hasPlatformPoolConfigured()) {
      return createPlatformCompileAuthorizer({
        ctx,
        matchKey,
        counters: this.counters,
        platformMatchCap: isNarrative ? this.platformNarrativeMatchCap : this.platformMatchCap,
        platformRoomHourlyCap: isNarrative
          ? this.platformNarrativeHourlyCap
          : this.platformRoomHourlyCap,
        category,
        getDailyUsage: (hostIp) => this.getDailyUsage(hostIp),
        tryReservePlatformDailyUnit: (hostIp) => this.tryReservePlatformDailyUnit(hostIp),
        resolveActivePlatformProvider: () => this.resolveActivePlatformProvider(),
        buildAdapter: (params) => this.buildAdapter(params),
      });
    }

    return { tier: 'fallback_only', fallbackOnly: true, fallbackReason: 'fallback_only' };
  }

  clearMatchRamCounters(roomId: string, matchId: string): void {
    this.counters.clearMatch(roomId, matchId);
  }

  clearRoomRamCounters(roomId: string): void {
    this.counters.clearRoom(roomId);
  }

  seedDailyUsageForTest(params: {
    readonly utcDay?: string;
    readonly ip?: string;
    readonly ipUsed?: number;
    readonly globalUsed?: number;
  }): void {
    this.dailyStore.seedDailyUsageForTest(params);
  }

  private buildAdapter(params: Parameters<BuildAdapterFn>[0]): LlmProviderAdapter {
    return this.providerFactory({
      provider: params.provider,
      apiKey: params.apiKey,
      ...(params.model ? { model: params.model } : {}),
      ...(params.baseUrl ? { baseUrl: params.baseUrl } : {}),
      ...(params.presetId ? { presetId: params.presetId } : {}),
      security: params.security ?? this.security,
      ...(this.fetchImpl ? { fetchImpl: this.fetchImpl } : {}),
    });
  }
}
