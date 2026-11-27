import { getProviderPreset, getProviderService, isLocalLoopbackUrl } from '@monkeys-law/shared';
import type {
  ProviderAuthType,
  ProviderPreset,
  ProviderServiceCatalogEntry,
  ServerProviderConnection,
} from '@monkeys-law/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RefObject } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { ProviderApiOptions } from '../../transport/providerApi.js';
import { isEditConnectionDirty } from './serverProviderHelpers.js';
import type { CredentialActionChoice, ServerProviderModalView } from './serverProviderHelpers.js';
import { useServerProviderFormChecks } from './useServerProviderFormChecks.js';
import { useServerProviderFormSubmit } from './useServerProviderFormSubmit.js';

export interface UseServerProviderFormParams {
  readonly apiOptions: ProviderApiOptions;
  readonly mountedRef: RefObject<boolean>;
  readonly setView: (view: ServerProviderModalView) => void;
  readonly clearReconnectDraft: () => void;
  readonly updateConnectionInList: (updated: ServerProviderConnection) => void;
  readonly reloadListSilent: () => Promise<void>;
  readonly onDefaultChanged?: () => void;
}

export function useServerProviderForm({
  apiOptions,
  mountedRef,
  setView,
  clearReconnectDraft,
  updateConnectionInList,
  reloadListSilent,
  onDefaultChanged,
}: UseServerProviderFormParams) {
  const { locale } = useI18n();

  const [editingConnection, setEditingConnection] = useState<ServerProviderConnection | null>(null);
  const [selectedService, setSelectedService] = useState<ProviderServiceCatalogEntry | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<ProviderPreset | null>(null);
  const [name, setName] = useState('');
  const [nameCustomized, setNameCustomized] = useState(false);
  const [authType, setAuthType] = useState<ProviderAuthType>('api_key');
  const [baseUrl, setBaseUrl] = useState('');
  const [defaultModel, setDefaultModel] = useState('');
  const [customModels, setCustomModels] = useState<string[]>([]);
  const [apiKey, setApiKey] = useState('');
  const [credentialAction, setCredentialAction] = useState<CredentialActionChoice>('keep');
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formConflict, setFormConflict] = useState(false);

  const syncUpdatedConnection = useCallback(
    (conn: ServerProviderConnection) => {
      updateConnectionInList(conn);
      setEditingConnection(conn);
    },
    [updateConnectionInList],
  );

  const checks = useServerProviderFormChecks({
    editingConnection,
    defaultModel,
    apiOptions,
    mountedRef,
    onConnectionUpdated: syncUpdatedConnection,
  });

  useEffect(() => {
    return () => {
      setApiKey('');
    };
  }, []);

  const clearApiKeyDraft = useCallback(() => {
    setApiKey('');
  }, []);

  const openCreateFromService = (service: ProviderServiceCatalogEntry) => {
    const firstPlan = service.plans[0];
    if (!firstPlan) {
      return;
    }
    clearReconnectDraft();
    setEditingConnection(null);
    setSelectedService(service);
    setSelectedPreset(firstPlan);
    setName(firstPlan.defaultConnectionName[locale]);
    setNameCustomized(false);
    setAuthType(firstPlan.defaultAuthType);
    setBaseUrl(firstPlan.baseUrl);
    setDefaultModel(firstPlan.defaultModel);
    setCustomModels([]);
    setApiKey('');
    setCredentialAction('replace');
    setFormError(null);
    setFormConflict(false);
    checks.resetChecks();
    setView('form');
  };

  const openEditConnection = (conn: ServerProviderConnection) => {
    const preset = getProviderPreset(conn.presetId) ?? null;
    const service = getProviderService(conn.serviceId) ?? null;
    clearReconnectDraft();
    setEditingConnection(conn);
    setSelectedService(service);
    setSelectedPreset(preset);
    setName(conn.name);
    setNameCustomized(true);
    setAuthType(conn.authType);
    setBaseUrl(conn.baseUrl);
    setDefaultModel(conn.defaultModel);
    setCustomModels([...conn.customModels]);
    setApiKey('');
    setCredentialAction(conn.authType === 'none' || conn.hasCredential ? 'keep' : 'replace');
    setFormError(null);
    setFormConflict(false);
    checks.resetChecks();
    setView('form');
  };

  const handlePlanSwitch = (plan: ProviderPreset) => {
    setSelectedPreset(plan);
    setAuthType(plan.defaultAuthType);
    setBaseUrl(plan.baseUrl);
    setDefaultModel(plan.defaultModel);
    if (!nameCustomized) {
      setName(plan.defaultConnectionName[locale]);
    }
    setFormError(null);
  };

  const isEditMode = editingConnection !== null;
  const activeProtocol = editingConnection?.protocol ?? selectedPreset?.protocol ?? 'openai_compat';
  const baseUrlChanged =
    isEditMode &&
    editingConnection.authType === 'api_key' &&
    editingConnection.hasCredential &&
    baseUrl.trim() !== editingConnection.baseUrl;

  const isEditFormDirty = useMemo(
    () =>
      isEditConnectionDirty({
        editingConnection,
        activeProtocol,
        name,
        baseUrl,
        defaultModel,
        customModels,
        credentialAction,
        apiKey,
      }),
    [
      activeProtocol,
      apiKey,
      baseUrl,
      credentialAction,
      customModels,
      defaultModel,
      editingConnection,
      name,
    ],
  );

  const isLocalOrCustomForm =
    selectedPreset?.category === 'local' ||
    (editingConnection !== null &&
      (editingConnection.authType === 'none' || isLocalLoopbackUrl(editingConnection.baseUrl)));

  const canEditBaseUrl = activeProtocol !== 'gemini' && (selectedPreset?.baseUrlEditable ?? true);

  const handleBaseUrlChange = (nextUrl: string) => {
    setBaseUrl(nextUrl);
    if (
      editingConnection &&
      editingConnection.authType === 'api_key' &&
      editingConnection.hasCredential &&
      nextUrl.trim() !== editingConnection.baseUrl &&
      credentialAction === 'keep'
    ) {
      setCredentialAction('replace');
    }
  };

  const { handleReloadEditingConnection, handleFormSubmit } = useServerProviderFormSubmit({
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
    ...(onDefaultChanged ? { onDefaultChanged } : {}),
  });

  return {
    editingConnection,
    selectedService,
    selectedPreset,
    isEditMode,
    activeProtocol,
    baseUrlChanged,
    isEditFormDirty,
    isLocalOrCustomForm,
    canEditBaseUrl,
    name,
    setName: (next: string) => {
      setName(next);
      setNameCustomized(true);
    },
    authType,
    setAuthType: (next: ProviderAuthType) => {
      setAuthType(next);
      if (next === 'none') {
        setApiKey('');
      }
    },
    baseUrl,
    handleBaseUrlChange,
    defaultModel,
    setDefaultModel,
    customModels,
    setCustomModels,
    apiKey,
    setApiKey,
    credentialAction,
    setCredentialAction: (next: CredentialActionChoice) => {
      setCredentialAction(next);
      if (next !== 'replace') {
        setApiKey('');
      }
    },
    formBusy,
    formError,
    formConflict,
    formVerifying: checks.formVerifying,
    formVerifyResult: checks.formVerifyResult,
    formVerifyError: checks.formVerifyError,
    formRefreshing: checks.formRefreshing,
    formRefreshError: checks.formRefreshError,
    formRefreshNotice: checks.formRefreshNotice,
    clearApiKeyDraft,
    openCreateFromService,
    openEditConnection,
    handlePlanSwitch,
    handleReloadEditingConnection,
    handleFormSubmit,
    handleFormVerify: checks.handleFormVerify,
    handleFormRefresh: checks.handleFormRefresh,
  };
}

export type ServerProviderFormController = ReturnType<typeof useServerProviderForm>;
