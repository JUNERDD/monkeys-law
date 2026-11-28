import type {
  CampaignRelicId,
  HostByokRefreshRequest,
  HostByokVerifyRequest,
  HostLlmConfigRequest,
  LlmStatusSummary,
  ProviderAccessResponse,
  ProviderRefreshResponse,
  ProviderVerifyResponse,
} from '@monkeys-law/shared';
import { memo, useCallback } from 'react';
import type { JSX } from 'react';
import type { GameTransport } from '../../transport/GameTransport.js';
import { LazyModalErrorBoundary } from '../shared/LazyModalErrorBoundary.js';
import type { LocalCampaignProgress } from './campaignProgressStorage.js';
import {
  LazyCampaignCodexModal,
  LazyDeckPreviewModal,
  LazyHostByokModal,
  LazyServerProvidersModal,
} from './lazyModals.js';

export interface ArenaOverlayModalsProps {
  readonly transport: GameTransport;
  readonly hasRoom: boolean;
  readonly llmStatus: LlmStatusSummary | null | undefined;
  readonly activeRelicIds: readonly CampaignRelicId[];
  readonly isHost: boolean;
  readonly campaignProgress: LocalCampaignProgress;
  readonly onReplaceCampaignProgress?: (next: LocalCampaignProgress) => boolean;
  readonly sketchBrawlMatches?: number;
  readonly byokOpen: boolean;
  readonly codexOpen: boolean;
  readonly serverProvidersOpen: boolean;
  readonly previewDeckId: string | null;
  readonly providerAccess: ProviderAccessResponse | null;
  readonly providerAdminToken: string;
  readonly onSetByokOpen: (open: boolean) => void;
  readonly onSetCodexOpen: (open: boolean) => void;
  readonly onSetServerProvidersOpen: (open: boolean) => void;
  readonly onSetProviderAdminToken: (token: string) => void;
  readonly onSetProviderAccess: (access: ProviderAccessResponse) => void;
  readonly onSetPreviewDeckId: (deckId: string | null) => void;
  readonly onByokSubmit: (payload: HostLlmConfigRequest) => Promise<void>;
  readonly onByokRevoke: () => Promise<void>;
  readonly onByokVerify: (payload: HostByokVerifyRequest) => Promise<ProviderVerifyResponse>;
  readonly onByokRefresh: (payload: HostByokRefreshRequest) => Promise<ProviderRefreshResponse>;
  readonly onLaunchDeck: (
    deckId: string,
    pureDeckReplay: boolean,
    soloMode: boolean,
  ) => Promise<void>;
}

function ArenaOverlayModalsInner({
  transport,
  hasRoom,
  llmStatus,
  activeRelicIds,
  isHost,
  campaignProgress,
  onReplaceCampaignProgress,
  sketchBrawlMatches = 0,
  byokOpen,
  codexOpen,
  serverProvidersOpen,
  previewDeckId,
  providerAccess,
  providerAdminToken,
  onSetByokOpen,
  onSetCodexOpen,
  onSetServerProvidersOpen,
  onSetProviderAdminToken,
  onSetProviderAccess,
  onSetPreviewDeckId,
  onByokSubmit,
  onByokRevoke,
  onByokVerify,
  onByokRefresh,
  onLaunchDeck,
}: ArenaOverlayModalsProps): JSX.Element {
  const handleCloseCodex = useCallback(() => onSetCodexOpen(false), [onSetCodexOpen]);
  const handleCloseByok = useCallback(() => onSetByokOpen(false), [onSetByokOpen]);
  const handleCloseServerProviders = useCallback(
    () => onSetServerProvidersOpen(false),
    [onSetServerProvidersOpen],
  );
  const handleFetchDeckPreview = useCallback(
    (id: string) => transport.fetchDeckPreview(id),
    [transport],
  );
  const handleSoloPlayDeck = useCallback(
    (id: string, pure: boolean) => onLaunchDeck(id, pure, true),
    [onLaunchDeck],
  );
  const handleHostRoomWithDeck = useCallback(
    (id: string, pure: boolean) => onLaunchDeck(id, pure, false),
    [onLaunchDeck],
  );
  const handleDismissDeckPreview = useCallback(() => {
    onSetPreviewDeckId(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('deck');
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }, [onSetPreviewDeckId]);

  return (
    <>
      {codexOpen && (
        <LazyModalErrorBoundary zIndex="top" onClose={handleCloseCodex}>
          <LazyCampaignCodexModal
            {...(!hasRoom && onReplaceCampaignProgress
              ? {
                  onReplaceCampaignProgress,
                  partyGold: campaignProgress.partyGold ?? 0,
                }
              : {})}
            completedChapters={campaignProgress.completedChapters}
            completedSideQuests={campaignProgress.completedSideQuests}
            discoveredSecrets={campaignProgress.discoveredSecrets}
            activeRelicIds={activeRelicIds}
            {...(campaignProgress.epochState ? { epochState: campaignProgress.epochState } : {})}
            sketchBrawlMatches={sketchBrawlMatches}
            onClose={handleCloseCodex}
          />
        </LazyModalErrorBoundary>
      )}

      {hasRoom && isHost && byokOpen && llmStatus && (
        <LazyModalErrorBoundary zIndex="top" onClose={handleCloseByok}>
          <LazyHostByokModal
            llmStatus={llmStatus}
            onSubmit={onByokSubmit}
            onRevoke={onByokRevoke}
            onVerify={onByokVerify}
            onRefresh={onByokRefresh}
            onClose={handleCloseByok}
          />
        </LazyModalErrorBoundary>
      )}

      {serverProvidersOpen && providerAccess && (
        <LazyModalErrorBoundary zIndex="top" onClose={handleCloseServerProviders}>
          <LazyServerProvidersModal
            access={providerAccess}
            adminToken={providerAdminToken}
            onAdminTokenChange={onSetProviderAdminToken}
            onAccessChange={onSetProviderAccess}
            onClose={handleCloseServerProviders}
          />
        </LazyModalErrorBoundary>
      )}

      {previewDeckId !== null && (
        <LazyModalErrorBoundary
          zIndex="top"
          resetKey={previewDeckId}
          onClose={handleDismissDeckPreview}
        >
          <LazyDeckPreviewModal
            key={previewDeckId}
            deckId={previewDeckId}
            fetchDeckPreview={handleFetchDeckPreview}
            onSoloPlayDeck={handleSoloPlayDeck}
            onHostRoomWithDeck={handleHostRoomWithDeck}
            onDismiss={handleDismissDeckPreview}
          />
        </LazyModalErrorBoundary>
      )}
    </>
  );
}

export const ArenaOverlayModals = memo(ArenaOverlayModalsInner);
