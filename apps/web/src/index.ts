export { SfxEngine, resolveBgmTrackForPhase } from './audio/sfxEngine.js';
export type {
  AudioContextFactory,
  AudioContextLike,
  MediaAudioElementLike,
  MediaAudioFactory,
  SfxEngineOptions,
} from './audio/sfxEngine.js';
export { InputController, isEditableElement } from './input/inputController.js';
export type { InputControllerOptions, InputFramePayload } from './input/inputController.js';
export { CanvasArenaRenderer } from './render/arenaRenderer.js';
export type { ArenaRenderer } from './render/arenaRenderer.js';
export { SnapshotInterpolator, TELEPORT_SNAP_THRESHOLD } from './render/interpolator.js';
export type {
  InterpolatedFrame,
  LocalFeedbackState,
  TimestampedSnapshot,
} from './render/interpolator.js';
export {
  ApiClientError,
  GameTransport,
  clearStoredReconnectToken,
  createRoom,
  deleteHostLlmConfig,
  deriveDefaultWsUrl,
  fetchDeckPreview,
  getReconnectStorageKey,
  getStoredReconnectToken,
  saveDeckSnapshot,
  setHostLlmConfig,
  setStoredReconnectToken,
} from './transport/GameTransport.js';
export type {
  ConnectParams,
  ConnectionState,
  GameTransportCallbacks,
  GameTransportOptions,
  WebSocketLike,
} from './transport/GameTransport.js';
export {
  DEFAULT_LOCALE,
  EN_MESSAGES,
  I18nProvider,
  LOCALE_CATALOG,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  ZH_CN_MESSAGES,
  detectBrowserLocale,
  detectInitialLocale,
  detectQueryLocale,
  getLocaleMeta,
  getMessages,
  getNextLocale,
  hasSavedLocalePreference,
  localizeAnnouncementText,
  localizeAward,
  localizeCatalogError,
  localizeCircuitBreaker,
  localizeCredentialBackendDetail,
  localizeEvictedRule,
  localizeFallbackTitle,
  localizeFloatText,
  localizeLlmNotice,
  localizeRuleCard,
  localizeServerError,
  localizeTerminalDisconnect,
  normalizeLocale,
  readSavedLocalePreference,
  saveLocalePreference,
  useI18n,
} from './i18n/index.js';
export type {
  ArenaEventTranslation,
  AwardTranslation,
  DetectLocaleOptions,
  FighterTranslation,
  I18nContextValue,
  I18nProviderProps,
  Locale,
  LocaleMeta,
  MapTranslation,
  TranslationMessages,
} from './i18n/index.js';
export { App } from './ui/App.js';
