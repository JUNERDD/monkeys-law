import {
  PROVIDER_SERVICES,
  getProviderService,
  isAnthropicOAuthToken,
  isLocalLoopbackUrl,
} from '@monkeys-law/shared';
import type {
  DiscoveredModel,
  HostByokRefreshRequest,
  HostByokVerifyRequest,
  HostLlmConfigRequest,
  LlmProvider,
  LlmStatusSummary,
  ProviderPreset,
  ProviderRefreshResponse,
  ProviderServiceCatalogEntry,
  ProviderVerifyResponse,
} from '@monkeys-law/shared';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { localizeServerError, useI18n } from '../../i18n/index.js';
import {
  formatByokApiError,
  normalizeBaseUrlForMatch,
  resolveInitialPreset,
  validateByokOperationPayload,
  validateByokSubmitPayload,
} from './byokHelpers.js';

export interface UseHostByokModalParams {
  readonly llmStatus: LlmStatusSummary;
  readonly onSubmit: (payload: HostLlmConfigRequest) => Promise<void>;
  readonly onRevoke: () => Promise<void>;
  readonly onVerify: (payload: HostByokVerifyRequest) => Promise<ProviderVerifyResponse>;
  readonly onRefresh: (payload: HostByokRefreshRequest) => Promise<ProviderRefreshResponse>;
  readonly onClose: () => void;
}

export function useHostByokModal({
  llmStatus,
  onSubmit,
  onRevoke,
  onVerify,
  onRefresh,
  onClose,
}: UseHostByokModalParams) {
  const { locale, messages } = useI18n();

  const initialPreset = resolveInitialPreset(llmStatus);
  const initialService = getProviderService(initialPreset.serviceId) ?? PROVIDER_SERVICES[0]!;
  const activeRoomPreset = llmStatus.hasHostKey ? initialPreset : null;

  const [showCatalog, setShowCatalog] = useState(false);
  const [selectedService, setSelectedService] =
    useState<ProviderServiceCatalogEntry>(initialService);
  const [selectedPreset, setSelectedPreset] = useState<ProviderPreset>(initialPreset);
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(llmStatus.model ?? initialPreset.defaultModel);
  const [baseUrl, setBaseUrl] = useState(initialPreset.baseUrl);
  const [discoveredModels, setDiscoveredModels] = useState<readonly DiscoveredModel[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<ProviderVerifyResponse | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);

  // Always wipe any in-memory API key draft when unmounting
  useEffect(() => {
    return () => {
      setApiKey('');
    };
  }, []);

  const provider: LlmProvider = selectedPreset.protocol;
  const trimmedKey = apiKey.trim();
  const trimmedBaseUrl = provider === 'gemini' ? '' : baseUrl.trim();
  const isLocalKeyless =
    provider === 'openai_compat' && trimmedBaseUrl.length > 0 && isLocalLoopbackUrl(trimmedBaseUrl);
  const canUseActiveRoomKey =
    llmStatus.hasHostKey &&
    trimmedKey.length === 0 &&
    activeRoomPreset !== null &&
    !(activeRoomPreset.baseUrlEditable && activeRoomPreset.baseUrl === '') &&
    llmStatus.provider === provider &&
    selectedPreset.presetId === activeRoomPreset.presetId &&
    normalizeBaseUrlForMatch(trimmedBaseUrl) === normalizeBaseUrlForMatch(activeRoomPreset.baseUrl);

  const handleClose = () => {
    setApiKey('');
    onClose();
  };

  const applyPreset = (service: ProviderServiceCatalogEntry, preset: ProviderPreset) => {
    setSelectedService(service);
    setSelectedPreset(preset);
    setApiKey('');
    setBaseUrl(preset.baseUrl);
    setModel(preset.defaultModel);
    setDiscoveredModels([]);
    setVerifyResult(null);
    setVerifyError(null);
    setRefreshError(null);
    setRefreshNotice(null);
    setError(null);
    setShowCatalog(false);
  };

  const handleSelectService = (service: ProviderServiceCatalogEntry) => {
    const firstPlan = service.plans[0];
    if (!firstPlan) {
      return;
    }
    applyPreset(service, firstPlan);
  };

  const handleSelectPlan = (preset: ProviderPreset) => {
    applyPreset(selectedService, preset);
  };

  const buildOpPayload = () => {
    const result = validateByokOperationPayload({
      provider,
      presetId: selectedPreset.presetId,
      trimmedKey,
      trimmedModel: model.trim(),
      trimmedBaseUrl,
      canUseActiveRoomKey,
      isLocalKeyless,
      messages,
    });
    if (!result.ok) {
      setError(result.error);
      return null;
    }
    return result.payload;
  };

  const handleVerify = async () => {
    setError(null);
    setVerifyError(null);
    setVerifyResult(null);
    const payload = buildOpPayload();
    if (!payload) {
      return;
    }
    setVerifying(true);
    try {
      const res = await onVerify(payload);
      setVerifyResult(res);
    } catch (err: unknown) {
      setVerifyError(formatByokApiError(err, messages.providers.verifyFailed, locale));
    } finally {
      setVerifying(false);
    }
  };

  const handleRefreshModels = async () => {
    setError(null);
    setRefreshError(null);
    setRefreshNotice(null);
    const payload = buildOpPayload();
    if (!payload) {
      return;
    }
    setRefreshing(true);
    try {
      const res = await onRefresh(payload);
      if (res.ok) {
        setDiscoveredModels(res.models);
        setRefreshNotice(
          res.models.length > 0
            ? messages.providers.refreshSuccess(res.models.length)
            : messages.providers.refreshEmpty,
        );
      } else {
        setRefreshError(
          localizeServerError(
            res.errorCode,
            res.message ?? messages.providers.refreshFailed,
            locale,
          ),
        );
      }
    } catch (err: unknown) {
      setRefreshError(formatByokApiError(err, messages.providers.refreshFailed, locale));
    } finally {
      setRefreshing(false);
    }
  };

  const handleSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    setError(null);

    const validated = validateByokSubmitPayload({
      provider,
      presetId: selectedPreset.presetId,
      trimmedKey,
      trimmedModel: model.trim(),
      trimmedBaseUrl,
      isLocalKeyless,
      locale,
      messages,
    });
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    // Clear raw key from React state IMMEDIATELY upon submit before network resolves
    setApiKey('');
    setBusy(true);
    try {
      await onSubmit(validated.payload);
      onClose();
    } catch (err: unknown) {
      setError(formatByokApiError(err, messages.byokModal.activateFailed, locale));
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    setError(null);
    setApiKey('');
    setBusy(true);
    try {
      await onRevoke();
      onClose();
    } catch (err: unknown) {
      setError(formatByokApiError(err, messages.byokModal.revokeFailed, locale));
    } finally {
      setBusy(false);
    }
  };

  const canRunVerifyOrRefresh =
    !busy && (trimmedKey.length > 0 || canUseActiveRoomKey || isLocalKeyless);
  const canActivate =
    !busy &&
    (trimmedKey.length > 0 || isLocalKeyless) &&
    !(provider === 'anthropic' && isAnthropicOAuthToken(apiKey));

  return {
    showCatalog,
    setShowCatalog,
    selectedService,
    selectedPreset,
    provider,
    apiKey,
    setApiKey,
    model,
    setModel,
    baseUrl,
    setBaseUrl,
    discoveredModels,
    busy,
    error,
    verifying,
    verifyResult,
    verifyError,
    refreshing,
    refreshError,
    refreshNotice,
    isLocalKeyless,
    canUseActiveRoomKey,
    canRunVerifyOrRefresh,
    canActivate,
    handleClose,
    handleSelectService,
    handleSelectPlan,
    handleVerify,
    handleRefreshModels,
    handleSubmit,
    handleRevoke,
  };
}

export type HostByokModalController = ReturnType<typeof useHostByokModal>;
