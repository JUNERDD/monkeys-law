import {
  ALLOWED_LOCAL_OLLAMA_URLS,
  ProviderRequestError,
  type BeforeAttemptResult,
  type LlmProviderAdapter,
  type ProviderSecurityConfig,
} from '@monkeys-law/compiler';
import {
  isAnthropicOAuthToken,
  isLocalLoopbackUrl,
  resolveProviderDefaultModel,
  type LlmProvider,
} from '@monkeys-law/shared';
import type { DailyReservationResult, DailyUsageSnapshot } from './dailyQuotaStore.js';
import type { RoomCompileCounters } from './roomCompileCounters.js';
import type {
  ActivePlatformProvider,
  BuildAdapterFn,
  CompileAttemptAuthorizer,
  LiveRoomQuotaContext,
  QuotaBudgetCategory,
} from './types.js';

export {
  DEFAULT_BYOK_NARRATIVE_HOURLY_CAP,
  DEFAULT_BYOK_NARRATIVE_MATCH_CAP,
  DEFAULT_PLATFORM_NARRATIVE_HOURLY_CAP,
  DEFAULT_PLATFORM_NARRATIVE_MATCH_CAP,
  type ActivePlatformProvider,
  type BuildAdapterFn,
  type CompileAttemptAuthorizer,
  type LiveRoomQuotaContext,
  type QuotaBudgetCategory,
  type RoomQuotaContext,
} from './types.js';

// ---------------------------------------------------------------------------
// Compile Attempt Authorizers (Tier 1 BYOK / Tier 2 Platform) & Env Resolution
// ---------------------------------------------------------------------------

export function resolveEnvPlatformProvider(params: {
  readonly platformProvider: LlmProvider;
  readonly platformApiKey: string | undefined;
  readonly platformModel: string | undefined;
  readonly platformBaseUrl: string | undefined;
  readonly security: ProviderSecurityConfig;
}): ActivePlatformProvider | null {
  if (params.platformApiKey !== undefined) {
    return {
      provider: params.platformProvider,
      apiKey: params.platformApiKey,
      ...(params.platformModel ? { model: params.platformModel } : {}),
      ...(params.platformProvider !== 'gemini' && params.platformBaseUrl
        ? { baseUrl: params.platformBaseUrl }
        : {}),
    };
  }
  if (
    params.platformProvider === 'openai_compat' &&
    params.platformBaseUrl !== undefined &&
    ((params.security.allowLocalOllama === true &&
      ALLOWED_LOCAL_OLLAMA_URLS.has(params.platformBaseUrl)) ||
      (params.security.allowLocalProviders === true && isLocalLoopbackUrl(params.platformBaseUrl)))
  ) {
    return {
      provider: 'openai_compat',
      apiKey: '',
      ...(params.platformModel ? { model: params.platformModel } : {}),
      baseUrl: params.platformBaseUrl,
    };
  }
  return null;
}

export function createByokCompileAuthorizer(params: {
  readonly ctx: LiveRoomQuotaContext;
  readonly matchKey: string;
  readonly counters: RoomCompileCounters;
  readonly byokMatchCap: number;
  readonly byokRoomHourlyCap: number;
  readonly category?: QuotaBudgetCategory;
  readonly buildAdapter: BuildAdapterFn;
}): CompileAttemptAuthorizer {
  const {
    ctx,
    matchKey,
    counters,
    byokMatchCap,
    byokRoomHourlyCap,
    category = 'forge',
    buildAdapter,
  } = params;
  const isNarrative = category === 'narrative';
  if (ctx.isHostConnected && !ctx.isHostConnected()) {
    return { tier: 'fallback_only', fallbackOnly: true, fallbackReason: 'host_disconnected' };
  }
  const initialSnap = ctx.vault.getCredentialsSnapshot();
  if (!initialSnap) {
    return { tier: 'fallback_only', fallbackOnly: true, fallbackReason: 'byok_unavailable' };
  }
  if (initialSnap.provider === 'anthropic' && isAnthropicOAuthToken(initialSnap.apiKey)) {
    return {
      tier: 'fallback_only',
      fallbackOnly: true,
      fallbackReason: 'anthropic_oauth_token_forbidden',
    };
  }

  const pinnedGeneration = initialSnap.generation;
  const byokSignal = initialSnap.signal;

  return {
    tier: 'byok',
    fallbackOnly: false,
    byokSignal,
    beforeAttempt: (attempt: 1 | 2): BeforeAttemptResult => {
      if (ctx.isHostConnected && !ctx.isHostConnected()) {
        return { ok: false, reason: 'host_disconnected' };
      }
      if (!ctx.vault.isGenerationActive(pinnedGeneration)) {
        return { ok: false, reason: 'byok_revoked_or_rotated' };
      }
      const liveSnap = ctx.vault.getCredentialsSnapshot();
      if (!liveSnap || liveSnap.generation !== pinnedGeneration) {
        return { ok: false, reason: 'byok_revoked_or_rotated' };
      }

      if (attempt === 1) {
        const matchUsed = isNarrative
          ? counters.getByokNarrativeMatchUsed(matchKey)
          : counters.getByokMatchUsed(matchKey);
        if (matchUsed >= byokMatchCap) {
          return {
            ok: false,
            reason: isNarrative
              ? 'byok_match_narrative_cap_reached'
              : 'byok_match_compile_cap_reached',
          };
        }
        const hourlyUsed = isNarrative
          ? counters.getByokNarrativeHourlyUsed(ctx.roomId)
          : counters.getByokHourlyUsed(ctx.roomId);
        if (hourlyUsed >= byokRoomHourlyCap) {
          return {
            ok: false,
            reason: isNarrative
              ? 'byok_hourly_narrative_cap_reached'
              : 'byok_hourly_compile_cap_reached',
          };
        }
      }

      let provider: LlmProviderAdapter;
      try {
        const resolvedModel =
          liveSnap.model ??
          resolveProviderDefaultModel({
            provider: liveSnap.provider,
            presetId: liveSnap.presetId,
            baseUrl: liveSnap.baseUrl,
          });
        provider = buildAdapter({
          provider: liveSnap.provider,
          apiKey: liveSnap.apiKey,
          ...(resolvedModel ? { model: resolvedModel } : {}),
          ...(liveSnap.baseUrl ? { baseUrl: liveSnap.baseUrl } : {}),
          ...(liveSnap.presetId ? { presetId: liveSnap.presetId } : {}),
        });
      } catch (err: unknown) {
        const reason =
          err instanceof ProviderRequestError ? err.kind.toLowerCase() : 'invalid_provider_config';
        return { ok: false, reason };
      }

      if (attempt === 1) {
        if (isNarrative) {
          counters.recordByokNarrative(matchKey, ctx.roomId);
        } else {
          counters.recordByokCompile(matchKey, ctx.roomId);
        }
      }

      return { ok: true, provider };
    },
  };
}

export function createPlatformCompileAuthorizer(params: {
  readonly ctx: LiveRoomQuotaContext;
  readonly matchKey: string;
  readonly counters: RoomCompileCounters;
  readonly platformMatchCap: number;
  readonly platformRoomHourlyCap: number;
  readonly category?: QuotaBudgetCategory;
  readonly getDailyUsage: (hostIp: string | null) => DailyUsageSnapshot;
  readonly tryReservePlatformDailyUnit: (hostIp: string | null) => DailyReservationResult;
  readonly resolveActivePlatformProvider: () => ActivePlatformProvider | null;
  readonly buildAdapter: BuildAdapterFn;
}): CompileAttemptAuthorizer {
  const {
    ctx,
    matchKey,
    counters,
    platformMatchCap,
    platformRoomHourlyCap,
    category = 'forge',
    getDailyUsage,
    tryReservePlatformDailyUnit,
    resolveActivePlatformProvider,
    buildAdapter,
  } = params;
  const isNarrative = category === 'narrative';

  const initialHostIp = ctx.getHostIp();
  if (!initialHostIp) {
    return { tier: 'fallback_only', fallbackOnly: true, fallbackReason: 'unverified_host_ip' };
  }

  const initialUsage = getDailyUsage(initialHostIp);
  if (initialUsage.remainingToday <= 0) {
    return {
      tier: 'fallback_only',
      fallbackOnly: true,
      fallbackReason: 'platform_daily_quota_exhausted',
    };
  }

  return {
    tier: 'platform_free',
    fallbackOnly: false,
    beforeAttempt: (attempt: 1 | 2): BeforeAttemptResult => {
      const currentHostIp = ctx.getHostIp();
      if (!currentHostIp) {
        return { ok: false, reason: 'unverified_host_ip' };
      }

      const active = resolveActivePlatformProvider();
      if (!active) {
        return { ok: false, reason: 'platform_key_not_configured' };
      }

      if (attempt === 1) {
        const matchUsed = isNarrative
          ? counters.getPlatformNarrativeMatchUsed(matchKey)
          : counters.getPlatformMatchUsed(matchKey);
        if (matchUsed >= platformMatchCap) {
          return {
            ok: false,
            reason: isNarrative
              ? 'platform_match_narrative_cap_reached'
              : 'platform_match_compile_cap_reached',
          };
        }
        const hourlyUsed = isNarrative
          ? counters.getPlatformNarrativeHourlyUsed(ctx.roomId)
          : counters.getPlatformHourlyUsed(ctx.roomId);
        if (hourlyUsed >= platformRoomHourlyCap) {
          return {
            ok: false,
            reason: isNarrative
              ? 'platform_hourly_narrative_cap_reached'
              : 'platform_hourly_compile_cap_reached',
          };
        }
      }

      // Validate & build adapter BEFORE burning SQLite daily quota or match counts!
      let provider: LlmProviderAdapter;
      try {
        const resolvedModel =
          active.model ??
          resolveProviderDefaultModel({
            provider: active.provider,
            presetId: active.presetId,
            baseUrl: active.baseUrl,
          });
        provider = buildAdapter({
          provider: active.provider,
          apiKey: active.apiKey,
          ...(resolvedModel ? { model: resolvedModel } : {}),
          ...(active.provider !== 'gemini' && active.baseUrl ? { baseUrl: active.baseUrl } : {}),
          ...(active.presetId ? { presetId: active.presetId } : {}),
          ...(active.security ? { security: active.security } : {}),
        });
      } catch (err: unknown) {
        const reason =
          err instanceof ProviderRequestError ? err.kind.toLowerCase() : 'invalid_provider_config';
        return { ok: false, reason };
      }

      const reserved = tryReservePlatformDailyUnit(currentHostIp);
      if (!reserved.ok) {
        return { ok: false, reason: reserved.reason ?? 'platform_daily_quota_exhausted' };
      }

      if (attempt === 1) {
        if (isNarrative) {
          counters.recordPlatformNarrative(matchKey, ctx.roomId);
        } else {
          counters.recordPlatformCompile(matchKey, ctx.roomId);
        }
      }

      return { ok: true, provider };
    },
  };
}
