export interface MobileMessages {
  readonly mobile: {
    readonly lazyModal: {
      readonly loading: string;
      readonly errorTitle: string;
      readonly errorSubtitle: string;
      readonly errorHint: string;
      readonly retry: string;
      readonly close: string;
    };
    readonly share: {
      readonly saveDeckAction: string;
      readonly shareDeckAction: string;
      readonly copyLinkAction: string;
      readonly deckShareTitle: string;
      readonly deckShareText: (count: number) => string;
      readonly sharedSuccess: string;
      readonly copiedSuccess: string;
      readonly manualCopyHint: string;
      readonly shareUrlAria: string;
    };
    readonly graphics: {
      readonly highRefreshLabel: string;
      readonly highRefreshDesc: string;
    };
    readonly wishQuickFill: string;
    readonly wishQuickLock: string;
    readonly wishIdeasHeading: string;
    readonly wishCollapseKeyboard: string;
    readonly worldMapResetZoom: string;
    readonly worldMapZoomIn: string;
    readonly worldMapZoomOut: string;
    readonly worldMapPanHint: string;
    readonly worldMapCloseDrawer: string;
    readonly storyTapToContinue: string;
    readonly lobbyOpenSetup: string;
    readonly lobbyOpenFighters: string;
  };
}
