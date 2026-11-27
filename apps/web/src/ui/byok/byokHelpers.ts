import {
  HostLlmConfigRequestSchema,
  PROVIDER_SERVICES,
  getProviderPreset,
  isAnthropicOAuthToken,
  isPrintableAsciiKey,
  isStructurallyValidBaseUrl,
  isValidModelId,
} from '@monkeys-law/shared';
import type {
  HostByokVerifyRequest,
  HostLlmConfigRequest,
  LlmProvider,
  LlmStatusSummary,
  ProviderPreset,
} from '@monkeys-law/shared';
import { localizeServerError } from '../../i18n/index.js';
import type { Locale, TranslationMessages } from '../../i18n/index.js';
import { ApiClientError } from '../../transport/GameTransport.js';

export function resolveInitialPreset(llmStatus: LlmStatusSummary): ProviderPreset {
  if (llmStatus.presetId) {
    const exact = getProviderPreset(llmStatus.presetId);
    if (exact) {
      return exact;
    }
  }
  const fallbackId =
    llmStatus.provider === 'anthropic'
      ? 'anthropic-api'
      : llmStatus.provider === 'openai_compat'
        ? 'openai-api'
        : 'google-gemini';
  return getProviderPreset(fallbackId) ?? PROVIDER_SERVICES[0]!.plans[0]!;
}

export function normalizeBaseUrlForMatch(url: string): string {
  return url.trim().replace(/\/+$/, '').toLowerCase();
}

export function formatByokApiError(err: unknown, fallback: string, locale: Locale): string {
  if (err instanceof ApiClientError) {
    return localizeServerError(err.code, err.message, locale);
  }
  if (err instanceof Error) {
    return localizeServerError(undefined, err.message, locale);
  }
  return fallback;
}

export function validateByokOperationPayload(params: {
  readonly provider: LlmProvider;
  readonly presetId: string;
  readonly trimmedKey: string;
  readonly trimmedModel: string;
  readonly trimmedBaseUrl: string;
  readonly canUseActiveRoomKey: boolean;
  readonly isLocalKeyless: boolean;
  readonly messages: TranslationMessages;
}):
  | { readonly ok: true; readonly payload: HostByokVerifyRequest }
  | { readonly ok: false; readonly error: string } {
  const {
    provider,
    presetId,
    trimmedKey,
    trimmedModel,
    trimmedBaseUrl,
    canUseActiveRoomKey,
    isLocalKeyless,
    messages,
  } = params;

  if (trimmedModel.length > 0 && !isValidModelId(trimmedModel, provider)) {
    return { ok: false, error: messages.byokModal.invalidModel };
  }
  if (
    provider !== 'gemini' &&
    trimmedBaseUrl.length > 0 &&
    !isStructurallyValidBaseUrl(trimmedBaseUrl)
  ) {
    return { ok: false, error: messages.byokModal.invalidBaseUrl };
  }
  if (trimmedKey.length > 0) {
    if (!isPrintableAsciiKey(trimmedKey)) {
      return { ok: false, error: messages.byokModal.invalidApiKey };
    }
    if (provider === 'anthropic' && isAnthropicOAuthToken(trimmedKey)) {
      return { ok: false, error: messages.providers.anthropicOAuthForbidden };
    }
  } else if (!canUseActiveRoomKey && !isLocalKeyless) {
    return { ok: false, error: messages.byokModal.invalidApiKey };
  }

  return {
    ok: true,
    payload: {
      provider,
      presetId,
      ...(trimmedKey.length > 0 ? { apiKey: trimmedKey } : {}),
      ...(trimmedModel.length > 0 ? { model: trimmedModel } : {}),
      ...(provider !== 'gemini' && trimmedBaseUrl.length > 0 ? { baseUrl: trimmedBaseUrl } : {}),
      ...(canUseActiveRoomKey ? { useActiveRoomKey: true } : {}),
    },
  };
}

export function validateByokSubmitPayload(params: {
  readonly provider: LlmProvider;
  readonly presetId: string;
  readonly trimmedKey: string;
  readonly trimmedModel: string;
  readonly trimmedBaseUrl: string;
  readonly isLocalKeyless: boolean;
  readonly locale: Locale;
  readonly messages: TranslationMessages;
}):
  | { readonly ok: true; readonly payload: HostLlmConfigRequest }
  | { readonly ok: false; readonly error: string } {
  const {
    provider,
    presetId,
    trimmedKey,
    trimmedModel,
    trimmedBaseUrl,
    isLocalKeyless,
    locale,
    messages,
  } = params;

  if (trimmedKey.length === 0) {
    if (!isLocalKeyless) {
      return { ok: false, error: messages.byokModal.invalidApiKey };
    }
  } else if (!isPrintableAsciiKey(trimmedKey)) {
    return { ok: false, error: messages.byokModal.invalidApiKey };
  } else if (provider === 'anthropic' && isAnthropicOAuthToken(trimmedKey)) {
    return { ok: false, error: messages.providers.anthropicOAuthForbidden };
  }

  if (trimmedModel.length > 0 && !isValidModelId(trimmedModel, provider)) {
    return { ok: false, error: messages.byokModal.invalidModel };
  }
  if (
    provider !== 'gemini' &&
    trimmedBaseUrl.length > 0 &&
    !isStructurallyValidBaseUrl(trimmedBaseUrl)
  ) {
    return { ok: false, error: messages.byokModal.invalidBaseUrl };
  }

  const candidate: HostLlmConfigRequest = {
    provider,
    presetId,
    ...(trimmedKey.length > 0 ? { apiKey: trimmedKey } : {}),
    ...(trimmedModel.length > 0 ? { model: trimmedModel } : {}),
    ...(provider !== 'gemini' && trimmedBaseUrl.length > 0 ? { baseUrl: trimmedBaseUrl } : {}),
  };

  const parsed = HostLlmConfigRequestSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message
        ? localizeServerError(undefined, parsed.error.issues[0].message, locale)
        : messages.byokModal.invalidConfig,
    };
  }
  return { ok: true, payload: parsed.data };
}
