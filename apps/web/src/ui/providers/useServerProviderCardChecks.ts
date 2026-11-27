import type { ProviderVerifyResponse, ServerProviderConnection } from '@monkeys-law/shared';
import { useState } from 'react';
import type { RefObject } from 'react';
import { localizeServerError, useI18n } from '../../i18n/index.js';
import { refreshServerProviderModels, verifyServerProvider } from '../../transport/providerApi.js';
import type { ProviderApiOptions } from '../../transport/providerApi.js';
import { formatProviderApiError } from './serverProviderHelpers.js';

export interface UseServerProviderCardChecksParams {
  readonly apiOptions: ProviderApiOptions;
  readonly mountedRef: RefObject<boolean>;
  readonly updateConnectionInList: (updated: ServerProviderConnection) => void;
  readonly onListError: (message: string | null) => void;
}

export function useServerProviderCardChecks({
  apiOptions,
  mountedRef,
  updateConnectionInList,
  onListError,
}: UseServerProviderCardChecksParams) {
  const { locale, messages } = useI18n();

  const [cardVerifyResults, setCardVerifyResults] = useState<
    Readonly<Record<string, ProviderVerifyResponse>>
  >({});
  const [cardVerifyErrors, setCardVerifyErrors] = useState<Readonly<Record<string, string>>>({});
  const [verifyingCardId, setVerifyingCardId] = useState<string | null>(null);
  const [refreshingCardId, setRefreshingCardId] = useState<string | null>(null);

  const handleCardVerify = async (conn: ServerProviderConnection) => {
    setVerifyingCardId(conn.connectionId);
    setCardVerifyErrors((prev) => {
      const next = { ...prev };
      delete next[conn.connectionId];
      return next;
    });
    try {
      const res = await verifyServerProvider(conn.connectionId, {}, apiOptions);
      if (!mountedRef.current) {
        return;
      }
      setCardVerifyResults((prev) => ({ ...prev, [conn.connectionId]: res }));
      if (res.connection) {
        updateConnectionInList(res.connection);
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        setCardVerifyErrors((prev) => ({
          ...prev,
          [conn.connectionId]: formatProviderApiError(err, messages.providers.verifyFailed, locale),
        }));
      }
    } finally {
      if (mountedRef.current) {
        setVerifyingCardId(null);
      }
    }
  };

  const handleCardRefresh = async (conn: ServerProviderConnection) => {
    setRefreshingCardId(conn.connectionId);
    onListError(null);
    try {
      const res = await refreshServerProviderModels(conn.connectionId, apiOptions);
      if (!mountedRef.current) {
        return;
      }
      if (res.connection) {
        updateConnectionInList(res.connection);
      }
      if (!res.ok) {
        onListError(
          localizeServerError(
            res.errorCode,
            res.message ?? messages.providers.refreshFailed,
            locale,
          ),
        );
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        onListError(formatProviderApiError(err, messages.providers.refreshFailed, locale));
      }
    } finally {
      if (mountedRef.current) {
        setRefreshingCardId(null);
      }
    }
  };

  return {
    cardVerifyResults,
    cardVerifyErrors,
    verifyingCardId,
    refreshingCardId,
    handleCardVerify,
    handleCardRefresh,
  };
}
