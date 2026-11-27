import {
  isAnthropicOAuthToken,
  isPrintableAsciiKey,
  isStructurallyValidBaseUrl,
  isValidModelId,
} from '@monkeys-law/shared';
import type {
  CredentialIssue,
  LlmProvider,
  ProviderAuthType,
  ProviderCreateRequest,
  ProviderCredentialAction,
  ProviderListResponse,
  ProviderPreset,
  ServerProviderConnection,
} from '@monkeys-law/shared';
import { localizeServerError } from '../../i18n/index.js';
import type { Locale, TranslationMessages } from '../../i18n/index.js';
import { ApiClientError } from '../../transport/GameTransport.js';

export type ServerProviderModalView = 'list' | 'catalog' | 'form';
export type CredentialActionChoice = 'keep' | 'replace' | 'remove';

export interface ProbedIssueEntry {
  readonly revision: number;
  readonly issue?: CredentialIssue;
}

export function isConflictError(err: unknown): boolean {
  return err instanceof ApiClientError && (err.status === 409 || err.code === 'CONFLICT');
}

export function formatProviderApiError(err: unknown, fallback: string, locale: Locale): string {
  if (err instanceof ApiClientError) {
    return localizeServerError(err.code, err.message, locale);
  }
  if (err instanceof Error) {
    return localizeServerError(undefined, err.message, locale);
  }
  return fallback;
}

export function validateApiKeyForProtocol(
  trimmedKey: string,
  protocol: LlmProvider,
  messages: TranslationMessages,
): string | null {
  if (!isPrintableAsciiKey(trimmedKey)) {
    return messages.providers.invalidApiKey;
  }
  if (protocol === 'anthropic' && isAnthropicOAuthToken(trimmedKey)) {
    return messages.providers.anthropicOAuthForbidden;
  }
  return null;
}

export function validateServerProviderBaseFields(params: {
  readonly activeProtocol: LlmProvider;
  readonly trimmedName: string;
  readonly trimmedBaseUrl: string;
  readonly trimmedModel: string;
  readonly messages: TranslationMessages;
}): string | null {
  const { activeProtocol, trimmedName, trimmedBaseUrl, trimmedModel, messages } = params;
  if (!trimmedName) {
    return messages.providers.nameRequired;
  }
  if (
    activeProtocol !== 'gemini' &&
    trimmedBaseUrl.length > 0 &&
    !isStructurallyValidBaseUrl(trimmedBaseUrl)
  ) {
    return messages.providers.invalidBaseUrl;
  }
  if (trimmedModel.length > 0 && !isValidModelId(trimmedModel, activeProtocol)) {
    return messages.providers.invalidModel;
  }
  return null;
}

export function buildCreateProviderPayload(params: {
  readonly preset: ProviderPreset;
  readonly activeProtocol: LlmProvider;
  readonly authType: ProviderAuthType;
  readonly trimmedName: string;
  readonly trimmedBaseUrl: string;
  readonly trimmedModel: string;
  readonly customModels: readonly string[];
  readonly trimmedKey: string;
  readonly messages: TranslationMessages;
}):
  | { readonly ok: true; readonly payload: ProviderCreateRequest }
  | { readonly ok: false; readonly error: string } {
  const {
    preset,
    activeProtocol,
    authType,
    trimmedName,
    trimmedBaseUrl,
    trimmedModel,
    customModels,
    trimmedKey,
    messages,
  } = params;
  if (authType === 'api_key' && trimmedKey.length > 0) {
    const keyError = validateApiKeyForProtocol(trimmedKey, activeProtocol, messages);
    if (keyError) {
      return { ok: false, error: keyError };
    }
  }
  return {
    ok: true,
    payload: {
      presetId: preset.presetId,
      serviceId: preset.serviceId,
      name: trimmedName,
      protocol: preset.protocol,
      authType,
      baseUrl: trimmedBaseUrl,
      defaultModel: trimmedModel,
      ...(customModels.length > 0 ? { customModels: [...customModels] } : {}),
      ...(authType === 'api_key' && trimmedKey.length > 0 ? { apiKey: trimmedKey } : {}),
    },
  };
}

export function resolveEditCredentialPayload(params: {
  readonly editingConnection: ServerProviderConnection;
  readonly activeProtocol: LlmProvider;
  readonly baseUrlChanged: boolean;
  readonly credentialAction: CredentialActionChoice;
  readonly trimmedKey: string;
  readonly messages: TranslationMessages;
}):
  | { readonly ok: true; readonly payload: ProviderCredentialAction }
  | { readonly ok: false; readonly error: string } {
  const {
    editingConnection,
    activeProtocol,
    baseUrlChanged,
    credentialAction,
    trimmedKey,
    messages,
  } = params;

  if (baseUrlChanged && credentialAction === 'keep') {
    return { ok: false, error: messages.providers.baseUrlReentryRequired };
  }
  if (editingConnection.authType === 'none') {
    return { ok: true, payload: { action: 'keep' } };
  }
  if (credentialAction === 'remove') {
    return { ok: true, payload: { action: 'remove' } };
  }
  if (credentialAction === 'replace') {
    if (trimmedKey.length === 0) {
      if (!editingConnection.hasCredential && !baseUrlChanged) {
        return { ok: true, payload: { action: 'keep' } };
      }
      return {
        ok: false,
        error: baseUrlChanged
          ? messages.providers.baseUrlReentryRequired
          : messages.providers.invalidApiKey,
      };
    }
    const keyError = validateApiKeyForProtocol(trimmedKey, activeProtocol, messages);
    if (keyError) {
      return { ok: false, error: keyError };
    }
    return { ok: true, payload: { action: 'replace', apiKey: trimmedKey } };
  }
  return { ok: true, payload: { action: 'keep' } };
}

export function isEditConnectionDirty(params: {
  readonly editingConnection: ServerProviderConnection | null;
  readonly activeProtocol: LlmProvider;
  readonly name: string;
  readonly baseUrl: string;
  readonly defaultModel: string;
  readonly customModels: readonly string[];
  readonly credentialAction: CredentialActionChoice;
  readonly apiKey: string;
}): boolean {
  const {
    editingConnection,
    activeProtocol,
    name,
    baseUrl,
    defaultModel,
    customModels,
    credentialAction,
    apiKey,
  } = params;
  if (!editingConnection) {
    return false;
  }
  const normalizedBaseUrl = activeProtocol === 'gemini' ? '' : baseUrl.trim();
  const customModelsChanged =
    customModels.length !== editingConnection.customModels.length ||
    customModels.some((m, idx) => m !== editingConnection.customModels[idx]);
  const credentialDirty =
    editingConnection.authType === 'api_key'
      ? editingConnection.hasCredential
        ? credentialAction !== 'keep' || apiKey.trim().length > 0
        : credentialAction === 'remove' || apiKey.trim().length > 0
      : false;
  return (
    name.trim() !== editingConnection.name ||
    normalizedBaseUrl !== editingConnection.baseUrl ||
    defaultModel.trim() !== editingConnection.defaultModel ||
    customModelsChanged ||
    credentialDirty
  );
}

export function upsertConnectionInList(
  prev: ProviderListResponse | null,
  updated: ServerProviderConnection,
): ProviderListResponse | null {
  if (!prev) {
    return prev;
  }
  const exists = prev.connections.some((c) => c.connectionId === updated.connectionId);
  const clearedDefault =
    prev.defaultConnectionId === updated.connectionId &&
    (!updated.connected || updated.defaultModel.trim().length === 0);
  return {
    ...prev,
    defaultConnectionId: clearedDefault ? null : prev.defaultConnectionId,
    connections: exists
      ? prev.connections.map((c) => (c.connectionId === updated.connectionId ? updated : c))
      : [...prev.connections, updated],
  };
}

export function applyDefaultConnectionInList(
  prev: ProviderListResponse | null,
  defaultConnectionId: string | null,
  updated: ServerProviderConnection,
): ProviderListResponse | null {
  if (!prev) {
    return prev;
  }
  return {
    ...prev,
    defaultConnectionId,
    connections: prev.connections.map((c) =>
      c.connectionId === updated.connectionId ? updated : c,
    ),
  };
}

export function removeConnectionFromList(
  prev: ProviderListResponse | null,
  connectionId: string,
  defaultConnectionId: string | null,
): ProviderListResponse | null {
  if (!prev) {
    return prev;
  }
  return {
    ...prev,
    defaultConnectionId,
    connections: prev.connections.filter((c) => c.connectionId !== connectionId),
  };
}
