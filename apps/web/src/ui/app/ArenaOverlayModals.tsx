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
import { CampaignCodexModal } from '../CampaignCodexModal.js';
import { DeckPreviewModal } from '../DeckPreviewModal.js';
import { HostByokModal } from '../HostByokModal.js';
import { ServerProvidersModal } from '../ServerProvidersModal.js';
import type { LocalCampaignProgress } from './campaignProgressStorage.js';

export interface ArenaOverlayModalsProps {
  readonly transport: GameTransport;
  readonly hasRoom: boolean;
  readonly llmStatus: LlmStatusSummary | null | undefined;
  readonly activeRelicIds: readonly CampaignRelicId[];
  readonly isHost: boolean;
  readonly campaignProgress: LocalCampaignProgress;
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
        <CampaignCodexModal
          completedChapters={campaignProgress.completedChapters}
          completedSideQuests={campaignProgress.completedSideQuests}
          discoveredSecrets={campaignProgress.discoveredSecrets}
          activeRelicIds={activeRelicIds}
          onClose={handleCloseCodex}
        />
      )}

      {hasRoom && isHost && byokOpen && llmStatus && (
        <HostByokModal
          llmStatus={llmStatus}
          onSubmit={onByokSubmit}
          onRevoke={onByokRevoke}
          onVerify={onByokVerify}
          onRefresh={onByokRefresh}
          onClose={handleCloseByok}
        />
      )}

      {serverProvidersOpen && providerAccess && (
        <ServerProvidersModal
          access={providerAccess}
          adminToken={providerAdminToken}
          onAdminTokenChange={onSetProviderAdminToken}
          onAccessChange={onSetProviderAccess}
          onClose={handleCloseServerProviders}
        />
      )}

      {previewDeckId !== null && (
        <DeckPreviewModal
          key={previewDeckId}
          deckId={previewDeckId}
          fetchDeckPreview={handleFetchDeckPreview}
          onSoloPlayDeck={handleSoloPlayDeck}
          onHostRoomWithDeck={handleHostRoomWithDeck}
          onDismiss={handleDismissDeckPreview}
        />
      )}
    </>
  );
}

export const ArenaOverlayModals = memo(ArenaOverlayModalsInner);
