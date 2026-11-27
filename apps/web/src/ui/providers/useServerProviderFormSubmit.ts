import type {
  LlmProvider,
  ProviderAuthType,
  ProviderPreset,
  ServerProviderConnection,
} from '@monkeys-law/shared';
import type { FormEvent, RefObject } from 'react';
import { useI18n } from '../../i18n/index.js';
import {
  createServerProvider,
  getServerProvider,
  updateServerProvider,
} from '../../transport/providerApi.js';
import type { ProviderApiOptions } from '../../transport/providerApi.js';
import {
  buildCreateProviderPayload,
  formatProviderApiError,
  isConflictError,
  resolveEditCredentialPayload,
  validateServerProviderBaseFields,
} from './serverProviderHelpers.js';
import type { CredentialActionChoice, ServerProviderModalView } from './serverProviderHelpers.js';

export interface UseServerProviderFormSubmitParams {
  readonly apiOptions: ProviderApiOptions;
  readonly mountedRef: RefObject<boolean>;
  readonly editingConnection: ServerProviderConnection | null;
  readonly selectedPreset: ProviderPreset | null;
  readonly activeProtocol: LlmProvider;
  readonly baseUrlChanged: boolean;
  readonly authType: ProviderAuthType;
  readonly name: string;
  readonly baseUrl: string;
  readonly defaultModel: string;
  readonly customModels: readonly string[];
  readonly apiKey: string;
  readonly credentialAction: CredentialActionChoice;
  readonly clearApiKeyDraft: () => void;
  readonly setFormBusy: (busy: boolean) => void;
  readonly setFormError: (err: string | null) => void;
  readonly setFormConflict: (conflict: boolean) => void;
  readonly setCredentialAction: (next: CredentialActionChoice) => void;
  readonly syncUpdatedConnection: (conn: ServerProviderConnection) => void;
  readonly updateConnectionInList: (conn: ServerProviderConnection) => void;
  readonly openEditConnection: (conn: ServerProviderConnection) => void;
  readonly reloadListSilent: () => Promise<void>;
  readonly setView: (view: ServerProviderModalView) => void;
  readonly onDefaultChanged?: () => void;
}

export function useServerProviderFormSubmit(params: UseServerProviderFormSubmitParams) {
  const { locale, messages } = useI18n();
  const {
    apiOptions,
    mountedRef,
    editingConnection,
    selectedPreset,
    activeProtocol,
    baseUrlChanged,
    authType,
    name,
    baseUrl,
    defaultModel,
    customModels,
    apiKey,
    credentialAction,
    clearApiKeyDraft,
    setFormBusy,
    setFormError,
    setFormConflict,
    setCredentialAction,
    syncUpdatedConnection,
    updateConnectionInList,
    openEditConnection,
    reloadListSilent,
    setView,
    onDefaultChanged,
  } = params;

  const handleReloadEditingConnection = async () => {
    if (!editingConnection) {
      return;
    }
    setFormBusy(true);
    setFormError(null);
    try {
      const fresh = await getServerProvider(editingConnection.connectionId, apiOptions);
      if (!mountedRef.current) {
        return;
      }
      updateConnectionInList(fresh);
      openEditConnection(fresh);
    } catch (err: unknown) {
      if (mountedRef.current) {
        setFormError(formatProviderApiError(err, messages.providers.loadFailed, locale));
      }
    } finally {
      if (mountedRef.current) {
        setFormBusy(false);
      }
    }
  };

  const handleFormSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    setFormConflict(false);

    const trimmedName = name.trim();
    const trimmedBaseUrl = activeProtocol === 'gemini' ? '' : baseUrl.trim();
    const trimmedModel = defaultModel.trim();
    const trimmedKey = apiKey.trim();

    const baseErr = validateServerProviderBaseFields({
      activeProtocol,
      trimmedName,
      trimmedBaseUrl,
      trimmedModel,
      messages,
    });
    if (baseErr) {
      setFormError(baseErr);
      return;
    }

    if (editingConnection) {
      const resolved = resolveEditCredentialPayload({
        editingConnection,
        activeProtocol,
        baseUrlChanged,
        credentialAction,
        trimmedKey,
        messages,
      });
      if (!resolved.ok) {
        setFormError(resolved.error);
        return;
      }
      // Wipe raw key from React state immediately before request resolves
      clearApiKeyDraft();
      setFormBusy(true);
      try {
        const updated = await updateServerProvider(
          editingConnection.connectionId,
          {
            expectedRevision: editingConnection.revision,
            name: trimmedName,
            baseUrl: trimmedBaseUrl,
            defaultModel: trimmedModel,
            customModels: [...customModels],
            credential: resolved.payload,
          },
          apiOptions,
        );
        if (!mountedRef.current) {
          return;
        }
        syncUpdatedConnection(updated);
        setCredentialAction(
          updated.authType === 'none' || updated.hasCredential ? 'keep' : 'replace',
        );
        await reloadListSilent();
        onDefaultChanged?.();
        setView('list');
      } catch (err: unknown) {
        if (!mountedRef.current) {
          return;
        }
        if (isConflictError(err)) {
          setFormConflict(true);
        }
        setFormError(formatProviderApiError(err, messages.providers.actionFailed, locale));
      } finally {
        if (mountedRef.current) {
          setFormBusy(false);
        }
      }
      return;
    }

    if (!selectedPreset) {
      return;
    }
    const createPayload = buildCreateProviderPayload({
      preset: selectedPreset,
      activeProtocol,
      authType,
      trimmedName,
      trimmedBaseUrl,
      trimmedModel,
      customModels,
      trimmedKey,
      messages,
    });
    if (!createPayload.ok) {
      setFormError(createPayload.error);
      return;
    }

    // Clear raw key from React state immediately before network resolves
    clearApiKeyDraft();
    setFormBusy(true);
    try {
      const created = await createServerProvider(createPayload.payload, apiOptions);
      if (!mountedRef.current) {
        return;
      }
      updateConnectionInList(created);
      await reloadListSilent();
      onDefaultChanged?.();
      setView('list');
    } catch (err: unknown) {
      if (mountedRef.current) {
        setFormError(formatProviderApiError(err, messages.providers.actionFailed, locale));
      }
    } finally {
      if (mountedRef.current) {
        setFormBusy(false);
      }
    }
  };

  return { handleReloadEditingConnection, handleFormSubmit };
}
