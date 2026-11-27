import type {
  ProviderAccessResponse,
  ProviderListResponse,
  ServerProviderConnection,
} from '@monkeys-law/shared';
import { useCallback, useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ApiClientError } from '../../transport/GameTransport.js';
import {
  clearDefaultServerProvider,
  connectServerProvider,
  deleteServerProvider,
  disconnectServerProvider,
  listServerProviders,
  setDefaultServerProvider,
} from '../../transport/providerApi.js';
import type { ProviderApiOptions } from '../../transport/providerApi.js';
import {
  applyDefaultConnectionInList,
  formatProviderApiError,
  isConflictError,
  removeConnectionFromList,
  upsertConnectionInList,
  validateApiKeyForProtocol,
} from './serverProviderHelpers.js';
import type { ServerProviderModalView } from './serverProviderHelpers.js';
import { useCredentialStatusProbes } from './useCredentialStatusProbes.js';
import { useServerProviderCardChecks } from './useServerProviderCardChecks.js';

export interface UseServerProviderListParams {
  readonly access: ProviderAccessResponse;
  readonly view: ServerProviderModalView;
  readonly apiOptions: ProviderApiOptions;
  readonly mountedRef: RefObject<boolean>;
  readonly onAdminTokenChange: (token: string) => void;
  readonly onAccessChange: (nextAccess: ProviderAccessResponse) => void;
  readonly onUnlockError: (message: string | null) => void;
  readonly onDefaultChanged?: () => void;
}

export function useServerProviderList({
  access,
  view,
  apiOptions,
  mountedRef,
  onAdminTokenChange,
  onAccessChange,
  onUnlockError,
  onDefaultChanged,
}: UseServerProviderListParams) {
  const { locale, messages } = useI18n();

  const [listData, setListData] = useState<ProviderListResponse | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [listConflict, setListConflict] = useState(false);

  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reconnectingId, setReconnectingId] = useState<string | null>(null);
  const [reconnectKey, setReconnectKey] = useState('');

  const { probedIssues, resetProbes } = useCredentialStatusProbes({
    canManage: access.canManage,
    view,
    listData,
    apiOptions,
    mountedRef,
  });

  const clearReconnectDraft = useCallback(() => {
    setReconnectKey('');
    setReconnectingId(null);
  }, []);

  useEffect(() => {
    return () => {
      setReconnectKey('');
      setReconnectingId(null);
    };
  }, []);

  const formatErr = useCallback(
    (err: unknown, fallback: string) => formatProviderApiError(err, fallback, locale),
    [locale],
  );

  const loadList = useCallback(
    async (options?: { readonly resetStatusProbes?: boolean; readonly silent?: boolean }) => {
      if (!access.canManage) {
        return;
      }
      if (options?.resetStatusProbes) {
        resetProbes();
      }
      if (!options?.silent) {
        setLoadingList(true);
        setListError(null);
        setListConflict(false);
      }
      try {
        const data = await listServerProviders(apiOptions);
        if (mountedRef.current) {
          setListData(data);
        }
      } catch (err: unknown) {
        if (!mountedRef.current) {
          return;
        }
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          if (access.requiresToken) {
            onAdminTokenChange('');
            onAccessChange({ ...access, canManage: false });
            onUnlockError(formatErr(err, messages.providers.invalidAdminToken));
            return;
          }
        }
        if (!options?.silent) {
          setListError(formatErr(err, messages.providers.loadFailed));
        }
      } finally {
        if (mountedRef.current && !options?.silent) {
          setLoadingList(false);
        }
      }
    },
    [
      access,
      apiOptions,
      formatErr,
      messages.providers.invalidAdminToken,
      messages.providers.loadFailed,
      mountedRef,
      onAccessChange,
      onAdminTokenChange,
      onUnlockError,
      resetProbes,
    ],
  );

  useEffect(() => {
    if (!access.canManage) {
      return;
    }
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        void loadList();
      }
    });
    return () => {
      active = false;
    };
  }, [access.canManage, loadList]);

  const resetListState = useCallback(() => {
    setListData(null);
    resetProbes();
    clearReconnectDraft();
  }, [clearReconnectDraft, resetProbes]);

  const updateConnectionInList = useCallback((updated: ServerProviderConnection) => {
    setListData((prev) => upsertConnectionInList(prev, updated));
  }, []);

  const cardChecks = useServerProviderCardChecks({
    apiOptions,
    mountedRef,
    updateConnectionInList,
    onListError: setListError,
  });

  const runCardMutation = async (
    busyKey: string,
    action: () => Promise<void>,
    trackConflict = true,
  ) => {
    setListError(null);
    if (trackConflict) {
      setListConflict(false);
    }
    setBusyCardId(busyKey);
    try {
      await action();
    } catch (err: unknown) {
      if (!mountedRef.current) {
        return;
      }
      if (trackConflict && isConflictError(err)) {
        setListConflict(true);
      }
      setListError(formatErr(err, messages.providers.actionFailed));
    } finally {
      if (mountedRef.current) {
        setBusyCardId(null);
      }
    }
  };

  const handleSetDefault = (conn: ServerProviderConnection) =>
    runCardMutation(conn.connectionId, async () => {
      const res = await setDefaultServerProvider(
        conn.connectionId,
        { expectedRevision: conn.revision },
        apiOptions,
      );
      if (!mountedRef.current) {
        return;
      }
      setListData((prev) =>
        applyDefaultConnectionInList(prev, res.defaultConnectionId, res.connection),
      );
      await loadList({ silent: true });
      onDefaultChanged?.();
    });

  const handleClearDefault = () =>
    runCardMutation(
      '__clear_default__',
      async () => {
        await clearDefaultServerProvider(apiOptions);
        if (!mountedRef.current) {
          return;
        }
        setListData((prev) => (prev ? { ...prev, defaultConnectionId: null } : prev));
        await loadList({ silent: true });
        onDefaultChanged?.();
      },
      false,
    );

  const handleDisconnect = (conn: ServerProviderConnection) =>
    runCardMutation(conn.connectionId, async () => {
      const updated = await disconnectServerProvider(
        conn.connectionId,
        { expectedRevision: conn.revision },
        apiOptions,
      );
      if (!mountedRef.current) {
        return;
      }
      updateConnectionInList(updated);
      await loadList({ silent: true });
      onDefaultChanged?.();
    });

  const handleReconnect = async (conn: ServerProviderConnection, keyOverride?: string) => {
    setListError(null);
    setListConflict(false);
    const trimmedKey = (keyOverride ?? reconnectKey).trim();
    if (conn.authType === 'api_key') {
      const keyError = validateApiKeyForProtocol(trimmedKey, conn.protocol, messages);
      if (keyError) {
        setListError(keyError);
        return;
      }
    }
    setReconnectKey('');
    await runCardMutation(conn.connectionId, async () => {
      await connectServerProvider(
        conn.connectionId,
        {
          expectedRevision: conn.revision,
          ...(conn.authType === 'api_key' ? { apiKey: trimmedKey } : {}),
        },
        apiOptions,
      );
      if (!mountedRef.current) {
        return;
      }
      setReconnectingId(null);
      await loadList({ silent: true });
      onDefaultChanged?.();
    });
  };

  const handleDelete = (conn: ServerProviderConnection) =>
    runCardMutation(conn.connectionId, async () => {
      const res = await deleteServerProvider(conn.connectionId, conn.revision, apiOptions);
      if (!mountedRef.current) {
        return;
      }
      setListData((prev) =>
        removeConnectionFromList(prev, conn.connectionId, res.defaultConnectionId),
      );
      setConfirmDeleteId(null);
      await loadList({ silent: true });
      onDefaultChanged?.();
    });

  return {
    listData,
    loadingList,
    listError,
    listConflict,
    busyCardId,
    confirmDeleteId,
    setConfirmDeleteId,
    reconnectingId,
    setReconnectingId,
    reconnectKey,
    setReconnectKey,
    probedIssues,
    ...cardChecks,
    loadList,
    updateConnectionInList,
    clearReconnectDraft,
    resetListState,
    handleSetDefault,
    handleClearDefault,
    handleDisconnect,
    handleReconnect,
    handleDelete,
  };
}
