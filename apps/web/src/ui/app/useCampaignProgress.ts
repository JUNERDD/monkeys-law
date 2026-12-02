import type { GamePhase, PackedPveState } from '@monkeys-law/shared';
import { useCallback, useEffect, useState } from 'react';
import {
  SKETCH_BRAWL_MATCHES_STORAGE_KEY,
  incrementSketchBrawlMatchCount,
  loadOrCreateEpochProfileId,
  loadSketchBrawlMatchCount,
  saveSketchBrawlMatchCount,
} from '../../storage.js';
import type { GameTransport } from '../../transport/GameTransport.js';
import {
  CAMPAIGN_PROGRESS_STORAGE_KEY,
  extractIncomingFromPveState,
  loadLocalCampaignProgress,
  mergeAndPersistCampaignProgress,
  mergeCampaignProgress,
  parseCampaignProgressJson,
  saveLocalCampaignProgress,
} from './campaignProgressStorage.js';
import type { IncomingCampaignProgress, LocalCampaignProgress } from './campaignProgressStorage.js';
import {
  buildV4SyncCampaignProgressMessage,
  parseConservedEpochState,
  withSketchBrawlVesperUnlock,
} from './epochProgressMerge.js';
import { shouldSyncCampaignProgressInPhase } from './pveSessionHelpers.js';

export interface UseCampaignProgressResult {
  readonly campaignProgress: LocalCampaignProgress;
  readonly sketchBrawlMatches: number;
  readonly replaceCampaignProgress: (next: LocalCampaignProgress) => boolean;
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
    readonly isLocalSolo?: GameTransport['isLocalSolo'];
  },
  isInRoom: boolean,
  isHost: boolean,
  activePhase: GamePhase,
  isLocalSpectator = false,
): UseCampaignProgressResult {
  const [campaignProgress, setCampaignProgress] = useState<LocalCampaignProgress>(() =>
    loadLocalCampaignProgress(),
  );
  const [sketchBrawlMatches, setSketchBrawlMatches] = useState<number>(() =>
    loadSketchBrawlMatchCount(),
  );
  const [epochProfileId] = useState<string>(() => loadOrCreateEpochProfileId());

  const replaceCampaignProgress = useCallback(
    (next: LocalCampaignProgress) => {
      if (isInRoom || !saveLocalCampaignProgress(next)) return false;
      setCampaignProgress(next);
      return true;
    },
    [isInRoom],
  );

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
    const isSolo = typeof transport.isLocalSolo === 'function' && transport.isLocalSolo();
    if (
      !isInRoom ||
      !isHost ||
      isLocalSpectator ||
      isSolo ||
      !epochProfileId ||
      typeof fetch !== 'function'
    ) {
      return undefined;
    }
    const controller = new AbortController();
    void fetch(`/api/epoch/${encodeURIComponent(epochProfileId)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: unknown) => {
        if (!body || typeof body !== 'object') return;
        const record = body as {
          readonly epochState?: unknown;
          readonly sketchBrawlMatches?: unknown;
        };
        const remoteEpoch = parseConservedEpochState(record.epochState);
        const remoteSketch =
          typeof record.sketchBrawlMatches === 'number' &&
          Number.isFinite(record.sketchBrawlMatches)
            ? Math.max(0, Math.min(9999, Math.floor(record.sketchBrawlMatches)))
            : 0;
        if (remoteSketch > 0) {
          setSketchBrawlMatches((prev) => {
            const next = Math.max(prev, remoteSketch);
            if (next !== prev) saveSketchBrawlMatchCount(next);
            return next;
          });
        }
        if (remoteEpoch) {
          setCampaignProgress((prev) => {
            const merged = mergeAndPersistCampaignProgress(prev, {
              completedChapters: [],
              completedSideQuests: [],
              discoveredSecrets: [],
              schemaVersion: 4,
              epochState: remoteEpoch,
            });
            return merged.changed ? merged.progress : prev;
          });
        }
      })
      .catch(() => {
        // Best-effort profile hydration; local storage & live room sync remain authoritative.
      });
    return () => controller.abort();
  }, [isInRoom, isHost, isLocalSpectator, epochProfileId, transport]);

  useEffect(() => {
    if (isLocalSpectator) return;
    const merged = mergeCampaignProgress(campaignProgress, loadLocalCampaignProgress()).progress;
    const syncedEpoch = withSketchBrawlVesperUnlock(merged.epochState, sketchBrawlMatches);
    const withSketchUnlock: LocalCampaignProgress = syncedEpoch
      ? {
          ...merged,
          schemaVersion: 4,
          epochState: syncedEpoch,
        }
      : merged;
    if (
      !shouldSyncCampaignProgressInPhase(
        isInRoom,
        isHost,
        activePhase,
        withSketchUnlock,
        epochProfileId,
        isLocalSpectator,
      )
    ) {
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
    isLocalSpectator,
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
    replaceCampaignProgress,
    mergeServerPveProgress,
  };
}
