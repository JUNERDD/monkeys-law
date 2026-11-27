import { PROVIDER_SERVICES } from '@monkeys-law/shared';
import type {
  ProviderAccessResponse,
  ProviderServiceCatalogEntry,
  ServerProviderConnection,
} from '@monkeys-law/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import { fetchProviderCatalog } from '../transport/providerApi.js';
import { ArenaIcon } from './icons.js';
import { ModalFrame } from './primitives.js';
import { ProviderCatalogPicker } from './providers/ProviderCatalogPicker.js';
import { ServerProviderFormView } from './providers/ServerProviderFormView.js';
import { ServerProviderListView } from './providers/ServerProviderListView.js';
import { ServerProviderUnlockGate } from './providers/ServerProviderUnlockGate.js';
import type { ServerProviderModalView } from './providers/serverProviderHelpers.js';
import { useServerProviderForm } from './providers/useServerProviderForm.js';
import { useServerProviderList } from './providers/useServerProviderList.js';

export interface ServerProvidersModalProps {
  readonly access: ProviderAccessResponse;
  /** RAM-only admin token held in React state; NEVER persisted to storage or cookies. */
  readonly adminToken: string;
  readonly onAdminTokenChange: (token: string) => void;
  readonly onAccessChange: (nextAccess: ProviderAccessResponse) => void;
  readonly onClose: () => void;
  readonly onDefaultChanged?: () => void;
}

export function ServerProvidersModal({
  access,
  adminToken,
  onAdminTokenChange,
  onAccessChange,
  onClose,
  onDefaultChanged,
}: ServerProvidersModalProps): JSX.Element {
  const { locale, messages } = useI18n();

  const [view, setView] = useState<ServerProviderModalView>('list');
  const [catalog, setCatalog] = useState<readonly ProviderServiceCatalogEntry[]>(PROVIDER_SERVICES);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const apiOptions = useMemo(
    () => ({ adminToken: adminToken.trim().length > 0 ? adminToken : null }),
    [adminToken],
  );

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchProviderCatalog()
      .then((services) => {
        if (active && services.length > 0) {
          setCatalog(services);
        }
      })
      .catch(() => {
        // Keep built-in PROVIDER_SERVICES fallback silently
      });
    return () => {
      active = false;
    };
  }, []);

  const list = useServerProviderList({
    access,
    view,
    apiOptions,
    mountedRef,
    onAdminTokenChange,
    onAccessChange,
    onUnlockError: setUnlockError,
    ...(onDefaultChanged ? { onDefaultChanged } : {}),
  });

  const { loadList } = list;
  const reloadListSilent = useCallback(() => loadList({ silent: true }), [loadList]);

  const form = useServerProviderForm({
    apiOptions,
    mountedRef,
    setView,
    clearReconnectDraft: list.clearReconnectDraft,
    updateConnectionInList: list.updateConnectionInList,
    reloadListSilent,
    ...(onDefaultChanged ? { onDefaultChanged } : {}),
  });

  const handleClose = () => {
    form.clearApiKeyDraft();
    list.clearReconnectDraft();
    onClose();
  };

  const handleLockSession = () => {
    onAdminTokenChange('');
    onAccessChange({ ...access, canManage: false });
    list.resetListState();
    setView('list');
    form.clearApiKeyDraft();
  };

  const handleStartReconnect = (conn: ServerProviderConnection) => {
    if (conn.authType === 'none') {
      void list.handleReconnect(conn, '');
      return;
    }
    list.setReconnectKey('');
    list.setReconnectingId((prev) => (prev === conn.connectionId ? null : conn.connectionId));
  };

  const modalTitle =
    !access.canManage && access.requiresToken
      ? messages.providers.unlockTitle
      : view === 'catalog'
        ? messages.providers.catalogTitle
        : view === 'form'
          ? form.isEditMode
            ? messages.providers.editTitle
            : messages.providers.createTitle
          : messages.providers.modalTitle;

  const modalSubtitle =
    !access.canManage && access.requiresToken
      ? messages.providers.unlockSubtitle
      : view === 'catalog'
        ? messages.providers.catalogSubtitle
        : view === 'form' && form.selectedService
          ? form.selectedService.name[locale]
          : messages.providers.modalSubtitle;

  return (
    <ModalFrame
      zIndex="top"
      onClose={handleClose}
      maxWidth="2xl"
      titleId="server-providers-modal-title"
      title={modalTitle}
      subtitle={modalSubtitle}
      headerRight={
        <div className="flex items-center gap-2">
          {access.canManage && access.requiresToken && (
            <button
              type="button"
              onClick={handleLockSession}
              className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-1.5 font-semibold text-[var(--ink-muted)] transition-[border-color,color] duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <ArenaIcon name="lock" size={14} />
              <span>{messages.providers.lockSession}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-1.5 font-semibold text-[var(--ink-muted)] transition-[border-color,color] duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <ArenaIcon name="close" size={15} />
            <span>{messages.common.close}</span>
          </button>
        </div>
      }
    >
      {!access.canManage ? (
        <ServerProviderUnlockGate
          requiresToken={access.requiresToken}
          externalError={unlockError}
          mountedRef={mountedRef}
          onClearExternalError={() => setUnlockError(null)}
          onUnlocked={(token, nextAccess) => {
            onAdminTokenChange(token);
            onAccessChange(nextAccess);
          }}
        />
      ) : view === 'catalog' ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setView('list')}
            className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-1 font-semibold text-[var(--ink-muted)] transition-[border-color,color] duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <ArenaIcon name="arrowLeft" size={14} />
            <span>{messages.providers.backToList}</span>
          </button>

          <ProviderCatalogPicker services={catalog} onSelectService={form.openCreateFromService} />
        </div>
      ) : view === 'form' ? (
        <ServerProviderFormView
          form={form}
          onBack={() => {
            form.clearApiKeyDraft();
            setView(form.isEditMode ? 'list' : 'catalog');
          }}
          onCancel={() => {
            form.clearApiKeyDraft();
            setView('list');
          }}
        />
      ) : (
        <ServerProviderListView
          listData={list.listData}
          loadingList={list.loadingList}
          listError={list.listError}
          listConflict={list.listConflict}
          busyCardId={list.busyCardId}
          confirmDeleteId={list.confirmDeleteId}
          reconnectingId={list.reconnectingId}
          reconnectKey={list.reconnectKey}
          cardVerifyResults={list.cardVerifyResults}
          cardVerifyErrors={list.cardVerifyErrors}
          verifyingCardId={list.verifyingCardId}
          refreshingCardId={list.refreshingCardId}
          probedIssues={list.probedIssues}
          onReload={(options) => void list.loadList(options)}
          onOpenCatalog={() => {
            list.clearReconnectDraft();
            setView('catalog');
          }}
          onEditConnection={form.openEditConnection}
          onClearDefault={() => void list.handleClearDefault()}
          onSetDefault={(conn) => void list.handleSetDefault(conn)}
          onVerify={(conn) => void list.handleCardVerify(conn)}
          onRefresh={(conn) => void list.handleCardRefresh(conn)}
          onDisconnect={(conn) => void list.handleDisconnect(conn)}
          onStartReconnect={handleStartReconnect}
          onSubmitReconnect={(conn) => void list.handleReconnect(conn)}
          onCancelReconnect={list.clearReconnectDraft}
          onReconnectKeyChange={list.setReconnectKey}
          onRequestDelete={list.setConfirmDeleteId}
          onConfirmDelete={(conn) => void list.handleDelete(conn)}
          onCancelDelete={() => list.setConfirmDeleteId(null)}
        />
      )}
    </ModalFrame>
  );
}
