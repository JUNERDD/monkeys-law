import type {
  BlindSpotFlagId,
  CampaignCycle,
  EnemyVisualTier,
  PveNpcServiceKind,
} from '@monkeys-law/shared';

export type WalkableTownDrawerServiceKind =
  | PveNpcServiceKind
  | 'world_map'
  | 'pvp_crucible'
  | 'epoch_shrine'
  | 'sparring_dummy'
  | 'ink_practice';

export interface LoreExpansionMessages {
  readonly loreExpansion: {
    readonly epoch: {
      readonly cycleNames: Readonly<Record<CampaignCycle, string>>;
      readonly cycleSubtitles: Readonly<Record<CampaignCycle, string>>;
      readonly dormantSealsCounter: (planted: number, total: number) => string;
      readonly dormantSealsNote: string;
      readonly rewindCountBadge: (count: number) => string;
      readonly mainspringSnappedBadge: string;
      readonly act5LockedBadge: string;
      readonly act5UnlockedBadge: string;
    };
    readonly challengers: {
      readonly challengerBadge: string;
      readonly coreBadge: string;
      readonly lockedBadge: string;
      readonly unlockedBadge: string;
      readonly unlockHeading: string;
      readonly sketchBrawlProgress: (played: number, required: number) => string;
      readonly awakeningHeading: string;
      readonly resonanceLabel: string;
      readonly awakenedBadge: string;
      readonly pvpFairnessNote: string;
    };
    readonly crossroadsParadox: {
      readonly insightBadge: string;
      readonly grantsSealPrefix: string;
      readonly grantsBlindSpotPrefix: string;
      readonly requiresInsightPrefix: string;
      readonly blindSpotLabels: Readonly<Record<BlindSpotFlagId, string>>;
    };
    readonly cutscene: {
      readonly liveBadge: string;
      readonly skipButton: string;
      readonly skipShortcut: string;
      readonly skipShortcutEscOnly: string;
      readonly archiveToggle: string;
      readonly archiveTitle: string;
      readonly archiveSubtitle: string;
      readonly archiveClose: string;
    };
    readonly walkableTown: {
      readonly hudAria: string;
      readonly promptInteract: (label: string) => string;
      readonly clickToInteract: string;
      readonly fullMenuButton: string;
      readonly fullMenuShortButton: string;
      readonly closeDrawer: string;
      readonly landmarksHeading: string;
      readonly localResidentBadge: string;
      readonly guildMemberBadge: string;
      readonly drawerTitles: Readonly<Record<WalkableTownDrawerServiceKind, string>>;
      readonly sparringDummyHeading: string;
      readonly sparringDummyTip: string;
      readonly sparringDummyDpsLabel: (combo: number, dmg: number) => string;
      readonly inkPracticeHeading: string;
      readonly inkPracticeDiscountBadge: string;
      readonly inkPracticeTip: string;
      readonly epochShrineHeading: string;
      readonly epochShrineDormantNote: string;
      readonly epochShrineEmptyNote: string;
    };
    readonly riftGate: {
      readonly modalTitle: string;
      readonly modalSubtitle: string;
      readonly openButton: string;
      readonly standardPvpTitle: string;
      readonly standardPvpDesc: string;
      readonly standardPvpAction: string;
      readonly sketchBrawlTitle: string;
      readonly sketchBrawlDesc: string;
      readonly sketchBrawlAction: string;
      readonly deckReplayTitle: string;
      readonly deckReplayDesc: string;
      readonly deckInputPlaceholder: string;
      readonly deckReplayAction: string;
      readonly worldMapTitle: string;
      readonly worldMapDesc: string;
      readonly worldMapAction: string;
      readonly vesperProgressHint: (played: number, required: number) => string;
    };
    readonly codexLore: {
      readonly tabBestiary: string;
      readonly tabSeals: string;
      readonly enemiesSubheading: string;
      readonly fightersSubheading: string;
      readonly sealsSubheading: string;
      readonly npcsSubheading: string;
      readonly act5GroupHeading: string;
      readonly cycle2SideQuestsHeading: string;
      readonly visualTierLabels: Readonly<Record<EnemyVisualTier, string>>;
      readonly plantedBadge: string;
      readonly unplantedBadge: string;
      readonly act5LockedHint: string;
    };
  };
}
