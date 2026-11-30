import type {
  ArenaEventKind,
  CameraMode,
  CompileOrigin,
  DifficultyLevel,
  FairnessMode,
  FighterId,
  MapId,
  MapPickupKind,
  MapSizeTier,
  MatchAwardId,
  ModCategory,
  WishSlotState,
} from '@monkeys-law/shared';
import type { GraphicsPreset, GraphicsQualityTier } from '../../render/graphicsSettings.js';

export const SUPPORTED_LOCALES = ['en', 'zh-CN'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export interface LocaleMeta {
  readonly code: Locale;
  readonly label: string;
  readonly nativeLabel: string;
  readonly shortLabel: string;
  readonly htmlLang: string;
}

export const LOCALE_CATALOG: readonly LocaleMeta[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    shortLabel: 'EN',
    htmlLang: 'en',
  },
  {
    code: 'zh-CN',
    label: 'Chinese (Simplified)',
    nativeLabel: '中文',
    shortLabel: '中',
    htmlLang: 'zh-CN',
  },
] as const;

export interface MapTranslation {
  readonly name: string;
  readonly shortName: string;
  readonly featureSummary: string;
}

export interface DifficultyTranslation {
  readonly name: string;
  readonly shortDesc: string;
  readonly botSummary: string;
  readonly pveSummary: string;
}

export interface FighterTranslation {
  readonly name: string;
  readonly title: string;
  readonly specialName: string;
  readonly upSpecialName: string;
  readonly upSpecialDesc: string;
  readonly specialDesc: string;
  readonly downSpecialName: string;
  readonly downSpecialDesc: string;
  readonly ultimateName: string;
  readonly ultimateDesc: string;
}

export interface ArenaEventTranslation {
  readonly name: string;
  readonly subtitle: string;
}

export interface AwardTranslation {
  readonly title: string;
  readonly subtitle: string;
  readonly primaryStatLabel: string;
  readonly fallbackStatLabel?: string;
}

export interface CameraModeTranslation {
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
}

export interface CoreMessages {
  readonly app: {
    readonly documentTitle: string;
    readonly brandTitle: string;
    readonly heroSubtitle: string;
    readonly defaultPlayerName: string;
    readonly nicknameAdjectives: readonly string[];
    readonly nicknameNouns: readonly string[];
    readonly enterMatchAria: string;
    readonly nicknameLabel: string;
    readonly nicknamePlaceholder: string;
    readonly enterArena: string;
    readonly enteringArena: string;
    readonly enterCoopStory: string;
    readonly roomCodeLabel: string;
    readonly roomCodePlaceholder: string;
    readonly join: string;
    readonly dismissErrorAria: string;
    readonly createRoomFailed: string;
    readonly missingHostSession: string;
    readonly byokActivatedToast: string;
    readonly byokRevokedToast: string;
    readonly aiProviders: string;
    readonly aiProvidersTitle: string;
    readonly circuitBreakerToast: (title: string) => string;
  };
  readonly startScreen: {
    readonly tagline: string;
    readonly soloTagline: string;
    readonly mainMenuAria: string;
    readonly systemBarAria: string;
    readonly refereeMedallionAlt: string;
    readonly networkModeAria: string;
    readonly networkModeOnlineTitle: string;
    readonly networkModeOnlineBadge: string;
    readonly networkModeLocalSoloTitle: string;
    readonly networkModeLocalSoloBadge: string;
    readonly arenaModeTitle: string;
    readonly arenaModeDesc: string;
    readonly soloArenaDesc: string;
    readonly soloStoryTitle: string;
    readonly soloStoryDesc: (total: number) => string;
    readonly storyModeTitle: string;
    readonly storyModeDesc: (total: number) => string;
    readonly storyModeProgress: (cleared: number, total: number) => string;
    readonly joinRoomTitle: string;
    readonly joinRoomDesc: string;
    readonly joinRoomCancel: string;
    readonly codexButton: string;
    readonly codexProgress: (chapters: number, total: number) => string;
    readonly controlsButton: string;
    readonly controlsModalTitle: string;
    readonly controlsModalSubtitle: string;
    readonly controlsMovementGroup: string;
    readonly controlsCombatGroup: string;
    readonly controlsDefenseGroup: string;
    readonly fighterCardAria: string;
    readonly randomizeNameAria: string;
    readonly fighterSelectHeading: string;
    readonly specialShortLabel: string;
    readonly ultimateShortLabel: string;
    readonly playfieldLabel: string;
    readonly footerHint: string;
  };
  readonly common: {
    readonly close: string;
    readonly dismiss: string;
    readonly copy: string;
    readonly copied: string;
    readonly soundOn: string;
    readonly muted: string;
    readonly muteTitle: string;
    readonly unmuteTitle: string;
    readonly musicOn: string;
    readonly musicOff: string;
    readonly muteMusicTitle: string;
    readonly unmuteMusicTitle: string;
    readonly languageLabel: string;
    readonly languageAria: string;
    readonly switchLanguageAria: string;
    readonly points: (score: number) => string;
    readonly secondsShort: (sec: number) => string;
  };
  readonly camera: {
    readonly label: string;
    readonly ariaLabel: string;
    readonly switchModeTitle: (currentModeLabel: string, nextModeLabel: string) => string;
    readonly modes: Readonly<Record<CameraMode, CameraModeTranslation>>;
  };
  readonly desktopUpdates: {
    readonly settings: string;
    readonly heading: string;
    readonly installed: (version: string) => string;
    readonly check: string;
    readonly checking: string;
    readonly current: string;
    readonly checkFailed: string;
    readonly downloading: (version: string, percent: number) => string;
    readonly progress: string;
    readonly downloadFailed: string;
    readonly retryDownload: string;
    readonly ready: (version: string) => string;
    readonly restart: string;
    readonly installing: string;
    readonly installFailed: string;
    readonly moveApp: string;
  };
  readonly graphics: {
    readonly sectionTitle: string;
    readonly modalTitle: string;
    readonly modalSubtitle: string;
    readonly toolbarLabel: string;
    readonly toolbarTitle: string;
    readonly presetLabel: string;
    readonly presetAria: string;
    readonly presets: Readonly<Record<GraphicsPreset, string>>;
    readonly tiers: Readonly<Record<GraphicsQualityTier, string>>;
    readonly autoBadge: (effectiveTierLabel: string) => string;
    readonly autoHint: (detectedTierLabel: string) => string;
    readonly particlesLabel: string;
    readonly particlesDesc: string;
    readonly backdropEffectsLabel: string;
    readonly backdropEffectsDesc: string;
    readonly screenShakeLabel: string;
    readonly screenShakeDesc: string;
    readonly minimapLabel: string;
    readonly minimapDesc: string;
    readonly showFpsLabel: string;
    readonly showFpsDesc: string;
    readonly showPacketLossLabel: string;
    readonly showPacketLossDesc: string;
  };
  readonly matchMenu: {
    readonly buttonLabel: string;
    readonly buttonTitle: string;
    readonly title: string;
    readonly subtitleRoom: (code: string) => string;
    readonly resume: string;
    readonly returnToLobby: string;
    readonly returnToLobbyDesc: string;
    readonly leaveMatch: string;
    readonly leaveMatchDesc: string;
    readonly confirmLeaveTitle: string;
    readonly confirmLeaveButton: string;
    readonly cancel: string;
    readonly leaveRoomButton: string;
    readonly quickAudioHeading: string;
  };
  readonly settings: {
    readonly navAria: string;
    readonly shortcutNavigateLabel: string;
    readonly shortcutCloseLabel: string;
    readonly soundEffectsLabel: string;
    readonly soundEffectsDesc: string;
    readonly backgroundMusicLabel: string;
    readonly backgroundMusicDesc: string;
    readonly audioMutedNote: string;
    readonly roomCodeBadge: (code: string) => string;
    readonly sections: {
      readonly stage: { readonly label: string; readonly subtitle: string };
      readonly rules: { readonly label: string; readonly subtitle: string };
      readonly ai: { readonly label: string; readonly subtitle: string };
      readonly preferences: { readonly label: string; readonly subtitle: string };
      readonly controls: { readonly label: string; readonly subtitle: string };
    };
    readonly aiStatusCardLabel: string;
    readonly aiModeByokDesc: string;
    readonly aiModePlatformDesc: string;
    readonly aiModeLocalDesc: string;
    readonly aiModeFallbackDesc: string;
    readonly byokCardTitle: string;
    readonly byokCardDesc: string;
    readonly serverProvidersCardTitle: string;
    readonly serverProvidersCardDesc: string;
    readonly serverProvidersRestrictedNote: string;
  };
  readonly controls: {
    readonly moveKey: string;
    readonly moveLabel: string;
    readonly jumpKey: string;
    readonly jumpLabel: string;
    readonly dropKey: string;
    readonly dropLabel: string;
    readonly attackKey: string;
    readonly attackLabel: string;
    readonly specialKey: string;
    readonly specialLabel: string;
    readonly downSkillKey: string;
    readonly downSkillLabel: string;
    readonly ultimateKey: string;
    readonly ultimateLabel: string;
    readonly throwKey: string;
    readonly throwLabel: string;
    readonly shieldKey: string;
    readonly shieldLabel: string;
    readonly toggleControls: string;
  };
  readonly categories: Readonly<Record<ModCategory, string>>;
  readonly fairness: Readonly<Record<FairnessMode, string>>;
  readonly wishSlotStatus: Readonly<Record<WishSlotState, string>>;
  readonly ruleOrigin: Readonly<Record<CompileOrigin | 'default', string>>;
  readonly transport: {
    readonly invalidMessage: string;
    readonly connectionClosed: string;
    readonly protocolError: string;
    readonly invalidResponse: string;
  };
}

export interface CatalogMessages {
  readonly maps: Readonly<Record<MapId, MapTranslation>>;
  readonly mapSizeTiers: Readonly<Record<MapSizeTier, string>>;
  readonly difficulties: Readonly<Record<DifficultyLevel, DifficultyTranslation>>;
  readonly fighters: Readonly<Record<FighterId, FighterTranslation>>;
  readonly items: Readonly<Record<MapPickupKind, string>>;
  readonly arenaEvents: Readonly<Record<ArenaEventKind, ArenaEventTranslation>>;
  readonly awards: Readonly<Record<MatchAwardId, AwardTranslation>>;
}
