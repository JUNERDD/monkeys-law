import { isValidModelId } from '@monkeys-law/shared';
import type { ProviderVerifyResponse, ServerProviderConnection } from '@monkeys-law/shared';
import { useCallback, useState } from 'react';
import type { RefObject } from 'react';
import { localizeServerError, useI18n } from '../../i18n/index.js';
import { refreshServerProviderModels, verifyServerProvider } from '../../transport/providerApi.js';
import type { ProviderApiOptions } from '../../transport/providerApi.js';
import { formatProviderApiError } from './serverProviderHelpers.js';

export interface UseServerProviderFormChecksParams {
  readonly editingConnection: ServerProviderConnection | null;
  readonly defaultModel: string;
  readonly apiOptions: ProviderApiOptions;
  readonly mountedRef: RefObject<boolean>;
  readonly onConnectionUpdated: (conn: ServerProviderConnection) => void;
}

export function useServerProviderFormChecks({
  editingConnection,
  defaultModel,
  apiOptions,
  mountedRef,
  onConnectionUpdated,
}: UseServerProviderFormChecksParams) {
  const { locale, messages } = useI18n();

  const [formVerifying, setFormVerifying] = useState(false);
  const [formVerifyResult, setFormVerifyResult] = useState<ProviderVerifyResponse | null>(null);
  const [formVerifyError, setFormVerifyError] = useState<string | null>(null);
  const [formRefreshing, setFormRefreshing] = useState(false);
  const [formRefreshError, setFormRefreshError] = useState<string | null>(null);
  const [formRefreshNotice, setFormRefreshNotice] = useState<string | null>(null);

  const resetChecks = useCallback(() => {
    setFormVerifyResult(null);
    setFormVerifyError(null);
    setFormRefreshError(null);
    setFormRefreshNotice(null);
  }, []);

  const handleFormVerify = async () => {
    if (!editingConnection) {
      return;
    }
    setFormVerifying(true);
    setFormVerifyError(null);
    setFormVerifyResult(null);
    try {
      const trimmedModel = defaultModel.trim();
      const res = await verifyServerProvider(
        editingConnection.connectionId,
        trimmedModel.length > 0 && isValidModelId(trimmedModel, editingConnection.protocol)
          ? { model: trimmedModel }
          : {},
        apiOptions,
      );
      if (!mountedRef.current) {
        return;
      }
      setFormVerifyResult(res);
      if (res.connection) {
        onConnectionUpdated(res.connection);
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        setFormVerifyError(formatProviderApiError(err, messages.providers.verifyFailed, locale));
      }
    } finally {
      if (mountedRef.current) {
        setFormVerifying(false);
      }
    }
  };

  const handleFormRefresh = async () => {
    if (!editingConnection) {
      return;
    }
    setFormRefreshing(true);
    setFormRefreshError(null);
    setFormRefreshNotice(null);
    try {
      const res = await refreshServerProviderModels(editingConnection.connectionId, apiOptions);
      if (!mountedRef.current) {
        return;
      }
      if (res.connection) {
        onConnectionUpdated(res.connection);
      }
      if (res.ok) {
        setFormRefreshNotice(
          res.models.length > 0
            ? messages.providers.refreshSuccess(res.models.length)
            : messages.providers.refreshEmpty,
        );
      } else {
        setFormRefreshError(
          localizeServerError(
            res.errorCode,
            res.message ?? messages.providers.refreshFailed,
            locale,
          ),
        );
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        setFormRefreshError(formatProviderApiError(err, messages.providers.refreshFailed, locale));
      }
    } finally {
      if (mountedRef.current) {
        setFormRefreshing(false);
      }
    }
  };

  return {
    formVerifying,
    formVerifyResult,
    formVerifyError,
    formRefreshing,
    formRefreshError,
    formRefreshNotice,
    resetChecks,
    handleFormVerify,
    handleFormRefresh,
  };
}
