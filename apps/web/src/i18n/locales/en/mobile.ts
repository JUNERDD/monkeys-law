import type { MobileMessages } from '../../types/mobile.js';

export const EN_MOBILE_MESSAGES: MobileMessages = {
  mobile: {
    lazyModal: {
      loading: 'Loading panel...',
      errorTitle: 'Could Not Load Panel',
      errorSubtitle: 'Your match is still running safely.',
      errorHint: 'Check your connection or retry after a recent update.',
      retry: 'Retry',
      close: 'Close',
    },
    share: {
      saveDeckAction: 'Save Deck',
      shareDeckAction: 'Share Deck Link',
      copyLinkAction: 'Copy Deck Link',
      deckShareTitle: "Monkey's Law Rule Deck",
      deckShareText: (count) => `Play this ${count}-rule Monkey's Law deck!`,
      sharedSuccess: 'Shared!',
      copiedSuccess: 'Link Copied',
      manualCopyHint: 'Clipboard unavailable — select and copy the link below.',
      shareUrlAria: 'Shareable rule deck link',
    },
    graphics: {
      highRefreshLabel: 'High Refresh Rate (120Hz)',
      highRefreshDesc:
        'Render at native 120Hz+ on mobile displays instead of 60fps pacing (uses more battery and heat).',
    },
    wishQuickFill: 'Fill to Edit',
    wishQuickLock: 'Lock Now',
    wishIdeasHeading: 'Quick Wish Ideas',
    wishCollapseKeyboard: 'Hide Keyboard',
    worldMapResetZoom: 'Reset View',
    worldMapZoomIn: 'Zoom In',
    worldMapZoomOut: 'Zoom Out',
    worldMapPanHint: 'Drag to pan · Pinch to zoom · Double-tap to reset',
    worldMapCloseDrawer: 'Close Details',
    storyTapToContinue: 'Tap dialogue to continue',
    lobbyOpenSetup: 'Match Setup',
    lobbyOpenFighters: 'Fighters',
  },
};
