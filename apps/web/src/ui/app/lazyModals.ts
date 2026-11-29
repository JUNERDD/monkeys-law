import type { EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import { useEffect } from 'react';
import type { ConnectionState } from '../../transport/GameTransport.js';
import { lazyNamedModal } from '../shared/LazyModalErrorBoundary.js';

const loadArenaModalsAndHud = () =>
  import('./ArenaModalsAndHud.js').then((m) => m.ArenaModalsAndHud);

export const LazyArenaModalsAndHud = lazyNamedModal(loadArenaModalsAndHud);

export function usePreloadArenaHud(connectionState: ConnectionState): void {
  useEffect(() => {
    if (connectionState === 'idle' || connectionState === 'disconnected') return;
    void loadArenaModalsAndHud().catch(() => {
      // The room's lazy boundary handles a failed preload and offers a retry.
    });
  }, [connectionState]);
}

export function detectLiveBossFlags(players: readonly PackedPlayer[] | undefined): {
  readonly hasBossBar: boolean;
  readonly activeChapterBoss: boolean;
  readonly activeBossKind: EnemyArchetypeId | null;
} {
  if (!players) return { hasBossBar: false, activeChapterBoss: false, activeBossKind: null };
  let hasBossBar = false;
  let activeBossKind: EnemyArchetypeId | null = null;
  for (const p of players) {
    if (p.lifecycle === 'ELIMINATED' || (p.hp !== undefined && p.hp <= 0)) continue;
    if (p.role === 'boss') {
      return { hasBossBar: true, activeChapterBoss: true, activeBossKind: p.enemyKind ?? null };
    }
    if (p.role === 'miniboss') {
      hasBossBar = true;
      activeBossKind ??= p.enemyKind ?? null;
    }
  }
  return { hasBossBar, activeChapterBoss: false, activeBossKind };
}

export const LazyServerProvidersModal = lazyNamedModal(() =>
  import('../ServerProvidersModal.js').then((m) => m.ServerProvidersModal),
);

export const LazyCampaignCodexModal = lazyNamedModal(() =>
  import('../CampaignCodexModal.js').then((m) => m.CampaignCodexModal),
);

export const LazyHostByokModal = lazyNamedModal(() =>
  import('../HostByokModal.js').then((m) => m.HostByokModal),
);

export const LazyDeckPreviewModal = lazyNamedModal(() =>
  import('../DeckPreviewModal.js').then((m) => m.DeckPreviewModal),
);

export const LazyMatchAwardsModal = lazyNamedModal(() =>
  import('../MatchAwardsModal.js').then((m) => m.MatchAwardsModal),
);

export const LazyWishModal = lazyNamedModal(() =>
  import('../WishModal.js').then((m) => m.WishModal),
);

export const LazyWorldMapOverlay = lazyNamedModal(() =>
  import('../worldMap/WorldMapOverlay.js').then((m) => m.WorldMapOverlay),
);

export const LazyTownHubOverlay = lazyNamedModal(() =>
  import('../town/TownHubOverlay.js').then((m) => m.TownHubOverlay),
);

export const LazyStoryBriefingModal = lazyNamedModal(() =>
  import('../StoryBriefingModal.js').then((m) => m.StoryBriefingModal),
);

export const LazyCrossroadsBargainModal = lazyNamedModal(() =>
  import('../worldMap/CrossroadsBargainModal.js').then((m) => m.CrossroadsBargainModal),
);
