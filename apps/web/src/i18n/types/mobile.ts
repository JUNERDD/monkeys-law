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
  };
}
