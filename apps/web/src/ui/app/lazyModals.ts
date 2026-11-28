import { lazyNamedModal } from '../shared/LazyModalErrorBoundary.js';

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
