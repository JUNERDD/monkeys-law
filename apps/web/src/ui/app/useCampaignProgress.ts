import type { GamePhase, PackedPveState } from '@monkeys-law/shared';
import { useCallback, useEffect, useState } from 'react';
import {
  SKETCH_BRAWL_MATCHES_STORAGE_KEY,
  incrementSketchBrawlMatchCount,
  loadOrCreateEpochProfileId,
  loadSketchBrawlMatchCount,
} from '../../storage.js';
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
import {
  buildV4SyncCampaignProgressMessage,
  withSketchBrawlVesperUnlock,
} from './epochProgressMerge.js';
import { shouldSyncCampaignProgressInPhase } from './pveSessionHelpers.js';

export interface UseCampaignProgressResult {
  readonly campaignProgress: LocalCampaignProgress;
  readonly sketchBrawlMatches: number;
  readonly recordSketchBrawlMatchCompleted: () => void;
  readonly mergeServerPveProgress: (
    pveState: PackedPveState | undefined,
    localPlayerId?: string | null,
    phase?: GamePhase,
    clearActiveTownBuff?: boolean,
  ) => void;
}

export function useCampaignProgress(
  transport: Pick<GameTransport, 'syncCampaignProgress'> & {
    readonly send?: GameTransport['send'];
  },
  isInRoom: boolean,
  isHost: boolean,
  activePhase: GamePhase,
): UseCampaignProgressResult {
  const [campaignProgress, setCampaignProgress] = useState<LocalCampaignProgress>(() =>
    loadLocalCampaignProgress(),
  );
  const [sketchBrawlMatches, setSketchBrawlMatches] = useState<number>(() =>
    loadSketchBrawlMatchCount(),
  );
  const [epochProfileId] = useState<string>(() => loadOrCreateEpochProfileId());

  const recordSketchBrawlMatchCompleted = useCallback(() => {
    const nextCount = incrementSketchBrawlMatchCount();
    setSketchBrawlMatches(nextCount);
    setCampaignProgress((prev) => {
      const nextEpoch = withSketchBrawlVesperUnlock(prev.epochState, nextCount);
      if (!nextEpoch) return prev;
      const merged = mergeAndPersistCampaignProgress(prev, {
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        schemaVersion: 4,
        epochState: nextEpoch,
      });
      return merged.changed ? merged.progress : prev;
    });
  }, []);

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
      if (ev.key === SKETCH_BRAWL_MATCHES_STORAGE_KEY) {
        setSketchBrawlMatches(loadSketchBrawlMatchCount());
        return;
      }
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
    const syncedEpoch = withSketchBrawlVesperUnlock(merged.epochState, sketchBrawlMatches);
    const withSketchUnlock: LocalCampaignProgress = syncedEpoch
      ? {
          ...merged,
          schemaVersion: 4,
          epochState: syncedEpoch,
        }
      : merged;
    if (!shouldSyncCampaignProgressInPhase(isInRoom, isHost, activePhase, withSketchUnlock)) {
      return;
    }
    if (isHost) {
      if (typeof transport.send === 'function') {
        transport.send(
          buildV4SyncCampaignProgressMessage(withSketchUnlock, sketchBrawlMatches, epochProfileId),
        );
      } else {
        transport.syncCampaignProgress({
          completedChapters: withSketchUnlock.completedChapters,
          completedSideQuests: withSketchUnlock.completedSideQuests,
          discoveredSecrets: withSketchUnlock.discoveredSecrets,
          ...(withSketchUnlock.partyGold !== undefined
            ? { partyGold: withSketchUnlock.partyGold }
            : {}),
          ...(withSketchUnlock.heroProgress ? { heroProgress: withSketchUnlock.heroProgress } : {}),
        });
      }
    } else if (withSketchUnlock.heroProgress) {
      transport.syncCampaignProgress({
        schemaVersion: withSketchUnlock.schemaVersion === 3 ? 3 : 2,
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        heroProgress: withSketchUnlock.heroProgress,
      });
    }
  }, [
    isInRoom,
    isHost,
    activePhase,
    campaignProgress,
    sketchBrawlMatches,
    epochProfileId,
    transport,
  ]);

  return {
    campaignProgress,
    sketchBrawlMatches,
    recordSketchBrawlMatchCompleted,
    mergeServerPveProgress,
  };
}
