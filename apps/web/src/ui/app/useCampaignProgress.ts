import type { GamePhase, PackedPveState } from '@monkeys-law/shared';
import { useCallback, useEffect, useState } from 'react';
import type { GameTransport } from '../../transport/GameTransport.js';
import {
  CAMPAIGN_PROGRESS_STORAGE_KEY,
  extractIncomingFromPveState,
  loadLocalCampaignProgress,
  mergeAndPersistCampaignProgress,
  mergeCampaignProgress,
  parseCampaignProgressJson,
} from './campaignProgressStorage.js';
import type { IncomingCampaignProgress, LocalCampaignProgress } from './campaignProgressStorage.js';
import { shouldSyncCampaignProgressInPhase } from './pveSessionHelpers.js';

export interface UseCampaignProgressResult {
  readonly campaignProgress: LocalCampaignProgress;
  readonly mergeServerPveProgress: (
    pveState: PackedPveState | undefined,
    localPlayerId?: string | null,
    phase?: GamePhase,
    clearActiveTownBuff?: boolean,
  ) => void;
}

export function useCampaignProgress(
  transport: Pick<GameTransport, 'syncCampaignProgress'>,
  isInRoom: boolean,
  isHost: boolean,
  activePhase: GamePhase,
): UseCampaignProgressResult {
  const [campaignProgress, setCampaignProgress] = useState<LocalCampaignProgress>(() =>
    loadLocalCampaignProgress(),
  );

  const mergeServerPveProgress = useCallback(
    (
      pveState: PackedPveState | undefined,
      localPlayerId?: string | null,
      phase?: GamePhase,
      clearActiveTownBuff = false,
    ) => {
      if (!pveState && !clearActiveTownBuff) return;
      const incoming: IncomingCampaignProgress = pveState
        ? {
            ...extractIncomingFromPveState(pveState, localPlayerId, phase),
            ...(clearActiveTownBuff && pveState.activeTownBuff === undefined
              ? { activeTownBuff: null, authoritativeTownBuffClear: true }
              : {}),
          }
        : {
            completedChapters: [],
            completedSideQuests: [],
            discoveredSecrets: [],
            activeTownBuff: null,
            authoritativeTownBuffClear: true,
          };
      setCampaignProgress((prev) => {
        const merged = mergeAndPersistCampaignProgress(prev, incoming);
        return merged.changed ? merged.progress : prev;
      });
    },
    [],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key !== null && ev.key !== CAMPAIGN_PROGRESS_STORAGE_KEY) {
        return;
      }
      const fromEvent = parseCampaignProgressJson(ev.newValue);
      const fromStorage = loadLocalCampaignProgress();
      const incoming = mergeCampaignProgress(fromStorage, fromEvent).progress;
      setCampaignProgress((prev) => {
        const merged = mergeCampaignProgress(prev, incoming);
        return merged.changed ? merged.progress : prev;
      });
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    const merged = mergeCampaignProgress(campaignProgress, loadLocalCampaignProgress()).progress;
    if (!shouldSyncCampaignProgressInPhase(isInRoom, isHost, activePhase, merged)) {
      return;
    }
    if (isHost) {
      transport.syncCampaignProgress(merged);
    } else if (merged.heroProgress) {
      transport.syncCampaignProgress({
        schemaVersion: merged.schemaVersion === 3 ? 3 : 2,
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        heroProgress: merged.heroProgress,
      });
    }
  }, [isInRoom, isHost, activePhase, campaignProgress, transport]);

  return { campaignProgress, mergeServerPveProgress };
}
